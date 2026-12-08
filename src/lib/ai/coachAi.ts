/**
 * Veldt Polo - Coach Tactical Analysis Client
 * Delegates all Gemini API calls, streaming, and Live API sessions to the
 * authenticated backend server (/api/ai/*), keeping API keys protected and
 * enforcing server-side role / Coach Tactical Pass access checks.
 */

import type { MatchEvent, MatchView, Player } from "@/lib/domain/types";
import { getSupabaseClient } from "@/lib/data/supabase/client";

async function getAccessToken(): Promise<string | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = await getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function readServerError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string; message?: string };
    if (body.error) return body.error;
    if (body.message) return body.message;
  } catch {
    // ignore JSON parse errors
  }
  return fallback;
}

export interface ScoutingReport {
  opponent: string;
  generatedAt: string;
  executiveSummary: string;
  threatLevel: "High" | "Moderate" | "Balanced";
  paceAnalysis: {
    tempo: "Fast-Break Transition" | "Deliberate Half-Court" | "High-Press Counter";
    shotClockTendency: string;
    perimeterVsHoleSplit: string;
  };
  keyMatchupThreats: Array<{
    capOrRole: string;
    threatDescription: string;
    counterMeasure: string;
  }>;
  tacticalGamePlan: {
    recommendedDefense: string;
    manUpStrategy: string;
    offensiveFocus: string;
    coachInstructions: string[];
  };
}

export interface MatchDebrief {
  matchTitle: string;
  scoreline: string;
  resultTone: "victory" | "defeat" | "draw";
  criticalInflectionPoints: string[];
  tacticalMetricsBreakdown: {
    manUpConversion: string;
    manDownResilience: string;
    counterAttackGoals: string;
    disciplineFouls: string;
  };
  keyTakeaways: string[];
  trainingDrillsFocus: string[];
}

export interface LineupAdvice {
  starterRecommendations: string[];
  manUpSpecialists: string[];
  foulManagementTips: string[];
  tacticalNote: string;
}

/**
 * Generate in-depth pre-match opponent scouting report via authenticated backend proxy
 */
export async function generateOpponentScouting(
  myTeam: string,
  opponent: string,
  recentMatches: MatchView[]
): Promise<ScoutingReport> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/ai/scouting", {
    method: "POST",
    headers,
    body: JSON.stringify({ myTeam, opponent, recentMatches }),
  });

  if (res.status === 401 || res.status === 403 || res.status === 503) {
    throw new Error(
      await readServerError(
        res,
        res.status === 401
          ? "Please sign in to access opponent scouting reports."
          : res.status === 403
            ? "An active Coach Tactical Pass or coach/analyst role is required for scouting reports."
            : "Tactical scouting service is currently unavailable."
      )
    );
  }

  if (res.ok) {
    return (await res.json()) as ScoutingReport;
  }

  throw new Error(await readServerError(res, "Could not compile scouting report. Please try again."));
}

/**
 * Generate automated post-match debrief from real event logs via authenticated backend proxy
 */
export async function generateMatchDebrief(
  match: MatchView,
  events: MatchEvent[]
): Promise<MatchDebrief> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/ai/debrief", {
    method: "POST",
    headers,
    body: JSON.stringify({ match, events }),
  });

  if (res.status === 401 || res.status === 403 || res.status === 503) {
    throw new Error(
      await readServerError(
        res,
        res.status === 401
          ? "Please sign in to access post-match debriefs."
          : res.status === 403
            ? "An active Coach Tactical Pass or coach/analyst role is required for match debriefs."
            : "Match debrief service is currently unavailable."
      )
    );
  }

  if (res.ok) {
    return (await res.json()) as MatchDebrief;
  }

  throw new Error(await readServerError(res, "Could not compile match debrief. Please try again."));
}

/**
 * Generate Lineup & Cap Allocation Guidance (pure local computation on loaded roster)
 */
export async function generateLineupAdvice(
  players: Player[],
  foulsMap: Record<string, number>,
  situation: string
): Promise<LineupAdvice> {
  const foulTrouble = players.filter((p) => (foulsMap[p.id] ?? 0) >= 2);
  const safePlayers = players.filter((p) => (foulsMap[p.id] ?? 0) < 2);

  return {
    starterRecommendations: safePlayers
      .slice(0, 7)
      .map((p) => `Cap #${p.cap_number} ${p.first_name} ${p.last_name} (${p.position})`),
    manUpSpecialists: players
      .filter((p) => ["Driver", "Centre Forward", "Wing"].includes(p.position))
      .slice(0, 3)
      .map((p) => `Cap #${p.cap_number} ${p.last_name}`),
    foulManagementTips:
      foulTrouble.length > 0
        ? foulTrouble.map(
            (p) =>
              `Rotate Cap #${p.cap_number} (${p.last_name}) out of 2m hole defense immediately — 2 fouls accumulated; reserve for Q4 man-up phases.`
          )
        : ["All starters currently have clean foul sheets; maintain standard rotational pressure through period midpoint."],
    tacticalNote: `Match posture: ${situation}. Prioritize fresh swimmers in swimming channels 2 and 4 to maintain transition pressure.`,
  };
}

/**
 * Interactive Coach Tactical Desk Q&A via authenticated backend with streaming support
 */
export async function askCoachTacticalAssistant(
  question: string,
  context: { myTeam: string; opponent?: string; recentMatches: MatchView[] },
  onChunk?: (chunk: string) => void
): Promise<string> {
  const headers = await getAuthHeaders();

  if (onChunk) {
    const res = await fetch("/api/ai/assistant", {
      method: "POST",
      headers,
      body: JSON.stringify({ question, context, stream: true }),
    });

    if (res.status === 401 || res.status === 403 || res.status === 503) {
      throw new Error(
        await readServerError(
          res,
          res.status === 401
            ? "Please sign in to use the Tactical Desk."
            : res.status === 403
              ? "An active Coach Tactical Pass or coach/analyst role is required."
              : "Tactical Desk service is currently unavailable."
        )
      );
    }

    if (res.ok && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let fullText = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("data: ")) {
            const dataStr = trimmed.slice(6);
            if (dataStr === "[DONE]") continue;
            try {
              const parsed = JSON.parse(dataStr) as { text?: string };
              if (parsed.text) {
                fullText += parsed.text;
                onChunk(parsed.text);
              }
            } catch {
              // ignore chunk parse errors
            }
          }
        }
      }
      if (fullText.trim()) return fullText;
    }

    if (!res.ok) {
      throw new Error(await readServerError(res, "Tactical Desk request failed. Please try again."));
    }
  }

  const res = await fetch("/api/ai/assistant", {
    method: "POST",
    headers,
    body: JSON.stringify({ question, context, stream: false }),
  });

  if (res.status === 401 || res.status === 403 || res.status === 503) {
    throw new Error(
      await readServerError(
        res,
        res.status === 401
          ? "Please sign in to use the Tactical Desk."
          : res.status === 403
            ? "An active Coach Tactical Pass or coach/analyst role is required."
            : "Tactical Desk service is currently unavailable."
      )
    );
  }

  if (res.ok) {
    const data = (await res.json()) as { text?: string };
    if (data.text) return data.text;
  }

  throw new Error(await readServerError(res, "Tactical Desk request failed. Please try again."));
}

/**
 * Connect to authenticated backend WebSocket for Live API sessions
 */
export function connectLiveAiSession(callbacks: {
  onMessage?: (text: string) => void;
  onReady?: () => void;
  onError?: (err: Event | Error) => void;
}): { sendQuery: (text: string) => void; close: () => void } {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  let ws: WebSocket | null = null;
  let closedByCaller = false;

  void getAccessToken().then((token) => {
    if (closedByCaller) return;
    if (!token) {
      callbacks.onError?.(new Error("Please sign in to start a live tactical session."));
      return;
    }
    const wsUrl = `${protocol}//${window.location.host}/api/ai/live?token=${encodeURIComponent(token)}`;
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => callbacks.onReady?.();
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as { type?: string; text?: string };
          if (msg.type === "chunk" && msg.text) {
            callbacks.onMessage?.(msg.text);
          }
        } catch {
          // ignore
        }
      };
      ws.onerror = (e) => callbacks.onError?.(e);
    } catch (err) {
      callbacks.onError?.(err instanceof Error ? err : new Error("Live session connection error."));
    }
  });

  return {
    sendQuery: (text: string) => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "query", text }));
      }
    },
    close: () => {
      closedByCaller = true;
      if (ws) ws.close();
    },
  };
}
