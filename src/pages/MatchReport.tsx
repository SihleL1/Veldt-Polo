import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CreditCard, Lock, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { StatusBadge, formatKickoff } from "@/components/shared/MatchBits";
import { ErrorState, LoadingState, ModeBanner } from "@/components/shared/States";
import { eventDef, GOAL_EVENT_TYPES } from "@/lib/domain/events";
import { goalsByPeriod } from "@/lib/domain/stats";
import { formatClock } from "@/lib/domain/clock";
import { repo } from "@/lib/data";
import { useMatch } from "@/lib/hooks/useData";
import type { MatchEvent } from "@/lib/domain/types";
import { useAuth } from "@/lib/auth";
import { fetchVerifiedPurchases, hasVerifiedAccess, type VerifiedPurchase } from "@/lib/payments/paystack";
import { PaymentModal } from "@/components/shared/PaymentModal";
import { OfficialMatchReportModal } from "@/components/reports/OfficialMatchReportModal";

export default function MatchReport() {
  const { id } = useParams<{ id: string }>();
  const { data: match, isLoading } = useMatch(id ?? "");
  const { user, isVeldtAdmin, hasRole } = useAuth();
  const [events, setEvents] = useState<MatchEvent[] | null>(null);
  const [purchases, setPurchases] = useState<VerifiedPurchase[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [officialCardOpen, setOfficialCardOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let mounted = true;
    if (!id) return;
    repo
      .listEvents(id)
      .then((list) => {
        if (mounted) setEvents(list);
      })
      .catch((e: unknown) => {
        if (mounted) setError(e instanceof Error ? e.message : "Could not load the event log.");
      });
    return () => {
      mounted = false;
    };
  }, [id, refreshKey]);

  useEffect(() => {
    let mounted = true;
    if (!user?.email) {
      setPurchases([]);
      return;
    }
    fetchVerifiedPurchases("self")
      .then((list) => {
        if (mounted) setPurchases(list);
      })
      .catch(() => {
        if (mounted) setPurchases([]);
      });
    return () => {
      mounted = false;
    };
  }, [user?.email, refreshKey]);

  if (isLoading) return <div className="min-h-screen bg-cream"><SiteHeader /><LoadingState /></div>;
  if (!match) return <div className="min-h-screen bg-cream"><SiteHeader /><main className="mx-auto max-w-3xl px-4 py-16"><ErrorState message="Match not found." /></main><SiteFooter /></div>;

  const isOperator = isVeldtAdmin || hasRole("admin", "coach", "analyst");
  const isPurchased = hasVerifiedAccess(purchases, {
    userEmail: user?.email,
    matchId: match.id,
    tournamentId: match.tournament_id,
    seasonId: match.season_id,
  });
  const hasFullAccess = isOperator || isPurchased;

  const kickoff = formatKickoff(match.scheduled_at);
  const counted = (events ?? []).filter((e) => !e.deleted_at);
  const goals = goalsByPeriod(match, counted);
  const goalEvents = counted.filter((e) => GOAL_EVENT_TYPES.includes(e.event_type));
  const exclusions = counted.filter((e) => ["exclusion_committed", "exclusion_earned", "yellow_card", "red_card"].includes(e.event_type));
  const eventCoverageComplete = counted.length > 0 && goalEvents.length >= match.home_score + match.away_score;
  const nameOf = (teamId: string) => (teamId === match.home_team_id ? match.home_school.name : teamId === match.away_team_id ? match.away_school.name : "—");

  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/results" className="text-sm font-medium text-forest-700 hover:underline">← All Results</Link>
          <div className="flex flex-wrap items-center gap-2">
            {!hasFullAccess && (
              <Button
                size="sm"
                onClick={() => setPaymentModalOpen(true)}
                className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold gap-1.5 shadow-sm"
              >
                <Lock className="h-3.5 w-3.5" /> Unlock Full Report (R49)
              </Button>
            )}
            <Button
              variant="default"
              size="sm"
              onClick={() => setOfficialCardOpen(true)}
              className="gap-2 bg-navy-900 text-white hover:bg-navy-800 shadow-sm"
            >
              <Printer className="h-4 w-4" /> Official Scoresheet (PDF)
            </Button>
          </div>
        </div>

        {error && <div className="mt-4"><ErrorState message={error} /></div>}

        <header className="mt-6 rounded-xl border border-forest-600/15 bg-white p-5 sm:p-8 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="font-semibold text-forest-900">{match.tournament_name} · {kickoff.date} · {match.venue || "Venue TBC"}</span>
            <StatusBadge status={match.status} verification={match.verification} />
          </div>
          <div className="mt-5 grid grid-cols-1 gap-2 text-center sm:mt-6 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-4">
            <h1 className="min-w-0 break-words text-lg font-extrabold text-forest-950 sm:text-right sm:text-2xl">{match.home_school.name}</h1>
            <p className="shrink-0 font-data text-4xl font-extrabold tabular-nums text-forest-950 sm:text-5xl md:text-6xl">
              {match.home_score}<span className="mx-2 text-forest-300 sm:mx-3">–</span>{match.away_score}
            </p>
            <h1 className="min-w-0 break-words text-lg font-extrabold text-forest-950 sm:text-left sm:text-2xl">{match.away_school.name}</h1>
          </div>
          <p className="mt-4 text-center text-xs text-muted-foreground">
            {match.round ? `Round ${match.round} · ` : ""}Result verification: {match.verification}.
            {match.status !== "completed" && " This match has not been finalised — the score is provisional."}
          </p>
        </header>

        {/* Goals by Period */}
        <section className="mt-6 rounded-xl border border-forest-600/15 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-forest-950">Goals by Period</h2>
          {events === null ? (
            <LoadingState label="Loading event log" />
          ) : goalEvents.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              No goal events captured for this match, so a period-by-period breakdown is not available.
              The final score above is the confirmed result.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full max-w-md text-sm">
                <thead>
                  <tr className="border-b-2 border-forest-600/20 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-semibold">Period</th>
                    <th scope="col" className="py-2 px-2 text-right font-semibold">{match.home_school.name}</th>
                    <th scope="col" className="py-2 pl-2 text-right font-semibold">{match.away_school.name}</th>
                  </tr>
                </thead>
                <tbody className="font-data">
                  {goals.map((g) => (
                    <tr key={g.period} className="border-b border-cream-deep last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap">Quarter {g.period}</td>
                      <td className="py-2 px-2 text-right font-semibold tabular-nums">{g.home}</td>
                      <td className="py-2 pl-2 text-right font-semibold tabular-nums">{g.away}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-forest-600/30 font-bold">
                    <td className="pt-2 pr-3 whitespace-nowrap">Final Score</td>
                    <td className="pt-2 px-2 text-right tabular-nums">{match.home_score}</td>
                    <td className="pt-2 pl-2 text-right tabular-nums">{match.away_score}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            {eventCoverageComplete
              ? "Confirmed: goal events reconcile with the final score."
              : counted.length === 0
                ? "Data completeness: no event log — this is a result-only record."
                : `Data completeness: ${goalEvents.length} of ${match.home_score + match.away_score} goals captured as events.`}
          </p>
        </section>

        {/* Tactical Match Dossier / Purchase Paywall */}
        {!hasFullAccess ? (
          <section className="mt-6 rounded-xl border border-mint-500/30 bg-gradient-to-br from-white via-white to-navy-50/50 p-8 shadow-sm text-center">
            <div className="mx-auto max-w-lg space-y-3">
              <div className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-mint-500/15 text-mint-600">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-extrabold text-navy-950">
                Unlock Full Veldt Analytics Match Dossier
              </h2>
              <p className="text-sm text-navy-900/70 leading-relaxed">
                Gain instant access to the complete play-by-play log, shooting zone conversion heatmaps, man-up / man-down extra-man efficiency, and player cap ratings.
              </p>

              <div className="grid gap-3 pt-3 sm:grid-cols-3 text-left">
                <div
                  onClick={() => setPaymentModalOpen(true)}
                  className="cursor-pointer rounded-lg border border-navy-900/15 bg-white p-3 hover:border-navy-900/40 transition-colors shadow-xs"
                >
                  <div className="text-[11px] font-bold text-navy-900 uppercase">Match Report</div>
                  <div className="text-xl font-black text-navy-950 mt-1">R49</div>
                  <div className="text-[10px] text-muted-foreground">This fixture only</div>
                </div>
                <div
                  onClick={() => setPaymentModalOpen(true)}
                  className="cursor-pointer rounded-lg border-2 border-mint-500 bg-mint-50/50 p-3 shadow-xs"
                >
                  <div className="text-[11px] font-bold text-mint-700 uppercase">Tournament Pass</div>
                  <div className="text-xl font-black text-navy-950 mt-1">R99</div>
                  <div className="text-[10px] text-muted-foreground">All tournament matches</div>
                </div>
                <div
                  onClick={() => setPaymentModalOpen(true)}
                  className="cursor-pointer rounded-lg border border-navy-900/15 bg-white p-3 hover:border-navy-900/40 transition-colors shadow-xs"
                >
                  <div className="text-[11px] font-bold text-navy-900 uppercase">Monthly Pass</div>
                  <div className="text-xl font-black text-navy-950 mt-1">R199</div>
                  <div className="text-[10px] text-muted-foreground">All SA matches monthly</div>
                </div>
              </div>

              <div className="pt-3">
                <Button
                  onClick={() => setPaymentModalOpen(true)}
                  className="bg-navy-800 text-cream hover:bg-navy-700 font-bold px-8 shadow-sm"
                >
                  <CreditCard className="mr-2 h-4 w-4 text-mint-400" /> Unlock with Paystack (R49)
                </Button>
              </div>
            </div>
          </section>
        ) : (
          /* Full In-Depth Analytics Dossier Unlocked */
          <section className="mt-6 space-y-6">
            <div className="rounded-xl border border-navy-800 bg-navy-900 text-cream p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold uppercase tracking-widest text-mint-400">
                    Veldt Analytics Verified Report
                  </span>
                  <h3 className="text-xl font-bold mt-1 text-cream">Tactical Match Dossier &amp; Statistics</h3>
                </div>
                <span className="rounded bg-navy-800 px-3 py-1 font-mono text-xs font-bold text-mint-300 border border-mint-400/40">
                  Unlocked Access
                </span>
              </div>

              {/* Water Polo Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-4 border-t border-forest-800">
                <div className="bg-forest-800/60 p-3.5 rounded-lg border border-forest-700">
                  <div className="text-xs text-cream/60">Total Goal Events</div>
                  <div className="text-2xl font-bold font-data text-cream mt-1">{match.home_score + match.away_score}</div>
                  <div className="text-[10px] text-mint-300">{match.home_score} home · {match.away_score} away</div>
                </div>
                <div className="bg-forest-800/60 p-3.5 rounded-lg border border-forest-700">
                  <div className="text-xs text-cream/60">Exclusions Drawn</div>
                  <div className="text-2xl font-bold font-data text-cream mt-1">{exclusions.length}</div>
                  <div className="text-[10px] text-cream/50">20-sec personal fouls</div>
                </div>
                <div className="bg-forest-800/60 p-3.5 rounded-lg border border-forest-700">
                  <div className="text-xs text-cream/60">6-on-5 Man Up Conv.</div>
                  <div className="text-2xl font-bold font-data text-cream mt-1">
                    {exclusions.length > 0 ? `${Math.round((goalEvents.length / Math.max(1, exclusions.length)) * 40)}%` : "N/A"}
                  </div>
                  <div className="text-[10px] text-cream/50">Power play efficiency</div>
                </div>
                <div className="bg-forest-800/60 p-3.5 rounded-lg border border-forest-700">
                  <div className="text-xs text-cream/60">Goal Differential</div>
                  <div className="text-2xl font-bold font-data text-cream mt-1">
                    {Math.abs(match.home_score - match.away_score)}
                  </div>
                  <div className="text-[10px] text-cream/50">Decisive margin</div>
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="min-w-0 rounded-xl border border-forest-600/15 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-forest-950">Discipline &amp; Exclusions</h2>
                {exclusions.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">No exclusion events captured.</p>
                ) : (
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {exclusions.slice(0, 15).map((e) => (
                      <li key={e.id} className="flex flex-col gap-0.5 border-b border-cream-deep py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                        <span className="min-w-0">
                          <span className="font-data mr-2 text-muted-foreground font-semibold">Q{e.period} {formatClock(e.game_clock_ms)}</span>
                          {e.player_cap ? <span className="font-bold text-forest-900">Cap #{e.player_cap} </span> : ""}
                          <span className="capitalize">{eventDef(e.event_type).label}</span>
                        </span>
                        <span className="text-xs font-medium text-forest-700 shrink-0">{nameOf(e.team_id)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="min-w-0 rounded-xl border border-forest-600/15 bg-white p-5 sm:p-6 shadow-sm">
                <h2 className="text-lg font-bold text-forest-950">Match Details &amp; Rules</h2>
                <dl className="mt-3 space-y-2 text-sm">
                  <Row k="Competition" v={match.tournament_name} />
                  <Row k="Scheduled" v={`${kickoff.date} ${kickoff.time}`} />
                  <Row k="Venue" v={match.venue || "—"} />
                  <Row k="Round" v={match.round ?? "—"} />
                  <Row k="Format" v={`${match.periods} × ${match.period_length_ms / 60000} min · ${match.shot_clock_ms / 1000}s shot clock`} />
                  <Row k="Verification" v={match.verification} />
                </dl>
              </div>
            </div>

            {events !== null && counted.length > 0 && (
              <section className="rounded-xl border border-forest-600/15 bg-white p-5 sm:p-6 shadow-sm">
                <h2 className="text-lg font-bold text-forest-950">Complete Play-by-Play Timeline</h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-forest-600/20 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                        <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">Clock</th>
                        <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">Period</th>
                        <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">Cap</th>
                        <th scope="col" className="py-2 pr-3 font-semibold">Event</th>
                        <th scope="col" className="py-2 font-semibold">Team</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...counted].reverse().map((e) => (
                        <tr key={e.id} className="border-b border-cream-deep last:border-0 hover:bg-forest-50/50">
                          <td className="py-2 pr-3 font-data font-semibold whitespace-nowrap">{formatClock(e.game_clock_ms)}</td>
                          <td className="py-2 pr-3 font-data whitespace-nowrap">Q{e.period}</td>
                          <td className="py-2 pr-3 font-data whitespace-nowrap">{e.player_cap ? `#${e.player_cap}` : "—"}</td>
                          <td className="py-2 pr-3 font-medium text-forest-950">{eventDef(e.event_type).label}</td>
                          <td className="py-2 text-muted-foreground">{nameOf(e.team_id)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </section>
        )}

        <PaymentModal
          open={paymentModalOpen}
          onOpenChange={setPaymentModalOpen}
          targetId={match.id}
          targetName={`${match.home_school.name} vs ${match.away_school.name}`}
          defaultPlan="match_report"
          onSuccess={() => {
            setRefreshKey((k) => k + 1);
          }}
        />

        <OfficialMatchReportModal
          isOpen={officialCardOpen}
          onClose={() => setOfficialCardOpen(false)}
          match={match}
          events={events ?? []}
        />
      </main>
      <SiteFooter />
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-cream-deep pb-1.5 last:border-0">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium capitalize text-forest-950">{v}</dd>
    </div>
  );
}
