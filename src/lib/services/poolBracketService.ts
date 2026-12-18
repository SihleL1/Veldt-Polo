import type { Match, Tournament, TournamentEntry, TeamView } from "@/lib/domain/types";
import {
  computePoolStandings,
  resolvePlayoffSeeding,
  normalizeRoundKey,
  type PoolTeamStanding,
  type TournamentPools,
  type PoolRuleConfig,
} from "@/lib/domain/tournamentStages";

export type BracketFormat = "cup_4_team" | "quarter_finals_8_team" | "four_pools_8_team";

export interface BracketFormatOption {
  id: BracketFormat;
  label: string;
  description: string;
  recommendedTeams: string;
  matchCount: number;
}

export const BRACKET_FORMATS: BracketFormatOption[] = [
  {
    id: "cup_4_team",
    label: "4-Team Cup & Classification Plate (2 Pools)",
    description: "Top 2 from Pool A & Pool B advance to Cup Semi-Finals, 3rd & 4th play in Plate classification.",
    recommendedTeams: "8 teams across 2 pools",
    matchCount: 8,
  },
  {
    id: "quarter_finals_8_team",
    label: "8-Team Championship Quarter-Finals (2 Pools)",
    description: "Top 4 teams from Pool A and Pool B cross over in Quarter-Finals (1st A vs 4th B, 2nd A vs 3rd B, etc.).",
    recommendedTeams: "8–10 teams across 2 pools",
    matchCount: 8,
  },
  {
    id: "four_pools_8_team",
    label: "8-Team Quarter-Finals (4 Pools: A, B, C, D)",
    description: "Top 2 teams from four pools cross over into Quarter-Finals, Semi-Finals, and Grand Final.",
    recommendedTeams: "12–16 teams across 4 pools",
    matchCount: 8,
  },
];

export interface BracketBlueprint {
  idSuffix: string;
  round: string;
  stage: "quarter_final" | "semi_final" | "final" | "playoff";
  home_placeholder: string;
  away_placeholder: string;
  dayOffset: number;
  hour: number;
  minute: number;
}

export const BRACKET_BLUEPRINTS: Record<BracketFormat, BracketBlueprint[]> = {
  cup_4_team: [
    {
      idSuffix: "pl1",
      round: "5th-8th Semi-Final 1",
      stage: "playoff",
      home_placeholder: "3rd Pool A",
      away_placeholder: "4th Pool B",
      dayOffset: 2,
      hour: 10,
      minute: 30,
    },
    {
      idSuffix: "pl2",
      round: "5th-8th Semi-Final 2",
      stage: "playoff",
      home_placeholder: "3rd Pool B",
      away_placeholder: "4th Pool A",
      dayOffset: 2,
      hour: 11,
      minute: 45,
    },
    {
      idSuffix: "sf1",
      round: "Cup Semi-Final 1",
      stage: "semi_final",
      home_placeholder: "1st Pool A",
      away_placeholder: "2nd Pool B",
      dayOffset: 2,
      hour: 14,
      minute: 0,
    },
    {
      idSuffix: "sf2",
      round: "Cup Semi-Final 2",
      stage: "semi_final",
      home_placeholder: "1st Pool B",
      away_placeholder: "2nd Pool A",
      dayOffset: 2,
      hour: 15,
      minute: 30,
    },
    {
      idSuffix: "pl-7th",
      round: "7th/8th Place Playoff",
      stage: "playoff",
      home_placeholder: "Loser 5th-8th Semi-Final 1",
      away_placeholder: "Loser 5th-8th Semi-Final 2",
      dayOffset: 3,
      hour: 10,
      minute: 0,
    },
    {
      idSuffix: "pl-5th",
      round: "5th/6th Plate Final",
      stage: "playoff",
      home_placeholder: "Winner 5th-8th Semi-Final 1",
      away_placeholder: "Winner 5th-8th Semi-Final 2",
      dayOffset: 3,
      hour: 11,
      minute: 30,
    },
    {
      idSuffix: "bronze",
      round: "3rd/4th Bronze Final",
      stage: "playoff",
      home_placeholder: "Loser Cup Semi-Final 1",
      away_placeholder: "Loser Cup Semi-Final 2",
      dayOffset: 3,
      hour: 13,
      minute: 30,
    },
    {
      idSuffix: "final",
      round: "Cup Grand Final",
      stage: "final",
      home_placeholder: "Winner Cup Semi-Final 1",
      away_placeholder: "Winner Cup Semi-Final 2",
      dayOffset: 3,
      hour: 15,
      minute: 0,
    },
  ],

  quarter_finals_8_team: [
    {
      idSuffix: "qf1",
      round: "Quarter-Final 1",
      stage: "quarter_final",
      home_placeholder: "1st Pool A",
      away_placeholder: "4th Pool B",
      dayOffset: 2,
      hour: 9,
      minute: 0,
    },
    {
      idSuffix: "qf2",
      round: "Quarter-Final 2",
      stage: "quarter_final",
      home_placeholder: "2nd Pool B",
      away_placeholder: "3rd Pool A",
      dayOffset: 2,
      hour: 10,
      minute: 15,
    },
    {
      idSuffix: "qf3",
      round: "Quarter-Final 3",
      stage: "quarter_final",
      home_placeholder: "1st Pool B",
      away_placeholder: "4th Pool A",
      dayOffset: 2,
      hour: 11,
      minute: 30,
    },
    {
      idSuffix: "qf4",
      round: "Quarter-Final 4",
      stage: "quarter_final",
      home_placeholder: "2nd Pool A",
      away_placeholder: "3rd Pool B",
      dayOffset: 2,
      hour: 12,
      minute: 45,
    },
    {
      idSuffix: "sf1",
      round: "Semi-Final 1",
      stage: "semi_final",
      home_placeholder: "Winner Quarter-Final 1",
      away_placeholder: "Winner Quarter-Final 2",
      dayOffset: 2,
      hour: 15,
      minute: 30,
    },
    {
      idSuffix: "sf2",
      round: "Semi-Final 2",
      stage: "semi_final",
      home_placeholder: "Winner Quarter-Final 3",
      away_placeholder: "Winner Quarter-Final 4",
      dayOffset: 2,
      hour: 16,
      minute: 45,
    },
    {
      idSuffix: "bronze",
      round: "3rd/4th Bronze Final",
      stage: "playoff",
      home_placeholder: "Loser Semi-Final 1",
      away_placeholder: "Loser Semi-Final 2",
      dayOffset: 3,
      hour: 13,
      minute: 30,
    },
    {
      idSuffix: "final",
      round: "Cup Grand Final",
      stage: "final",
      home_placeholder: "Winner Semi-Final 1",
      away_placeholder: "Winner Semi-Final 2",
      dayOffset: 3,
      hour: 15,
      minute: 0,
    },
  ],

  four_pools_8_team: [
    {
      idSuffix: "qf1",
      round: "Quarter-Final 1",
      stage: "quarter_final",
      home_placeholder: "1st Pool A",
      away_placeholder: "2nd Pool B",
      dayOffset: 2,
      hour: 9,
      minute: 0,
    },
    {
      idSuffix: "qf2",
      round: "Quarter-Final 2",
      stage: "quarter_final",
      home_placeholder: "1st Pool C",
      away_placeholder: "2nd Pool D",
      dayOffset: 2,
      hour: 10,
      minute: 15,
    },
    {
      idSuffix: "qf3",
      round: "Quarter-Final 3",
      stage: "quarter_final",
      home_placeholder: "1st Pool B",
      away_placeholder: "2nd Pool A",
      dayOffset: 2,
      hour: 11,
      minute: 30,
    },
    {
      idSuffix: "qf4",
      round: "Quarter-Final 4",
      stage: "quarter_final",
      home_placeholder: "1st Pool D",
      away_placeholder: "2nd Pool C",
      dayOffset: 2,
      hour: 12,
      minute: 45,
    },
    {
      idSuffix: "sf1",
      round: "Semi-Final 1",
      stage: "semi_final",
      home_placeholder: "Winner Quarter-Final 1",
      away_placeholder: "Winner Quarter-Final 2",
      dayOffset: 2,
      hour: 15,
      minute: 30,
    },
    {
      idSuffix: "sf2",
      round: "Semi-Final 2",
      stage: "semi_final",
      home_placeholder: "Winner Quarter-Final 3",
      away_placeholder: "Winner Quarter-Final 4",
      dayOffset: 2,
      hour: 16,
      minute: 45,
    },
    {
      idSuffix: "bronze",
      round: "3rd/4th Bronze Final",
      stage: "playoff",
      home_placeholder: "Loser Semi-Final 1",
      away_placeholder: "Loser Semi-Final 2",
      dayOffset: 3,
      hour: 13,
      minute: 30,
    },
    {
      idSuffix: "final",
      round: "Cup Grand Final",
      stage: "final",
      home_placeholder: "Winner Semi-Final 1",
      away_placeholder: "Winner Semi-Final 2",
      dayOffset: 3,
      hour: 15,
      minute: 0,
    },
  ],
};

/**
 * Service Layer: Distributes tournament entries into balanced pools.
 * @param entries List of tournament entries
 * @param poolNames Names of the target pools (e.g. ["Pool A", "Pool B"])
 * @param method Seeding distribution algorithm ("snake" or "even")
 */
export function partitionEntriesIntoPools(
  entries: TournamentEntry[],
  poolNames: string[] = ["Pool A", "Pool B"],
  method: "snake" | "even" = "snake"
): { entryId: string; groupName: string; seed: number }[] {
  const numPools = Math.max(1, poolNames.length);
  const result: { entryId: string; groupName: string; seed: number }[] = [];

  entries.forEach((entry, idx) => {
    let poolIndex = 0;
    if (method === "snake") {
      const cycle = Math.floor(idx / numPools);
      const posInCycle = idx % numPools;
      poolIndex = cycle % 2 === 0 ? posInCycle : numPools - 1 - posInCycle;
    } else {
      poolIndex = idx % numPools;
    }

    const groupName = poolNames[poolIndex];
    const poolEntriesSoFar = result.filter((r) => r.groupName === groupName).length;
    result.push({
      entryId: entry.id,
      groupName,
      seed: poolEntriesSoFar + 1,
    });
  });

  return result;
}

/**
 * Service Layer: Generates round-robin pool fixtures for each pool.
 */
export function buildPoolRoundRobinFixtures(
  tournament: Tournament,
  entries: TournamentEntry[],
  poolName: string,
  startDayOffset = 0
): Partial<Match>[] {
  const poolEntries = entries.filter(
    (e) => (e.group_name?.trim() || "Pool A") === poolName
  );
  const teamIds = poolEntries.map((e) => e.team_id);
  const n = teamIds.length;
  if (n < 2) return [];

  const list = [...teamIds];
  if (n % 2 !== 0) {
    list.push("BYE");
  }
  const totalRounds = list.length - 1;
  const matchesPerRound = list.length / 2;

  const fixtures: Partial<Match>[] = [];
  let seq = 0;

  for (let round = 0; round < totalRounds; round++) {
    for (let i = 0; i < matchesPerRound; i++) {
      const homeId = list[i];
      const awayId = list[list.length - 1 - i];

      if (homeId === "BYE" || awayId === "BYE") continue;
      if (homeId === awayId) continue;

      seq++;
      const matchDate = new Date(tournament.start_date + "T00:00:00Z");
      matchDate.setUTCDate(matchDate.getUTCDate() + startDayOffset + round);
      matchDate.setUTCHours(9 + (seq % 6), (seq % 2) * 35, 0, 0);

      fixtures.push({
        tournament_id: tournament.id,
        season_id: tournament.season_id,
        home_team_id: homeId,
        away_team_id: awayId,
        round: `${poolName} - Round ${round + 1}`,
        stage: "pool",
        pool_group_id: null,
        scheduled_at: matchDate.toISOString(),
        venue: tournament.venue || "Main Pool",
        status: "scheduled",
        home_score: 0,
        away_score: 0,
        periods: tournament.periods || 4,
        period_length_ms: (tournament.period_length_min || 7) * 60 * 1000,
        shot_clock_ms: (tournament.shot_clock_seconds || 20) * 1000,
        verification: "unverified",
      });
    }
    // Rotate for round robin
    list.splice(1, 0, list.pop()!);
  }

  return fixtures;
}

/**
 * Service Layer: Generates automated bracket fixtures based on selected template format.
 */
export function buildAutomatedBracketFixtures(
  tournament: Tournament,
  format: BracketFormat,
  defaultTeams?: string[]
): Partial<Match>[] {
  const blueprints = BRACKET_BLUEPRINTS[format] || BRACKET_BLUEPRINTS.cup_4_team;
  const fixtures: Partial<Match>[] = [];

  const fallback1 = defaultTeams?.[0] || "placeholder-home";
  const fallback2 = defaultTeams?.[1] || "placeholder-away";

  blueprints.forEach((bp) => {
    const matchDate = new Date(tournament.start_date + "T00:00:00Z");
    matchDate.setUTCDate(matchDate.getUTCDate() + bp.dayOffset);
    matchDate.setUTCHours(bp.hour, bp.minute, 0, 0);

    fixtures.push({
      tournament_id: tournament.id,
      season_id: tournament.season_id,
      home_team_id: fallback1,
      away_team_id: fallback2,
      home_placeholder: bp.home_placeholder,
      away_placeholder: bp.away_placeholder,
      round: bp.round,
      stage: bp.stage,
      pool_group_id: null,
      scheduled_at: matchDate.toISOString(),
      venue: tournament.venue || "Main Pool",
      status: "scheduled",
      home_score: 0,
      away_score: 0,
      periods: tournament.periods || 4,
      period_length_ms: (tournament.period_length_min || 7) * 60 * 1000,
      shot_clock_ms: (tournament.shot_clock_seconds || 20) * 1000,
      verification: "unverified",
    });
  });

  return fixtures;
}

export interface TournamentBracketPreference {
  poolCount: 0 | 2 | 4;
  bracketFormat: BracketFormat;
}

const BRACKET_PREF_KEY = "veldt:tournament_bracket_prefs";

function readBracketPrefsMap(): Record<string, TournamentBracketPreference> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(BRACKET_PREF_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, TournamentBracketPreference>;
  } catch {
    return {};
  }
}

export function getTournamentBracketPreference(
  tournamentId?: string | null,
): TournamentBracketPreference {
  if (!tournamentId) return { poolCount: 2, bracketFormat: "cup_4_team" };
  const map = readBracketPrefsMap();
  return map[tournamentId] ?? { poolCount: 2, bracketFormat: "cup_4_team" };
}

export function saveTournamentBracketPreference(
  tournamentId: string,
  pref: TournamentBracketPreference,
): void {
  if (typeof window === "undefined" || !tournamentId) return;
  try {
    const map = readBracketPrefsMap();
    map[tournamentId] = pref;
    window.localStorage.setItem(BRACKET_PREF_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota restrictions
  }
}

export function recommendedFormatForPools(poolCount: 0 | 2 | 4): BracketFormat {
  if (poolCount === 4) return "four_pools_8_team";
  return "cup_4_team";
}

