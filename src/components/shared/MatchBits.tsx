import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { MatchStatus, MatchView } from "@/lib/domain/types";
import { formatClock, periodRemainingMs } from "@/lib/domain/clock";
import { useNow } from "@/lib/hooks/useNow";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, verification }: { status: MatchStatus; verification?: string }) {
  const map: Record<MatchStatus, { label: string; cls: string; live?: boolean }> = {
    live: { label: "Live", cls: "bg-mint-400 text-navy-950 font-bold shadow-sm", live: true },
    paused: { label: "Paused", cls: "bg-mint-500/15 text-mint-900 border border-mint-500/30" },
    scheduled: { label: "Scheduled", cls: "bg-forest-50 text-forest-700 border border-forest-200" },
    completed: { label: "Full time", cls: "bg-navy-800 text-cream" },
    abandoned: { label: "Abandoned", cls: "bg-red-100 text-red-800" },
    postponed: { label: "Postponed", cls: "bg-cream-deep text-navy-800" },
  };
  const s = map[status];
  return (
    <span className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider">
      {s.live && <span className="h-2 w-2 rounded-full bg-mint-500 animate-pulse-live" aria-hidden />}
      <span className={cn("rounded px-2 py-0.5", s.cls)}>{s.label}</span>
      {status === "completed" && verification === "disputed" && (
        <span className="rounded bg-red-100 px-2 py-0.5 text-red-800">Disputed</span>
      )}
      {status === "completed" && verification === "unverified" && (
        <span className="rounded bg-cream-deep px-2 py-0.5 text-navy-800">Unverified</span>
      )}
    </span>
  );
}

export { StatusBadge as MatchStatusBadge };

export function formatKickoff(isoDate: string): { date: string; time: string } {
  const d = new Date(isoDate);
  return {
    date: d.toLocaleDateString("en-ZA", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" }),
    time: d.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" }),
  };
}

/** Live match card used on the homepage and /live. */
export function LiveMatchCard({ match }: { match: MatchView }) {
  const now = useNow(500);
  const remaining = periodRemainingMs(match, match.clock, now);
  return (
    <Link
      to={`/matches/${match.id}`}
      className="group flex items-center justify-between gap-3 rounded-lg border border-navy-900/15 bg-white p-4 sm:gap-4 sm:p-5 shadow-sm transition-shadow hover:shadow-md hover:border-mint-500/40"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-mint-600 shrink-0">
            <span className="h-2 w-2 rounded-full bg-mint-500 animate-pulse-live" aria-hidden />
            Live
          </span>
          <span className="truncate text-muted-foreground">{match.round ?? match.tournament_name}</span>
        </div>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
          <p className="min-w-0 truncate text-left text-xs font-semibold text-navy-950 sm:text-base">{match.home_school.name}</p>
          <p className="shrink-0 font-data text-xl font-bold tabular-nums text-navy-950 sm:text-3xl">
            {match.home_score}<span className="mx-1 text-navy-300 sm:mx-2">—</span>{match.away_score}
          </p>
          <p className="min-w-0 truncate text-right text-xs font-semibold text-navy-950 sm:text-base">{match.away_school.name}</p>
        </div>
        <p className="mt-2 text-center font-data text-xs text-navy-600">
          Q{match.clock.period} · {formatClock(remaining)}
        </p>
      </div>
      <ArrowRight className="h-5 w-5 shrink-0 text-mint-600 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

/** Mobile card layout for fixtures & results so scores and school names never overflow narrow viewports. */
export function MatchMobileCard({ match, showCompetition = true }: { match: MatchView; showCompetition?: boolean }) {
  const kickoff = formatKickoff(match.scheduled_at);
  const isResult = match.status === "completed" || match.status === "live" || match.status === "paused";
  const homeWin = match.home_score > match.away_score;
  const awayWin = match.away_score > match.home_score;

  return (
    <div className="py-3.5 px-1 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-xs text-muted-foreground truncate">
          <span className="font-data font-medium text-forest-900">{kickoff.date}</span>
          {showCompetition && match.tournament_name ? (
            <>
              <span className="mx-1.5">·</span>
              <span>{match.tournament_name}</span>
            </>
          ) : match.round ? (
            <>
              <span className="mx-1.5">·</span>
              <span>{match.round}</span>
            </>
          ) : null}
        </div>
        <Link to={`/matches/${match.id}`} className="shrink-0">
          <StatusBadge status={match.status} verification={match.verification} />
        </Link>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5">
        <Link
          to={`/schools/${match.home_school.slug}`}
          className={cn(
            "min-w-0 text-left text-sm leading-snug break-words hover:underline",
            isResult && homeWin ? "font-bold text-forest-800" : isResult ? "font-medium text-forest-950/75" : "font-semibold text-forest-950",
          )}
        >
          {match.home_school.name}
        </Link>

        <Link
          to={`/matches/${match.id}`}
          className="inline-flex min-h-[36px] min-w-[64px] shrink-0 items-center justify-center rounded-md border border-forest-600/15 bg-cream/70 px-2.5 py-1 font-data text-sm font-extrabold tabular-nums text-navy-950 hover:border-mint-500/50"
        >
          {isResult ? `${match.home_score} – ${match.away_score}` : kickoff.time}
        </Link>

        <Link
          to={`/schools/${match.away_school.slug}`}
          className={cn(
            "min-w-0 text-right text-sm leading-snug break-words hover:underline",
            isResult && awayWin ? "font-bold text-forest-800" : isResult ? "font-medium text-forest-950/75" : "font-semibold text-forest-950",
          )}
        >
          {match.away_school.name}
        </Link>
      </div>

      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="truncate">{match.venue || "Venue TBC"}</span>
        <Link to={`/matches/${match.id}`} className="font-semibold text-forest-700 hover:underline shrink-0 ml-2">
          {isResult ? "Match report →" : "Match details →"}
        </Link>
      </div>
    </div>
  );
}

/** Compact table row for fixtures & results. */
export function MatchRow({ match, showCompetition = true, dark = false }: { match: MatchView; showCompetition?: boolean; dark?: boolean }) {
  const kickoff = formatKickoff(match.scheduled_at);
  const isResult = match.status === "completed" || match.status === "live" || match.status === "paused";
  const homeWin = match.home_score > match.away_score;
  const awayWin = match.away_score > match.home_score;
  const border = dark ? "border-white/10" : "border-cream-deep";
  const hover = dark ? "hover:bg-white/10" : "hover:bg-forest-50/60";
  const muted = dark ? "text-white/75" : "text-muted-foreground";
  const winCls = dark ? "text-white font-bold" : "text-forest-800";
  const otherCls = dark ? "text-white/80" : "text-forest-950/70";
  return (
    <tr className={cn("last:border-0", border, hover)}>
      <td className={cn("whitespace-nowrap py-2.5 pl-2 pr-3 font-data text-xs", muted)}>{kickoff.date}</td>
      {showCompetition ? null : (
        <td className={cn("hidden whitespace-nowrap py-2.5 pr-3 font-data text-xs sm:table-cell", muted)}>{kickoff.time}</td>
      )}
      <td className={cn("py-2.5 pr-3 text-sm font-medium", isResult && homeWin && winCls, isResult && !homeWin && otherCls, dark ? "text-white" : "text-forest-950")}>
        <Link to={`/schools/${match.home_school.slug}`} className="hover:underline">{match.home_school.name}</Link>
      </td>
      <td className={cn("whitespace-nowrap px-2 py-2.5 text-center font-data text-sm font-bold tabular-nums", dark ? "text-white" : "text-forest-950")}>
        {isResult ? `${match.home_score} – ${match.away_score}` : kickoff.time}
      </td>
      <td className={cn("py-2.5 pr-3 text-sm font-medium", isResult && awayWin && winCls, isResult && !awayWin && otherCls, dark ? "text-white" : "text-forest-950")}>
        <Link to={`/schools/${match.away_school.slug}`} className="hover:underline">{match.away_school.name}</Link>
      </td>
      {showCompetition && <td className={cn("hidden py-2.5 pr-3 text-xs md:table-cell", muted)}>{match.tournament_name}</td>}
      <td className="py-2.5 pr-2 text-right">
        <Link to={`/matches/${match.id}`} className="inline-flex">
          <StatusBadge status={match.status} verification={match.verification} />
        </Link>
      </td>
    </tr>
  );
}
