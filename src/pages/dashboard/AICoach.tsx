import { useEffect, useState } from "react";
import { Shield, Target, BookOpen, Send, Lock, CheckCircle2, AlertTriangle } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import { useMatches, useSchools } from "@/lib/hooks/useData";
import {
  fetchVerifiedPurchases,
  hasVerifiedAccess,
  processPaystackCheckout,
  type VerifiedPurchase,
} from "@/lib/payments/paystack";
import {
  generateOpponentScouting,
  generateMatchDebrief,
  askCoachTacticalAssistant,
  type ScoutingReport,
  type MatchDebrief,
} from "@/lib/ai/coachAi";
import { toast } from "sonner";

export default function DashboardAICoach() {
  const { user } = useAuth();
  const { data: schools } = useSchools();
  const { data: matches } = useMatches();

  const [activeTab, setActiveTab] = useState<"scouting" | "debrief" | "assistant">("scouting");
  const [selectedOpponent, setSelectedOpponent] = useState<string>("SACS");
  const [selectedMatchId, setSelectedMatchId] = useState<string>("");
  const [loadingScouting, setLoadingScouting] = useState(false);
  const [scoutingReport, setScoutingReport] = useState<ScoutingReport | null>(null);

  const [loadingDebrief, setLoadingDebrief] = useState(false);
  const [matchDebrief, setMatchDebrief] = useState<MatchDebrief | null>(null);

  const [assistantPrompt, setAssistantPrompt] = useState("");
  const [assistantMessages, setAssistantMessages] = useState<Array<{ sender: "coach" | "ai"; text: string }>>([
    {
      sender: "ai",
      text: "Welcome Coach. Review opponent tendencies, shot-clock metrics, and post-match event logs across South African schools water polo. Ask a tactical question about game plans, defensive rotations, or upcoming opponents.",
    },
  ]);
  const [askingAssistant, setAskingAssistant] = useState(false);

  // Check access permission (coaches, analysts, admins or accounts with server-verified coach_ai_pass)
  const [purchases, setPurchases] = useState<VerifiedPurchase[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [paymentStage, setPaymentStage] = useState<"idle" | "opening" | "verifying">("idle");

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

  const hasAccess = hasVerifiedAccess(purchases, {
    userEmail: user?.email,
    requiresCoachAi: true,
    userRoles: user?.roles,
  });

  const isProcessingPayment = paymentStage !== "idle";

  const myTeamName = user?.school_id
    ? schools?.find((s) => s.id === user.school_id)?.name ?? "Selborne College"
    : "Selborne College";

  // Handle Paystack Checkout for Coach Tactical Pass
  const handleUnlockPass = async () => {
    if (!user?.email) {
      toast.error("Please sign in to your account before purchasing a pass.");
      return;
    }
    setPaymentStage("opening");
    try {
      await processPaystackCheckout({
        userEmail: user.email,
        userId: user.id,
        itemType: "coach_ai_pass",
        targetId: "coach_ai_suite",
        targetName: "Coach Tactical Pass",
        onVerifying: () => {
          setPaymentStage("verifying");
          toast.message("Verifying payment with Paystack…");
        },
        onSuccess: (purchase) => {
          setPaymentStage("idle");
          setPurchases((prev) => [purchase, ...prev]);
          setRefreshKey((k) => k + 1);
          toast.success("Coach Tactical Pass verified and activated.");
        },
        onClose: () => setPaymentStage("idle"),
        onError: (err) => {
          setPaymentStage("idle");
          toast.error(err);
        },
      });
    } catch {
      setPaymentStage("idle");
    }
  };

  // Generate Opponent Scouting
  const handleGenerateScouting = async () => {
    if (!selectedOpponent) return;
    setLoadingScouting(true);
    try {
      const res = await generateOpponentScouting(myTeamName, selectedOpponent, matches ?? []);
      setScoutingReport(res);
      toast.success(`Scouting report compiled for ${selectedOpponent}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Scouting generation failed.");
    } finally {
      setLoadingScouting(false);
    }
  };

  // Generate Match Debrief
  const handleGenerateDebrief = async () => {
    const targetMatch = matches?.find((m) => m.id === selectedMatchId) ?? matches?.[0];
    if (!targetMatch) return;
    setLoadingDebrief(true);
    try {
      const res = await generateMatchDebrief(targetMatch, []);
      setMatchDebrief(res);
      toast.success("Match debrief and turning points compiled.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Debrief compilation failed.");
    } finally {
      setLoadingDebrief(false);
    }
  };

  // Ask Assistant with Streaming Support
  const handleAskAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assistantPrompt.trim() || askingAssistant) return;
    const q = assistantPrompt.trim();
    setAssistantPrompt("");
    setAssistantMessages((prev) => [...prev, { sender: "coach", text: q }, { sender: "ai", text: "" }]);
    setAskingAssistant(true);
    let accumulated = "";
    try {
      await askCoachTacticalAssistant(
        q,
        {
          myTeam: myTeamName,
          opponent: selectedOpponent,
          recentMatches: matches ?? [],
        },
        (chunk) => {
          accumulated += chunk;
          setAssistantMessages((prev) => {
            const copy = [...prev];
            copy[copy.length - 1] = { sender: "ai", text: accumulated };
            return copy;
          });
        }
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Tactical analysis unavailable at the moment. Please verify connection and try again.";
      setAssistantMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          sender: "ai",
          text: msg,
        };
        return copy;
      });
    } finally {
      setAskingAssistant(false);
    }
  };

  return (
    <DashboardShell
      title="Coach Tactical Suite"
      sub="Pre-match opponent scouting, post-match event-log debriefs, and strategic game plans built from match records."
    >
      {/* Paywall Gate for Unauthorized Users */}
      {!hasAccess && (
        <div className="mb-6 rounded-2xl border border-mint-500/30 bg-navy-950/80 p-6 sm:p-8 text-white shadow-xl backdrop-blur">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-mint-500/20 px-3 py-1 font-mono text-xs font-bold text-mint-300 border border-mint-500/30">
                <Lock className="h-3.5 w-3.5" /> Premium Institutional Feature
              </div>
              <h2 className="text-2xl font-black text-white">Unlock the Coach Tactical Suite</h2>
              <p className="text-sm text-white/80 leading-relaxed">
                Turn verified match records into clear pool-deck preparation. Build opponent scouting dossiers, spot defensive vulnerabilities, and plan in-game cap adjustments.
              </p>
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-white/90">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Pre-match opponent scouting dossiers</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Post-match turning point &amp; event log debriefs</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Interactive water polo tactical desk</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Exportable PDF game plan dossiers</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/15 bg-white/5 p-5 text-center min-w-[240px] shrink-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/70">Coach Tactical Pass</p>
              <div className="mt-2 text-3xl font-black text-white">R249<span className="text-xs font-normal text-white/60"> / mo</span></div>
              <p className="mt-1 text-[11px] text-white/60">Billed in ZAR · Cancel anytime</p>
              <Button
                onClick={handleUnlockPass}
                disabled={isProcessingPayment}
                className="mt-4 w-full bg-mint-400 font-bold text-navy-950 hover:bg-mint-300 shadow-md"
              >
                {paymentStage === "verifying"
                  ? "Verifying Payment…"
                  : paymentStage === "opening"
                    ? "Opening Paystack…"
                    : "Activate with Paystack"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Main Suite Controls */}
      <div className="space-y-6">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setActiveTab("scouting")}
            className={`gap-2 border-white/20 transition-all ${
              activeTab === "scouting"
                ? "bg-mint-400 font-bold text-navy-950 border-mint-400 hover:bg-mint-300"
                : "bg-white/5 text-white hover:bg-white/10"
            }`}
          >
            <Target className="h-4 w-4" /> Opponent Scouting
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setActiveTab("debrief")}
            className={`gap-2 border-white/20 transition-all ${
              activeTab === "debrief"
                ? "bg-mint-400 font-bold text-navy-950 border-mint-400 hover:bg-mint-300"
                : "bg-white/5 text-white hover:bg-white/10"
            }`}
          >
            <BookOpen className="h-4 w-4" /> Post-Match Debrief
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setActiveTab("assistant")}
            className={`gap-2 border-white/20 transition-all ${
              activeTab === "assistant"
                ? "bg-mint-400 font-bold text-navy-950 border-mint-400 hover:bg-mint-300"
                : "bg-white/5 text-white hover:bg-white/10"
            }`}
          >
            <Shield className="h-4 w-4" /> Tactical Desk
          </Button>
        </div>

        {/* TAB 1: OPPONENT SCOUTING */}
        {activeTab === "scouting" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex-1 max-w-sm">
                <label className="text-xs font-semibold text-white/80 block mb-1">Select Target Opponent</label>
                <Select value={selectedOpponent} onValueChange={setSelectedOpponent}>
                  <SelectTrigger className="bg-black/40 border-white/20 text-white">
                    <SelectValue placeholder="Choose opponent…" />
                  </SelectTrigger>
                  <SelectContent className="bg-forest-950 border-white/20 text-white">
                    {(schools ?? [])
                      .filter((s) => s.name !== myTeamName)
                      .map((s) => (
                        <SelectItem key={s.id} value={s.name}>
                          {s.name} ({s.province})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-end gap-2">
                <Button
                  onClick={handleGenerateScouting}
                  disabled={loadingScouting}
                  className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold gap-2"
                >
                  <Target className="h-4 w-4" />
                  {loadingScouting ? "Compiling Dossier…" : "Compile Tactical Dossier"}
                </Button>
              </div>
            </div>

            {scoutingReport ? (
              <div className="space-y-6 rounded-2xl border border-white/15 bg-navy-950/50 p-6 sm:p-8">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs uppercase tracking-widest text-mint-400">Opponent Scouting Report</span>
                      <span className="text-xs text-white/50">· Compiled {scoutingReport.generatedAt}</span>
                    </div>
                    <h3 className="text-2xl font-black text-white mt-1">Dossier: {scoutingReport.opponent}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                        scoutingReport.threatLevel === "High"
                          ? "bg-red-500/20 text-red-300 border border-red-500/40"
                          : "bg-mint-500/20 text-mint-300 border border-mint-500/40"
                      }`}
                    >
                      Threat Level: {scoutingReport.threatLevel}
                    </span>
                  </div>
                </div>

                {/* Executive Summary */}
                <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-white/90 leading-relaxed">
                  <p className="font-bold text-white mb-1">Executive Summary:</p>
                  {scoutingReport.executiveSummary}
                </div>

                {/* Pace & Tendency Strip */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="text-xs font-semibold text-white/70 uppercase">Offensive Tempo</div>
                    <div className="mt-1 text-base font-bold text-mint-300">{scoutingReport.paceAnalysis.tempo}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="text-xs font-semibold text-white/70 uppercase">Shot Clock Usage</div>
                    <div className="mt-1 text-xs text-white/90 leading-snug">{scoutingReport.paceAnalysis.shotClockTendency}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="text-xs font-semibold text-white/70 uppercase">Hole vs Perimeter Split</div>
                    <div className="mt-1 text-xs text-white/90 leading-snug">{scoutingReport.paceAnalysis.perimeterVsHoleSplit}</div>
                  </div>
                </div>

                {/* Key Matchup Threats */}
                <div>
                  <h4 className="text-sm font-bold uppercase tracking-wider text-white/80 mb-3">Key Matchup Threats &amp; Counters</h4>
                  <div className="space-y-3">
                    {scoutingReport.keyMatchupThreats.map((threat, idx) => (
                      <div key={idx} className="rounded-xl border border-white/10 bg-white/5 p-4">
                        <div className="flex items-center gap-2 font-bold text-mint-300 text-sm">
                          <AlertTriangle className="h-4 w-4 text-mint-400" />
                          <span>{threat.capOrRole}</span>
                        </div>
                        <p className="mt-1 text-xs text-white/80 leading-relaxed">{threat.threatDescription}</p>
                        <div className="mt-2 rounded bg-forest-900/50 p-2.5 text-xs text-emerald-300 border border-emerald-500/20">
                          <strong>Countermeasure:</strong> {threat.counterMeasure}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tactical Game Plan */}
                <div className="rounded-xl border border-forest-600/30 bg-forest-900/30 p-5 space-y-4">
                  <h4 className="text-sm font-bold uppercase tracking-wider text-mint-300">Recommended Tactical Plan</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-white/90">
                    <div>
                      <span className="font-bold text-white block mb-0.5">Defensive Posture:</span>
                      {scoutingReport.tacticalGamePlan.recommendedDefense}
                    </div>
                    <div>
                      <span className="font-bold text-white block mb-0.5">Man-Up (6-on-5) Execution:</span>
                      {scoutingReport.tacticalGamePlan.manUpStrategy}
                    </div>
                  </div>

                  <div>
                    <span className="font-bold text-white text-xs block mb-1">Key Coaching Directives:</span>
                    <ul className="space-y-1.5 text-xs text-white/85">
                      {scoutingReport.tacticalGamePlan.coachInstructions.map((inst, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 text-mint-400 shrink-0 mt-0.5" />
                          <span>{inst}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/20 bg-white/5 p-12 text-center text-white/70">
                <Target className="h-10 w-10 mx-auto text-mint-400/80 mb-3" />
                <h4 className="text-lg font-bold text-white">No Opponent Dossier Active</h4>
                <p className="mt-1 text-xs text-white/60 max-w-md mx-auto">
                  Select an opponent school from the dropdown above and click "Compile Tactical Dossier" to review defensive tendencies and match preparation notes.
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: POST-MATCH DEBRIEF */}
        {activeTab === "debrief" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex-1 max-w-sm">
                <label className="text-xs font-semibold text-white/80 block mb-1">Select Completed Match</label>
                <Select value={selectedMatchId} onValueChange={setSelectedMatchId}>
                  <SelectTrigger className="bg-black/40 border-white/20 text-white">
                    <SelectValue placeholder="Choose match…" />
                  </SelectTrigger>
                  <SelectContent className="bg-forest-950 border-white/20 text-white">
                    {(matches ?? [])
                      .filter((m) => m.status === "completed")
                      .map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.home_school.name} {m.home_score}–{m.away_score} {m.away_school.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-end gap-2">
                <Button
                  onClick={handleGenerateDebrief}
                  disabled={loadingDebrief}
                  className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold gap-2"
                >
                  <BookOpen className="h-4 w-4" />
                  {loadingDebrief ? "Reviewing Event Logs…" : "Compile Post-Match Debrief"}
                </Button>
              </div>
            </div>

            {matchDebrief ? (
              <div className="space-y-6 rounded-2xl border border-white/15 bg-navy-950/50 p-6 sm:p-8">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <span className="font-mono text-xs uppercase tracking-widest text-mint-400">Tactical Event-Log Debrief</span>
                    <h3 className="text-2xl font-black text-white mt-1">{matchDebrief.matchTitle}</h3>
                  </div>
                  <div className="font-mono text-xl font-black text-white px-3 py-1 rounded-lg bg-white/10 border border-white/20">
                    {matchDebrief.scoreline}
                  </div>
                </div>

                {/* Metrics Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">Man-Up Conversion</div>
                    <div className="mt-1 text-xs font-bold text-emerald-300">{matchDebrief.tacticalMetricsBreakdown.manUpConversion}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">Man-Down Kill Rate</div>
                    <div className="mt-1 text-xs font-bold text-mint-300">{matchDebrief.tacticalMetricsBreakdown.manDownResilience}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">Counter-Attacks</div>
                    <div className="mt-1 text-xs font-bold text-white">{matchDebrief.tacticalMetricsBreakdown.counterAttackGoals}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">Discipline &amp; Exclusions</div>
                    <div className="mt-1 text-xs font-bold text-white">{matchDebrief.tacticalMetricsBreakdown.disciplineFouls}</div>
                  </div>
                </div>

                {/* Critical Turning Points */}
                <div className="rounded-xl border border-white/10 bg-white/5 p-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-mint-300 mb-3">Critical Inflection Points</h4>
                  <ul className="space-y-2 text-xs text-white/90">
                    {matchDebrief.criticalInflectionPoints.map((pt, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono font-bold text-mint-400">Q{i + 1}</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Training Drills Focus */}
                <div className="rounded-xl border border-forest-600/30 bg-forest-900/30 p-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3">Recommended Next Training Focus</h4>
                  <ul className="space-y-1.5 text-xs text-white/85">
                    {matchDebrief.trainingDrillsFocus.map((drill, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        <span>{drill}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/20 bg-white/5 p-12 text-center text-white/70">
                <BookOpen className="h-10 w-10 mx-auto text-mint-400/80 mb-3" />
                <h4 className="text-lg font-bold text-white">No Match Debrief Selected</h4>
                <p className="mt-1 text-xs text-white/60 max-w-md mx-auto">
                  Pick a match from the season's completed fixtures to review turning points, exclusion efficiencies, and training drills.
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: TACTICAL DESK */}
        {activeTab === "assistant" && (
          <div className="rounded-2xl border border-white/15 bg-navy-950/50 p-6 flex flex-col h-[520px]">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10 text-xs">
              <div className="flex items-center gap-2 text-white/80">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="font-semibold text-white">Veldt Tactical Desk</span>
                <span className="text-white/50">· Match-Data Grounded</span>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-mint-300 bg-mint-500/10 px-2 py-0.5 rounded border border-mint-500/20">
                Verified Records
              </span>
            </div>

            {/* Chat History */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-2 mb-4">
              {assistantMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.sender === "coach" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-xl rounded-xl p-3.5 text-xs leading-relaxed ${
                      msg.sender === "coach"
                        ? "bg-mint-400 text-navy-950 font-medium"
                        : "bg-white/10 text-white border border-white/10"
                    }`}
                  >
                    {msg.sender === "ai" && (
                      <div className="flex items-center gap-1.5 font-bold text-mint-400 text-[10px] uppercase tracking-wider mb-1">
                        <Shield className="h-3 w-3" /> Veldt Tactical Desk
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>
                </div>
              ))}
              {askingAssistant && (
                <div className="flex justify-start">
                  <div className="rounded-xl bg-white/10 p-3 text-xs text-white/70 animate-pulse border border-white/10">
                    Reviewing tactical notes and league statistics…
                  </div>
                </div>
              )}
            </div>

            {/* Input Form */}
            <form onSubmit={handleAskAssistant} className="flex gap-2 pt-2 border-t border-white/10">
              <Input
                placeholder="Ask about defensive matchups, man-down rotations, or transition counters…"
                value={assistantPrompt}
                onChange={(e) => setAssistantPrompt(e.target.value)}
                disabled={askingAssistant}
                className="bg-navy-900/60 border-white/20 text-white placeholder:text-white/40 text-xs"
              />
              <Button
                type="submit"
                disabled={askingAssistant || !assistantPrompt.trim()}
                className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
