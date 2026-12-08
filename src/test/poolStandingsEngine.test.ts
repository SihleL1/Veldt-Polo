import { describe, expect, it } from "vitest";
import {
  calculateMatchPoints,
  finalizeMatchAndUpdateStandings,
  recalculateTournamentStandings,
} from "../server/poolStandingsEngine";
import type { Match, TournamentEntry } from "../lib/domain/types";

describe("Server-Side Pool Standings & Match Finalization Engine", () => {
  const tournamentId = "tourney-2026-server";

  const entries: (TournamentEntry & { school_name: string; team_name: string })[] = [
    { id: "e1", tournament_id: tournamentId, team_id: "clifton-1", group_name: "Pool A", seed: 1, school_name: "Clifton", team_name: "Clifton 1st" },
    { id: "e2", tournament_id: tournamentId, team_id: "bishops-1", group_name: "Pool A", seed: 2, school_name: "Bishops", team_name: "Bishops 1st" },
    { id: "e3", tournament_id: tournamentId, team_id: "sacs-1", group_name: "Pool A", seed: 3, school_name: "SACS", team_name: "SACS 1st" },
    { id: "e4", tournament_id: tournamentId, team_id: "selborne-1", group_name: "Pool B", seed: 1, school_name: "Selborne", team_name: "Selborne 1st" },
    { id: "e5", tournament_id: tournamentId, team_id: "hilton-1", group_name: "Pool B", seed: 2, school_name: "Hilton", team_name: "Hilton 1st" },
    { id: "e6", tournament_id: tournamentId, team_id: "grey-1", group_name: "Pool B", seed: 3, school_name: "Grey High", team_name: "Grey High 1st" },
  ];

  const dummyClock = { elapsed_ms: 0, running_since: null, period: 4, shot_elapsed_ms: 0, shot_running_since: null };

  const mkMatch = (
    id: string,
    homeId: string,
    awayId: string,
    homeScore: number,
    awayScore: number,
    status: Match["status"] = "scheduled",
    round = "Pool A",
    homePlaceholder?: string,
    awayPlaceholder?: string
  ): Match => ({
    id,
    tournament_id: tournamentId,
    season_id: "season-2026",
    home_team_id: homeId,
    away_team_id: awayId,
    home_score: homeScore,
    away_score: awayScore,
    status,
    round,
    pool_group_id: null,
    home_placeholder: homePlaceholder,
    away_placeholder: awayPlaceholder,
    stage: round.startsWith("Pool") ? "pool" : "playoff",
    scheduled_at: "2026-03-21T10:00:00Z",
    venue: "Main Aquatic Centre",
    clock: dummyClock,
    possession: null,
    started_at: null,
    ended_at: null,
    verification: "verified",
    periods: 4,
    period_length_ms: 7 * 60 * 1000,
    shot_clock_ms: 20 * 1000,
    flagged: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  describe("calculateMatchPoints (3 for win, 1 for draw, 0 for loss)", () => {
    it("awards 3 points to home team for a home victory", () => {
      const res = calculateMatchPoints(12, 8);
      expect(res.homePoints).toBe(3);
      expect(res.awayPoints).toBe(0);
      expect(res.outcome).toBe("home_win");
    });

    it("awards 3 points to away team for an away victory", () => {
      const res = calculateMatchPoints(7, 10);
      expect(res.homePoints).toBe(0);
      expect(res.awayPoints).toBe(3);
      expect(res.outcome).toBe("away_win");
    });

    it("awards 1 point each for a draw", () => {
      const res = calculateMatchPoints(9, 9);
      expect(res.homePoints).toBe(1);
      expect(res.awayPoints).toBe(1);
      expect(res.outcome).toBe("draw");
    });
  });

  describe("finalizeMatchAndUpdateStandings", () => {
    it("updates match to completed and recalculates pool standings automatically", () => {
      const matches: Match[] = [
        mkMatch("m-pool-1", "clifton-1", "bishops-1", 11, 7, "live", "Pool A"),
        mkMatch("m-pool-2", "bishops-1", "sacs-1", 0, 0, "scheduled", "Pool A"),
        mkMatch("m-pool-3", "clifton-1", "sacs-1", 0, 0, "scheduled", "Pool A"),
      ];

      const result = finalizeMatchAndUpdateStandings({
        matchId: "m-pool-1",
        tournamentId,
        homeScore: 11,
        awayScore: 7,
        matches,
        entries,
      });

      expect(result.success).toBe(true);
      expect(result.finalizedMatch.status).toBe("completed");
      expect(result.finalizedMatch.home_score).toBe(11);
      expect(result.finalizedMatch.away_score).toBe(7);
      expect(result.pointsAwarded.homePoints).toBe(3);
      expect(result.pointsAwarded.awayPoints).toBe(0);
      expect(result.pointsAwarded.outcome).toBe("home_win");

      const poolA = result.poolStandings["Pool A"];
      expect(poolA).toBeDefined();

      // Clifton should be 1st with 3 points, GD +4
      const clifton = poolA.find((s) => s.team_id === "clifton-1")!;
      expect(clifton.position).toBe(1);
      expect(clifton.played).toBe(1);
      expect(clifton.won).toBe(1);
      expect(clifton.lost).toBe(0);
      expect(clifton.points).toBe(3);
      expect(clifton.goal_difference).toBe(4);
      expect(clifton.form).toEqual(["W"]);

      // Bishops should have 0 points, GD -4
      const bishops = poolA.find((s) => s.team_id === "bishops-1")!;
      expect(bishops.played).toBe(1);
      expect(bishops.won).toBe(0);
      expect(bishops.lost).toBe(1);
      expect(bishops.points).toBe(0);
      expect(bishops.goal_difference).toBe(-4);
      expect(bishops.form).toEqual(["L"]);
    });

    it("automatically cascades pool standings into playoff bracket fixtures when match is finalized", () => {
      const matches: Match[] = [
        // Completed Pool A matches
        mkMatch("m-a1", "clifton-1", "bishops-1", 10, 6, "completed", "Pool A"),
        mkMatch("m-a2", "bishops-1", "sacs-1", 8, 5, "completed", "Pool A"),
        // Deciding Pool A match (currently live, about to finalize)
        mkMatch("m-a3", "clifton-1", "sacs-1", 12, 4, "live", "Pool A"),

        // Pool B completed match
        mkMatch("m-b1", "selborne-1", "hilton-1", 14, 8, "completed", "Pool B"),

        // Semi-final fixture with placeholders
        mkMatch("sf-1", "placeholder-h", "placeholder-a", 0, 0, "scheduled", "Cup Semi-Final 1", "1st Pool A", "2nd Pool B"),
      ];

      const result = finalizeMatchAndUpdateStandings({
        matchId: "m-a3",
        tournamentId,
        homeScore: 12,
        awayScore: 4,
        matches,
        entries,
      });

      expect(result.bracketAdvancement.assignmentCount).toBeGreaterThan(0);

      // Verify that sf-1 now has Clifton (1st Pool A) in the home team slot
      const updatedSf1 = result.allUpdatedMatches.find((m) => m.id === "sf-1")!;
      expect(updatedSf1.home_team_id).toBe("clifton-1");
    });

    it("automatically populates grand final when semi-final is finalized", () => {
      const matches: Match[] = [
        mkMatch("sf-1", "clifton-1", "hilton-1", 10, 8, "live", "Cup Semi-Final 1"),
        mkMatch("sf-2", "selborne-1", "bishops-1", 12, 7, "completed", "Cup Semi-Final 2"),
        mkMatch("final-1", "placeholder-1", "placeholder-2", 0, 0, "scheduled", "Cup Grand Final", "Winner Cup Semi-Final 1", "Winner Cup Semi-Final 2"),
      ];

      const result = finalizeMatchAndUpdateStandings({
        matchId: "sf-1",
        tournamentId,
        homeScore: 10,
        awayScore: 8,
        matches,
        entries,
      });

      const grandFinal = result.allUpdatedMatches.find((m) => m.id === "final-1")!;
      expect(grandFinal.home_team_id).toBe("clifton-1"); // Winner SF1
      expect(grandFinal.away_team_id).toBe("selborne-1"); // Winner SF2
    });
  });

  describe("recalculateTournamentStandings", () => {
    it("handles multiple pools with win/draw/loss point calculations and tiebreakers", () => {
      const matches: Match[] = [
        mkMatch("m1", "clifton-1", "bishops-1", 8, 8, "completed", "Pool A"), // Draw (1 pt each)
        mkMatch("m2", "selborne-1", "hilton-1", 9, 3, "completed", "Pool B"), // Selborne wins (3 pts)
      ];

      const standings = recalculateTournamentStandings(tournamentId, matches, entries);

      expect(standings["Pool A"]).toBeDefined();
      expect(standings["Pool B"]).toBeDefined();

      const poolA = standings["Pool A"];
      const clifton = poolA.find((s) => s.team_id === "clifton-1")!;
      const bishops = poolA.find((s) => s.team_id === "bishops-1")!;
      expect(clifton.points).toBe(1);
      expect(bishops.points).toBe(1);

      const poolB = standings["Pool B"];
      const selborne = poolB.find((s) => s.team_id === "selborne-1")!;
      expect(selborne.points).toBe(3);
      expect(selborne.won).toBe(1);
      expect(selborne.position).toBe(1);
    });
  });
});
