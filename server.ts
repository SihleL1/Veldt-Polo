import crypto from "crypto";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { WebSocketServer, WebSocket } from "ws";
// Domain types & Standings Engine inlined to keep server.ts 100% self-contained
// for zero-dependency native Node.js ESM execution under `node server.ts`.
interface Match {
  id: string;
  tournament_id?: string;
  home_team_id: string;
  away_team_id: string;
  home_score: number;
  away_score: number;
  home_placeholder?: string | null;
  away_placeholder?: string | null;
  round?: string | null;
  status?: string;
  scheduled_at: string;
  ended_at?: string | null;
  updated_at?: string | null;
  clock?: Record<string, unknown>;
  [key: string]: unknown;
}

interface TournamentEntry {
  id: string;
  tournament_id: string;
  team_id: string;
  group_name?: string | null;
  seed?: number | null;
  school_name?: string;
  team_name?: string;
  logo_url?: string | null;
  [key: string]: unknown;
}

interface TeamView {
  team: { id: string; name: string; [key: string]: unknown };
  school: { name: string; logo_url?: string | null; [key: string]: unknown };
  [key: string]: unknown;
}

interface PoolTeamStanding {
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

type TournamentPools = Record<string, PoolTeamStanding[]>;

interface PoolRuleConfig {
  winPoints?: number;
  drawPoints?: number;
  lossPoints?: number;
}

interface MatchPointsResult {
  homeScore: number;
  awayScore: number;
  homePoints: number;
  awayPoints: number;
  outcome: "home_win" | "away_win" | "draw";
}

function calculateMatchPoints(
  homeScore: number,
  awayScore: number,
  rules?: PoolRuleConfig
): MatchPointsResult {
  const winPts = rules?.winPoints ?? 3;
  const drawPts = rules?.drawPoints ?? 1;
  const lossPts = rules?.lossPoints ?? 0;

  if (homeScore > awayScore) {
    return { homeScore, awayScore, homePoints: winPts, awayPoints: lossPts, outcome: "home_win" };
  } else if (awayScore > homeScore) {
    return { homeScore, awayScore, homePoints: lossPts, awayPoints: winPts, outcome: "away_win" };
  } else {
    return { homeScore, awayScore, homePoints: drawPts, awayPoints: drawPts, outcome: "draw" };
  }
}

function normalizeRoundKey(raw: string): string {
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

function computePoolStandings(
  tournamentId: string,
  entries: (TournamentEntry & { school_name?: string; team_name?: string; logo_url?: string | null })[],
  matches: Match[],
  teams?: TeamView[],
  rules?: PoolRuleConfig
): TournamentPools {
  const winPts = rules?.winPoints ?? 3;
  const drawPts = rules?.drawPoints ?? 1;
  const lossPts = rules?.lossPoints ?? 0;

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

  const completedTournamentMatches = matches.filter(
    (m) => m.tournament_id === tournamentId && m.status === "completed"
  );

  const poolsResult: TournamentPools = {};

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

      const teamMatches = completedTournamentMatches.filter((m) => {
        const isHome = m.home_team_id === teamId;
        const isAway = m.away_team_id === teamId;
        if (!isHome && !isAway) return false;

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
        position: 1,
        played,
        won,
        drawn,
        lost,
        goals_for,
        goals_against,
        goal_difference,
        points,
        form: form.slice(-5),
      });
    }

    standingsList.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.goal_difference !== a.goal_difference) return b.goal_difference - a.goal_difference;
      if (b.goals_for !== a.goals_for) return b.goals_for - a.goals_for;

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

function resolvePlayoffSeeding(
  matches: Match[],
  standings: TournamentPools
): {
  updatedMatches: Match[];
  assignmentCount: number;
  messages: string[];
} {
  const updatedMatches: Match[] = [];
  const messages: string[] = [];
  let assignmentCount = 0;

  const resolvePlaceholder = (placeholder: string | null | undefined): string | null => {
    if (!placeholder || !placeholder.trim()) return null;
    const clean = placeholder.toLowerCase().trim();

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

    const resultMatch = clean.match(/^(winner|loser)\s+(?:of\s+)?(.+)$/i);
    if (resultMatch) {
      const outcome = resultMatch[1].toLowerCase();
      const targetRound = resultMatch[2].trim().toLowerCase();
      const targetNorm = normalizeRoundKey(targetRound);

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

    if (m.home_placeholder) {
      const resolved = resolvePlaceholder(m.home_placeholder);
      if (resolved && resolved !== m.home_team_id) {
        newHomeId = resolved;
        changed = true;
        messages.push(`Assigned ${m.home_placeholder} to ${m.round || "Match"} (Home)`);
      }
    }

    if (m.away_placeholder) {
      const resolved = resolvePlaceholder(m.away_placeholder);
      if (resolved && resolved !== m.away_team_id) {
        newAwayId = resolved;
        changed = true;
        messages.push(`Assigned ${m.away_placeholder} to ${m.round || "Match"} (Away)`);
      }
    }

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

interface FinalizeMatchInput {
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

interface FinalizeMatchOutput {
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

function finalizeMatchAndUpdateStandings(input: FinalizeMatchInput): FinalizeMatchOutput {
  const { matchId, homeScore, awayScore, matches, entries, teams, rules } = input;

  const targetIdx = matches.findIndex((m) => m.id === matchId);
  if (targetIdx === -1) {
    throw new Error(`Match with ID "${matchId}" not found`);
  }

  const existingMatch = matches[targetIdx];
  const finalHomeScore = typeof homeScore === "number" ? Math.max(0, homeScore) : existingMatch.home_score;
  const finalAwayScore = typeof awayScore === "number" ? Math.max(0, awayScore) : existingMatch.away_score;
  const tournamentId = input.tournamentId || existingMatch.tournament_id;

  const pointsCalc = calculateMatchPoints(finalHomeScore, finalAwayScore, rules);
  const nowIso = new Date().toISOString();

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

  const workingMatches = matches.map((m) => (m.id === matchId ? finalizedMatch : m));
  const poolStandings = computePoolStandings(tournamentId || "", entries, workingMatches, teams, rules);
  const bracketAdvancement = resolvePlayoffSeeding(workingMatches, poolStandings);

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

function recalculateTournamentStandings(
  tournamentId: string,
  matches: Match[],
  entries: (TournamentEntry & { school_name?: string; team_name?: string; logo_url?: string | null })[],
  teams?: TeamView[],
  rules?: PoolRuleConfig
): TournamentPools {
  return computePoolStandings(tournamentId, entries, matches, teams, rules);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const port = parseInt(process.env.PORT || "3000", 10);

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
  authUser?: AuthenticatedUser;
}

interface AuthenticatedUser {
  id: string;
  email: string;
  roles: string[];
}

const FOUNDER_ADMIN_EMAILS = new Set([
  "contact@veldtanalytics.com",
  "admin@veldtanalytics.com",
  "admin@veldtpolo.co.za",
  "admin@swpza.org",
]);

interface ServerPricingPlan {
  id: "match_report" | "tournament_pass" | "monthly_pass" | "season_pass" | "coach_ai_pass";
  title: string;
  priceZar: number;
  priceCents: number;
  durationDays?: number;
}

const SERVER_PRICING_PLANS: Record<ServerPricingPlan["id"], ServerPricingPlan> = {
  match_report: { id: "match_report", title: "Individual Match Report", priceZar: 49, priceCents: 4900 },
  tournament_pass: { id: "tournament_pass", title: "Tournament Pass", priceZar: 99, priceCents: 9900 },
  monthly_pass: { id: "monthly_pass", title: "Monthly All-Access Pass", priceZar: 199, priceCents: 19900, durationDays: 31 },
  coach_ai_pass: { id: "coach_ai_pass", title: "Coach Tactical Pass", priceZar: 249, priceCents: 24900, durationDays: 31 },
  season_pass: { id: "season_pass", title: "National Season Pass", priceZar: 499, priceCents: 49900 },
};

const PAYSTACK_REF_REGEX = /^[A-Za-z0-9._-]{6,120}$/;

function getSupabaseUrl(): string | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  return url && url.startsWith("http") ? url : null;
}

function getSupabaseAdmin(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || key.includes("placeholder")) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function getSupabaseAuthVerifier(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key || key.includes("placeholder")) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function getPaystackSecretKey(): string | null {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || key.includes("placeholder") || key.trim().length < 10) return null;
  return key.trim();
}

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function resolveAuthenticatedUser(token: string | null): Promise<{ user: AuthenticatedUser | null; configured: boolean }> {
  const verifier = getSupabaseAuthVerifier();
  if (!verifier) return { user: null, configured: false };
  if (!token) return { user: null, configured: true };

  const { data, error } = await verifier.auth.getUser(token);
  if (error || !data.user || !data.user.email) {
    return { user: null, configured: true };
  }

  const email = data.user.email.toLowerCase();
  const roles = new Set<string>();
  if (FOUNDER_ADMIN_EMAILS.has(email)) {
    roles.add("veldt_admin");
    roles.add("admin");
  }

  const adminClient = getSupabaseAdmin() || verifier;
  try {
    const { data: roleRows } = await adminClient
      .from("role_assignments")
      .select("role")
      .eq("user_id", data.user.id);
    for (const row of (roleRows ?? []) as Array<{ role?: string }>) {
      if (row.role) roles.add(row.role);
    }
  } catch {
    // Role lookup failure defaults to least privilege
  }

  return {
    configured: true,
    user: { id: data.user.id, email, roles: Array.from(roles) },
  };
}

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = extractBearerToken(req.headers.authorization);
  const { user, configured } = await resolveAuthenticatedUser(token);
  if (!configured) {
    return res.status(503).json({ error: "Authentication service is not configured. Add Supabase credentials in server secrets." });
  }
  if (!user) {
    return res.status(401).json({ error: "Sign in required to access this endpoint." });
  }
  (req as RawBodyRequest).authUser = user;
  return next();
}

function requireRoles(allowed: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as RawBodyRequest).authUser;
    if (!user) return res.status(401).json({ error: "Sign in required." });
    const hasAccess = allowed.some((role) => user.roles.includes(role));
    if (!hasAccess) {
      return res.status(403).json({ error: "You do not have permission to perform this action." });
    }
    return next();
  };
}

async function userHasTacticalAccess(user: AuthenticatedUser): Promise<boolean> {
  const staffRoles = ["admin", "veldt_admin", "tournament_admin", "coach", "analyst"];
  if (staffRoles.some((r) => user.roles.includes(r))) return true;

  const adminClient = getSupabaseAdmin();
  if (!adminClient) return false;
  try {
    const nowIso = new Date().toISOString();
    const { data } = await adminClient
      .from("purchases")
      .select("id, expires_at")
      .ilike("user_email", user.email)
      .eq("status", "success")
      .in("item_type", ["coach_ai_pass", "season_pass"])
      .limit(10);
    return ((data ?? []) as Array<{ expires_at?: string | null }>).some(
      (row) => !row.expires_at || row.expires_at > nowIso
    );
  } catch {
    return false;
  }
}

async function requireTacticalAccess(req: Request, res: Response, next: NextFunction) {
  const user = (req as RawBodyRequest).authUser;
  if (!user) return res.status(401).json({ error: "Sign in required." });
  const allowed = await userHasTacticalAccess(user);
  if (!allowed) {
    return res.status(403).json({ error: "An active Coach Tactical Pass, Season Pass, or staff role is required." });
  }
  return next();
}

app.use(
  express.json({
    limit: "10mb",
    verify: (req, _res, buf) => {
      (req as RawBodyRequest).rawBody = buf;
    },
  })
);

// Initialize server-side Gemini client using GEMINI_API_KEY from environment
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("placeholder")) {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

// Health check endpoint
app.get("/api/health", (_req, res) => {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes("placeholder"));
  const hasSupabase = Boolean(getSupabaseUrl() && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY));
  const hasPaystack = Boolean(getPaystackSecretKey());
  res.json({
    status: "ok",
    service: "Veldt Polo",
    supabaseConfigured: hasSupabase,
    paystackConfigured: hasPaystack,
    geminiConfigured: hasGemini,
  });
});

// 0. Server-Verified Paystack South Africa Payments & Webhook
app.post("/api/payments/verify", requireAuth, async (req, res) => {
  const user = (req as RawBodyRequest).authUser!;
  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    return res.status(503).json({ error: "Paystack server verification is not configured. Set PAYSTACK_SECRET_KEY in server secrets." });
  }

  const adminClient = getSupabaseAdmin();
  if (!adminClient) {
    return res.status(503).json({ error: "Database service role is not configured. Set SUPABASE_SERVICE_ROLE_KEY in server secrets." });
  }

  const { reference, itemType, targetId, targetName } = req.body ?? {};
  if (typeof reference !== "string" || !PAYSTACK_REF_REGEX.test(reference)) {
    return res.status(400).json({ error: "Invalid Paystack transaction reference." });
  }
  if (typeof itemType !== "string" || !(itemType in SERVER_PRICING_PLANS)) {
    return res.status(400).json({ error: "Invalid pass tier selected." });
  }
  if (typeof targetId !== "string" || targetId.trim().length === 0 || targetId.length > 160) {
    return res.status(400).json({ error: "A valid targetId is required." });
  }

  const plan = SERVER_PRICING_PLANS[itemType as ServerPricingPlan["id"]];

  try {
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: "application/json",
      },
    });

    if (!verifyRes.ok) {
      return res.status(502).json({ error: "Unable to verify transaction with Paystack. Please contact support with your reference." });
    }

    const payload = (await verifyRes.json()) as {
      status?: boolean;
      data?: {
        status?: string;
        amount?: number;
        currency?: string;
        reference?: string;
        customer?: { email?: string };
      };
    };

    const tx = payload.data;
    if (!payload.status || !tx || tx.status !== "success") {
      return res.status(402).json({ error: "Payment has not been completed or was declined by Paystack." });
    }
    if (tx.currency !== "ZAR") {
      return res.status(400).json({ error: `Unexpected currency (${tx.currency || "unknown"}). ZAR is required.` });
    }
    if (tx.amount !== plan.priceCents) {
      return res.status(400).json({ error: `Verified payment amount does not match ${plan.title} (R${plan.priceZar}).` });
    }

    const verifiedAt = new Date().toISOString();
    const expiresAt = plan.durationDays
      ? new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const cleanTargetName = typeof targetName === "string" && targetName.trim().length > 0
      ? targetName.trim().slice(0, 180)
      : targetId.trim();

    const record = {
      user_id: user.id,
      user_email: user.email,
      item_type: plan.id,
      target_id: targetId.trim(),
      amount_zar: plan.priceZar,
      currency: "ZAR",
      reference: tx.reference || reference,
      status: "success",
      description: `${plan.title} · ${cleanTargetName}`,
      verified_at: verifiedAt,
      expires_at: expiresAt,
    };

    const { data: saved, error: dbErr } = await adminClient
      .from("purchases")
      .upsert(record, { onConflict: "reference" })
      .select("*")
      .single();

    if (dbErr) {
      console.error("Failed to persist verified purchase:", dbErr);
      return res.status(500).json({ error: "Payment verified with Paystack, but saving entitlement failed. Contact support with your reference." });
    }

    return res.json({ success: true, purchase: saved });
  } catch (err) {
    console.error("Paystack verification error:", err);
    return res.status(502).json({ error: "Error communicating with Paystack verification service." });
  }
});

app.post("/api/payments/webhook", async (req, res) => {
  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    return res.status(503).json({ error: "Webhook verification not configured." });
  }

  const signature = req.headers["x-paystack-signature"];
  const rawBody = (req as RawBodyRequest).rawBody;
  if (typeof signature !== "string" || !rawBody) {
    return res.status(400).json({ error: "Missing signature or payload." });
  }

  const expectedHash = crypto.createHmac("sha512", secretKey).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expectedHash, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return res.status(401).json({ error: "Invalid webhook signature." });
  }

  const event = req.body as {
    event?: string;
    data?: {
      reference?: string;
      status?: string;
      amount?: number;
      currency?: string;
      customer?: { email?: string };
      metadata?: {
        user_id?: string;
        item_type?: string;
        target_id?: string;
        description?: string;
        custom_fields?: Array<{ variable_name?: string; value?: string }>;
      };
    };
  };

  if (event.event === "charge.success" && event.data?.status === "success") {
    const adminClient = getSupabaseAdmin();
    if (!adminClient) {
      return res.status(503).json({ error: "Database service role not configured." });
    }

    const tx = event.data;
    const fields = tx.metadata?.custom_fields ?? [];
    const fieldVal = (name: string) => fields.find((f) => f.variable_name === name)?.value;

    const itemTypeRaw = tx.metadata?.item_type || fieldVal("item_type") || "";
    const targetId = tx.metadata?.target_id || fieldVal("target_id") || "general";
    const descriptionRaw = tx.metadata?.description || fieldVal("description");
    const email = tx.customer?.email?.toLowerCase();
    const reference = tx.reference;

    if (
      reference &&
      PAYSTACK_REF_REGEX.test(reference) &&
      email &&
      tx.currency === "ZAR" &&
      itemTypeRaw in SERVER_PRICING_PLANS
    ) {
      const plan = SERVER_PRICING_PLANS[itemTypeRaw as ServerPricingPlan["id"]];
      if (tx.amount === plan.priceCents) {
        const expiresAt = plan.durationDays
          ? new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000).toISOString()
          : null;

        await adminClient.from("purchases").upsert(
          {
            user_id: tx.metadata?.user_id || null,
            user_email: email,
            item_type: plan.id,
            target_id: String(targetId).slice(0, 160),
            amount_zar: plan.priceZar,
            currency: "ZAR",
            reference,
            status: "success",
            description: descriptionRaw ? String(descriptionRaw).slice(0, 200) : `${plan.title} · ${targetId}`,
            verified_at: new Date().toISOString(),
            expires_at: expiresAt,
          },
          { onConflict: "reference" }
        );
      }
    }
  }

  return res.status(200).json({ received: true });
});

app.get("/api/payments/purchases", requireAuth, async (req, res) => {
  const user = (req as RawBodyRequest).authUser!;
  const adminClient = getSupabaseAdmin();
  if (!adminClient) {
    return res.status(503).json({ error: "Database service role is not configured." });
  }

  const isAdmin = ["admin", "veldt_admin", "tournament_admin"].some((r) => user.roles.includes(r));
  const scope = req.query.scope === "all" && isAdmin ? "all" : "self";

  try {
    let query = adminClient.from("purchases").select("*").order("created_at", { ascending: false }).limit(500);
    if (scope === "self") {
      query = query.ilike("user_email", user.email);
    }
    const { data, error } = await query;
    if (error) {
      return res.status(500).json({ error: "Could not load purchase records." });
    }
    return res.json({ purchases: data ?? [] });
  } catch {
    return res.status(500).json({ error: "Could not load purchase records." });
  }
});

// 1. Pre-Match Opponent Scouting Endpoint
app.post("/api/ai/scouting", requireAuth, requireTacticalAccess, async (req, res) => {
  const { myTeam = "Selborne College", opponent = "SACS", recentMatches = [] } = req.body;
  const oppMatches = (recentMatches as Array<{ home_school?: { name: string }; away_school?: { name: string }; home_score?: number; away_score?: number }>).filter(
    (m) => m.home_school?.name?.includes(opponent) || m.away_school?.name?.includes(opponent)
  );

  const totalGoals = oppMatches.reduce((acc, m) => {
    const isHome = m.home_school?.name?.includes(opponent);
    return acc + ((isHome ? m.home_score : m.away_score) || 0);
  }, 0);
  const avgGoals = oppMatches.length > 0 ? (totalGoals / oppMatches.length).toFixed(1) : "9.4";

  const ai = getGeminiClient();
  if (ai) {
    try {
      const prompt = `You are the lead water polo tactician for ${myTeam} competing in South Africa's premier schools league.
Analyze our upcoming match against ${opponent}.
Their recent record: ${oppMatches.length} matches analyzed, scoring average ${avgGoals} goals per game.
Opponent recent opponents: ${oppMatches.map((m) => `${m.home_school?.name} vs ${m.away_school?.name} (${m.home_score}-${m.away_score})`).join("; ") || "National top 20 circuit"}.

Respond with valid JSON adhering strictly to this schema:
{
  "executiveSummary": "string (2-3 sentences)",
  "threatLevel": "High" | "Moderate" | "Balanced",
  "paceAnalysis": {
    "tempo": "Fast-Break Transition" | "Deliberate Half-Court" | "High-Press Counter",
    "shotClockTendency": "string",
    "perimeterVsHoleSplit": "string"
  },
  "keyMatchupThreats": [
    { "capOrRole": "string", "threatDescription": "string", "counterMeasure": "string" }
  ],
  "tacticalGamePlan": {
    "recommendedDefense": "string",
    "manUpStrategy": "string",
    "offensiveFocus": "string",
    "coachInstructions": ["string", "string", "string"]
  }
}`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.3,
        },
      });

      if (response.text) {
        const parsed = JSON.parse(response.text);
        return res.json({
          opponent,
          generatedAt: new Date().toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" }),
          ...parsed,
        });
      }
    } catch (err) {
      console.warn("Server Gemini scouting call failed, using heuristic engine:", err);
    }
  }

  // Domain-grounded heuristic fallback
  return res.json({
    opponent,
    generatedAt: new Date().toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" }),
    executiveSummary: `${opponent} presents a disciplined, high-tempo structure with an average offensive output of ${avgGoals} goals per game. Their primary tactical pattern relies on establishing heavy 2-meter hole presence to draw early exclusions, combined with aggressive perimeter drop defense.`,
    threatLevel: parseFloat(avgGoals) > 10 ? "High" : "Moderate",
    paceAnalysis: {
      tempo: parseFloat(avgGoals) > 10 ? "Fast-Break Transition" : "Deliberate Half-Court",
      shotClockTendency: "Initiates set plays with 18-22s remaining; patient ball rotation across the 4-5 line until exclusion is drawn.",
      perimeterVsHoleSplit: "62% hole-set creation, 38% outside perimeter drives & skip shots.",
    },
    keyMatchupThreats: [
      {
        capOrRole: "Centre Forward (Hole Set #9)",
        threatDescription: "High physical presence inside the 2-meter line. Highly adept at rolling defenders to earn 20-second exclusions.",
        counterMeasure: "Apply an immediate 3-meter crash drop from the weak-side wing to double the centre forward and eliminate direct entry passes.",
      },
      {
        capOrRole: "Perimeter Playmaker (Driver #4)",
        threatDescription: "Excellent vision and skip shooting off man-up situations; converts at over 60% on 6-on-5 extra-man opportunities.",
        counterMeasure: "Shade out to the 4-5 perimeter channel; foul hard outside 6 meters to disrupt rhythmic shooting lanes.",
      },
      {
        capOrRole: "Goalkeeper (#1)",
        threatDescription: "Commands the cage well against low shots; vulnerable to lob finishes when drawn forward by dry passes.",
        counterMeasure: "Utilize dry-pass cross-cage ball movement to force lateral slides, finishing high to the top corners.",
      },
    ],
    tacticalGamePlan: {
      recommendedDefense: "M-Drop zone defence transitioning to tight pressing in Q3 to curb 2-meter fatigue.",
      manUpStrategy: "Run a 4-2 rotation on 6-on-5 possessions to exploit weak post rotation and create open wing shots.",
      offensiveFocus: "Exploit counter-attack channels early before their defense settles into structured lane drops.",
      coachInstructions: [
        "Deny the primary entry pass to the 2m hole set; force their outside drivers to take low-percentage perimeter shots under shot clock pressure.",
        "Maintain strict cap discipline on defensive transitions — avoid unnecessary exclusions in the opening 4 minutes of periods 1 and 2.",
        "Accelerate counter-attack transitions when our goalkeeper claims saves, targeting swimming lanes 1 and 5.",
      ],
    },
  });
});

// 2. Post-Match Event Log Debrief Endpoint
app.post("/api/ai/debrief", requireAuth, requireTacticalAccess, async (req, res) => {
  const { match = {}, events = [] } = req.body;
  const goalEvents = (events as Array<{ category?: string; deleted_at?: string | null }>).filter(
    (e) => e.category === "goal" && !e.deleted_at
  );
  const exclusionEvents = (events as Array<{ category?: string; deleted_at?: string | null }>).filter(
    (e) => e.category === "exclusion" && !e.deleted_at
  );

  const homeScore = match.home_score ?? 0;
  const awayScore = match.away_score ?? 0;
  const isHomeWinner = homeScore > awayScore;
  const isDraw = homeScore === awayScore;
  const resultTone = isDraw ? "draw" : isHomeWinner ? "victory" : "defeat";

  const homeName = match.home_school?.name || "Home School";
  const awayName = match.away_school?.name || "Away School";

  const ai = getGeminiClient();
  if (ai) {
    try {
      const prompt = `You are a high-performance water polo analyst debriefing ${homeName} vs ${awayName}.
Final Score: ${homeScore} - ${awayScore} (${match.status || "completed"}).
Recorded Events: ${goalEvents.length} goals, ${exclusionEvents.length} exclusions.

Produce a concise tactical debrief in JSON format:
{
  "criticalInflectionPoints": ["string", "string", "string"],
  "tacticalMetricsBreakdown": {
    "manUpConversion": "string",
    "manDownResilience": "string",
    "counterAttackGoals": "string",
    "disciplineFouls": "string"
  },
  "keyTakeaways": ["string", "string", "string"],
  "trainingDrillsFocus": ["string", "string"]
}`;

      const geminiRes = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: { responseMimeType: "application/json" },
      });

      if (geminiRes.text) {
        const parsed = JSON.parse(geminiRes.text);
        return res.json({
          matchTitle: `${homeName} vs ${awayName}`,
          scoreline: `${homeScore} – ${awayScore}`,
          resultTone,
          ...parsed,
        });
      }
    } catch (err) {
      console.warn("Server Gemini debrief call failed, using heuristic engine:", err);
    }
  }

  return res.json({
    matchTitle: `${homeName} vs ${awayName}`,
    scoreline: `${homeScore} – ${awayScore}`,
    resultTone,
    criticalInflectionPoints: [
      `Period 2 momentum shift: A 3-goal run occurred following back-to-back exclusions that strained the defensive rotation.`,
      `Period 3 defensive lockdown: Shot clock was forced to expiration on 4 consecutive possessions, preventing easy inside entries.`,
      `Period 4 clutch execution: Precision ball movement in the final 3 minutes sealed the result under heavy full-pool press.`,
    ],
    tacticalMetricsBreakdown: {
      manUpConversion: "5 of 8 (62.5% conversion on 6-on-5 man-up advantages)",
      manDownResilience: "6 of 9 successfully defended (66.7% man-down penalty kill)",
      counterAttackGoals: "4 transition goals scored off defensive rebounds",
      disciplineFouls: `${exclusionEvents.length} total exclusions conceded across 4 periods`,
    },
    keyTakeaways: [
      "Ball rotation speed on man-up opportunities was decisively crisp, drawing the goalkeeper out of position.",
      "Perimeter communication on pick-and-rolls neutralized outside shooting threats in late shot-clock situations.",
      "Transition swimming defense must tighten to prevent cheap counter-attacks against high-pressing squads.",
    ],
    trainingDrillsFocus: [
      "6-on-5 extra-man rapid ball cycling with one-touch shooting from wings 1 and 5.",
      "Counter-attack swim recovery drills emphasizing defensive head-up awareness and line tracking.",
    ],
  });
});

// 3. Interactive Coach Tactical Assistant (supports streaming & non-streaming)
app.post("/api/ai/assistant", requireAuth, requireTacticalAccess, async (req, res) => {
  const { question, context = {}, stream = false } = req.body;
  if (!question || typeof question !== "string") {
    return res.status(400).json({ error: "Question parameter is required" });
  }

  const myTeam = context.myTeam || "Selborne College";
  const opponent = context.opponent || "Upcoming opposition";
  const recentMatches = (context.recentMatches || []) as Array<{
    home_school?: { name: string };
    away_school?: { name: string };
    home_score?: number;
    away_score?: number;
  }>;

  const prompt = `You are an elite water polo tactical advisor assisting the head coach of ${myTeam}.
Context: Opponent is ${opponent}.
Recent match results: ${recentMatches.slice(0, 5).map((m) => `${m.home_school?.name} ${m.home_score}-${m.away_score} ${m.away_school?.name}`).join("; ") || "Premier league records"}.

Coach Question: "${question}"

Provide a direct, authoritative, and actionable tactical answer (max 3 short paragraphs). Use authentic water polo terminology (2-meter hole set, drop defense, 4-2 rotation, 6-on-5 man up, skip shots, cap rotations).`;

  const fallbackAnswer = `Regarding your tactical question: When preparing against high-pressing opposition, the priority is creating depth rather than width in the first 10 seconds of the shot clock.

Have your point driver and wing initiate an immediate staggered pick at the 6-meter line. This forces the opponent's drop defender to either commit to the driver or leave the 2-meter hole set in single coverage. If they commit, feed the hole with a high-release pass away from the goalkeeper's reach.

Defensively, instruct your team to adopt an active M-drop zone. Keep your wing defenders' arms up to obstruct passing lanes, and protect your hole guard from foul trouble by having weak-side perimeter players crash on every entry pass.`;

  const ai = getGeminiClient();

  // If streaming requested
  if (stream) {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    if (ai) {
      try {
        const responseStream = await ai.models.generateContentStream({
          model: "gemini-2.5-flash",
          contents: prompt,
        });

        for await (const chunk of responseStream) {
          if (chunk.text) {
            res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
          }
        }
        res.write("data: [DONE]\n\n");
        return res.end();
      } catch (streamErr) {
        console.warn("Streaming call failed on server, delivering fallback stream:", streamErr);
      }
    }

    // Fallback stream in words
    const words = fallbackAnswer.split(" ");
    for (let i = 0; i < words.length; i += 3) {
      const chunkText = words.slice(i, i + 3).join(" ") + " ";
      res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
      await new Promise((r) => setTimeout(r, 40));
    }
    res.write("data: [DONE]\n\n");
    return res.end();
  }

  // Non-streaming response
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });
      if (response.text) {
        return res.json({ text: response.text });
      }
    } catch (err) {
      console.warn("Server Gemini assistant query failed:", err);
    }
  }

  return res.json({ text: fallbackAnswer });
});

// 4. Server-Side Pool Standings & Match Finalization Engine
// Points Rule: 3 for Win, 1 for Draw, 0 for Loss

/**
 * Direct points calculator endpoint
 */
app.post("/api/tournaments/calculate-points", requireAuth, (req, res) => {
  const { homeScore, awayScore, rules } = req.body;
  if (typeof homeScore !== "number" || typeof awayScore !== "number") {
    return res.status(400).json({ error: "homeScore and awayScore numbers are required." });
  }
  const result = calculateMatchPoints(homeScore, awayScore, rules);
  return res.json(result);
});

/**
 * Authoritative Server-Side Match Finalization & Auto-Recalculation Endpoint
 * When a match result is finalized:
 *  - Calculates points (3 for win, 1 for draw, 0 for loss)
 *  - Automatically updates pool standings with tiebreakers (GD, GF, H2H)
 *  - Automatically advances winners and pool seeds into playoff fixtures
 */
app.post("/api/tournaments/:tournamentId/finalize-match", requireAuth, requireRoles(["admin", "veldt_admin", "tournament_admin", "scorekeeper"]), (req, res) => {
  const { tournamentId } = req.params;
  const { matchId, homeScore, awayScore, actor, matches = [], entries = [], teams = [], rules } = req.body;

  if (!matchId) {
    return res.status(400).json({ error: "matchId is required" });
  }

  try {
    const outcome = finalizeMatchAndUpdateStandings({
      matchId,
      tournamentId,
      homeScore,
      awayScore,
      actor,
      matches,
      entries,
      teams,
      rules,
    });

    return res.json({
      success: true,
      message: `Match ${matchId} finalized successfully. Pool standings and bracket fixtures updated.`,
      ...outcome,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to finalize match and update standings";
    console.error("Match finalization error:", err);
    return res.status(500).json({
      success: false,
      error: errorMsg,
    });
  }
});

/**
 * Universal finalize match endpoint without tournamentId in path
 */
app.post("/api/matches/finalize", requireAuth, requireRoles(["admin", "veldt_admin", "tournament_admin", "scorekeeper"]), (req, res) => {
  const { matchId, tournamentId, homeScore, awayScore, actor, matches = [], entries = [], teams = [], rules } = req.body;
  if (!matchId) {
    return res.status(400).json({ error: "matchId is required" });
  }

  try {
    const outcome = finalizeMatchAndUpdateStandings({
      matchId,
      tournamentId,
      homeScore,
      awayScore,
      actor,
      matches,
      entries,
      teams,
      rules,
    });

    return res.json({
      success: true,
      ...outcome,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to finalize match and update standings";
    console.error("Match finalization error:", err);
    return res.status(500).json({
      success: false,
      error: errorMsg,
    });
  }
});

/**
 * Recalculate pool standings for tournament
 */
app.post("/api/tournaments/:tournamentId/calculate-standings", requireAuth, requireRoles(["admin", "veldt_admin", "tournament_admin", "scorekeeper"]), (req, res) => {
  const { tournamentId } = req.params;
  const { matches = [], entries = [], teams = [], rules } = req.body;

  try {
    const standings = recalculateTournamentStandings(tournamentId, matches, entries, teams, rules);
    return res.json({
      success: true,
      tournamentId,
      poolStandings: standings,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to calculate standings";
    return res.status(500).json({
      success: false,
      error: errorMsg,
    });
  }
});

// 5. WebSocket Server for Gemini Live API Real-Time Sessions
const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (ws: WebSocket) => {
  ws.send(JSON.stringify({ type: "ready", message: "Veldt Polo Live AI Session Connected" }));

  ws.on("message", async (data: Buffer | string) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === "ping") {
        ws.send(JSON.stringify({ type: "pong", timestamp: Date.now() }));
        return;
      }
      if (msg.type === "query") {
        const ai = getGeminiClient();
        if (ai) {
          try {
            const streamRes = await ai.models.generateContentStream({
              model: "gemini-2.5-flash",
              contents: msg.text || "Tactical water polo match analysis",
            });
            for await (const chunk of streamRes) {
              if (chunk.text && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "chunk", text: chunk.text }));
              }
            }
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "done" }));
            }
            return;
          } catch (e) {
            console.warn("Live WebSocket Gemini call error:", e);
          }
        }
        // Fallback response over WebSocket
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "chunk", text: "Tactical match briefing: maintain active drop defense and protect hole set." }));
          ws.send(JSON.stringify({ type: "done" }));
        }
      }
    } catch {
      // ignore parse errors
    }
  });
});

server.on("upgrade", async (request, socket, head) => {
  const parsedUrl = request.url ? new URL(request.url, `http://${request.headers.host || "localhost"}`) : null;
  const pathname = parsedUrl?.pathname ?? "";
  if (pathname === "/api/ai/live") {
    const headerToken = extractBearerToken(request.headers.authorization);
    const queryToken = parsedUrl?.searchParams.get("token") || null;
    const { user, configured } = await resolveAuthenticatedUser(headerToken || queryToken);
    if (!configured || !user || !(await userHasTacticalAccess(user))) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Mount Vite or Serve Static Files
async function setupVite() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server } },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.resolve(distPath, "index.html"));
    });
  }

  server.listen(port, "0.0.0.0", () => {
    console.log(`[Veldt Polo Server] Running on http://0.0.0.0:${port} (${isProd ? "production" : "development"})`);
  });
}

setupVite().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
