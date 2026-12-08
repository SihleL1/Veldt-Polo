import type { Match, TournamentEntry, TeamView } from "../lib/domain/types";
import {
  computePoolStandings,
  resolvePlayoffSeeding,
  type PoolTeamStanding,
  type TournamentPools,
  type PoolRuleConfig,
} from "../lib/domain/tournamentStages";

export interface MatchPointsResult {
  homeScore: number;
  awayScore: number;
  homePoints: number;
  awayPoints: number;
  outcome: "home_win" | "away_win" | "draw";
}

/**
 * Authoritative points calculation rule:
 * - Win = 3 points
 * - Draw = 1 point
 * - Loss = 0 points
 */
export function calculateMatchPoints(
  homeScore: number,
  awayScore: number,
  rules?: PoolRuleConfig
): MatchPointsResult {
  const winPts = rules?.winPoints ?? 3;
  const drawPts = rules?.drawPoints ?? 1;
  const lossPts = rules?.lossPoints ?? 0;

  if (homeScore > awayScore) {
    return {
      homeScore,
      awayScore,
      homePoints: winPts,
      awayPoints: lossPts,
      outcome: "home_win",
    };
  } else if (awayScore > homeScore) {
    return {
      homeScore,
      awayScore,
      homePoints: lossPts,
      awayPoints: winPts,
      outcome: "away_win",
    };
  } else {
    return {
      homeScore,
      awayScore,
      homePoints: drawPts,
      awayPoints: drawPts,
      outcome: "draw",
    };
  }
}

export interface FinalizeMatchInput {
  matchId: string;
  tournamentId?: string;
  homeScore?: number;
  awayScore?: number;
  actor?: { id: string; name: string };
  matches: Match[];
  entries: (TournamentEntry & { school_name?: string; team_name?: string; logo_url?: string | null })[];
  teams?: TeamView[];
  rules?: PoolRuleConfig;
}

export interface FinalizeMatchOutput {
  success: boolean;
  finalizedMatch: Match;
  pointsAwarded: {
    homeTeamId: string;
    homeScore: number;
    homePoints: number;
    awayTeamId: string;
    awayScore: number;
    awayPoints: number;
    outcome: "home_win" | "away_win" | "draw";
  };
  poolStandings: TournamentPools;
  bracketAdvancement: {
    updatedMatches: Match[];
    assignmentCount: number;
    messages: string[];
  };
  allUpdatedMatches: Match[];
}

/**
 * Server-side utility function that calculates points (3 for win, 1 for draw, 0 for loss)
 * and updates pool standings automatically whenever a match result is finalized.
 * Also triggers automated playoff bracket seeding (quarter-finals, semi-finals, finals).
 */
export function finalizeMatchAndUpdateStandings(input: FinalizeMatchInput): FinalizeMatchOutput {
  const { matchId, homeScore, awayScore, actor, matches, entries, teams, rules } = input;

  const targetIdx = matches.findIndex((m) => m.id === matchId);
  if (targetIdx === -1) {
    throw new Error(`Match with ID "${matchId}" not found`);
  }

  const existingMatch = matches[targetIdx];
  const finalHomeScore = typeof homeScore === "number" ? Math.max(0, homeScore) : existingMatch.home_score;
  const finalAwayScore = typeof awayScore === "number" ? Math.max(0, awayScore) : existingMatch.away_score;
  const tournamentId = input.tournamentId || existingMatch.tournament_id;

  // 1. Calculate points under 3-1-0 scoring rule
  const pointsCalc = calculateMatchPoints(finalHomeScore, finalAwayScore, rules);

  const nowIso = new Date().toISOString();

  // 2. Build the finalized match record
  const finalizedMatch: Match = {
    ...existingMatch,
    home_score: finalHomeScore,
    away_score: finalAwayScore,
    status: "completed",
    ended_at: existingMatch.ended_at || nowIso,
    updated_at: nowIso,
    clock: {
      ...existingMatch.clock,
      running_since: null,
      shot_running_since: null,
    },
  };

  // Create working clone of matches with the finalized match
  const workingMatches = matches.map((m) => (m.id === matchId ? finalizedMatch : m));

  // 3. Automatically calculate updated pool standings using 3-1-0 points
  const poolStandings = computePoolStandings(tournamentId, entries, workingMatches, teams, rules);

  // 4. Automatically advance teams into playoff brackets based on standings and match outcomes
  const bracketAdvancement = resolvePlayoffSeeding(workingMatches, poolStandings);

  // Merge the bracket fixture assignments into allUpdatedMatches
  const allUpdatedMatches = bracketAdvancement.updatedMatches.map((m) =>
    m.id === matchId ? finalizedMatch : m
  );

  return {
    success: true,
    finalizedMatch,
    pointsAwarded: {
      homeTeamId: finalizedMatch.home_team_id,
      homeScore: finalHomeScore,
      homePoints: pointsCalc.homePoints,
      awayTeamId: finalizedMatch.away_team_id,
      awayScore: finalAwayScore,
      awayPoints: pointsCalc.awayPoints,
      outcome: pointsCalc.outcome,
    },
    poolStandings,
    bracketAdvancement: {
      updatedMatches: bracketAdvancement.updatedMatches.filter((m) => m.id !== matchId),
      assignmentCount: bracketAdvancement.assignmentCount,
      messages: bracketAdvancement.messages,
    },
    allUpdatedMatches,
  };
}

/**
 * Standalone helper to recalculate pool standings for any tournament.
 */
export function recalculateTournamentStandings(
  tournamentId: string,
  matches: Match[],
  entries: (TournamentEntry & { school_name?: string; team_name?: string; logo_url?: string | null })[],
  teams?: TeamView[],
  rules?: PoolRuleConfig
): TournamentPools {
  return computePoolStandings(tournamentId, entries, matches, teams, rules);
}

export type { PoolTeamStanding, TournamentPools, PoolRuleConfig };
