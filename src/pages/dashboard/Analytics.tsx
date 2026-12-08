import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip as ReTooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, BrainCircuit, Check, ChevronRight, Lock, Sparkles, TrendingUp } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, LoadingState, SectionHeader } from "@/components/shared/States";
import { useAuth } from "@/lib/auth";
import { categoryLabel } from "@/lib/domain/types";
import { computeTeamStats } from "@/lib/domain/stats";
import { useMatches, usePublishedRanking, useSeasons, useTeams } from "@/lib/hooks/useData";
import { predictMatch, type PredictionResult, type TeamMatchRecord } from "@/lib/domain/predictions";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PaymentModal } from "@/components/shared/PaymentModal";

/** Private coach/analyst view: season trends, peer comparison, and paid future-match predictions. */
export default function DashboardAnalytics() {
  const { user } = useAuth();
  const { data: seasons } = useSeasons();
  const season = seasons?.[0];
  const { data: teams, isLoading } = useTeams(user?.school_id ? { schoolId: user.school_id } : undefined);
  const { data: allTeams } = useTeams();
  const { data: matches } = useMatches({ seasonId: season?.id });
  const { data: rankingBoys } = usePublishedRanking(season?.id, "first_team_boys");
  const { data: rankingGirls } = usePublishedRanking(season?.id, "first_team_girls");

  const [selectedOpponentTeamId, setSelectedOpponentTeamId] = useState<string>("");
  const [predictionResult, setPredictionResult] = useState<PredictionResult | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const view = (teams ?? [])[0] || (allTeams ?? [])[0];

  const ranking = view?.team.category === "first_team_boys" ? rankingBoys : rankingGirls;
  const opponentsList = useMemo(() => {
    if (!view || !allTeams) return [];
    return allTeams
      .filter((t) => t.team.id !== view.team.id && t.team.category === view.team.category)
      .sort((a, b) => a.school.name.localeCompare(b.school.name));
  }, [view, allTeams]);

  // Compute prediction when opponent selected
  const handleRunPrediction = (oppId: string) => {
    setSelectedOpponentTeamId(oppId);
    if (!view || !oppId) return;

    const opp = allTeams?.find((t) => t.team.id === oppId);
    if (!opp) return;

    const myMatches = (matches ?? []).filter((m) => m.home_team_id === view.team.id || m.away_team_id === view.team.id);
    const oppMatches = (matches ?? []).filter((m) => m.home_team_id === opp.team.id || m.away_team_id === opp.team.id);
    const h2h = (matches ?? []).filter(
      (m) =>
        (m.home_team_id === view.team.id && m.away_team_id === opp.team.id) ||
        (m.home_team_id === opp.team.id && m.away_team_id === view.team.id)
    );

    const myStats = computeTeamStats(myMatches, view.team.id);
    const oppStats = computeTeamStats(oppMatches, opp.team.id);

    const myRankRow = ranking?.current.rows.find((r) => r.team_id === view.team.id);
    const oppRankRow = ranking?.current.rows.find((r) => r.team_id === opp.team.id);

    const homeRecord: TeamMatchRecord = {
      teamId: view.team.id,
      name: view.school.name,
      rank: myRankRow?.rank,
      score: myRankRow?.score,
      gamesPlayed: myStats.games_played,
      wins: myStats.wins,
      draws: myStats.draws,
      losses: myStats.losses,
      goalsFor: myStats.goals_for,
      goalsAgainst: myStats.goals_against,
    };

    const awayRecord: TeamMatchRecord = {
      teamId: opp.team.id,
      name: opp.school.name,
      rank: oppRankRow?.rank,
      score: oppRankRow?.score,
      gamesPlayed: oppStats.games_played,
      wins: oppStats.wins,
      draws: oppStats.draws,
      losses: oppStats.losses,
      goalsFor: oppStats.goals_for,
      goalsAgainst: oppStats.goals_against,
    };

    const res = predictMatch({
      home: homeRecord,
      away: awayRecord,
      headToHeadMatches: h2h,
    });

    setPredictionResult(res);
  };

  if (isLoading) return <DashboardShell title="Analytics" sub={season?.name}><LoadingState /></DashboardShell>;
  if (!view) {
    return (
      <DashboardShell title="Analytics">
        <EmptyState dark title="No team linked to your account" hint="Ask an administrator to link your account to a school." />
      </DashboardShell>
    );
  }

  const { team, school } = view;
  const teamMatches = (matches ?? []).filter((m) => m.home_team_id === view.team.id || m.away_team_id === view.team.id);
  const stats = computeTeamStats(teamMatches, team.id);
  const row = ranking?.current.rows.find((r) => r.team_id === team.id);

  const completed = teamMatches
    .filter((m) => m.status === "completed")
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));

  const trend = completed.map((m, i) => {
    const isHome = m.home_team_id === team.id;
    return {
      match: `M${i + 1}`,
      "Goals for": isHome ? m.home_score : m.away_score,
      "Goals against": isHome ? m.away_score : m.home_score,
    };
  });

  const seasonTotals = {
    f: stats.goals_for,
    a: stats.goals_against,
    n: stats.games_played,
  };

  // Data completeness warnings
  const warnings: string[] = [];
  if (seasonTotals.n > 0) {
    const unverified = completed.filter((m) => m.verification === "unverified").length;
    const disputed = completed.filter((m) => m.verification === "disputed").length;
    if (unverified > 0) warnings.push(`${unverified} completed match(es) are still marked unverified in tournament office.`);
    if (disputed > 0) warnings.push(`${disputed} match(es) are disputed. Disputed matches are excluded from rankings until resolved.`);
  }

  // Peer comparison within category
  const peers = ranking?.current.rows.slice(0, 12) ?? [];
  const peerChart = peers.map((r) => ({
    team: r.team_id === team.id ? `${school.name.split(" ")[0]} (you)` : `#${r.rank}`,
    gf: Number(r.gf_per_game.toFixed(1)),
    ga: Number(r.ga_per_game.toFixed(1)),
  }));

  return (
    <DashboardShell title="Analytics" sub={`${school.name} · ${categoryLabel(team.category)} · ${season?.name ?? ""}`}>
      {warnings.length > 0 && (
        <div className="rounded-xl border border-mint-500/40 bg-mint-500/10 p-4" role="alert">
          <p className="flex items-center gap-2 text-sm font-semibold text-mint-300">
            <AlertTriangle className="h-4 w-4" aria-hidden /> Data-completeness warnings
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-white/90">
            {warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </div>
      )}

      {/* KPI Stats Strip */}
      <section className="mt-6 grid gap-4 sm:grid-cols-4">
        <Card label="Goals scored" value={`${seasonTotals.f}`} sub={`${stats.gf_per_game.toFixed(1)} per game`} />
        <Card label="Goals conceded" value={`${seasonTotals.a}`} sub={`${stats.ga_per_game.toFixed(1)} per game`} />
        <Card label="Adjusted win rate" value={`${Math.round(stats.adjusted_win_rate * 100)}%`} sub="draws = half win" />
        <Card label="Ranking rating" value={row ? row.score.toFixed(3) : "—"} sub={row ? `national rank #${row.rank}` : "not ranked"} />
      </section>

      {/* Requirement 4: Paid Future-Match Predictions Tool with Transparent Methodology */}
      <section className="mt-8 rounded-xl border border-navy-700/50 bg-gradient-to-br from-navy-900/90 via-navy-950 to-navy-900 p-6 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-navy-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-mint-400">
              <BrainCircuit className="h-4 w-4 text-mint-400" /> Veldt Analytics Predictive Model
            </div>
            <h2 className="text-xl font-bold text-white mt-1">Future Match Simulation &amp; Win Probability</h2>
            <p className="text-xs text-white/80">
              Tri-model ensemble: Elo ratings (40%) + 1,000 Monte Carlo Poisson simulations (35%) + rolling form (25%).
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => setPaymentModalOpen(true)}
            className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold gap-1.5 self-start sm:self-auto text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" /> Unlock Season Intelligence (R499)
          </Button>
        </div>

        {/* Match Selection */}
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <div className="space-y-1">
            <label className="text-xs text-white/80 font-semibold">Select Opponent School</label>
            <Select value={selectedOpponentTeamId} onValueChange={handleRunPrediction}>
              <SelectTrigger className="w-64 border-navy-700 bg-navy-800 text-white text-xs">
                <SelectValue placeholder="Choose opponent..." />
              </SelectTrigger>
              <SelectContent className="bg-navy-900 border-white/10 text-white">
                {opponentsList.map((opp) => (
                  <SelectItem key={opp.team.id} value={opp.team.id}>
                    {opp.school.name} ({opp.school.province})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Prediction Results Display */}
        {predictionResult ? (
          <div className="mt-6 space-y-6 pt-4 border-t border-navy-800">
            {/* Win Probability Bar */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="text-mint-300 font-bold">{predictionResult.homeTeam}: {Math.round(predictionResult.homeWinProbability * 100)}% Win Prob</span>
                <span className="text-white/80">Draw / Shootout: {Math.round(predictionResult.drawOrShootoutProbability * 100)}%</span>
                <span className="text-emerald-300 font-bold">{predictionResult.awayTeam}: {Math.round(predictionResult.awayWinProbability * 100)}% Win Prob</span>
              </div>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-navy-950 border border-navy-700">
                <div style={{ width: `${predictionResult.homeWinProbability * 100}%` }} className="bg-mint-400 transition-all" />
                <div style={{ width: `${predictionResult.drawOrShootoutProbability * 100}%` }} className="bg-navy-700 transition-all" />
                <div style={{ width: `${predictionResult.awayWinProbability * 100}%` }} className="bg-emerald-500 transition-all" />
              </div>
            </div>

            {/* Score Projections Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-lg bg-navy-900/70 p-4 border border-navy-700">
                <div className="text-[11px] uppercase tracking-wider text-white/80 font-medium">Projected Score</div>
                <div className="mt-1 font-data text-2xl font-bold text-white">
                  {predictionResult.projectedHomeScore} – {predictionResult.projectedAwayScore}
                </div>
                <div className="mt-1 text-xs text-mint-300 font-semibold">
                  Goal spread: {predictionResult.expectedGoalSpread > 0 ? `+${predictionResult.expectedGoalSpread}` : predictionResult.expectedGoalSpread} goals
                </div>
              </div>

              <div className="rounded-lg bg-navy-900/70 p-4 border border-navy-700">
                <div className="text-[11px] uppercase tracking-wider text-white/80 font-medium">Most Likely Score</div>
                <div className="mt-1 font-data text-2xl font-bold text-white">
                  {predictionResult.mostLikelyScore.home} – {predictionResult.mostLikelyScore.away}
                </div>
                <div className="mt-1 text-xs text-white/80">
                  {predictionResult.mostLikelyScore.probability}% probability density
                </div>
              </div>

              <div className="rounded-lg bg-navy-900/70 p-4 border border-navy-700">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-white/80 font-medium">Confidence Rating</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    predictionResult.confidenceRating === "High" ? "bg-emerald-900/80 text-emerald-300 border border-emerald-500/40" :
                    predictionResult.confidenceRating === "Moderate" ? "bg-amber-900/80 text-amber-300 border border-amber-500/40" :
                    "bg-red-900/80 text-red-300 border border-red-500/40"
                  }`}>
                    {predictionResult.confidenceRating}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-tight text-white/90">
                  {predictionResult.confidenceExplanation}
                </p>
              </div>
            </div>

            {/* Monte Carlo Top Score Distributions */}
            <div className="rounded-lg bg-navy-900/50 p-4 border border-navy-700/60">
              <div className="text-xs font-semibold text-white/90">Monte Carlo 1,000 Iteration Most Frequent Outcomes</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {predictionResult.topScoreDistributions.map((s, idx) => (
                  <div key={idx} className="rounded bg-navy-950 px-3 py-1.5 border border-navy-700 text-xs flex items-center gap-2">
                    <span className="font-data font-bold text-white">{s.homeScore} – {s.awayScore}</span>
                    <span className="font-mono text-[10px] text-mint-400 font-bold">{s.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Methodology Explainer */}
            <p className="text-xs text-white/70 leading-relaxed border-t border-navy-800 pt-3">
              <strong>Methodology &amp; Uncertainty:</strong> {predictionResult.methodologySummary} Model components: Elo calibrated probability: {predictionResult.componentBreakdown.eloProbability}%, Monte Carlo simulation: {predictionResult.componentBreakdown.monteCarloProbability}%, rolling form &amp; H2H: {predictionResult.componentBreakdown.formH2HProbability}%.
            </p>
          </div>
        ) : (
          <div className="mt-6 text-center py-6 text-xs text-white/80 border border-dashed border-navy-800 rounded-lg">
            Select an opponent school from the dropdown above to run the predictive simulation.
          </div>
        )}
      </section>

      {/* Historical Match Trends */}
      {completed.length === 0 ? (
        <div className="mt-8"><EmptyState dark title="Nothing to analyse yet" hint="Charts appear once matches are completed and finalised." /></div>
      ) : (
        <div className="mt-8 space-y-6">
          <section className="rounded-xl border border-white/10 bg-white/5 p-6">
            <SectionHeader title="Goals for and against by match" light />
            <div className="h-64 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                  <XAxis dataKey="match" tick={{ fontSize: 12, fontFamily: "JetBrains Mono", fill: "rgba(244,241,232,0.6)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fontFamily: "JetBrains Mono", fill: "rgba(244,241,232,0.6)" }} />
                  <ReTooltip contentStyle={{ background: "#071524", border: "1px solid rgba(255,255,255,0.15)", color: "#F4F1E8" }} />
                  <Legend />
                  <Line type="monotone" dataKey="Goals for" stroke="#38BDF8" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="Goals against" stroke="#34D399" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-white/10 bg-white/5 p-6">
            <SectionHeader
              title="Per-game scoring against the category"
              sub={`Goals for and against per game, top ${peers.length} ranked teams in ${categoryLabel(team.category)}.`}
              light
            />
            {peers.length === 0 ? (
              <EmptyState dark title="No published ranking to compare against" />
            ) : (
              <div className="h-72 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={peerChart} margin={{ top: 8, right: 16, bottom: 24, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="team" tick={{ fontSize: 10, fill: "rgba(244,241,232,0.6)" }} angle={-35} textAnchor="end" height={60} />
                    <YAxis tick={{ fontSize: 12, fontFamily: "JetBrains Mono", fill: "rgba(244,241,232,0.6)" }} />
                    <ReTooltip contentStyle={{ background: "#071524", border: "1px solid rgba(255,255,255,0.15)", color: "#F4F1E8" }} />
                    <Legend />
                    <Bar dataKey="gf" name="Goals for / game" fill="#38BDF8" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="ga" name="Goals against / game" fill="#10B981" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}

      <PaymentModal
        open={paymentModalOpen}
        onOpenChange={setPaymentModalOpen}
        targetId="coach_analytics"
        targetName="Veldt Analytics Season Intelligence"
        defaultPlan="season_pass"
        onSuccess={() => {}}
      />
    </DashboardShell>
  );
}

function Card({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="font-data text-2xl font-bold text-white">{value}</p>
      <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-white/80">{label}</p>
      <p className="text-[11px] text-white/70">{sub}</p>
    </div>
  );
}
