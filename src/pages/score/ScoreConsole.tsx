import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowLeftRight, CheckCircle2, CloudOff, Flag, Hand, Lock, Pause, Play, RotateCcw, Timer, Undo2, X,
} from "lucide-react";
import { verifyScorekeeperAccess } from "@/lib/domain/assignments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge, formatKickoff } from "@/components/shared/MatchBits";
import { ErrorState, LoadingState } from "@/components/shared/States";
import { useAuth } from "@/lib/auth";
import { repo } from "@/lib/data";
import type { EventInput } from "@/lib/data/repo";
import { qk, useMatch } from "@/lib/hooks/useData";
import { EVENT_CATEGORY_LABELS, EVENT_CATEGORY_ORDER, EVENT_TYPES, eventDef } from "@/lib/domain/events";
import {
  displayElapsedMs,
  formatClock,
  periodRemainingMs,
  resetClock,
  resetShotClock,
  shotClockRemainingMs,
  startClock,
  stopClock,
} from "@/lib/domain/clock";
import type { ClockState, EventCategory, Match, MatchEvent, MatchStatus, MatchView } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

const PENDING_KEY = (matchId: string) => `swpza.pending-events.${matchId}`;
const nowMs = () => Date.now();

const GROUPED_EVENTS = (() => {
  const map = new Map<EventCategory, typeof EVENT_TYPES>();
  for (const def of EVENT_TYPES) {
    const list = map.get(def.category) ?? [];
    list.push(def);
    map.set(def.category, list);
  }
  return map;
})();

interface PendingEntry {
  input: EventInput;
  attempts: number;
  queued_at: string;
}

function loadPending(matchId: string): PendingEntry[] {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY(matchId)) ?? "[]") as PendingEntry[];
  } catch {
    return [];
  }
}
function savePending(matchId: string, list: PendingEntry[]) {
  localStorage.setItem(PENDING_KEY(matchId), JSON.stringify(list));
}

export default function ScoreConsole() {
  const { user, loading: authLoading, hasRole } = useAuth();
  if (authLoading) return <div className="console-dark min-h-screen" />;
  if (!user || !hasRole("scorekeeper", "tournament_admin", "admin")) {
    return <Navigate to="/login" state={{ from: "/score" }} replace />;
  }
  return <Console />;
}

function Console() {
  const { matchId } = useParams<{ matchId: string }>();
  const { user, isVeldtAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: serverMatch, isLoading, error } = useMatch(matchId ?? "");

  // Local authoritative copy: optimistic updates land here first, then the
  // server response (or invalidation) reconciles. A refresh recovers from the
  // persisted clock — nothing lives only in this component.
  const [match, setMatch] = useState<MatchView | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<"home" | "away">("home");
  const [cap, setCap] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingEntry[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<MatchEvent | null>(null);
  const [undoReason, setUndoReason] = useState("");
  const [feedFilter, setFeedFilter] = useState<EventCategory | "all">("all");
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [finaliseModalOpen, setFinaliseModalOpen] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFlash = useCallback((msg: string) => {
    setFlash(msg);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 4000);
  }, []);

  useEffect(() => {
    if (serverMatch && (!match || match.id !== serverMatch.id || !pendingDirty(serverMatch, match))) {
      setMatch((prev) => (prev && prev.id === serverMatch.id && localNewer(prev, serverMatch) ? prev : serverMatch));
    }
  }, [serverMatch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!matchId) return;
    setPending(loadPending(matchId));
    repo.listEvents(matchId).then(setEvents).catch(() => setEvents([]));
  }, [matchId]);

  const [tick, setTick] = useState(nowMs());
  useEffect(() => {
    if (!match || (match.status !== "live")) return;
    const id = setInterval(() => setTick(nowMs()), 250);
    return () => clearInterval(id);
  }, [match?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const flushPending = useCallback(async () => {
    if (!matchId || pending.length === 0) return;
    const remaining: PendingEntry[] = [];
    for (const entry of pending) {
      try {
        await repo.recordEvent(entry.input, user?.id ?? "operator");
      } catch {
        remaining.push({ ...entry, attempts: entry.attempts + 1 });
      }
    }
    if (remaining.length !== pending.length) {
      savePending(matchId, remaining);
      setPending(remaining);
      await queryClient.invalidateQueries({ queryKey: qk.match(matchId) });
      const list = await repo.listEvents(matchId).catch(() => []);
      setEvents(list);
      showFlash(`${pending.length - remaining.length} queued action(s) synced.`);
    } else if (remaining.length > 0) {
      // keep trying silently; attempts counter shows operator the struggle
      savePending(matchId, remaining);
    }
  }, [matchId, pending, user?.id, queryClient, showFlash]);

  useEffect(() => {
    if (pending.length === 0) return;
    const id = setInterval(() => void flushPending(), 6000);
    return () => clearInterval(id);
  }, [flushPending, pending.length]);

  if (isLoading) return <div className="console-dark min-h-screen flex items-center justify-center"><LoadingState label="Loading console" /></div>;
  if (error || !match) return <div className="console-dark min-h-screen p-8"><ErrorState message="Match not found." /></div>;

  const authCheck = verifyScorekeeperAccess(user, match.tournament_id, isVeldtAdmin);
  if (!authCheck.authorized) {
    return (
      <div className="console-dark min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-red-500/30 bg-red-950/30 p-6 text-center text-white">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-900/50 text-red-400 mb-4">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-white">Tournament Assignment Restriction</h2>
          <p className="mt-2 text-sm text-white/80 leading-relaxed">
            {authCheck.reason}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link to="/score">Back to Assigned Matches</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const clock = match.clock;
  const running = !!clock.running_since;
  const gameRemaining = periodRemainingMs(match, clock, tick);
  const gameElapsed = displayElapsedMs(clock, tick);
  const shotRemaining = shotClockRemainingMs(clock, match.shot_clock_ms, tick);
  const shotRunning = !!clock.shot_running_since;
  const shotExpired = shotRemaining <= 0 && shotRunning;
  const selectedTeamId = selectedTeam === "home" ? match.home_team_id : match.away_team_id;
  const selectedSchool = selectedTeam === "home" ? match.home_school : match.away_school;
  const possessionTeam = match.possession ? (match.possession === "home" ? match.home_school.name : match.away_school.name) : null;

  async function applyClock(next: ClockState, status?: MatchStatus, possession?: MatchView["possession"]) {
    if (!matchId) return;
    setMatch((prev) => (prev ? { ...prev, clock: next, status: status ?? prev.status, possession: possession ?? prev.possession } : prev));
    try {
      const saved = await repo.persistClock(matchId, next, possession ?? match.possession, status ?? match.status);
      setMatch((prev) => (prev && localNewer(prev, saved) ? prev : { ...prev, ...saved }));
    } catch (e) {
      showFlash(`Clock change not saved: ${e instanceof Error ? e.message : "unknown error"}. Retry or keep scoring — state recovers on refresh once the connection returns.`);
    }
    void queryClient.invalidateQueries({ queryKey: qk.match(matchId) });
  }

  async function record(type: string) {
    if (!matchId || !match) return;
    const def = eventDef(type);
    const input: EventInput = {
      id: crypto.randomUUID(),
      match_id: matchId,
      period: clock.period,
      game_clock_ms: gameRemaining,
      team_id: def.defensive ? opponentTeamId(match, selectedTeamId) : selectedTeamId,
      player_id: null,
      player_cap: cap,
      category: def.category,
      event_type: type,
    };
    // Optimistic score for goal events; server reconciles the rest.
    if (def.scores) {
      setMatch((prev) =>
        prev
          ? {
              ...prev,
              home_score: input.team_id === prev.home_team_id ? prev.home_score + 1 : prev.home_score,
              away_score: input.team_id === prev.away_team_id ? prev.away_score + 1 : prev.away_score,
            }
          : prev,
      );
    }
    try {
      const { match: savedMatch } = await repo.recordEvent(input, user?.id ?? "operator");
      setMatch((prev) => (prev && localNewer(prev, savedMatch) ? prev : { ...prev, ...savedMatch }));
      const list = await repo.listEvents(matchId).catch(() => []);
      setEvents(list);
      if (def.scores) {
        // Goal resets the shot clock per competition rules.
        await applyClock(resetShotClock(savedMatch.clock, nowMs(), running), undefined, input.team_id === match.home_team_id ? "home" : "away");
      }
    } catch (e) {
      const entry: PendingEntry = { input, attempts: 1, queued_at: new Date().toISOString() };
      const next = [...pending, entry];
      setPending(next);
      savePending(matchId, next);
      showFlash(`Connection problem — "${def.label}" queued and retrying automatically. (${e instanceof Error ? e.message : "error"})`);
    }
    void queryClient.invalidateQueries({ queryKey: qk.match(matchId) });
  }

  async function startMatch() {
    if (!match) return;
    await applyClock(startClock(resetClock(match.clock, nowMs(), false), nowMs()), "live", "home");
    showFlash("Match started — clock running.");
  }

  function requestFinalise() {
    if (!matchId || !match || match.status === "completed") return;
    setFinaliseModalOpen(true);
  }

  async function executeFinalise() {
    if (!matchId || !match || match.status === "completed") return;
    setBusy(true);
    try {
      const saved = await repo.finaliseMatch(matchId, { id: user?.id ?? "operator", name: user?.name ?? "Operator" });
      setMatch((prev) => (prev && localNewer(prev, saved) ? prev : { ...prev, ...saved }));
      setFinaliseModalOpen(false);
      showFlash("Match finalised! Standings and playoff brackets updated.");
      
      await queryClient.invalidateQueries({ queryKey: qk.match(matchId) });
      await queryClient.invalidateQueries({ queryKey: qk.matches() });
      await queryClient.invalidateQueries({ queryKey: ["tournament"] });
      if (saved.tournament_id) {
        await queryClient.invalidateQueries({ queryKey: qk.poolStandings(saved.tournament_id) });
      }

      const isKnockout = Boolean(saved.round && !saved.round.toLowerCase().startsWith("pool") && !saved.round.toLowerCase().startsWith("group"));
      const targetTab = isKnockout ? "bracket" : "standings";
      const tourneyTarget = saved.tournament_id || match.tournament_id;

      let targetSlug = tourneyTarget;
      try {
        if (tourneyTarget) {
          const tObj = await repo.getTournament(tourneyTarget);
          if (tObj?.slug) targetSlug = tObj.slug;
        }
      } catch {
        // keep tourneyTarget
      }

      if (targetSlug) {
        navigate(`/tournaments/${targetSlug}?justFinalized=${saved.id}&tab=${targetTab}`, { replace: true });
      } else {
        navigate(`/tournaments?justFinalized=${saved.id}`, { replace: true });
      }
    } catch (e) {
      showFlash(`Cannot finalise: ${e instanceof Error ? e.message : "error"}. Reconcile the score with the event log (undo or correct events) first.`);
      setFinaliseModalOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function doUndo() {
    if (!undoTarget || !matchId) return;
    setBusy(true);
    try {
      await repo.undoEvent(undoTarget.id, undoReason.trim() || "Operator correction", user?.id ?? "operator", user?.name ?? "Operator");
      setUndoTarget(null);
      setUndoReason("");
      const list = await repo.listEvents(matchId).catch(() => []);
      setEvents(list);
      await queryClient.invalidateQueries({ queryKey: qk.match(matchId) });
      const fresh = await repo.getMatch(matchId);
      if (fresh) setMatch((prev) => (prev && localNewer(prev, fresh) ? prev : fresh));
      showFlash("Action undone — score consequences reversed and reason recorded.");
    } catch (e) {
      showFlash(`Undo failed: ${e instanceof Error ? e.message : "error"}`);
    } finally {
      setBusy(false);
    }
  }

  const grouped = GROUPED_EVENTS;

  const feed = events
    .filter((e) => !e.deleted_at)
    .filter((e) => (feedFilter === "all" ? true : e.category === feedFilter))
    .slice()
    .reverse();

  const matchStarted = match.status !== "scheduled";
  const completed = match.status === "completed";

  return (
    <div className="console-dark flex min-h-screen flex-col bg-navy-950 text-white">
      {/* Top bar */}
      <header className="border-b border-navy-800/80 bg-navy-900/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-mint-400 font-bold">Live scoring console</p>
            <p className="text-sm text-white/80">{match.tournament_name}</p>
          </div>
          <div className="flex items-center gap-3">
            {pending.length > 0 ? (
              <span className="flex items-center gap-1.5 rounded-full border border-mint-500/50 bg-mint-500/10 px-3 py-1 text-xs font-semibold text-mint-300">
                <CloudOff className="h-3.5 w-3.5" aria-hidden /> {pending.length} queued — retrying
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs text-white/80">
                <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden /> Connected
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
              onClick={() => navigate("/score")}
            >
              <X className="mr-1.5 h-4 w-4" aria-hidden /> Exit live scoring
            </Button>
          </div>
        </div>
      </header>

      {flash && (
        <div className="border-b border-mint-500/30 bg-mint-500/10 px-4 py-2 text-center text-sm text-mint-200" role="status">
          {flash}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 text-white">
        {/* Scoreboard */}
        <section aria-label="Scoreboard" className="rounded-xl border border-white/15 bg-black/40 p-5 sm:p-6 shadow-md">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
            <div className="flex items-center gap-3 sm:justify-start">
              <CapBadge cap={13} home />
              <div className="min-w-0">
                <p className="truncate text-lg font-bold text-white sm:text-2xl">{match.home_school.name}</p>
                <p className="text-xs text-white/70">(home)</p>
              </div>
            </div>
            <div className="text-center">
              <p className="font-data text-5xl font-bold tracking-tight text-white sm:text-7xl">
                {match.home_score}<span className="mx-2 text-white/40 sm:mx-4">—</span>{match.away_score}
              </p>
              <p className="mt-2 font-data text-base text-white/90 sm:text-lg">
                Q{clock.period} · {formatClock(running ? gameRemaining : match.period_length_ms - Math.min(gameElapsed, match.period_length_ms))}
              </p>
              <div className="mt-2 flex items-center justify-center gap-3">
                <span className="rounded border border-mint-500/50 px-2 py-0.5 font-data text-sm">
                  <span className="text-white/80">Shot </span>
                  <span className={cn("font-bold", shotExpired ? "text-red-400" : "text-mint-400")}>
                    {formatClock(shotRemaining)}
                  </span>
                </span>
                {possessionTeam && (
                  <span className="hidden items-center gap-1 text-xs text-white/85 sm:flex">
                    <span className="h-2 w-2 rounded-full bg-mint-400" aria-hidden /> Possession: {possessionTeam}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 sm:justify-end">
              <div className="min-w-0 text-right">
                <p className="truncate text-lg font-bold text-white sm:text-2xl">{match.away_school.name}</p>
                <p className="text-xs text-white/70">(away)</p>
              </div>
              <CapBadge cap={7} home={false} />
            </div>
          </div>

          {/* Clock & game controls */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t border-white/10 pt-4">
            {!matchStarted ? (
              <ConsoleButton onClick={startMatch} tone="mint" icon={<Play className="h-4 w-4" aria-hidden />}>Start match</ConsoleButton>
            ) : (
              <>
                <ConsoleButton
                  onClick={() => applyClock(running ? stopClock(clock, nowMs()) : startClock(clock, nowMs()), running ? "paused" : "live")}
                  tone={running ? "neutral" : "green"}
                  icon={running ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                >
                  {running ? "Stop clock" : "Start clock"}
                </ConsoleButton>
                <ConsoleButton
                  onClick={() => applyClock(resetShotClock(clock, nowMs(), running))}
                  tone="neutral"
                  icon={<Timer className="h-4 w-4" aria-hidden />}
                >
                  Reset shot clock
                </ConsoleButton>
                <ConsoleButton
                  onClick={() => applyClock({ ...resetClock(clock, nowMs(), running), period: Math.min(clock.period + 1, match.periods) })}
                  tone="neutral"
                  icon={<RotateCcw className="h-4 w-4" aria-hidden />}
                >
                  Next period
                </ConsoleButton>
                <ConsoleButton
                  onClick={() => applyClock(clock, undefined, match.possession === "home" ? "away" : "home")}
                  tone="neutral"
                  icon={<ArrowLeftRight className="h-4 w-4" aria-hidden />}
                >
                  Toggle possession
                </ConsoleButton>
              </>
            )}
            <span className="ml-2 flex items-center gap-2">
              <StatusBadge status={match.status} verification={match.verification} />
              <Link to={`/matches/${match.id}`} className="text-xs text-white/75 hover:text-white hover:underline">
                {formatKickoff(match.scheduled_at).date} · public report
              </Link>
            </span>
          </div>
        </section>

        {/* Selector row */}
        <section aria-label="Team and cap selector" className="mt-4 grid gap-3 lg:grid-cols-[2fr_3fr]">
          <div className="grid grid-cols-2 gap-3">
            {(["home", "away"] as const).map((side) => {
              const school = side === "home" ? match.home_school : match.away_school;
              const active = selectedTeam === side;
              return (
                <button
                  key={side}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedTeam(side)}
                  className={cn(
                    "rounded-lg border px-4 py-3 text-left text-base font-semibold transition-all",
                    active
                      ? "border-mint-400 bg-mint-400/20 text-white shadow-[0_0_0_1px_theme(colors.mint.400)]"
                      : "border-white/15 bg-white/5 text-white/80 hover:bg-white/10 hover:text-white",
                  )}
                >
                  {school.name} <span className="text-xs font-normal text-white/70">({side})</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-white/15 bg-white/5 px-4 py-3">
            <Label className="shrink-0 text-sm text-white/90">Cap:</Label>
            <span className="font-data w-10 text-center text-2xl font-bold text-mint-400" aria-live="polite">{cap ?? "—"}</span>
            <div className="grid flex-1 grid-cols-7 gap-1.5">
              {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={cap === n}
                  aria-label={`Cap ${n}${n === 13 ? " (goalkeeper)" : ""}`}
                  onClick={() => setCap(cap === n ? null : n)}
                  className={cn(
                    "rounded border font-data text-sm font-bold transition-colors",
                    cap === n ? "border-mint-400 bg-mint-400 text-navy-950 font-bold" : "border-white/20 bg-black/40 text-white/90 hover:bg-white/10 hover:text-white",
                  )}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={cap === null}
                onClick={() => setCap(null)}
                className={cn(
                  "rounded border font-data text-sm font-bold transition-colors",
                  cap === null ? "border-mint-400 bg-mint-400 text-navy-950 font-bold" : "border-white/20 bg-black/40 text-white/90 hover:bg-white/10 hover:text-white",
                )}
              >
                C
              </button>
            </div>
          </div>
        </section>

        {/* Event sections: side-by-side so all categories fit onto the screen at the same time */}
        <section aria-label="Event buttons" className="mt-4 space-y-2">
          {!matchStarted && (
            <p className="rounded-lg border border-mint-500/30 bg-mint-500/10 px-4 py-2 text-xs text-mint-200">
              Start the match to enable event tagging.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {EVENT_CATEGORY_ORDER.filter((c) => c !== "control").map((cat) => (
              <fieldset
                key={cat}
                className="flex flex-col rounded-xl border border-white/10 bg-white/5 p-3 text-white shadow-xs"
              >
                <legend className="px-1 text-xs font-bold text-mint-400 uppercase tracking-wider">
                  {EVENT_CATEGORY_LABELS[cat]}
                </legend>
                <div className="mt-1.5 flex flex-col gap-1.5 flex-1 justify-start">
                  {(grouped.get(cat) ?? []).map((def) => {
                    const isGoal = !!def.scores;
                    return (
                      <button
                        key={def.type}
                        type="button"
                        disabled={!matchStarted || completed}
                        title={def.description}
                        onClick={() => void record(def.type)}
                        className={cn(
                          "flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 text-center leading-tight",
                          isGoal
                            ? "border-mint-400 bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold shadow-sm"
                            : def.category === "fouls"
                              ? "border-white/20 bg-black/40 text-white hover:border-red-400/60 hover:bg-red-500/20"
                              : "border-white/20 bg-black/40 text-white hover:bg-white/10",
                        )}
                      >
                        {isGoal ? "⌾" : def.category === "fouls" ? <Flag className="h-3 w-3 shrink-0" aria-hidden /> : def.category === "shooting" ? <Hand className="h-3 w-3 shrink-0" aria-hidden /> : null}
                        <span>{def.label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        </section>

        {/* Recent actions block moved to bottom of the page */}
        <section aria-label="Recent actions" className="mt-5 flex flex-col rounded-xl border border-white/15 bg-black/30 text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-bold text-white">Recent actions</h2>
              <span className="text-xs text-white/60 font-mono">
                ({feed.length} action{feed.length === 1 ? "" : "s"} logged)
              </span>
            </div>
            <div className="flex items-center gap-3">
              <select
                value={feedFilter}
                onChange={(e) => setFeedFilter(e.target.value as EventCategory | "all")}
                aria-label="Filter feed by category"
                className="rounded border border-white/25 bg-black/50 px-2.5 py-1 text-xs text-white"
              >
                <option value="all">All events</option>
                {EVENT_CATEGORY_ORDER.map((c) => (
                  <option key={c} value={c}>{EVENT_CATEGORY_LABELS[c]}</option>
                ))}
              </select>
              <Button
                size="sm"
                onClick={requestFinalise}
                disabled={busy || completed}
                className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300 shadow-sm text-xs px-3.5 py-1.5 h-8"
              >
                {completed ? "Match finalised" : "Finalise match"}
              </Button>
            </div>
          </div>
          {pending.length > 0 && (
            <div className="border-b border-mint-500/30 bg-mint-500/10 px-4 py-2 text-xs text-mint-200">
              {pending.length} action(s) queued offline (oldest first: {eventDef(pending[0].input.event_type).label}). They retry every few seconds and are never lost.
            </div>
          )}
          <div className="max-h-[300px] flex-1 overflow-y-auto">
            {feed.length === 0 && pending.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-white/70">No actions recorded yet. Tag events using the category panels above.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#0B1D12]">
                  <tr className="text-left text-[11px] uppercase tracking-wider text-white/80 font-bold border-b border-white/10">
                    <th scope="col" className="px-3 py-2 font-bold">Time</th>
                    <th scope="col" className="px-2 py-2 font-bold">Q</th>
                    <th scope="col" className="px-2 py-2 font-bold">Cap</th>
                    <th scope="col" className="px-2 py-2 font-bold">Event</th>
                    <th scope="col" className="px-2 py-2 font-bold">Team</th>
                    <th scope="col" className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-white">
                  {pending.slice().reverse().map((p) => (
                    <tr key={p.input.id} className="bg-mint-500/15 text-white">
                      <td className="px-3 py-1.5 font-data">{formatClock(p.input.game_clock_ms)}</td>
                      <td className="px-2 py-1.5 font-data">Q{p.input.period}</td>
                      <td className="px-2 py-1.5 font-data">{p.input.player_cap ? `#${p.input.player_cap}` : "—"}</td>
                      <td className="px-2 py-1.5">{eventDef(p.input.event_type).label} <span className="text-xs text-mint-300">· queued</span></td>
                      <td className="px-2 py-1.5 text-white/80">{teamNameOf(match, p.input.team_id)}</td>
                      <td className="px-2 py-1.5 text-right text-xs text-white/60">retrying…</td>
                    </tr>
                  ))}
                  {feed.slice(0, 30).map((e) => (
                    <tr key={e.id} className="text-white hover:bg-white/5">
                      <td className="px-3 py-1.5 font-data">{formatClock(e.game_clock_ms)}</td>
                      <td className="px-2 py-1.5 font-data">Q{e.period}</td>
                      <td className="px-2 py-1.5 font-data">{e.player_cap ? `#${e.player_cap}` : "—"}</td>
                      <td className="px-2 py-1.5">
                        <span className={cn(eventDef(e.event_type).scores && "font-bold text-mint-300")}>{eventDef(e.event_type).label}</span>
                      </td>
                      <td className="px-2 py-1.5 text-white/80">{teamNameOf(match, e.team_id)}</td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => setUndoTarget(e)}
                          className="rounded border border-white/20 px-2 py-0.5 text-xs text-white hover:bg-white/10"
                        >
                          <Undo2 className="mr-1 inline h-3 w-3" aria-hidden />Undo
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {completed && (
            <div className="border-t border-white/10 px-4 py-2 text-xs text-center text-white/80 flex items-center justify-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              Finalised — corrections require an administrator via verification review.
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-6">
          <p className="font-semibold text-white">
            {match.home_school.name} {match.home_score} — {match.away_score} {match.away_school.name}
          </p>
          <p className="text-xs text-white/70">Live scoring · Veldt Polo</p>
        </div>
      </footer>

      {/* Undo reason dialog */}
      {undoTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Undo action">
          <div className="w-full max-w-md rounded-xl border border-navy-700 bg-navy-950 p-6 shadow-2xl text-white">
            <h2 className="text-lg font-bold text-white">Undo: {eventDef(undoTarget.event_type).label}</h2>
            <p className="mt-1 text-sm text-white/80">
              Q{undoTarget.period} · {formatClock(undoTarget.game_clock_ms)} · {teamNameOf(match, undoTarget.team_id)}
              {eventDef(undoTarget.event_type).scores && " — this reverses the goal and corrects the score."}
            </p>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="undo-reason" className="text-white/90">Correction reason (required, recorded in the audit log)</Label>
              <Textarea
                id="undo-reason"
                value={undoReason}
                onChange={(e) => setUndoReason(e.target.value)}
                placeholder="e.g. tagged wrong team; goal was actually #9"
                rows={3}
                className="border-navy-700 bg-black/40 text-white placeholder:text-white/40"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => setUndoTarget(null)}>
                Cancel
              </Button>
              <Button onClick={doUndo} disabled={busy} className="bg-mint-400 font-semibold text-navy-950 hover:bg-mint-300">
                Undo action
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Finalise match confirmation modal */}
      {finaliseModalOpen && match && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Confirm Finalise Match">
          <div className="w-full max-w-lg rounded-xl border border-mint-500/40 bg-navy-950 p-6 shadow-2xl text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint-500/20 text-mint-400 border border-mint-400/30">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Finalise &amp; Certify Match</h2>
                <p className="text-xs text-mint-300 font-mono">{match.tournament_name || "Official Tournament Fixture"}</p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between text-base font-bold">
                <span>{match.home_school.name}</span>
                <span className="font-data text-2xl text-mint-400">{match.home_score}</span>
              </div>
              <div className="my-1 text-center text-xs text-white/40 uppercase tracking-widest font-mono">versus</div>
              <div className="flex items-center justify-between text-base font-bold">
                <span>{match.away_school.name}</span>
                <span className="font-data text-2xl text-mint-400">{match.away_score}</span>
              </div>

              <div className="mt-3 border-t border-white/10 pt-3 flex items-center justify-between text-xs">
                <span className="text-white/70">Points Awarded:</span>
                <span className="rounded bg-mint-500/20 px-2.5 py-1 font-bold text-mint-300">
                  {match.home_score > match.away_score
                    ? `${match.home_school.name} +3 PTS`
                    : match.away_score > match.home_score
                    ? `${match.away_school.name} +3 PTS`
                    : "Draw (1 PT Each)"}
                </span>
              </div>
            </div>

            <p className="mt-4 text-xs text-white/70 leading-relaxed">
              Finalising will certify this result, award pool points, advance playoff seeds, and immediately direct you to the official scoresheet and next scheduled fixture.
            </p>

            <div className="mt-6 flex justify-end gap-2.5">
              <Button
                variant="outline"
                className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
                onClick={() => setFinaliseModalOpen(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                onClick={executeFinalise}
                disabled={busy}
                className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300 shadow-md"
              >
                {busy ? "Finalising..." : "Confirm & Finalise Match"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- helpers ---------- */

function localNewer(a: MatchView, b: Match): boolean {
  return Date.parse(a.updated_at) > Date.parse(b.updated_at);
}

function pendingDirty(server: Match, local: MatchView): boolean {
  return Date.parse(server.updated_at) > Date.parse(local.updated_at) && !localNewer(local, server);
}

function opponentTeamId(match: MatchView, teamId: string): string {
  return teamId === match.home_team_id ? match.away_team_id : match.home_team_id;
}

function teamNameOf(match: MatchView, teamId: string | null): string {
  if (!teamId) return "—";
  if (teamId === match.home_team_id) return match.home_school.name;
  if (teamId === match.away_team_id) return match.away_school.name;
  return "—";
}

function CapBadge({ cap, home }: { cap: number; home: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 font-data text-lg font-bold",
        home ? "border-white/80 bg-white/10 text-white" : "border-mint-400 bg-mint-400/20 text-mint-300",
      )}
    >
      {cap}
    </span>
  );
}

function ConsoleButton({
  onClick, tone, icon, children,
}: { onClick: () => void; tone: "mint" | "green" | "neutral"; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Button
      size="sm"
      onClick={onClick}
      className={cn(
        "gap-1.5 font-semibold",
        tone === "mint" && "bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold",
        tone === "green" && "bg-forest-600 text-white hover:bg-forest-500",
        tone === "neutral" && "border border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white",
      )}
    >
      {icon}
      {children}
    </Button>
  );
}
