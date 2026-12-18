import { useState, useMemo, useEffect } from "react";
import { useParams, Link, useSearchParams, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Trophy,
  GitBranch,
  Calendar,
  Users,
  RefreshCw,
  CheckCircle2,
  ChevronRight,
  Shield,
  ArrowRight,
  Info,
  Clock,
  FileSpreadsheet,
  Printer,
  Play,
  X,
} from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { MatchMobileCard, MatchRow, MatchStatusBadge } from "@/components/shared/MatchBits";
import { SchoolLogo } from "@/components/shared/SchoolBadge";
import { EmptyState, ErrorState, LoadingState, ModeBanner, SectionHeader } from "@/components/shared/States";
import { categoryLabel, type MatchView, type MatchEvent } from "@/lib/domain/types";
import {
  useMatches,
  useMatch,
  useSeasons,
  useTournamentByParam,
  useEntries,
  useTournamentPoolStandings,
  qk,
} from "@/lib/hooks/useData";
import { repo } from "@/lib/data";
import { TournamentSummaryModal } from "@/components/reports/TournamentSummaryModal";
import { TournamentMasterArchiveModal } from "@/components/reports/TournamentMasterArchiveModal";
import { OfficialMatchReportModal } from "@/components/reports/OfficialMatchReportModal";

type TabKey = "standings" | "bracket" | "fixtures" | "teams";

export default function CompetitionDetail() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const justFinalizedId = searchParams.get("justFinalized");
  const tabParam = searchParams.get("tab") as TabKey | null;

  const [activeTab, setActiveTab] = useState<TabKey>("standings");
  const [fixtureStageFilter, setFixtureStageFilter] = useState<"all" | "pool" | "knockout">("all");
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [selectedReportMatch, setSelectedReportMatch] = useState<MatchView | null>(null);
  const [reportEvents, setReportEvents] = useState<MatchEvent[]>([]);
  const [advancementNotice, setAdvancementNotice] = useState<{
    count: number;
    messages: string[];
    timestamp: number;
  } | null>(null);

  useEffect(() => {
    if (tabParam && (tabParam === "standings" || tabParam === "bracket" || tabParam === "fixtures" || tabParam === "teams")) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const { data: t, isLoading, error } = useTournamentByParam(slug);
  const tournamentId = t?.id ?? "";

  const { data: matches, isLoading: lm } = useMatches(
    { tournamentId: tournamentId || undefined },
    { enabled: !!tournamentId },
  );
  const { data: entries, isLoading: le } = useEntries(tournamentId);
  const { data: pools, isLoading: lp } = useTournamentPoolStandings(tournamentId);
  const { data: seasons } = useSeasons();

  const { data: directFinalizedMatch } = useMatch(justFinalizedId ?? "");

  const justFinalizedMatch = useMemo(() => {
    if (!justFinalizedId) return null;
    return directFinalizedMatch || matches?.find((m) => m.id === justFinalizedId) || null;
  }, [justFinalizedId, directFinalizedMatch, matches]);

  const nextScheduledMatch = useMemo(() => {
    if (!matches) return null;
    return (
      matches
        .filter((m) => m.status === "scheduled" && m.id !== justFinalizedId)
        .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))[0] ?? null
    );
  }, [matches, justFinalizedId]);

  const handlePrintFinalizedReport = async () => {
    if (!justFinalizedMatch) return;
    setSelectedReportMatch(justFinalizedMatch);
    try {
      const evs = await repo.listEvents(justFinalizedMatch.id);
      setReportEvents(evs);
    } catch {
      setReportEvents([]);
    }
  };

  const handleLoadNextMatch = () => {
    if (nextScheduledMatch) {
      navigate(`/score/${nextScheduledMatch.id}`);
    } else {
      navigate("/score");
    }
  };

  const handleDismissFinalizedBanner = () => {
    searchParams.delete("justFinalized");
    setSearchParams(searchParams);
  };

  const seasonName = seasons?.find((s) => s.id === t?.season_id)?.name;

  const handleAutoAdvance = async () => {
    if (!tournamentId) return;
    setIsAdvancing(true);
    try {
      const result = await repo.autoAssignTournamentPlayoffs(tournamentId);
      // Invalidate relevant queries so UI refreshes with the updated seeded matches
      await queryClient.invalidateQueries({ queryKey: qk.matches({ tournamentId }) });
      await queryClient.invalidateQueries({ queryKey: qk.poolStandings(tournamentId) });
      await queryClient.invalidateQueries({ queryKey: ["tournament", slug] });
      setAdvancementNotice({
        count: result.updatedCount,
        messages: result.messages,
        timestamp: Date.now(),
      });
    } catch (err) {
      console.error("Auto advance error:", err);
    } finally {
      setIsAdvancing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-cream">
        <SiteHeader />
        <LoadingState />
      </div>
    );
  }

  if (error || !t) {
    return (
      <div className="min-h-screen bg-cream">
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 py-16">
          <ErrorState message="Competition not found." />
        </main>
        <SiteFooter />
      </div>
    );
  }

  const allMatches = matches ?? [];
  const sortedMatches = [...allMatches].sort((a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at));

  // Partition matches into Pool matches vs Playoff/Knockout matches
  const poolMatches = allMatches.filter((m) => !m.stage || m.stage === "pool" || (m.round && m.round.toLowerCase().startsWith("pool")));
  const playoffMatches = allMatches.filter((m) => m.stage && m.stage !== "pool" || (m.round && !m.round.toLowerCase().startsWith("pool") && !m.round.toLowerCase().startsWith("r")));

  const semiFinals = playoffMatches.filter(
    (m) => m.stage === "semi_final" || (m.round && m.round.toLowerCase().includes("semi-final") && !m.round.toLowerCase().includes("5th"))
  );
  const grandFinal = playoffMatches.find(
    (m) => m.stage === "final" || (m.round && (m.round.toLowerCase().includes("grand final") || m.round.toLowerCase() === "final"))
  );
  const bronzeFinal = playoffMatches.find(
    (m) => m.round && (m.round.toLowerCase().includes("bronze") || m.round.toLowerCase().includes("3rd/4th"))
  );
  const classificationMatches = playoffMatches.filter(
    (m) => m.stage === "playoff" && m.id !== bronzeFinal?.id && m.id !== grandFinal?.id && !semiFinals.some((s) => s.id === m.id)
  );

  const filteredFixtures = sortedMatches.filter((m) => {
    if (fixtureStageFilter === "all") return true;
    const isPool = !m.stage || m.stage === "pool" || (m.round && m.round.toLowerCase().startsWith("pool"));
    return fixtureStageFilter === "pool" ? isPool : !isPool;
  });

  const poolNames = pools ? Object.keys(pools).sort() : [];

  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main>
        {/* Tournament Hero Header */}
        <section className="border-b border-forest-600/15 bg-forest-700 text-cream">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.25em] text-mint-300">
                    {t.province || "South Africa"}
                  </span>
                  <span className="text-cream/40">·</span>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-cream/70">
                    {seasonName || "2026 Season"}
                  </span>
                  <span className="text-cream/40">·</span>
                  <span className="rounded bg-mint-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-mint-200">
                    {t.status === "completed" ? "Completed" : t.status === "active" ? "In Progress" : "Scheduled"}
                  </span>
                </div>
                <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl text-cream">
                  {t.name}
                </h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-cream/80">
                  <span>{categoryLabel(t.category)}</span>
                  <span>·</span>
                  <span>{t.venue}</span>
                  <span>·</span>
                  <span>
                    {new Date(t.start_date).toLocaleDateString("en-ZA", { day: "numeric", month: "short" })} –{" "}
                    {new Date(t.end_date).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                </p>
              </div>

              {/* Tournament Quick Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setArchiveModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-mint-400 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-navy-950 shadow-md transition hover:bg-mint-300 active:scale-95"
                  title="Generate multi-page certified tournament results book, podium honours, and complete fixture archive"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Results Book (PDF Archive)
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-cream/30 bg-forest-800/80 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-cream shadow-md transition hover:bg-forest-800 active:scale-95"
                  title="Generate printable official tournament director sheet and final standings summary"
                >
                  <Printer className="h-4 w-4 text-mint-300" />
                  Official Summary
                </button>
                <button
                  type="button"
                  onClick={handleAutoAdvance}
                  disabled={isAdvancing}
                  className="inline-flex items-center gap-2 rounded-lg bg-mint-400 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-navy-950 shadow-md transition hover:bg-mint-300 active:scale-95 disabled:opacity-50"
                  title="Evaluates pool standings and match results to automatically assign qualified teams into playoff and final slots"
                >
                  <GitBranch className={`h-4 w-4 ${isAdvancing ? "animate-spin" : ""}`} />
                  {isAdvancing ? "Assigning Teams..." : "Auto-Advance & Seed Playoffs"}
                </button>
              </div>
            </div>

            {/* Advancement Notice Toast Banner */}
            {advancementNotice && (
              <div className="mt-6 rounded-lg border border-mint-400/30 bg-forest-800/80 p-4 text-xs shadow-inner">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-mint-300" />
                  <div className="flex-1 space-y-1">
                    <p className="font-semibold text-mint-200">
                      {advancementNotice.count > 0
                        ? `Auto-seeding completed: ${advancementNotice.count} playoff slot(s) updated with qualified teams!`
                        : "Playoff brackets are already fully up to date based on the latest standings and match results."}
                    </p>
                    {advancementNotice.messages.length > 0 && (
                      <ul className="list-inside list-disc space-y-0.5 text-cream/80">
                        {advancementNotice.messages.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Post-Finalization Action Bar */}
            {justFinalizedMatch && (
              <div className="mt-6 rounded-xl border border-emerald-400/40 bg-gradient-to-r from-emerald-950/95 via-forest-900/95 to-forest-850 p-5 shadow-lg text-cream animate-in fade-in slide-in-from-top-2 duration-300">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-400/30">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          Match Result Finalised &amp; Certified
                        </span>
                        <span className="text-cream/40">·</span>
                        <span className="text-[11px] text-cream/70 font-mono">
                          Points &amp; Brackets Updated
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3">
                        <span className="text-base font-extrabold text-white">
                          {justFinalizedMatch.home_school?.name} {justFinalizedMatch.home_score} – {justFinalizedMatch.away_score} {justFinalizedMatch.away_school?.name}
                        </span>
                        <span className="rounded bg-emerald-500/30 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                          {justFinalizedMatch.home_score > justFinalizedMatch.away_score
                            ? `${justFinalizedMatch.home_school?.name} +3 PTS`
                            : justFinalizedMatch.away_score > justFinalizedMatch.home_score
                            ? `${justFinalizedMatch.away_school?.name} +3 PTS`
                            : "Draw (1 PT Each)"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-cream/80">
                        Pool standings and playoff fixtures have been automatically recalculated and updated below.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={handlePrintFinalizedReport}
                      className="inline-flex items-center gap-2 rounded-lg bg-navy-900 border border-cream/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-navy-850 active:scale-95"
                      title="Print or export official PDF match card"
                    >
                      <Printer className="h-4 w-4 text-mint-400" />
                      Print Scoresheet (PDF)
                    </button>

                    <button
                      type="button"
                      onClick={() => setArchiveModalOpen(true)}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600/30 border border-emerald-400/40 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-emerald-100 shadow-sm transition hover:bg-emerald-600/50 active:scale-95"
                      title="Open full multi-page tournament results book and statistics archive"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-emerald-300" />
                      Results Book (PDF)
                    </button>

                    <button
                      type="button"
                      onClick={handleLoadNextMatch}
                      className="inline-flex items-center gap-2 rounded-lg bg-mint-400 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-navy-950 shadow-md transition hover:bg-mint-300 active:scale-95"
                      title="Load the next scheduled match on the pool deck"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      {nextScheduledMatch ? "Load Next Match" : "Scorekeeper Console"}
                    </button>

                    <button
                      type="button"
                      onClick={handleDismissFinalizedBanner}
                      className="p-2 text-cream/60 hover:text-white transition rounded-md hover:bg-white/10"
                      title="Dismiss banner"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Navigation Tabs Bar */}
            <div className="mt-8 flex border-b border-cream/15 text-sm font-medium">
              <button
                type="button"
                onClick={() => setActiveTab("standings")}
                className={`flex items-center gap-2 border-b-2 px-4 py-3 font-semibold transition ${
                  activeTab === "standings"
                    ? "border-mint-300 text-mint-200"
                    : "border-transparent text-cream/70 hover:text-cream"
                }`}
              >
                <Trophy className="h-4 w-4" />
                Pool Standings
                {poolNames.length > 0 && (
                  <span className="rounded-full bg-forest-800 px-2 py-0.5 text-[10px] text-mint-300">
                    {poolNames.length} Pools
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("bracket")}
                className={`flex items-center gap-2 border-b-2 px-4 py-3 font-semibold transition ${
                  activeTab === "bracket"
                    ? "border-mint-300 text-mint-200"
                    : "border-transparent text-cream/70 hover:text-cream"
                }`}
              >
                <GitBranch className="h-4 w-4" />
                Playoffs & Bracket
                {playoffMatches.length > 0 && (
                  <span className="rounded-full bg-forest-800 px-2 py-0.5 text-[10px] text-cream/80">
                    {playoffMatches.length} Matches
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("fixtures")}
                className={`flex items-center gap-2 border-b-2 px-4 py-3 font-semibold transition ${
                  activeTab === "fixtures"
                    ? "border-mint-300 text-mint-200"
                    : "border-transparent text-cream/70 hover:text-cream"
                }`}
              >
                <Calendar className="h-4 w-4" />
                All Fixtures ({sortedMatches.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("teams")}
                className={`flex items-center gap-2 border-b-2 px-4 py-3 font-semibold transition ${
                  activeTab === "teams"
                    ? "border-mint-300 text-mint-200"
                    : "border-transparent text-cream/70 hover:text-cream"
                }`}
              >
                <Users className="h-4 w-4" />
                Teams ({entries?.length ?? 0})
              </button>
            </div>
          </div>
        </section>

        {/* Tab Content Section */}
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          {/* TAB 1: POOL STANDINGS */}
          {activeTab === "standings" && (
            <div className="space-y-10">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-forest-900">
                    Tournament Pool Group Standings
                  </h2>
                  <p className="mt-1 text-sm text-forest-700/80">
                    Points tracked across group stages. Top 2 teams per pool qualify for Cup Semi-Finals; 3rd & 4th advance to Classification Plate.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-forest-600/15 bg-white px-3 py-2 text-xs font-medium text-forest-800 shadow-sm">
                  <Info className="h-4 w-4 text-mint-600" />
                  <span>Win = 3 pts · Draw = 1 pt · Loss = 0 pts</span>
                </div>
              </div>

              {lp ? (
                <LoadingState />
              ) : poolNames.length === 0 ? (
                <EmptyState title="No pool standings available yet" sub="Pool standings compute as fixtures are completed." />
              ) : (
                <div className="space-y-10">
                  {poolNames.map((poolName) => {
                    const standingsList = pools![poolName];
                    return (
                      <div
                        key={poolName}
                        className="overflow-hidden rounded-xl border border-forest-600/20 bg-white shadow-sm"
                      >
                        <div className="flex items-center justify-between border-b border-forest-600/15 bg-forest-50 px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-forest-600 text-xs font-bold text-cream">
                              {poolName.replace("Pool ", "")}
                            </span>
                            <div>
                              <h3 className="text-base font-bold text-forest-900">{poolName}</h3>
                              <p className="text-xs text-forest-600/80">
                                {standingsList.length} Participating Schools
                              </p>
                            </div>
                          </div>
                          <span className="hidden text-xs text-muted-foreground sm:inline-block">
                            Tiebreakers: Pts → GD → GF → Head-to-Head
                          </span>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="border-b border-forest-600/10 bg-forest-50/50 text-[11px] font-bold uppercase tracking-wider text-forest-800/70">
                                <th scope="col" className="py-3 pl-6 pr-2 text-center w-12">Pos</th>
                                <th scope="col" className="py-3 px-4">School & Team</th>
                                <th scope="col" className="py-3 px-3 text-center">P</th>
                                <th scope="col" className="py-3 px-3 text-center">W</th>
                                <th scope="col" className="py-3 px-3 text-center">D</th>
                                <th scope="col" className="py-3 px-3 text-center">L</th>
                                <th scope="col" className="py-3 px-3 text-center">GF</th>
                                <th scope="col" className="py-3 px-3 text-center">GA</th>
                                <th scope="col" className="py-3 px-3 text-center">GD</th>
                                <th scope="col" className="py-3 px-4 text-center font-extrabold text-forest-900">Pts</th>
                                <th scope="col" className="py-3 px-4 text-center">Form</th>
                                <th scope="col" className="py-3 pl-4 pr-6 text-right">Qualification</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-forest-600/10">
                              {standingsList.map((row) => {
                                const isCup = row.position <= 2;
                                const gdPrefix = row.goal_difference > 0 ? "+" : "";
                                return (
                                  <tr
                                    key={row.team_id}
                                    className={`transition-colors hover:bg-forest-50/40 ${
                                      isCup ? "bg-emerald-50/30" : ""
                                    }`}
                                  >
                                    <td className="py-3.5 pl-6 pr-2 text-center font-mono font-bold text-forest-900">
                                      <span
                                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ${
                                          row.position === 1
                                            ? "bg-amber-400 text-forest-950 shadow-sm"
                                            : row.position === 2
                                            ? "bg-slate-200 text-forest-900"
                                            : "text-forest-600"
                                        }`}
                                      >
                                        {row.position}
                                      </span>
                                    </td>
                                    <td className="py-3.5 px-4 font-semibold text-forest-950">
                                      <Link
                                        to={`/schools/${row.school_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                                        className="group inline-flex items-center gap-3 hover:text-forest-600"
                                      >
                                        <SchoolLogo
                                          schoolName={row.school_name}
                                          logoUrl={row.school_logo_url}
                                          className="h-7 w-7 rounded border border-forest-600/20 bg-white p-0.5 shadow-xs"
                                        />
                                        <div>
                                          <span className="font-bold text-forest-950 group-hover:underline">
                                            {row.school_name}
                                          </span>
                                          <span className="block text-[11px] font-normal text-muted-foreground">
                                            {row.team_name}
                                          </span>
                                        </div>
                                      </Link>
                                    </td>
                                    <td className="py-3.5 px-3 text-center font-mono text-xs">{row.played}</td>
                                    <td className="py-3.5 px-3 text-center font-mono text-xs font-semibold text-emerald-700">{row.won}</td>
                                    <td className="py-3.5 px-3 text-center font-mono text-xs text-muted-foreground">{row.drawn}</td>
                                    <td className="py-3.5 px-3 text-center font-mono text-xs text-rose-700">{row.lost}</td>
                                    <td className="py-3.5 px-3 text-center font-mono text-xs">{row.goals_for}</td>
                                    <td className="py-3.5 px-3 text-center font-mono text-xs">{row.goals_against}</td>
                                    <td className={`py-3.5 px-3 text-center font-mono text-xs font-bold ${
                                      row.goal_difference > 0
                                        ? "text-emerald-700"
                                        : row.goal_difference < 0
                                        ? "text-rose-600"
                                        : "text-muted-foreground"
                                    }`}>
                                      {gdPrefix}{row.goal_difference}
                                    </td>
                                    <td className="py-3.5 px-4 text-center font-mono text-sm font-extrabold text-forest-900">
                                      {row.points}
                                    </td>
                                    <td className="py-3.5 px-4 text-center">
                                      <div className="flex items-center justify-center gap-1">
                                        {row.form.length === 0 ? (
                                          <span className="text-[11px] text-muted-foreground">—</span>
                                        ) : (
                                          row.form.map((res, i) => (
                                            <span
                                              key={i}
                                              className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-xs ${
                                                res === "W"
                                                  ? "bg-emerald-600"
                                                  : res === "D"
                                                  ? "bg-amber-500"
                                                  : "bg-rose-500"
                                              }`}
                                            >
                                              {res}
                                            </span>
                                          ))
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-3.5 pl-4 pr-6 text-right">
                                      <span
                                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                          isCup
                                            ? "border border-emerald-600/30 bg-emerald-50 text-emerald-800"
                                            : "border border-slate-300 bg-slate-50 text-slate-700"
                                        }`}
                                      >
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full ${
                                            isCup ? "bg-emerald-600" : "bg-slate-400"
                                          }`}
                                        />
                                        {row.qualification_label || (isCup ? "Cup Semi-Finals" : "Classification")}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PLAYOFFS & BRACKETS */}
          {activeTab === "bracket" && (
            <div className="space-y-10">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-forest-900">
                    Knockout Stages & Championship Progression
                  </h2>
                  <p className="mt-1 text-sm text-forest-700/80">
                    Fixtures automatically seeded based on pool standings (e.g. 1st Pool A vs 2nd Pool B) and match outcomes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAutoAdvance}
                  disabled={isAdvancing}
                  className="inline-flex items-center gap-2 rounded-lg border border-forest-600/20 bg-white px-3.5 py-2 text-xs font-bold text-forest-900 shadow-sm transition hover:bg-forest-50 active:scale-95 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isAdvancing ? "animate-spin" : ""}`} />
                  Refresh Seeding
                </button>
              </div>

              {playoffMatches.length === 0 ? (
                <EmptyState title="No knockout fixtures published" sub="Playoff fixtures will appear once the tournament reaches the knockout phase." />
              ) : (
                <div className="space-y-12">
                  {/* Cup Semi-Finals & Grand Final */}
                  <div>
                    <div className="mb-4 flex items-center gap-2">
                      <Trophy className="h-5 w-5 text-amber-500" />
                      <h3 className="text-lg font-bold text-forest-900">Championship Cup (Top 4)</h3>
                    </div>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      {/* Semi Finals Column */}
                      <div className="space-y-4">
                        <div className="border-b border-forest-600/15 pb-2 text-xs font-bold uppercase tracking-wider text-forest-700">
                          Semi-Finals
                        </div>
                        {semiFinals.length > 0 ? (
                          semiFinals.map((m) => <BracketMatchCard key={m.id} match={m} />)
                        ) : (
                          <div className="rounded-lg border border-dashed border-forest-600/20 p-6 text-center text-xs text-muted-foreground">
                            Semi-finals scheduled soon
                          </div>
                        )}
                      </div>

                      {/* Finals Column */}
                      <div className="space-y-4">
                        <div className="border-b border-forest-600/15 pb-2 text-xs font-bold uppercase tracking-wider text-forest-700">
                          Medal Matches
                        </div>
                        {grandFinal && (
                          <div>
                            <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-amber-600">
                              Grand Final (Gold / Silver)
                            </div>
                            <BracketMatchCard match={grandFinal} isFinal />
                          </div>
                        )}
                        {bronzeFinal && (
                          <div className="mt-4">
                            <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                              Bronze Final (3rd / 4th Place)
                            </div>
                            <BracketMatchCard match={bronzeFinal} />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Classification Plate (5th–8th) */}
                  {classificationMatches.length > 0 && (
                    <div className="border-t border-forest-600/15 pt-8">
                      <div className="mb-4 flex items-center gap-2">
                        <Shield className="h-5 w-5 text-forest-600" />
                        <h3 className="text-lg font-bold text-forest-900">Plate & Classification (5th–8th Place)</h3>
                      </div>
                      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                        {classificationMatches.map((m) => (
                          <BracketMatchCard key={m.id} match={m} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ALL FIXTURES & RESULTS */}
          {activeTab === "fixtures" && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-forest-900">
                    Match Schedule & Results
                  </h2>
                  <p className="mt-1 text-sm text-forest-700/80">
                    Live clock, scores, venue, and progression results for all tournament matches.
                  </p>
                </div>
                <div className="flex rounded-lg border border-forest-600/20 bg-white p-1 text-xs font-semibold shadow-xs">
                  <button
                    type="button"
                    onClick={() => setFixtureStageFilter("all")}
                    className={`rounded-md px-3 py-1.5 transition ${
                      fixtureStageFilter === "all"
                        ? "bg-forest-600 text-cream font-bold"
                        : "text-forest-700 hover:bg-forest-50"
                    }`}
                  >
                    All ({sortedMatches.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFixtureStageFilter("pool")}
                    className={`rounded-md px-3 py-1.5 transition ${
                      fixtureStageFilter === "pool"
                        ? "bg-forest-600 text-cream font-bold"
                        : "text-forest-700 hover:bg-forest-50"
                    }`}
                  >
                    Pool Stage ({poolMatches.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFixtureStageFilter("knockout")}
                    className={`rounded-md px-3 py-1.5 transition ${
                      fixtureStageFilter === "knockout"
                        ? "bg-forest-600 text-cream font-bold"
                        : "text-forest-700 hover:bg-forest-50"
                    }`}
                  >
                    Knockouts & Finals ({playoffMatches.length})
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-forest-600/15 bg-white p-4 sm:p-6 shadow-sm">
                {lm ? (
                  <LoadingState />
                ) : filteredFixtures.length === 0 ? (
                  <EmptyState title="No fixtures found" sub="Try selecting another stage filter." />
                ) : (
                  <>
                    <div className="md:hidden divide-y divide-cream-deep">
                      {filteredFixtures.map((m) => (
                        <MatchMobileCard key={m.id} match={m} showCompetition={false} />
                      ))}
                    </div>
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b-2 border-forest-600/20 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            <th scope="col" className="py-2.5 pl-2 pr-3">Date</th>
                            <th scope="col" className="hidden py-2.5 pr-3 sm:table-cell">Time</th>
                            <th scope="col" className="py-2.5 pr-3">Home Team</th>
                            <th scope="col" className="py-2.5 text-center font-semibold">Score</th>
                            <th scope="col" className="py-2.5 pr-3">Away Team</th>
                            <th scope="col" className="py-2.5 pr-2 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-forest-600/10">
                          {filteredFixtures.map((m) => (
                            <MatchRow key={m.id} match={m} showCompetition={false} />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: PARTICIPATING TEAMS */}
          {activeTab === "teams" && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-forest-900">
                    Confirmed Tournament Entries
                  </h2>
                  <p className="mt-1 text-sm text-forest-700/80">
                    {entries?.length ?? 0} participating schools divided into official tournament groups.
                  </p>
                </div>
              </div>

              {le ? (
                <LoadingState />
              ) : !entries || entries.length === 0 ? (
                <EmptyState title="Entries not yet confirmed" />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {entries.map((entry) => {
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center gap-3.5 rounded-xl border border-forest-600/15 bg-white p-4 shadow-sm transition hover:border-forest-600/30 hover:shadow-md"
                      >
                        <SchoolLogo
                          schoolName={entry.school_name}
                          className="h-10 w-10 shrink-0 rounded-lg border border-forest-600/15 bg-white p-1 shadow-xs"
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className="truncate font-bold text-forest-950">
                            {entry.school_name}
                          </h4>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="rounded bg-forest-100 px-2 py-0.5 text-[10px] font-bold text-forest-800">
                              {entry.group_name || "Pool A"}
                            </span>
                            {entry.seed && (
                              <span className="text-[11px] text-muted-foreground">
                                Seed #{entry.seed}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Official Tournament Summary Modal */}
        <TournamentSummaryModal
          isOpen={summaryModalOpen}
          onClose={() => setSummaryModalOpen(false)}
          tournament={t}
          pools={pools ?? {}}
          matches={allMatches}
          entries={entries ?? []}
        />

        {/* Comprehensive Multi-Page Tournament Archive Modal */}
        <TournamentMasterArchiveModal
          isOpen={archiveModalOpen}
          onClose={() => setArchiveModalOpen(false)}
          tournament={t}
          pools={pools ?? {}}
          matches={allMatches}
          entries={entries ?? []}
        />

        {/* Official Match Scoresheet Modal (from finalized action bar) */}
        {selectedReportMatch && (
          <OfficialMatchReportModal
            isOpen={!!selectedReportMatch}
            onClose={() => setSelectedReportMatch(null)}
            match={selectedReportMatch}
            events={reportEvents}
          />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

/**
 * Visual bracket card rendering an individual playoff match,
 * supporting resolved school identities or placeholder labels (e.g. 1st Pool A).
 */
function BracketMatchCard({ match, isFinal = false }: { match: MatchView; isFinal?: boolean }) {
  const isCompleted = match.status === "completed";
  const isLive = match.status === "live";

  const homeScore = match.home_score;
  const awayScore = match.away_score;
  const homeWon = isCompleted && homeScore > awayScore;
  const awayWon = isCompleted && awayScore > homeScore;

  // Determine if home or away is still an unresolved placeholder
  const isHomePlaceholder =
    match.home_team_id.startsWith("tbd") ||
    match.home_team_id.startsWith("placeholder") ||
    match.home_team.name.startsWith("1st") ||
    match.home_team.name.startsWith("2nd") ||
    match.home_team.name.startsWith("3rd") ||
    match.home_team.name.startsWith("4th") ||
    match.home_team.name.startsWith("Winner") ||
    match.home_team.name.startsWith("Loser");

  const isAwayPlaceholder =
    match.away_team_id.startsWith("tbd") ||
    match.away_team_id.startsWith("placeholder") ||
    match.away_team.name.startsWith("1st") ||
    match.away_team.name.startsWith("2nd") ||
    match.away_team.name.startsWith("3rd") ||
    match.away_team.name.startsWith("4th") ||
    match.away_team.name.startsWith("Winner") ||
    match.away_team.name.startsWith("Loser");

  const homeLabel = match.home_placeholder || match.home_school?.name || "TBD (Home)";
  const awayLabel = match.away_placeholder || match.away_school?.name || "TBD (Away)";

  return (
    <div
      className={`relative overflow-hidden rounded-xl border bg-white shadow-sm transition hover:shadow-md ${
        isFinal
          ? "border-amber-400/60 ring-2 ring-amber-400/20"
          : "border-forest-600/15"
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between border-b border-forest-600/10 bg-forest-50/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-bold text-forest-900">
            {match.round || "Playoff Match"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <MatchStatusBadge status={match.status} />
        </div>
      </div>

      {/* Body: Two Teams */}
      <div className="divide-y divide-forest-600/10 p-4">
        {/* Home Team Row */}
        <div className={`flex items-center justify-between py-2.5 ${homeWon ? "font-bold text-forest-950" : "text-forest-900"}`}>
          <div className="flex items-center gap-3 min-w-0">
            {isHomePlaceholder ? (
              <div className="flex h-7 w-7 items-center justify-center rounded border border-dashed border-forest-600/30 bg-forest-50 text-[10px] font-bold text-forest-600">
                ?
              </div>
            ) : (
              <SchoolLogo
                schoolName={match.home_school?.name}
                logoUrl={match.home_school?.logo_url}
                className="h-7 w-7 rounded border border-forest-600/15 bg-white p-0.5 shadow-xs"
              />
            )}
            <div className="truncate">
              <span className={`text-sm ${isHomePlaceholder ? "italic text-forest-600" : ""}`}>
                {homeLabel}
              </span>
              {isHomePlaceholder && (
                <span className="ml-2 rounded bg-forest-100 px-1.5 py-0.2 text-[9px] font-semibold text-forest-800">
                  Pool Standings Slot
                </span>
              )}
            </div>
          </div>
          <div className="pl-3 font-mono text-base font-extrabold">
            {isCompleted || isLive ? (
              <span className={homeWon ? "text-forest-950" : "text-forest-700/60"}>
                {homeScore}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            )}
          </div>
        </div>

        {/* Away Team Row */}
        <div className={`flex items-center justify-between py-2.5 ${awayWon ? "font-bold text-forest-950" : "text-forest-900"}`}>
          <div className="flex items-center gap-3 min-w-0">
            {isAwayPlaceholder ? (
              <div className="flex h-7 w-7 items-center justify-center rounded border border-dashed border-forest-600/30 bg-forest-50 text-[10px] font-bold text-forest-600">
                ?
              </div>
            ) : (
              <SchoolLogo
                schoolName={match.away_school?.name}
                logoUrl={match.away_school?.logo_url}
                className="h-7 w-7 rounded border border-forest-600/15 bg-white p-0.5 shadow-xs"
              />
            )}
            <div className="truncate">
              <span className={`text-sm ${isAwayPlaceholder ? "italic text-forest-600" : ""}`}>
                {awayLabel}
              </span>
              {isAwayPlaceholder && (
                <span className="ml-2 rounded bg-forest-100 px-1.5 py-0.2 text-[9px] font-semibold text-forest-800">
                  Pool Standings Slot
                </span>
              )}
            </div>
          </div>
          <div className="pl-3 font-mono text-base font-extrabold">
            {isCompleted || isLive ? (
              <span className={awayWon ? "text-forest-950" : "text-forest-700/60"}>
                {awayScore}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            )}
          </div>
        </div>
      </div>

      {/* Footer bar */}
      <div className="flex items-center justify-between border-t border-forest-600/10 bg-forest-50/40 px-4 py-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <Clock className="h-3 w-3" />
          <span>
            {new Date(match.scheduled_at).toLocaleDateString("en-ZA", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>
        <Link
          to={`/matches/${match.id}`}
          className="inline-flex items-center gap-1 font-semibold text-forest-700 hover:text-forest-950"
        >
          <span>Match details</span>
          <ChevronRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}
