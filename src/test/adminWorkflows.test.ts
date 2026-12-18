import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoRepo, resetDemoDb } from "@/lib/data/demo/demoRepo";
import {
  canSeasonBeUpcoming,
  deriveSeasonStatus,
  todayIsoDate,
  validateSeasonInput,
} from "@/lib/domain/seasonRules";
import {
  getTournamentBracketPreference,
  recommendedFormatForPools,
  saveTournamentBracketPreference,
} from "@/lib/services/poolBracketService";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

beforeAll(() => {
  const storage = createMemoryStorage();
  vi.stubGlobal("localStorage", storage);
  if (typeof window === "undefined") {
    vi.stubGlobal("window", { localStorage: storage });
  }
});

describe("Season date & status rules", () => {
  it("derives upcoming only when today is strictly before start_date", () => {
    expect(deriveSeasonStatus("2026-05-01", "2026-09-30", "2026-04-30")).toBe("upcoming");
    expect(deriveSeasonStatus("2026-05-01", "2026-09-30", "2026-05-01")).toBe("active");
    expect(deriveSeasonStatus("2026-05-01", "2026-09-30", "2026-07-15")).toBe("active");
    expect(deriveSeasonStatus("2026-05-01", "2026-09-30", "2026-10-01")).toBe("completed");
  });

  it("validates upcoming override rules and date ordering", () => {
    expect(canSeasonBeUpcoming("2026-05-10", "2026-05-09")).toBe(true);
    expect(canSeasonBeUpcoming("2026-05-10", "2026-05-10")).toBe(false);

    expect(
      validateSeasonInput(
        { name: "2026", start_date: "2026-05-10", end_date: "2026-10-01", status: "upcoming" },
        "2026-05-10",
      ),
    ).toMatch(/upcoming/i);

    expect(
      validateSeasonInput(
        { name: "2026", start_date: "2026-05-10", end_date: "2026-10-01", status: "active" },
        "2026-05-10",
      ),
    ).toBeNull();

    expect(
      validateSeasonInput(
        { name: "2026", start_date: "2026-05-10", end_date: "2026-05-09", status: "active" },
        "2026-05-01",
      ),
    ).toMatch(/end date/i);
  });
});

describe("Tournament bracket preferences", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("maps pool count to default format and persists preferences per tournament", () => {
    expect(recommendedFormatForPools(4)).toBe("four_pools_8_team");
    expect(recommendedFormatForPools(2)).toBe("cup_4_team");
    expect(recommendedFormatForPools(0)).toBe("cup_4_team");

    saveTournamentBracketPreference("tour-abc", {
      poolCount: 4,
      bracketFormat: "four_pools_8_team",
    });

    expect(getTournamentBracketPreference("tour-abc")).toEqual({
      poolCount: 4,
      bracketFormat: "four_pools_8_team",
    });
    expect(getTournamentBracketPreference("unknown-id")).toEqual({
      poolCount: 2,
      bracketFormat: "cup_4_team",
    });
  });
});

describe("Admin Console DemoRepo workflows", () => {
  let repo: DemoRepo;

  beforeEach(() => {
    localStorage.clear();
    resetDemoDb();
    repo = new DemoRepo();
  });

  it("supports creating and editing schools with URL or uploaded data URI badges", async () => {
    const uploadedDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
    const created = await repo.upsertSchool({
      name: "Port Elizabeth High",
      province: "Eastern Cape",
      city: "Gqeberha",
      type: "Co-educational",
      logo_url: uploadedDataUrl,
    });
    expect(created.logo_url).toBe(uploadedDataUrl);

    const updated = await repo.upsertSchool({
      id: created.id,
      name: "Port Elizabeth High",
      logo_url: "https://example.com/pe-badge.png",
    });
    expect(updated.logo_url).toBe("https://example.com/pe-badge.png");
  });

  it("auto-derives season status, allows editing, and blocks invalid upcoming status", async () => {
    const today = todayIsoDate();
    const futureYear = new Date().getFullYear() + 2;
    const futureSeason = await repo.upsertSeason({
      name: String(futureYear),
      start_date: `${futureYear}-02-01`,
      end_date: `${futureYear}-10-31`,
    });
    expect(futureSeason.status).toBe("upcoming");

    const startedSeason = await repo.upsertSeason({
      name: "Current Term",
      start_date: "2020-01-01",
      end_date: `${futureYear}-12-31`,
    });
    expect(startedSeason.status).toBe("active");

    await expect(
      repo.upsertSeason({
        id: startedSeason.id,
        name: "Current Term",
        start_date: "2020-01-01",
        end_date: `${futureYear}-12-31`,
        status: "upcoming",
      }),
    ).rejects.toThrow(/upcoming/i);

    const overridden = await repo.upsertSeason({
      id: startedSeason.id,
      name: "Current Term Revised",
      start_date: "2020-01-01",
      end_date: today,
      status: "completed",
    });
    expect(overridden.name).toBe("Current Term Revised");
    expect(overridden.status).toBe("completed");
  });

  it("creates and edits tournaments with custom competition rules", async () => {
    const seasons = await repo.listSeasons();
    const seasonId = seasons[0].id;

    const created = await repo.upsertTournament({
      name: "Winter Night Series",
      season_id: seasonId,
      category: "first_team_boys",
      start_date: "2026-06-01",
      end_date: "2026-06-03",
      venue: "Kings Park Pool",
      province: "KwaZulu-Natal",
      periods: 4,
      period_length_min: 8,
      shot_clock_seconds: 28,
    });
    expect(created.periods).toBe(4);
    expect(created.period_length_min).toBe(8);
    expect(created.shot_clock_seconds).toBe(28);

    const edited = await repo.upsertTournament({
      id: created.id,
      name: "Winter Night Series Finals",
      season_id: seasonId,
      periods: 2,
      period_length_min: 10,
      shot_clock_seconds: 25,
      status: "active",
    });
    expect(edited.periods).toBe(2);
    expect(edited.period_length_min).toBe(10);
    expect(edited.shot_clock_seconds).toBe(25);
    expect(edited.status).toBe("active");

    await expect(
      repo.upsertTournament({
        name: "Invalid Dates Cup",
        season_id: seasonId,
        start_date: "2026-06-10",
        end_date: "2026-06-05",
      }),
    ).rejects.toThrow(/end date/i);
  });

  it("allows editing matches anytime and restricts deletion to scheduled or postponed matches", async () => {
    const seasons = await repo.listSeasons();
    const tournaments = await repo.listTournaments({ seasonId: seasons[0].id });
    const teams = await repo.listTeams();
    const tournament = tournaments[0];
    const teamA = teams[0].team.id;
    const teamB = teams[1].team.id;

    const match = await repo.createMatch({
      tournament_id: tournament.id,
      season_id: tournament.season_id,
      home_team_id: teamA,
      away_team_id: teamB,
      scheduled_at: "2026-08-12T10:00:00.000Z",
      venue: "Pool 1",
      round: "Pool A - Round 1",
    });

    // Reject identical home/away team on edit
    await expect(
      repo.updateMatch(match.id, { away_team_id: teamA }),
    ).rejects.toThrow(/cannot play itself/i);

    // Edit details & mark as postponed
    const postponed = await repo.updateMatch(match.id, {
      venue: "Indoor Pool 2",
      status: "postponed",
      scheduled_at: "2026-08-13T14:30:00.000Z",
    });
    expect(postponed.venue).toBe("Indoor Pool 2");
    expect(postponed.status).toBe("postponed");

    // Live, paused, and completed matches must NOT be deletable
    for (const protectedStatus of ["live", "paused", "completed"] as const) {
      await repo.updateMatch(match.id, { status: protectedStatus });
      await expect(repo.deleteMatch(match.id)).rejects.toThrow(/only scheduled or postponed/i);
    }

    // Reverting to postponed (or scheduled) allows deletion
    await repo.updateMatch(match.id, { status: "postponed" });
    await repo.deleteMatch(match.id);
    const remaining = await repo.listMatches({ tournamentId: tournament.id });
    expect(remaining.some((m) => m.id === match.id)).toBe(false);
  });
});
