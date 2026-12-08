import type { Match, TournamentEntry, TeamView } from "./types";

export interface PoolTeamStanding {
  team_id: string;
  team_name: string;
  school_name: string;
  school_logo_url: string | null;
  pool_name: string;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  goal_difference: number;
  points: number;
  form: ("W" | "D" | "L")[];
  qualification_status?: "advances_cup" | "advances_plate" | "eliminated";
  qualification_label?: string;
}

export type TournamentPools = Record<string, PoolTeamStanding[]>;

export interface PoolRuleConfig {
  winPoints?: number;
  drawPoints?: number;
  lossPoints?: number;
}

/**
 * Computes pool standings for a tournament based on completed matches and tournament entries.
 * Scoring system: Win = 3 pts, Draw = 1 pt, Loss = 0 pts (customizable via PoolRuleConfig).
 * Tiebreakers: Points -> Goal Difference -> Goals For -> Head-to-Head -> Name.
 */
export function computePoolStandings(
  tournamentId: string,
  entries: (TournamentEntry & { school_name?: string; team_name?: string; logo_url?: string | null })[],
  matches: Match[],
  teams?: TeamView[],
  rules?: PoolRuleConfig,
): TournamentPools {
  const winPts = rules?.winPoints ?? 3;
  const drawPts = rules?.drawPoints ?? 1;
  const lossPts = rules?.lossPoints ?? 0;

  // Map of team info
  const teamMeta = new Map<string, { school_name: string; team_name: string; logo_url: string | null }>();
  if (teams) {
    for (const t of teams) {
      teamMeta.set(t.team.id, {
        school_name: t.school.name,
        team_name: t.team.name,
        logo_url: t.school.logo_url ?? null,
      });
    }
  }

  // Group entries by pool/group_name (defaulting to "Pool A" if unassigned)
  const poolTeamsMap = new Map<string, Set<string>>();
  const teamPoolMap = new Map<string, string>();

  for (const entry of entries) {
    if (entry.tournament_id !== tournamentId) continue;
    const poolName = (entry.group_name && entry.group_name.trim().length > 0)
      ? entry.group_name.trim()
      : "Pool A";
    if (!poolTeamsMap.has(poolName)) poolTeamsMap.set(poolName, new Set());
    poolTeamsMap.get(poolName)!.add(entry.team_id);
    teamPoolMap.set(entry.team_id, poolName);

    if (entry.school_name && !teamMeta.has(entry.team_id)) {
      teamMeta.set(entry.team_id, {
        school_name: entry.school_name,
        team_name: entry.team_name || entry.school_name,
        logo_url: entry.logo_url ?? null,
      });
    }
  }

  // Filter completed tournament matches
  const completedTournamentMatches = matches.filter(
    (m) => m.tournament_id === tournamentId && m.status === "completed"
  );

  const poolsResult: TournamentPools = {};

  // For each pool, calculate stats for every participating team
  for (const [poolName, teamIdsSet] of poolTeamsMap.entries()) {
    const standingsList: PoolTeamStanding[] = [];

    for (const teamId of teamIdsSet) {
      const meta = teamMeta.get(teamId) || {
        school_name: "School",
        team_name: "Team",
        logo_url: null,
      };

      let played = 0;
      let won = 0;
      let drawn = 0;
      let lost = 0;
      let goals_for = 0;
      let goals_against = 0;
      const form: ("W" | "D" | "L")[] = [];

      // Find all matches for this team within the pool
      const teamMatches = completedTournamentMatches.filter((m) => {
        const isHome = m.home_team_id === teamId;
        const isAway = m.away_team_id === teamId;
        if (!isHome && !isAway) return false;

        // Verify that the opponent is in the same pool or match round designates this pool
        const opponentId = isHome ? m.away_team_id : m.home_team_id;
        const opponentPool = teamPoolMap.get(opponentId);
        const matchRound = m.round?.toLowerCase() || "";

        return (
          opponentPool === poolName ||
          matchRound.includes(poolName.toLowerCase()) ||
          matchRound.startsWith("pool") ||
          matchRound.startsWith("group") ||
          matchRound.startsWith("r")
        );
      });

      // Sort by match date to get sequential form
      teamMatches.sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));

      for (const m of teamMatches) {
        const isHome = m.home_team_id === teamId;
        const gf = isHome ? m.home_score : m.away_score;
        const ga = isHome ? m.away_score : m.home_score;

        played += 1;
        goals_for += gf;
        goals_against += ga;

        if (gf > ga) {
          won += 1;
          form.push("W");
        } else if (gf === ga) {
          drawn += 1;
          form.push("D");
        } else {
          lost += 1;
          form.push("L");
        }
      }

      const points = won * winPts + drawn * drawPts + lost * lossPts;
      const goal_difference = goals_for - goals_against;

      standingsList.push({
        team_id: teamId,
        team_name: meta.team_name,
        school_name: meta.school_name,
        school_logo_url: meta.logo_url,
        pool_name: poolName,
        position: 1, // Will be sorted below
        played,
        won,
        drawn,
        lost,
        goals_for,
        goals_against,
        goal_difference,
        points,
        form: form.slice(-5), // Last 5 matches
      });
    }

    // Sort standings: Points desc -> GD desc -> GF desc -> Head-to-Head -> Name
    standingsList.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.goal_difference !== a.goal_difference) return b.goal_difference - a.goal_difference;
      if (b.goals_for !== a.goals_for) return b.goals_for - a.goals_for;

      // Head-to-head match between tied teams if they played
      const h2h = completedTournamentMatches.find(
        (m) =>
          (m.home_team_id === a.team_id && m.away_team_id === b.team_id) ||
          (m.home_team_id === b.team_id && m.away_team_id === a.team_id)
      );
      if (h2h) {
        const aScore = h2h.home_team_id === a.team_id ? h2h.home_score : h2h.away_score;
        const bScore = h2h.home_team_id === b.team_id ? h2h.home_score : h2h.away_score;
        if (aScore !== bScore) return bScore - aScore;
      }

      return a.school_name.localeCompare(b.school_name);
    });

    // Assign rank positions and qualification tags
    standingsList.forEach((s, idx) => {
      s.position = idx + 1;
      if (idx === 0) {
        s.qualification_status = "advances_cup";
        s.qualification_label = "Advances to Cup Semi-Final (1st)";
      } else if (idx === 1) {
        s.qualification_status = "advances_cup";
        s.qualification_label = "Advances to Cup Semi-Final (2nd)";
      } else if (idx === 2) {
        s.qualification_status = "advances_plate";
        s.qualification_label = "Advances to Plate Playoff (3rd)";
      } else {
        s.qualification_status = "advances_plate";
        s.qualification_label = `Classification Playoff (${idx + 1}th)`;
      }
    });

    poolsResult[poolName] = standingsList;
  }

  return poolsResult;
}

/**
 * Normalizes round names to standard tokens (e.g. "quarter-final 1", "qf1", "qf 1" -> "qf1")
 */
export function normalizeRoundKey(raw: string): string {
  const s = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (s.includes("quarterfinal1") || s.includes("qf1")) return "qf1";
  if (s.includes("quarterfinal2") || s.includes("qf2")) return "qf2";
  if (s.includes("quarterfinal3") || s.includes("qf3")) return "qf3";
  if (s.includes("quarterfinal4") || s.includes("qf4")) return "qf4";
  if (s.includes("semifinal1") || s.includes("sf1")) return "sf1";
  if (s.includes("semifinal2") || s.includes("sf2")) return "sf2";
  if (s.includes("5th8th1") || s.includes("5th8thsemi1") || s.includes("plate1")) return "plate1";
  if (s.includes("5th8th2") || s.includes("5th8thsemi2") || s.includes("plate2")) return "plate2";
  if (s.includes("grandfinal") || s.includes("cupfinal") || s === "final") return "final";
  if (s.includes("bronze") || s.includes("3rd4th") || s.includes("3rdplace")) return "bronze";
  return s;
}

/**
 * Resolves placeholder teams (e.g. "1st Pool A", "2nd Pool B", "Winner SF1", "Loser QF1")
 * and returns matches with their assigned team IDs and audit notifications.
 */
export function resolvePlayoffSeeding(
  matches: Match[],
  standings: TournamentPools,
): {
  updatedMatches: Match[];
  assignmentCount: number;
  messages: string[];
} {
  const updatedMatches: Match[] = [];
  const messages: string[] = [];
  let assignmentCount = 0;

  // Helper map of completed matches by ID and by round
  const completedMatches = new Map<string, Match>();
  const matchByRound = new Map<string, Match>();

  for (const m of matches) {
    if (m.round) {
      matchByRound.set(m.round.toLowerCase().trim(), m);
      matchByRound.set(normalizeRoundKey(m.round), m);
    }
    if (m.status === "completed") {
      completedMatches.set(m.id, m);
    }
  }

  // Helper to extract team based on placeholder pattern
  const resolvePlaceholder = (placeholder: string | null | undefined): string | null => {
    if (!placeholder || !placeholder.trim()) return null;
    const clean = placeholder.toLowerCase().trim();

    // 1. Matches pool position: e.g. "1st pool a", "2nd pool b", "3rd group a"
    const poolPosMatch = clean.match(/^(\d+)(?:st|nd|rd|th)?\s+(?:in\s+)?(?:pool|group)\s+([a-z0-9]+)$/i);
    if (poolPosMatch) {
      const position = parseInt(poolPosMatch[1], 10);
      const poolLetter = poolPosMatch[2].toUpperCase();
      const poolKey = Object.keys(standings).find(
        (k) => k.toUpperCase().includes(`POOL ${poolLetter}`) || k.toUpperCase() === `POOL ${poolLetter}` || k.toUpperCase() === poolLetter
      );

      if (poolKey && standings[poolKey]) {
        const teamStanding = standings[poolKey].find((s) => s.position === position);
        if (teamStanding) return teamStanding.team_id;
      }
    }

    // 2. Matches match winner/loser: e.g. "winner sf1", "winner semi-final 1", "loser qf 2"
    const resultMatch = clean.match(/^(winner|loser)\s+(?:of\s+)?(.+)$/i);
    if (resultMatch) {
      const outcome = resultMatch[1].toLowerCase();
      const targetRound = resultMatch[2].trim().toLowerCase();
      const targetNorm = normalizeRoundKey(targetRound);

      // Find the match matching targetRound or normalized round
      const targetMatch = matches.find((m) => {
        if (!m.round) return false;
        const r = m.round.toLowerCase().trim();
        const mNorm = normalizeRoundKey(m.round);
        return (
          mNorm === targetNorm ||
          r === targetRound ||
          r.includes(targetRound) ||
          targetRound.includes(r)
        );
      });

      if (targetMatch && targetMatch.status === "completed") {
        if (targetMatch.home_score > targetMatch.away_score) {
          return outcome === "winner" ? targetMatch.home_team_id : targetMatch.away_team_id;
        } else if (targetMatch.away_score > targetMatch.home_score) {
          return outcome === "winner" ? targetMatch.away_team_id : targetMatch.home_team_id;
        } else {
          // In tie, home team advances or first team
          return outcome === "winner" ? targetMatch.home_team_id : targetMatch.away_team_id;
        }
      }
    }

    return null;
  };
  for (const m of matches) {
    let changed = false;
    let newHomeId = m.home_team_id;
    let newAwayId = m.away_team_id;

    // Check home placeholder
    if (m.home_placeholder) {
      const resolved = resolvePlaceholder(m.home_placeholder);
      if (resolved && resolved !== m.home_team_id) {
        newHomeId = resolved;
        changed = true;
        messages.push(`Assigned ${m.home_placeholder} to ${m.round || "Match"} (Home)`);
      }
    }

    // Check away placeholder
    if (m.away_placeholder) {
      const resolved = resolvePlaceholder(m.away_placeholder);
      if (resolved && resolved !== m.away_team_id) {
        newAwayId = resolved;
        changed = true;
        messages.push(`Assigned ${m.away_placeholder} to ${m.round || "Match"} (Away)`);
      }
    }

    // Also check if round name contains placeholder hints like "1st Pool A vs 2nd Pool B"
    if (!m.home_placeholder && !m.away_placeholder && m.round && m.round.includes(" vs ")) {
      const parts = m.round.split(/\s+vs\s+/i);
      if (parts.length === 2) {
        const homeResolved = resolvePlaceholder(parts[0]);
        const awayResolved = resolvePlaceholder(parts[1]);

        if (homeResolved && homeResolved !== m.home_team_id) {
          newHomeId = homeResolved;
          changed = true;
          messages.push(`Resolved "${parts[0]}" into Home slot for ${m.round}`);
        }
        if (awayResolved && awayResolved !== m.away_team_id) {
          newAwayId = awayResolved;
          changed = true;
          messages.push(`Resolved "${parts[1]}" into Away slot for ${m.round}`);
        }
      }
    }

    if (changed) {
      assignmentCount++;
      updatedMatches.push({
        ...m,
        home_team_id: newHomeId,
        away_team_id: newAwayId,
        updated_at: new Date().toISOString(),
      });
    } else {
      updatedMatches.push(m);
    }
  }

  return { updatedMatches, assignmentCount, messages };
}
