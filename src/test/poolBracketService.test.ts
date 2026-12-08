import { describe, expect, it } from "vitest";
import {
  partitionEntriesIntoPools,
  buildPoolRoundRobinFixtures,
  buildAutomatedBracketFixtures,
  BRACKET_FORMATS,
} from "../lib/services/poolBracketService";
import { computePoolStandings, resolvePlayoffSeeding } from "../lib/domain/tournamentStages";
import type { Tournament, TournamentEntry, Match } from "../lib/domain/types";

describe("Pool & Bracket Service Layer", () => {
  const dummyTournament: Tournament = {
    id: "t-test",
    name: "Invitational 2026",
    slug: "invitational-2026",
    season_id: "season-2026",
    category: "first_team_boys",
    start_date: "2026-04-10",
    end_date: "2026-04-13",
    venue: "Aquatic Pavilion",
    province: "Western Cape",
    status: "active",
    published: true,
    periods: 4,
    period_length_min: 7,
    shot_clock_seconds: 20,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const sampleEntries: TournamentEntry[] = Array.from({ length: 8 }, (_, i) => ({
    id: `entry-${i + 1}`,
    tournament_id: dummyTournament.id,
    team_id: `team-${i + 1}`,
    group_name: null,
    seed: null,
  }));

  it("partitions 8 entries evenly across 2 pools using snake seeding", () => {
    const partitioned = partitionEntriesIntoPools(sampleEntries, ["Pool A", "Pool B"], "snake");
    expect(partitioned).toHaveLength(8);

    const poolA = partitioned.filter((p) => p.groupName === "Pool A");
    const poolB = partitioned.filter((p) => p.groupName === "Pool B");

    expect(poolA).toHaveLength(4);
    expect(poolB).toHaveLength(4);

    // Snake seeding: index 0 -> A (seed 1), index 1 -> B (seed 1), index 2 -> B (seed 2), index 3 -> A (seed 2)
    expect(partitioned[0].groupName).toBe("Pool A");
    expect(partitioned[1].groupName).toBe("Pool B");
    expect(partitioned[2].groupName).toBe("Pool B");
    expect(partitioned[3].groupName).toBe("Pool A");
  });

  it("partitions 8 entries across 4 pools", () => {
    const partitioned = partitionEntriesIntoPools(sampleEntries, ["Pool A", "Pool B", "Pool C", "Pool D"], "even");
    expect(partitioned).toHaveLength(8);
    expect(partitioned.filter((p) => p.groupName === "Pool A")).toHaveLength(2);
    expect(partitioned.filter((p) => p.groupName === "Pool B")).toHaveLength(2);
    expect(partitioned.filter((p) => p.groupName === "Pool C")).toHaveLength(2);
    expect(partitioned.filter((p) => p.groupName === "Pool D")).toHaveLength(2);
  });

  it("generates round-robin pool fixtures without self-matches or duplicates", () => {
    const poolAEntries = sampleEntries.slice(0, 4).map((e) => ({ ...e, group_name: "Pool A" }));
    const fixtures = buildPoolRoundRobinFixtures(dummyTournament, poolAEntries, "Pool A");

    // For 4 teams, total round-robin matches = 4 * 3 / 2 = 6 matches
    expect(fixtures).toHaveLength(6);

    for (const f of fixtures) {
      expect(f.stage).toBe("pool");
      expect(f.round).toContain("Pool A");
      expect(f.home_team_id).not.toBe(f.away_team_id);
    }
  });

  it("generates 4-team cup bracket with plate playoffs and valid placeholders", () => {
    const bracket = buildAutomatedBracketFixtures(dummyTournament, "cup_4_team");
    expect(bracket).toHaveLength(8);

    const sf1 = bracket.find((m) => m.round === "Cup Semi-Final 1")!;
    expect(sf1).toBeDefined();
    expect(sf1.home_placeholder).toBe("1st Pool A");
    expect(sf1.away_placeholder).toBe("2nd Pool B");

    const finalMatch = bracket.find((m) => m.round === "Cup Grand Final")!;
    expect(finalMatch).toBeDefined();
    expect(finalMatch.home_placeholder).toBe("Winner Cup Semi-Final 1");
    expect(finalMatch.away_placeholder).toBe("Winner Cup Semi-Final 2");
  });

  it("generates 8-team quarter-final bracket with correct crossover placeholders", () => {
    const bracket = buildAutomatedBracketFixtures(dummyTournament, "quarter_finals_8_team");
    expect(bracket).toHaveLength(8);

    const qf1 = bracket.find((m) => m.round === "Quarter-Final 1")!;
    expect(qf1.home_placeholder).toBe("1st Pool A");
    expect(qf1.away_placeholder).toBe("4th Pool B");

    const qf4 = bracket.find((m) => m.round === "Quarter-Final 4")!;
    expect(qf4.home_placeholder).toBe("2nd Pool A");
    expect(qf4.away_placeholder).toBe("3rd Pool B");

    const sf1 = bracket.find((m) => m.round === "Semi-Final 1")!;
    expect(sf1.home_placeholder).toBe("Winner Quarter-Final 1");
    expect(sf1.away_placeholder).toBe("Winner Quarter-Final 2");
  });

  it("automatically populates generated quarter-final bracket from pool standings", () => {
    const entries: (TournamentEntry & { school_name: string; team_name: string })[] = [
      { id: "e1", tournament_id: dummyTournament.id, team_id: "team-1", group_name: "Pool A", seed: 1, school_name: "School 1", team_name: "1st" },
      { id: "e2", tournament_id: dummyTournament.id, team_id: "team-2", group_name: "Pool A", seed: 2, school_name: "School 2", team_name: "1st" },
      { id: "e3", tournament_id: dummyTournament.id, team_id: "team-3", group_name: "Pool B", seed: 1, school_name: "School 3", team_name: "1st" },
      { id: "e4", tournament_id: dummyTournament.id, team_id: "team-4", group_name: "Pool B", seed: 2, school_name: "School 4", team_name: "1st" },
    ];

    const dummyClock = { elapsed_ms: 0, running_since: null, period: 4, shot_elapsed_ms: 0, shot_running_since: null };

    // Completed pool matches so Team 1 is 1st Pool A, Team 2 is 2nd Pool A, Team 3 is 1st Pool B, Team 4 is 2nd Pool B
    const poolMatches: Match[] = [
      {
        id: "m-pool-1",
        tournament_id: dummyTournament.id,
        season_id: dummyTournament.season_id,
        home_team_id: "team-1",
        away_team_id: "team-2",
        round: "Pool A",
        stage: "pool",
        pool_group_id: null,
        scheduled_at: "2026-04-10T10:00:00Z",
        venue: "Pool",
        status: "completed",
        home_score: 10,
        away_score: 5,
        clock: dummyClock,
        possession: null,
        started_at: null,
        ended_at: null,
        verification: "verified",
        periods: 4,
        period_length_ms: 420000,
        shot_clock_ms: 20000,
        flagged: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: "m-pool-2",
        tournament_id: dummyTournament.id,
        season_id: dummyTournament.season_id,
        home_team_id: "team-3",
        away_team_id: "team-4",
        round: "Pool B",
        stage: "pool",
        pool_group_id: null,
        scheduled_at: "2026-04-10T11:00:00Z",
        venue: "Pool",
        status: "completed",
        home_score: 12,
        away_score: 6,
        clock: dummyClock,
        possession: null,
        started_at: null,
        ended_at: null,
        verification: "verified",
        periods: 4,
        period_length_ms: 420000,
        shot_clock_ms: 20000,
        flagged: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    const bracketFixtures = buildAutomatedBracketFixtures(dummyTournament, "cup_4_team");
    const fullMatches: Match[] = [
      ...poolMatches,
      ...bracketFixtures.map((f, i) => ({
        id: `m-bracket-${i}`,
        tournament_id: dummyTournament.id,
        season_id: dummyTournament.season_id,
        home_team_id: "placeholder-home",
        away_team_id: "placeholder-away",
        home_placeholder: f.home_placeholder || null,
        away_placeholder: f.away_placeholder || null,
        round: f.round || "Match",
        stage: f.stage || "playoff",
        pool_group_id: null,
        scheduled_at: f.scheduled_at || dummyTournament.start_date,
        venue: dummyTournament.venue,
        status: "scheduled" as const,
        home_score: 0,
        away_score: 0,
        clock: dummyClock,
        possession: null,
        started_at: null,
        ended_at: null,
        verification: "unverified" as const,
        periods: 4,
        period_length_ms: 420000,
        shot_clock_ms: 20000,
        flagged: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })),
    ];

    const standings = computePoolStandings(dummyTournament.id, entries, fullMatches);
    const { updatedMatches, assignmentCount } = resolvePlayoffSeeding(fullMatches, standings);

    expect(assignmentCount).toBeGreaterThan(0);

    const sf1 = updatedMatches.find((m) => m.round === "Cup Semi-Final 1")!;
    expect(sf1.home_team_id).toBe("team-1"); // 1st Pool A
    expect(sf1.away_team_id).toBe("team-4"); // 2nd Pool B

    const sf2 = updatedMatches.find((m) => m.round === "Cup Semi-Final 2")!;
    expect(sf2.home_team_id).toBe("team-3"); // 1st Pool B
    expect(sf2.away_team_id).toBe("team-2"); // 2nd Pool A
  });
});
