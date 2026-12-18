import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockFrom, mockRpc } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock("@/lib/data/supabase/client", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseClient: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
}));

import { SupabaseRepo } from "@/lib/data/supabase/supaRepo";

describe("Vercel SPA routing and Supabase tournament slug resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("configures vercel.json rewrite to serve /index.html for nested /competitions/:slug routes", () => {
    const raw = fs.readFileSync(path.resolve(process.cwd(), "vercel.json"), "utf8");
    const cfg = JSON.parse(raw) as { rewrites?: Array<{ source: string; destination: string }> };
    expect(Array.isArray(cfg.rewrites)).toBe(true);
    const spaRewrite = cfg.rewrites?.find((r) => r.destination === "/index.html");
    expect(spaRewrite).toBeDefined();

    // Ensure the source regex pattern matches /competitions/mackenzie-cup and /tournaments/mackenzie-cup,
    // while leaving /api/* untouched.
    const vercelSourceRegex = /^\/((?!api\/).*)$/;
    expect(vercelSourceRegex.test("/competitions/mackenzie-cup")).toBe(true);
    expect(vercelSourceRegex.test("/tournaments/mackenzie-cup")).toBe(true);
    expect(vercelSourceRegex.test("/api/paystack/verify")).toBe(false);
    expect(spaRewrite?.source).toBe("/((?!api/).*)");
  });

  it("queries tournaments_with_counts by slug without casting slug strings to uuid", async () => {
    const eqMock = vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Mackenzie Cup",
          slug: "mackenzie-cup",
          season_name: "2026 Season",
        },
        error: null,
      }),
    });
    const orMock = vi.fn();
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: eqMock,
        or: orMock,
      }),
    });

    const repo = new SupabaseRepo();
    const result = await repo.getTournament("mackenzie-cup");

    expect(mockFrom).toHaveBeenCalledWith("tournaments_with_counts");
    expect(eqMock).toHaveBeenCalledWith("slug", "mackenzie-cup");
    expect(orMock).not.toHaveBeenCalled();
    expect(result?.slug).toBe("mackenzie-cup");
  });

  it("supports UUID lookup in getTournament while preserving slug lookup", async () => {
    const uuid = "11111111-1111-4111-8111-111111111111";
    const orMock = vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: uuid, name: "Mackenzie Cup", slug: "mackenzie-cup", season_name: "2026 Season" },
        error: null,
      }),
    });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        or: orMock,
      }),
    });

    const repo = new SupabaseRepo();
    const result = await repo.getTournament(uuid);

    expect(orMock).toHaveBeenCalledWith(`id.eq.${uuid},slug.eq.${uuid}`);
    expect(result?.id).toBe(uuid);
  });

  it("avoids casting non-UUID school slugs to uuid in getSchool fallback", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "rpc unavailable" } });
    const eqMock = vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: "22222222-2222-4222-8222-222222222222", name: "Bishops", slug: "bishops" },
        error: null,
      }),
    });
    const orMock = vi.fn();
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: eqMock,
        or: orMock,
      }),
    });

    const repo = new SupabaseRepo();
    const school = await repo.getSchool("bishops");

    expect(eqMock).toHaveBeenCalledWith("slug", "bishops");
    expect(orMock).not.toHaveBeenCalled();
    expect(school?.slug).toBe("bishops");
  });
});
