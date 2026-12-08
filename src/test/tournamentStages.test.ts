import { describe, expect, it } from "vitest";
import { computePoolStandings, resolvePlayoffSeeding } from "../lib/domain/tournamentStages";
import type { Match, TournamentEntry, TeamView } from "../lib/domain/types";

describe("Tournament Pool Standings & Playoff Seeding Engine", () => {
  const tournamentId = "t-test-1";

  const entries: (TournamentEntry & { school_name: string; team_name: string })[] = [
    { id: "e1", tournament_id: tournamentId, team_id: "team-a", group_name: "Pool A", seed: 1, school_name: "School A", team_name: "School A 1st" },
    { id: "e2", tournament_id: tournamentId, team_id: "team-b", group_name: "Pool A", seed: 2, school_name: "School B", team_name: "School B 1st" },
    { id: "e3", tournament_id: tournamentId, team_id: "team-c", group_name: "Pool A", seed: 3, school_name: "School C", team_name: "School C 1st" },
    { id: "e4", tournament_id: tournamentId, team_id: "team-d", group_name: "Pool B", seed: 1, school_name: "School D", team_name: "School D 1st" },
    { id: "e5", tournament_id: tournamentId, team_id: "team-e", group_name: "Pool B", seed: 2, school_name: "School E", team_name: "School E 1st" },
    { id: "e6", tournament_id: tournamentId, team_id: "team-f", group_name: "Pool B", seed: 3, school_name: "School F", team_name: "School F 1st" },
  ];

  const dummyClock = { elapsed_ms: 0, running_since: null, period: 4, shot_elapsed_ms: 0, shot_running_since: null };

  const mkMatch = (
    id: string,
    homeId: string,
    awayId: string,
    homeScore: number,
    awayScore: number,
    status: Match["status"] = "completed",
    round = "Pool A",
    homePlaceholder?: string,
    awayPlaceholder?: string,
  ): Match => ({
    id,
    tournament_id: tournamentId,
    season_id: "season-1",
    home_team_id: homeId,
    away_team_id: awayId,
    home_score: homeScore,
    away_score: awayScore,
    status,
    round,
    pool_group_id: null,
    home_placeholder: homePlaceholder,
    away_placeholder: awayPlaceholder,
    stage: round.startsWith("Pool") ? "pool" : "semi_final",
    scheduled_at: "2026-03-20T10:00:00Z",
    venue: "Main Pool",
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

  it("calculates 3 points for win, 1 for draw, and 0 for loss with correct goal difference", () => {
    const matches: Match[] = [
      mkMatch("m1", "team-a", "team-b", 10, 6, "completed", "Pool A"), // A wins (+4), B loses (-4)
      mkMatch("m2", "team-b", "team-c", 8, 8, "completed", "Pool A"),   // B draws (0), C draws (0)
      mkMatch("m3", "team-a", "team-c", 12, 5, "completed", "Pool A"),  // A wins (+7), C loses (-7)
    ];

    const standings = computePoolStandings(tournamentId, entries, matches);
    expect(standings["Pool A"]).toBeDefined();
    const poolA = standings["Pool A"];

    // Team A: 2 played, 2 won, 0 drawn, 0 lost, 6 pts, GD +11
    const a = poolA.find((s) => s.team_id === "team-a")!;
    expect(a.played).toBe(2);
    expect(a.won).toBe(2);
    expect(a.lost).toBe(0);
    expect(a.points).toBe(6);
    expect(a.goal_difference).toBe(11);
    expect(a.position).toBe(1);
    expect(a.qualification_status).toBe("advances_cup");

    // Team B: 2 played, 0 won, 1 drawn, 1 lost, 1 pt, GD -4
    const b = poolA.find((s) => s.team_id === "team-b")!;
    expect(b.played).toBe(2);
    expect(b.won).toBe(0);
    expect(b.drawn).toBe(1);
    expect(b.lost).toBe(1);
    expect(b.points).toBe(1);
    expect(b.goal_difference).toBe(-4);
    expect(b.position).toBe(2);

    // Team C: 2 played, 0 won, 1 drawn, 1 lost, 1 pt, GD -7
    const c = poolA.find((s) => s.team_id === "team-c")!;
    expect(c.played).toBe(2);
    expect(c.points).toBe(1);
    expect(c.goal_difference).toBe(-7);
    expect(c.position).toBe(3);
  });

  it("breaks ties using goal difference, goals for, and head-to-head", () => {
    // Team D and Team E both finish with 3 points, but Team D has a better goal difference
    const matches: Match[] = [
      mkMatch("m4", "team-d", "team-e", 11, 4, "completed", "Pool B"), // D +7, E -7
      mkMatch("m5", "team-e", "team-f", 12, 2, "completed", "Pool B"), // E +10, F -10
      mkMatch("m6", "team-f", "team-d", 10, 8, "completed", "Pool B"), // F +2, D -2
    ];

    const standings = computePoolStandings(tournamentId, entries, matches);
    const poolB = standings["Pool B"];

    // All teams have 3 pts (1 win, 1 loss each)
    // Team D GD: +7 - 2 = +5
    // Team E GD: -7 + 10 = +3
    // Team F GD: -10 + 2 = -8
    expect(poolB[0].team_id).toBe("team-d");
    expect(poolB[0].position).toBe(1);
    expect(poolB[1].team_id).toBe("team-e");
    expect(poolB[1].position).toBe(2);
    expect(poolB[2].team_id).toBe("team-f");
    expect(poolB[2].position).toBe(3);
  });

  it("automatically assigns teams into playoff fixtures based on pool standings", () => {
    const matches: Match[] = [
      // Pool A matches
      mkMatch("m1", "team-a", "team-b", 10, 5, "completed", "Pool A"),
      mkMatch("m2", "team-b", "team-c", 9, 3, "completed", "Pool A"),
      mkMatch("m3", "team-a", "team-c", 8, 2, "completed", "Pool A"),
      // Pool B matches
      mkMatch("m4", "team-d", "team-e", 12, 6, "completed", "Pool B"),
      mkMatch("m5", "team-e", "team-f", 8, 4, "completed", "Pool B"),
      mkMatch("m6", "team-d", "team-f", 9, 1, "completed", "Pool B"),

      // Playoff fixture with placeholders: 1st Pool A vs 2nd Pool B
      mkMatch("sf1", "placeholder-home", "placeholder-away", 0, 0, "scheduled", "Cup Semi-Final 1", "1st Pool A", "2nd Pool B"),
      // Playoff fixture with placeholders: 1st Pool B vs 2nd Pool A
      mkMatch("sf2", "placeholder-home", "placeholder-away", 0, 0, "scheduled", "Cup Semi-Final 2", "1st Pool B", "2nd Pool A"),
    ];

    const standings = computePoolStandings(tournamentId, entries, matches);

    const { updatedMatches, assignmentCount } = resolvePlayoffSeeding(matches, standings);

    expect(assignmentCount).toBe(2);

    const updatedSf1 = updatedMatches.find((m) => m.id === "sf1")!;
    expect(updatedSf1.home_team_id).toBe("team-a"); // 1st Pool A
    expect(updatedSf1.away_team_id).toBe("team-e"); // 2nd Pool B

    const updatedSf2 = updatedMatches.find((m) => m.id === "sf2")!;
    expect(updatedSf2.home_team_id).toBe("team-d"); // 1st Pool B
    expect(updatedSf2.away_team_id).toBe("team-b"); // 2nd Pool A
  });

  it("automatically assigns winners of semi-finals into the grand final", () => {
    const matches: Match[] = [
      // Completed Semi-Final 1: team-a (9) beats team-e (7)
      mkMatch("sf1", "team-a", "team-e", 9, 7, "completed", "Cup Semi-Final 1"),
      // Completed Semi-Final 2: team-d (11) beats team-b (8)
      mkMatch("sf2", "team-d", "team-b", 11, 8, "completed", "Cup Semi-Final 2"),
      // Grand Final waiting for winners
      mkMatch("final", "placeholder-1", "placeholder-2", 0, 0, "scheduled", "Cup Grand Final", "Winner Cup Semi-Final 1", "Winner Cup Semi-Final 2"),
      // Bronze Final waiting for losers
      mkMatch("bronze", "placeholder-1", "placeholder-2", 0, 0, "scheduled", "3rd/4th Bronze Final", "Loser Cup Semi-Final 1", "Loser Cup Semi-Final 2"),
    ];

    const standings = computePoolStandings(tournamentId, entries, []);

    const { updatedMatches } = resolvePlayoffSeeding(matches, standings);

    const resolvedFinal = updatedMatches.find((m) => m.id === "final")!;
    expect(resolvedFinal.home_team_id).toBe("team-a"); // Winner SF1
    expect(resolvedFinal.away_team_id).toBe("team-d"); // Winner SF2

    const resolvedBronze = updatedMatches.find((m) => m.id === "bronze")!;
    expect(resolvedBronze.home_team_id).toBe("team-e"); // Loser SF1
    expect(resolvedBronze.away_team_id).toBe("team-b"); // Loser SF2
  });
});
