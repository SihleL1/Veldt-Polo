import type {
  AuditLog,
  Match,
  MatchEvent,
  NewsArticle,
  Player,
  RankingConfig,
  RankingSnapshot,
  RosterEntry,
  School,
  Season,
  Team,
  Tournament,
  TournamentEntry,
  UserProfile,
} from "@/lib/domain/types";
import { computeRankings } from "@/lib/domain/rankings";
import { SAMPLE_NEWS_ARTICLES } from "@/lib/domain/news";
import { getSchoolCrest } from "@/components/shared/SchoolBadge";
import { computePoolStandings, resolvePlayoffSeeding } from "@/lib/domain/tournamentStages";

/**
 * Demonstration dataset — 2021 proof-of-concept season, clearly labelled in the UI.
 * Deterministically generated so every load shows the same competition.
 * This dataset does NOT represent complete national coverage.
 */

export interface DemoDb {
  schools: School[];
  teams: Team[];
  seasons: Season[];
  tournaments: Tournament[];
  entries: TournamentEntry[];
  matches: Match[];
  events: MatchEvent[];
  players: Player[];
  rosters: RosterEntry[];
  ranking_configs: RankingConfig[];
  ranking_snapshots: RankingSnapshot[];
  news?: NewsArticle[];
  users: UserProfile[];
  passwords: Record<string, string>;
  audit_logs: AuditLog[];
}

export const DEMO_PASSWORD = "demo1234";

// Deterministic PRNG (mulberry32) so the dataset is stable.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (d: Date): string => d.toISOString();
const day = (base: string, days: number, hour = 10, min = 0): string => {
  const d = new Date(base + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, min, 0, 0);
  return iso(d);
};

export function buildDemoDb(): DemoDb {
  const rand = rng(20210601);
  const now = new Date().toISOString();

  const schoolDefs: [name: string, city: string, province: string, type: string][] = [
    ["Selborne College", "East London", "Eastern Cape", "Boys"],
    ["St Stithians College", "Johannesburg", "Gauteng", "Co-educational"],
    ["Clifton College", "Durban", "KwaZulu-Natal", "Boys"],
    ["Reddam House Durbanville", "Cape Town", "Western Cape", "Co-educational"],
    ["Bishops Diocesan College", "Cape Town", "Western Cape", "Boys"],
    ["South African College Schools (SACS)", "Cape Town", "Western Cape", "Boys"],
    ["Hilton College", "Pietermaritzburg", "KwaZulu-Natal", "Boys"],
    ["Westville Boys' High School", "Durban", "KwaZulu-Natal", "Boys"],
    ["Michaelhouse", "Balgowan", "KwaZulu-Natal", "Boys"],
    ["Pretoria Boys High School", "Pretoria", "Gauteng", "Boys"],
    ["Grey College", "Port Elizabeth", "Eastern Cape", "Boys"],
    ["Durban High School", "Durban", "KwaZulu-Natal", "Boys"],
    ["Kingswood College", "Makhanda", "Eastern Cape", "Co-educational"],
    ["Roedean School", "Johannesburg", "Gauteng", "Girls"],
    ["Herschel Girls School", "Cape Town", "Western Cape", "Girls"],
    ["St Mary's DSG", "Pretoria", "Gauteng", "Girls"],
    ["The Wykeham Collegiate", "Pietermaritzburg", "KwaZulu-Natal", "Girls"],
    ["Rustenburg Girls' High School", "Cape Town", "Western Cape", "Girls"],
  ];

  const schools: School[] = schoolDefs.map(([name, city, province, type], i) => ({
    id: `sch-${i + 1}`,
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
    province,
    city,
    type,
    logo_url: getSchoolCrest(name),
    website_url: null,
    active: true,
    created_at: now,
    updated_at: now,
  }));
  const schoolByName = (n: string) => schools.find((s) => s.name.startsWith(n))!;

  const teams: Team[] = [];
  const mkTeam = (school: School, category: "first_team_boys" | "first_team_girls"): Team => {
    const t: Team = {
      id: `team-${school.slug}-${category === "first_team_boys" ? "b" : "g"}`,
      school_id: school.id,
      name: `${school.name} ${category === "first_team_boys" ? "1st Boys" : "1st Girls"}`,
      category,
      age_group: "U19",
      gender: category === "first_team_boys" ? "boys" : "girls",
      active: true,
      created_at: now,
      updated_at: now,
    };
    teams.push(t);
    return t;
  };

  const boysSchools = schools.filter((s) => s.type === "Boys" || s.name.startsWith("St Stithians") || s.name.startsWith("Reddam"));
  const boysTeams = boysSchools.map((s) => mkTeam(s, "first_team_boys"));
  const girlsSchools = schools.filter((s) => s.type === "Girls" || s.type === "Co-educational");
  const girlsTeams = girlsSchools.map((s) => mkTeam(s, "first_team_girls"));

  const seasons: Season[] = [
    { id: "season-2026", name: "2026 Season", start_date: "2026-01-15", end_date: "2026-11-30", status: "active", created_at: now },
    { id: "season-2021", name: "2021 Season", start_date: "2021-06-01", end_date: "2021-09-30", status: "completed", created_at: now },
  ];

  const entries: TournamentEntry[] = [];
  const mkTournament = (
    id: string, name: string, province: string, venue: string, start: string, end: string,
    category: string, teamIds: string[], seasonId = "season-2026", status: "completed" | "active" = "active",
  ): Tournament => {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const t: Tournament = {
      id, name, slug, season_id: seasonId, category, start_date: start, end_date: end,
      venue, province, status, published: true,
      periods: 4, period_length_min: 7, shot_clock_seconds: 20,
      created_at: now, updated_at: now,
    };
    const half = Math.ceil(teamIds.length / 2);
    entries.push(...teamIds.map((teamId, i) => {
      const isPoolA = i < half;
      const groupName = isPoolA ? "Pool A" : "Pool B";
      const seedNumber = isPoolA ? i + 1 : i - half + 1;
      return { id: `${id}-entry-${i}`, tournament_id: id, team_id: teamId, group_name: groupName, seed: seedNumber };
    }));
    return t;
  };

  const boysIds = boysTeams.map((t) => t.id);
  const girlsIds = girlsTeams.map((t) => t.id);

  const tournaments2026: Tournament[] = [
    mkTournament("t-sacs-2026", "SACS Water Polo Tournament 2026", "Western Cape", "SACS Aquatic Pavilion, Cape Town", "2026-03-20", "2026-03-23", "first_team_boys", boysIds.slice(0, 10), "season-2026", "active"),
    mkTournament("t-clifton-2026", "Clifton Water Polo Tournament 2026", "KwaZulu-Natal", "Clifton Aquatic Centre, Durban", "2026-09-18", "2026-09-21", "first_team_boys", boysIds.slice(1, 11), "season-2026", "active"),
    mkTournament("t-stithians-2026", "St Stithians Water Polo Invitational 2026", "Gauteng", "Saints Aquatic Centre, Johannesburg", "2026-10-22", "2026-10-25", "first_team_boys", boysIds.slice(0, 8), "season-2026", "active"),
    mkTournament("t-reddam-2026", "Reddam House National Tournament 2026", "Western Cape", "Reddam Constantia, Cape Town", "2026-02-14", "2026-02-16", "first_team_boys", boysIds.slice(3, 11), "season-2026", "active"),
    mkTournament("t-roedean-2026", "Roedean Prestige Cup 2026", "Gauteng", "Roedean Aquatic Pavilion, Johannesburg", "2026-02-27", "2026-03-01", "first_team_girls", girlsIds, "season-2026", "active"),
    mkTournament("t-girls-nationals-2026", "National Girls' Water Polo Championship 2026", "National", "St Stithians Pool, Johannesburg", "2026-10-15", "2026-10-18", "first_team_girls", girlsIds, "season-2026", "active"),
  ];

  const tournaments2021: Tournament[] = [
    mkTournament("t-ct-premier", "Cape Town Premier Tournament", "Western Cape", "SACS Pool, Cape Town", "2021-06-12", "2021-06-27", "first_team_boys", boysIds.slice(0, 8), "season-2021", "completed"),
    mkTournament("t-kzn-inv", "KZN Invitational", "KwaZulu-Natal", "UKZN Pool, Durban", "2021-07-03", "2021-07-25", "first_team_boys", boysIds.slice(2, 10), "season-2021", "completed"),
    mkTournament("t-gauteng-league", "Gauteng League", "Gauteng", "Various venues", "2021-06-05", "2021-09-11", "first_team_boys", [boysIds[0], boysIds[1], boysIds[9], boysIds[10], boysIds[11]], "season-2021", "completed"),
    mkTournament("t-girls-nationals", "Girls' National Champs", "National", "St Stithians Pool, Johannesburg", "2021-07-05", "2021-08-21", "first_team_girls", girlsIds, "season-2021", "completed"),
  ];

  const tournaments: Tournament[] = [...tournaments2026, ...tournaments2021];

  // Players & rosters — 13 caps per team.
  const players: Player[] = [];
  const rosters: RosterEntry[] = [];
  const FIRST = ["A.", "B.", "C.", "D.", "E.", "F.", "G.", "H.", "J.", "K.", "L.", "M.", "N."];
  const SURNAMES = ["Muller", "Naidoo", "Khumalo", "Louw", "Engelbrecht", "Patel", "Philips", "van Rensburg", "Dlamini", "Botha", "Jacobs", "Ngcobo", "Adams"];
  let playerSeq = 0;
  for (const team of [...boysTeams, ...girlsTeams]) {
    for (let cap = 1; cap <= 13; cap++) {
      playerSeq++;
      players.push({
        id: `pl-${playerSeq}`,
        school_id: team.school_id,
        name: `${FIRST[(playerSeq + cap) % FIRST.length]} ${SURNAMES[(playerSeq * 7 + cap) % SURNAMES.length]}`,
        position: cap === 1 ? "Goalkeeper" : cap <= 6 ? "Driver" : "Centre/Attacker",
        active: true,
      });
      rosters.push({
        id: `ros-${playerSeq}-2026`,
        team_id: team.id,
        season_id: "season-2026",
        player_id: `pl-${playerSeq}`,
        cap_number: cap,
        is_goalkeeper: cap === 1,
      });
      rosters.push({
        id: `ros-${playerSeq}-2021`,
        team_id: team.id,
        season_id: "season-2021",
        player_id: `pl-${playerSeq}`,
        cap_number: cap,
        is_goalkeeper: cap === 1,
      });
    }
  }

  // Matches: single round robin per tournament with deterministic results.
  const matches: Match[] = [];
  const events: MatchEvent[] = [];
  const baseClock = (): Match["clock"] => ({
    elapsed_ms: 0, running_since: null, period: 1, shot_elapsed_ms: 0, shot_running_since: null,
  });

  const capsOf = (teamId: string): number[] =>
    rosters.filter((r) => r.team_id === teamId).map((r) => r.cap_number);

  const mkMatches = (t: Tournament, teamIds: string[], startDay: number, liveScores?: { home: number; away: number }) => {
    const half = Math.ceil(teamIds.length / 2);
    const poolATeams = teamIds.slice(0, half);
    const poolBTeams = teamIds.slice(half);

    let seq = 0;

    const generatePoolMatches = (poolTeams: string[], poolName: string) => {
      const list = [...poolTeams];
      const n = list.length;
      for (let round = 0; round < n - 1; round++) {
        for (let i = 0; i < Math.floor(n / 2); i++) {
          const homeId = list[i];
          const awayId = list[n - 1 - i];
          if (!homeId || !awayId || homeId === awayId) continue;
          seq++;
          const hour = 9 + (seq % 5);
          const scheduled = day(t.start_date, startDay + round, hour, (seq % 2) * 30);
          const id = `m-${t.id}-${seq}`;
          const isLive = !!liveScores && poolName === "Pool A" && round === n - 2 && i === 0;
          const isUpcoming = !isLive && t.status !== "completed" && round >= n - 2 && !liveScores;

          let match: Match;
          if (isLive && liveScores) {
            match = {
              id, tournament_id: t.id, season_id: t.season_id, home_team_id: homeId, away_team_id: awayId,
              scheduled_at: scheduled, venue: t.venue, round: `${poolName} - Round ${round + 1}`, pool_group_id: null,
              status: "live", home_score: liveScores.home, away_score: liveScores.away,
              clock: { ...baseClock(), elapsed_ms: 2 * 60 * 1000 + 48 * 1000, period: 3, shot_elapsed_ms: 6000 },
              possession: "home", started_at: scheduled, ended_at: null, verification: "unverified",
              periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
              flagged: false, stage: "pool", created_at: now, updated_at: now,
            };
          } else if (isUpcoming) {
            match = {
              id, tournament_id: t.id, season_id: t.season_id, home_team_id: homeId, away_team_id: awayId,
              scheduled_at: scheduled, venue: t.venue, round: `${poolName} - Round ${round + 1}`, pool_group_id: null,
              status: "scheduled", home_score: 0, away_score: 0,
              clock: baseClock(), possession: null, started_at: null, ended_at: null, verification: "unverified",
              periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
              flagged: false, stage: "pool", created_at: now, updated_at: now,
            };
          } else {
            const gf = Math.floor(rand() * 12) + 4;
            const ga = Math.floor(rand() * (gf + 1));
            match = {
              id, tournament_id: t.id, season_id: t.season_id, home_team_id: homeId, away_team_id: awayId,
              scheduled_at: scheduled, venue: t.venue, round: `${poolName} - Round ${round + 1}`, pool_group_id: null,
              status: "completed", home_score: gf, away_score: ga,
              clock: { ...baseClock(), elapsed_ms: t.period_length_min * 60 * 1000, period: t.periods },
              possession: null, started_at: scheduled, ended_at: scheduled, verification: "verified",
              periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
              flagged: false, stage: "pool", created_at: now, updated_at: now,
            };
            // Goal events matching the score, spread across periods.
            let seqEvent = 0;
            const mkGoal = (teamId: string, period: number, remaining: number, cap: number) => {
              seqEvent++;
              events.push({
                id: `ev-${id}-${seqEvent}`, match_id: id, seq: seqEvent, period,
                game_clock_ms: remaining, team_id: teamId, player_id: null, player_cap: cap,
                secondary_player_id: null, category: "scoring", event_type: "goal", outcome: null,
                created_by: "seed", recorded_at: scheduled, deleted_at: null, correction_reason: null,
              });
            };
            const homeCaps = capsOf(homeId);
            const awayCaps = capsOf(awayId);
            for (let g = 1; g <= gf; g++) mkGoal(homeId, 1 + (g % t.periods), ((4 + g) % 6) * 60 * 1000, homeCaps[g % homeCaps.length]);
            for (let g = 1; g <= ga; g++) mkGoal(awayId, 1 + (g % t.periods), ((2 + g) % 6) * 60 * 1000, awayCaps[g % awayCaps.length]);
          }
          matches.push(match);
        }
        // rotate for round robin
        list.splice(1, 0, list.pop()!);
      }
    };

    // Generate matches for both pools
    generatePoolMatches(poolATeams, "Pool A");
    generatePoolMatches(poolBTeams, "Pool B");

    // Add Playoff Bracket Fixtures with placeholders
    const playoffDay = startDay + 2;
    const finalDay = startDay + 3;

    const defaultA1 = poolATeams[0] || boysIds[0];
    const defaultB1 = poolBTeams[0] || boysIds[1];
    const defaultA2 = poolATeams[1] || boysIds[2];
    const defaultB2 = poolBTeams[1] || boysIds[3];
    const defaultA3 = poolATeams[2] || boysIds[4];
    const defaultB3 = poolBTeams[2] || boysIds[5];
    const defaultA4 = poolATeams[3] || boysIds[6];
    const defaultB4 = poolBTeams[3] || boysIds[7];

    // 5th-8th Classification Semi-Finals
    const pl1: Match = {
      id: `m-${t.id}-pl1`,
      tournament_id: t.id, season_id: t.season_id,
      home_team_id: defaultA3, away_team_id: defaultB4,
      home_placeholder: "3rd Pool A", away_placeholder: "4th Pool B",
      round: "5th-8th Semi-Final 1", stage: "playoff", pool_group_id: null,
      scheduled_at: day(t.start_date, playoffDay, 11, 0), venue: t.venue,
      status: "scheduled", home_score: 0, away_score: 0,
      clock: baseClock(), possession: null, started_at: null, ended_at: null, verification: "unverified",
      periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
      flagged: false, created_at: now, updated_at: now,
    };

    const pl2: Match = {
      id: `m-${t.id}-pl2`,
      tournament_id: t.id, season_id: t.season_id,
      home_team_id: defaultB3, away_team_id: defaultA4,
      home_placeholder: "3rd Pool B", away_placeholder: "4th Pool A",
      round: "5th-8th Semi-Final 2", stage: "playoff", pool_group_id: null,
      scheduled_at: day(t.start_date, playoffDay, 12, 15), venue: t.venue,
      status: "scheduled", home_score: 0, away_score: 0,
      clock: baseClock(), possession: null, started_at: null, ended_at: null, verification: "unverified",
      periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
      flagged: false, created_at: now, updated_at: now,
    };

    // Cup Semi-Finals
    const sf1: Match = {
      id: `m-${t.id}-sf1`,
      tournament_id: t.id, season_id: t.season_id,
      home_team_id: defaultA1, away_team_id: defaultB2,
      home_placeholder: "1st Pool A", away_placeholder: "2nd Pool B",
      round: "Cup Semi-Final 1", stage: "semi_final", pool_group_id: null,
      scheduled_at: day(t.start_date, playoffDay, 14, 0), venue: t.venue,
      status: "scheduled", home_score: 0, away_score: 0,
      clock: baseClock(), possession: null, started_at: null, ended_at: null, verification: "unverified",
      periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
      flagged: false, created_at: now, updated_at: now,
    };

    const sf2: Match = {
      id: `m-${t.id}-sf2`,
      tournament_id: t.id, season_id: t.season_id,
      home_team_id: defaultB1, away_team_id: defaultA2,
      home_placeholder: "1st Pool B", away_placeholder: "2nd Pool A",
      round: "Cup Semi-Final 2", stage: "semi_final", pool_group_id: null,
      scheduled_at: day(t.start_date, playoffDay, 15, 30), venue: t.venue,
      status: "scheduled", home_score: 0, away_score: 0,
      clock: baseClock(), possession: null, started_at: null, ended_at: null, verification: "unverified",
      periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
      flagged: false, created_at: now, updated_at: now,
    };

    // Bronze Final & Grand Final
    const bronze: Match = {
      id: `m-${t.id}-bronze`,
      tournament_id: t.id, season_id: t.season_id,
      home_team_id: defaultA2, away_team_id: defaultB2,
      home_placeholder: "Loser Cup Semi-Final 1", away_placeholder: "Loser Cup Semi-Final 2",
      round: "3rd/4th Bronze Final", stage: "playoff", pool_group_id: null,
      scheduled_at: day(t.start_date, finalDay, 13, 0), venue: t.venue,
      status: "scheduled", home_score: 0, away_score: 0,
      clock: baseClock(), possession: null, started_at: null, ended_at: null, verification: "unverified",
      periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
      flagged: false, created_at: now, updated_at: now,
    };

    const grandFinal: Match = {
      id: `m-${t.id}-final`,
      tournament_id: t.id, season_id: t.season_id,
      home_team_id: defaultA1, away_team_id: defaultB1,
      home_placeholder: "Winner Cup Semi-Final 1", away_placeholder: "Winner Cup Semi-Final 2",
      round: "Cup Grand Final", stage: "final", pool_group_id: null,
      scheduled_at: day(t.start_date, finalDay, 15, 0), venue: t.venue,
      status: "scheduled", home_score: 0, away_score: 0,
      clock: baseClock(), possession: null, started_at: null, ended_at: null, verification: "unverified",
      periods: t.periods, period_length_ms: t.period_length_min * 60 * 1000, shot_clock_ms: t.shot_clock_seconds * 1000,
      flagged: false, created_at: now, updated_at: now,
    };

    matches.push(pl1, pl2, sf1, sf2, bronze, grandFinal);
  };

  // 2026 Season Matches (Active Competition)
  mkMatches(tournaments2026[0], boysIds.slice(0, 8), 1, { home: 9, away: 8 });
  mkMatches(tournaments2026[3], boysIds.slice(3, 11), 0);
  mkMatches(tournaments2026[4], girlsIds.slice(0, 8), 1, { home: 7, away: 6 });

  // 2021 Season Matches (Historical Demo Archive)
  mkMatches(tournaments2021[0], boysIds.slice(0, 8), 10);
  mkMatches(tournaments2021[1], boysIds.slice(2, 10), 31);
  mkMatches(tournaments2021[2], [boysIds[0], boysIds[1], boysIds[9], boysIds[10], boysIds[11]], 3, { home: 6, away: 4 });
  mkMatches(tournaments2021[3], girlsIds.slice(0, 8), 33, { home: 8, away: 6 });

  // Resolve pool standings and advance playoff bracket fixtures for all tournaments
  const allTeamViews = teams.map((tm) => ({
    team: tm,
    school: schools.find((sc) => sc.id === tm.school_id)!,
  }));

  for (const tourney of tournaments) {
    const tourneyEntries = entries.filter((e) => e.tournament_id === tourney.id);
    const tourneyMatches = matches.filter((m) => m.tournament_id === tourney.id);
    const standings = computePoolStandings(tourney.id, tourneyEntries, tourneyMatches, allTeamViews);
    const { updatedMatches } = resolvePlayoffSeeding(tourneyMatches, standings);
    for (const um of updatedMatches) {
      const idx = matches.findIndex((m) => m.id === um.id);
      if (idx >= 0) matches[idx] = um;
    }

    // For completed tournaments (like 2021 Cape Town Premier), simulate playoff finals
    if (tourney.status === "completed") {
      const tourneyPlayoffs = matches.filter((m) => m.tournament_id === tourney.id && m.stage && m.stage !== "pool");
      for (const pm of tourneyPlayoffs) {
        if (pm.status === "scheduled" && (pm.round?.includes("Semi-Final") || pm.round?.includes("5th-8th"))) {
          pm.status = "completed";
          pm.home_score = Math.floor(rand() * 6) + 8;
          pm.away_score = Math.floor(rand() * 5) + 5;
          if (pm.home_score === pm.away_score) pm.home_score += 1;
          pm.ended_at = pm.scheduled_at;
          pm.verification = "verified";
        }
      }
      // Re-seed finals based on semi-final results
      const finalSeeding = resolvePlayoffSeeding(matches.filter((m) => m.tournament_id === tourney.id), standings);
      for (const um of finalSeeding.updatedMatches) {
        const idx = matches.findIndex((m) => m.id === um.id);
        if (idx >= 0) matches[idx] = um;
      }
      // Complete Grand Final & Bronze Final
      for (const pm of tourneyPlayoffs) {
        if (pm.status === "scheduled") {
          pm.status = "completed";
          pm.home_score = Math.floor(rand() * 5) + 9;
          pm.away_score = Math.floor(rand() * 5) + 7;
          if (pm.home_score === pm.away_score) pm.home_score += 1;
          pm.ended_at = pm.scheduled_at;
          pm.verification = "verified";
        }
      }
    }
  }

  // Start the demo live matches' clocks so scoreboards move (demo presentation only).
  for (const m of matches.filter((x) => x.status === "live")) {
    m.clock = {
      ...m.clock,
      running_since: new Date(Date.now() - 60 * 1000).toISOString(),
      shot_running_since: new Date(Date.now() - 5 * 1000).toISOString(),
    };
  }

  // Users
  const users: UserProfile[] = [
    { id: "u-veldt", email: "contact@veldtanalytics.com", name: "Veldt Founder", roles: ["admin", "veldt_admin"], school_id: null, created_at: now },
    { id: "u-admin", email: "admin@demo.swpza", name: "A. Mokoena", roles: ["admin", "veldt_admin"], school_id: null, created_at: now },
    { id: "u-tourn", email: "tournament@demo.swpza", name: "T. Organiser", roles: ["veldt_admin"], school_id: null, created_at: now },
    { id: "u-score", email: "scorekeeper@demo.swpza", name: "S. Operator", roles: ["scorekeeper"], school_id: null, created_at: now },
    { id: "u-coach", email: "coach@demo.swpza", name: "C. van Wyk", roles: ["coach"], school_id: schoolByName("Selborne").id, created_at: now },
    { id: "u-analyst", email: "analyst@demo.swpza", name: "N. Analyst", roles: ["analyst"], school_id: null, created_at: now },
  ];
  const passwords: Record<string, string> = Object.fromEntries(users.map((u) => [u.email, DEMO_PASSWORD]));

  // Ranking configs for 2026 (Live Season) and 2021 (Historical Archive)
  const mkConfig = (id: string, category: string, seasonId = "season-2026"): RankingConfig => ({
    id, season_id: seasonId, category, version: 1,
    win_rate_weight: 0.6, offensive_weight: 0.2, defensive_weight: 0.2, draw_value: 0.5, min_games: 3,
    status: "published", effective_from: seasonId === "season-2026" ? "2026-01-15" : "2021-06-01", created_by: "u-admin", created_at: now,
  });

  const ranking_configs: RankingConfig[] = [
    mkConfig("rc-boys-2026", "first_team_boys", "season-2026"),
    mkConfig("rc-girls-2026", "first_team_girls", "season-2026"),
    mkConfig("rc-boys-1", "first_team_boys", "season-2021"),
    mkConfig("rc-girls-1", "first_team_girls", "season-2021"),
  ];

  const buildSnapshot = (id: string, config: RankingConfig, filter: (m: Match) => boolean, calculatedAt: string): RankingSnapshot => {
    const categoryMatches = matches.filter(
      (m) => m.season_id === config.season_id && m.status === "completed" && teams.find((x) => x.id === m.home_team_id)?.category === config.category,
    );
    return {
      id, season_id: config.season_id, category: config.category, config_id: config.id,
      config_version: config.version, calculated_at: calculatedAt, published: true,
      rows: computeRankings({ teams: teams.filter((t) => t.category === config.category), matches: categoryMatches.filter(filter), config }),
    };
  };

  const midSeason2021 = (m: Match) => Date.parse(m.scheduled_at) < Date.parse("2021-07-15");
  const ranking_snapshots: RankingSnapshot[] = [
    buildSnapshot("rs-boys-2026-cur", ranking_configs[0], () => true, day("2026-03-23", 0, 18)),
    buildSnapshot("rs-girls-2026-cur", ranking_configs[1], () => true, day("2026-03-01", 0, 18)),
    buildSnapshot("rs-boys-mid", ranking_configs[2], midSeason2021, day("2021-07-15", 0, 18)),
    buildSnapshot("rs-boys-cur", ranking_configs[2], () => true, day("2021-08-30", 0, 18)),
    buildSnapshot("rs-girls-mid", ranking_configs[3], midSeason2021, day("2021-07-15", 0, 18)),
    buildSnapshot("rs-girls-cur", ranking_configs[3], () => true, day("2021-08-30", 0, 18)),
  ];

  const audit_logs: AuditLog[] = [
    { id: "al-1", actor_id: "u-admin", actor_name: "A. Mokoena", action: "ranking.publish", entity: "ranking_snapshot", entity_id: "rs-boys-cur", detail: "Published First Team Boys ranking v1", created_at: day("2021-08-30", 0, 18) },
    { id: "al-2", actor_id: "u-admin", actor_name: "A. Mokoena", action: "ranking.publish", entity: "ranking_snapshot", entity_id: "rs-girls-cur", detail: "Published First Team Girls ranking v1", created_at: day("2021-08-30", 0, 18) },
    { id: "al-3", actor_id: "u-tourn", actor_name: "T. Organiser", action: "tournament.publish", entity: "tournament", entity_id: "t-ct-premier", detail: "Published fixtures", created_at: day("2021-06-10", 0, 9) },
  ];

  return {
    schools, teams, seasons, tournaments, entries, matches, events, players, rosters,
    ranking_configs, ranking_snapshots, news: [...SAMPLE_NEWS_ARTICLES], users, passwords, audit_logs,
  };
}
