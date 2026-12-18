import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Trophy,
  GitBranch,
  RefreshCw,
  Plus,
  Play,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Shuffle,
  Layers,
  Sparkles,
  Info,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { LoadingState } from "@/components/shared/States";
import { SchoolLogo } from "@/components/shared/SchoolBadge";
import { repo } from "@/lib/data";
import { qk, useEntries, useMatches, useTournamentPoolStandings, useTeams } from "@/lib/hooks/useData";
import {
  BRACKET_FORMATS,
  type BracketFormat,
  getTournamentBracketPreference,
  partitionEntriesIntoPools,
  saveTournamentBracketPreference,
} from "@/lib/services/poolBracketService";
import { categoryLabel, type MatchStatus, type Tournament, type TournamentEntry, type MatchView } from "@/lib/domain/types";
import { ghostBtnCls, inputCls } from "./shared";

interface Props {
  tournament: Tournament;
  onClose: () => void;
}

function toDatetimeLocal(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TournamentPoolManager({ tournament, onClose }: Props) {
  const queryClient = useQueryClient();
  const initialPref = getTournamentBracketPreference(tournament.id);
  const [activeTab, setActiveTab] = useState<"pools" | "bracket">("pools");
  const [selectedFormat, setSelectedFormat] = useState<BracketFormat>(initialPref.bracketFormat);
  const [preferredPools, setPreferredPools] = useState<0 | 2 | 4>(initialPref.poolCount);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Editing single entry modal
  const [editingEntry, setEditingEntry] = useState<TournamentEntry | null>(null);
  const [editPool, setEditPool] = useState("");
  const [editSeed, setEditSeed] = useState<number | "">("");

  // Editing bracket fixture modal
  const [editingMatch, setEditingMatch] = useState<MatchView | null>(null);
  const [matchRound, setMatchRound] = useState("");
  const [matchStatus, setMatchStatus] = useState<MatchStatus>("scheduled");
  const [matchWhen, setMatchWhen] = useState("");
  const [matchVenue, setMatchVenue] = useState("");
  const [matchHomeId, setMatchHomeId] = useState("");
  const [matchAwayId, setMatchAwayId] = useState("");
  const [matchHomePlaceholder, setMatchHomePlaceholder] = useState("");
  const [matchAwayPlaceholder, setMatchAwayPlaceholder] = useState("");

  // Guarded delete dialog for scheduled/postponed bracket matches
  const [deletingMatch, setDeletingMatch] = useState<MatchView | null>(null);

  useEffect(() => {
    const pref = getTournamentBracketPreference(tournament.id);
    setSelectedFormat(pref.bracketFormat);
    setPreferredPools(pref.poolCount);
  }, [tournament.id]);

  const { data: entries } = useEntries(tournament.id);
  const { data: pools, isLoading: lp } = useTournamentPoolStandings(tournament.id);
  const { data: matches } = useMatches({ tournamentId: tournament.id });
  const { data: allTeams } = useTeams();

  const poolNames = pools ? Object.keys(pools).sort() : [];
  const currentEntries = entries ?? [];
  const allMatches = matches ?? [];

  const playoffMatches = allMatches.filter(
    (m) => (m.stage && m.stage !== "pool") || (m.round && !m.round.toLowerCase().startsWith("pool") && !m.round.toLowerCase().startsWith("r"))
  );
  const poolMatches = allMatches.filter(
    (m) => !m.stage || m.stage === "pool" || (m.round && m.round.toLowerCase().startsWith("pool"))
  );

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.entries(tournament.id) }),
      queryClient.invalidateQueries({ queryKey: qk.poolStandings(tournament.id) }),
      queryClient.invalidateQueries({ queryKey: qk.matches({ tournamentId: tournament.id }) }),
      queryClient.invalidateQueries({ queryKey: ["matches"] }),
    ]);
  };

  // 1. Auto-Partition / Snake Seed Entries into Pools
  const handleAutoPartition = async (numPools: number) => {
    if (currentEntries.length === 0) {
      setFeedback({ type: "error", text: "No entries exist in this tournament to partition." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const generatedNames = Array.from({ length: numPools }, (_, i) => `Pool ${String.fromCharCode(65 + i)}`);
      const partitioned = partitionEntriesIntoPools(currentEntries, generatedNames, "snake");
      await repo.batchUpdateEntries(
        tournament.id,
        partitioned.map((p) => ({ id: p.entryId, group_name: p.groupName, seed: p.seed }))
      );
      if (numPools === 2 || numPools === 4) {
        setPreferredPools(numPools);
        saveTournamentBracketPreference(tournament.id, {
          poolCount: numPools,
          bracketFormat: selectedFormat,
        });
      }
      await invalidateAll();
      setFeedback({ type: "success", text: `Balanced ${partitioned.length} teams across ${numPools} pools using snake seeding.` });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed to partition pools." });
    } finally {
      setBusy(false);
    }
  };

  // 2. Generate Pool Round-Robin Matches
  const handleGeneratePoolFixtures = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await repo.generatePoolMatches(tournament.id);
      await invalidateAll();
      setFeedback({
        type: "success",
        text: res.createdCount > 0
          ? `Successfully scheduled ${res.createdCount} pool round-robin fixtures.`
          : "All pool fixtures are already scheduled.",
      });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed to generate pool fixtures." });
    } finally {
      setBusy(false);
    }
  };

  // 3. Generate Automated Bracket Fixtures
  const handleGenerateBracket = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await repo.generateBracketFixtures(tournament.id, selectedFormat);
      await invalidateAll();
      setFeedback({
        type: "success",
        text: `Generated ${res.createdCount} playoff bracket fixtures. Auto-seeding resolved current qualified teams.`,
      });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed to generate bracket." });
    } finally {
      setBusy(false);
    }
  };

  // 4. Run Seeding Resolution
  const handleRunSeeding = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await repo.autoAssignTournamentPlayoffs(tournament.id);
      await invalidateAll();
      setFeedback({
        type: "success",
        text: res.updatedCount > 0
          ? `Auto-populated ${res.updatedCount} bracket slot(s) with qualified teams!`
          : "Bracket is already fully up to date based on the latest standings.",
      });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed to run bracket seeding." });
    } finally {
      setBusy(false);
    }
  };

  // 5. Update single team pool assignment
  const handleSaveEntryEdit = async () => {
    if (!editingEntry) return;
    setBusy(true);
    try {
      await repo.updateTournamentEntry(editingEntry.id, {
        group_name: editPool.trim() || null,
        seed: typeof editSeed === "number" ? editSeed : null,
      });
      await invalidateAll();
      setEditingEntry(null);
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed to update entry." });
    } finally {
      setBusy(false);
    }
  };

  // 6. Open & save bracket match edit
  const openEditBracketMatch = (m: MatchView) => {
    setEditingMatch(m);
    setMatchRound(m.round || "");
    setMatchStatus(m.status);
    setMatchWhen(toDatetimeLocal(m.scheduled_at));
    setMatchVenue(m.venue || "");
    setMatchHomeId(m.home_team_id);
    setMatchAwayId(m.away_team_id);
    setMatchHomePlaceholder(m.home_placeholder || "");
    setMatchAwayPlaceholder(m.away_placeholder || "");
  };

  const handleSaveBracketMatch = async () => {
    if (!editingMatch) return;
    if (matchHomeId && matchAwayId && matchHomeId === matchAwayId) {
      setFeedback({ type: "error", text: "Home and away teams cannot be the same team." });
      return;
    }
    const parsedTime = matchWhen ? new Date(matchWhen) : null;
    if (matchWhen && (!parsedTime || Number.isNaN(parsedTime.getTime()))) {
      setFeedback({ type: "error", text: "Please enter a valid scheduled date and time." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await repo.updateMatch(editingMatch.id, {
        round: matchRound.trim() || null,
        status: matchStatus,
        scheduled_at: parsedTime ? parsedTime.toISOString() : editingMatch.scheduled_at,
        venue: matchVenue.trim(),
        home_team_id: matchHomeId || editingMatch.home_team_id,
        away_team_id: matchAwayId || editingMatch.away_team_id,
        home_placeholder: matchHomePlaceholder.trim() || null,
        away_placeholder: matchAwayPlaceholder.trim() || null,
      });
      await invalidateAll();
      setEditingMatch(null);
      setFeedback({ type: "success", text: `Updated bracket fixture "${matchRound.trim() || "Playoff Match"}".` });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed to update bracket fixture." });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBracketMatch = async () => {
    if (!deletingMatch) return;
    setBusy(true);
    setFeedback(null);
    try {
      await repo.deleteMatch(deletingMatch.id);
      await invalidateAll();
      setFeedback({ type: "success", text: `Removed playoff fixture "${deletingMatch.round || "Playoff Match"}".` });
      setDeletingMatch(null);
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed to delete fixture." });
      setDeletingMatch(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="flex h-[90vh] w-full max-w-6xl flex-col rounded-2xl border border-white/15 bg-forest-950 text-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-mint-400 text-navy-950 font-bold">
              <Trophy className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-white">Pools & Bracket Service Layer</h2>
              <p className="text-xs text-white/70">
                {tournament.name} · {categoryLabel(tournament.category)} · {currentEntries.length} Teams ·{" "}
                <span className="font-data">
                  {tournament.periods} × {tournament.period_length_min}m ({tournament.shot_clock_seconds}s clock)
                </span>
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={onClose}
            className="text-white/70 hover:bg-white/10 hover:text-white"
          >
            ✕ Close
          </Button>
        </div>

        {/* Feedback Alert Bar */}
        {feedback && (
          <div
            className={`flex items-center gap-2 border-b px-6 py-2.5 text-xs font-semibold ${
              feedback.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            {feedback.type === "success" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            <span className="flex-1">{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-auto opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex border-b border-white/10 bg-white/5 px-6">
          <button
            type="button"
            onClick={() => setActiveTab("pools")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === "pools"
                ? "border-mint-400 text-mint-300"
                : "border-transparent text-white/70 hover:text-white"
            }`}
          >
            <Layers className="h-4 w-4" />
            Pool Structures & Standings
            {poolNames.length > 0 && (
              <span className="rounded-full bg-forest-900 px-2 py-0.5 text-[10px] text-mint-300">
                {poolNames.length} Pools
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("bracket")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === "bracket"
                ? "border-mint-400 text-mint-300"
                : "border-transparent text-white/70 hover:text-white"
            }`}
          >
            <GitBranch className="h-4 w-4" />
            Automated Bracket Generator
            {playoffMatches.length > 0 && (
              <span className="rounded-full bg-forest-900 px-2 py-0.5 text-[10px] text-emerald-300">
                {playoffMatches.length} Fixtures
              </span>
            )}
          </button>
        </div>

        {/* Tab Content Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "pools" ? (
            <div className="space-y-6">
              {/* Pool Actions Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-4">
                <div>
                  <h3 className="text-sm font-bold text-white">Pool Configuration & Quick Actions</h3>
                  <p className="text-xs text-white/60">
                    Auto-balance teams into pools or schedule round-robin group matches.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => handleAutoPartition(2)}
                    className={`bg-transparent text-xs text-white hover:bg-white/10 ${
                      preferredPools === 2 ? "border-mint-400/70 bg-mint-400/10" : "border-white/20"
                    }`}
                    title="Split entries evenly into Pool A and Pool B"
                  >
                    <Shuffle className="mr-1.5 h-3.5 w-3.5 text-mint-400" />
                    Split 2 Pools
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => handleAutoPartition(4)}
                    className={`bg-transparent text-xs text-white hover:bg-white/10 ${
                      preferredPools === 4 ? "border-mint-400/70 bg-mint-400/10" : "border-white/20"
                    }`}
                    title="Split entries into Pool A, B, C, D"
                  >
                    <Shuffle className="mr-1.5 h-3.5 w-3.5 text-mint-400" />
                    Split 4 Pools
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={handleGeneratePoolFixtures}
                    className="bg-mint-400 text-xs font-bold text-navy-950 hover:bg-mint-300"
                    title="Generate all round-robin pool fixtures for this tournament"
                  >
                    <Play className="mr-1.5 h-3.5 w-3.5" />
                    Generate Pool Fixtures ({poolMatches.length} existing)
                  </Button>
                </div>
              </div>

              {/* Pool Standings & Group Tables */}
              {lp ? (
                <LoadingState />
              ) : poolNames.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/20 p-8 text-center text-sm text-white/70">
                  No pools defined yet. Use "Split 2 Pools" above or assign pool names to tournament entries.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {poolNames.map((poolName) => {
                    const standings = pools![poolName] ?? [];
                    return (
                      <div
                        key={poolName}
                        className="overflow-hidden rounded-xl border border-white/15 bg-white/5 shadow-sm"
                      >
                        <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded bg-mint-400 text-xs font-bold text-navy-950">
                              {poolName.replace("Pool ", "")}
                            </span>
                            <span className="font-bold text-white">{poolName}</span>
                            <span className="text-xs text-white/60">
                              ({standings.length} Teams)
                            </span>
                          </div>
                          <span className="text-[11px] text-white/60">
                            Win=3 · Draw=1 · Loss=0
                          </span>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-white/10 bg-black/20 text-[10px] uppercase tracking-wider text-white/60">
                                <th scope="col" className="py-2 pl-4 pr-1 text-center w-8">#</th>
                                <th scope="col" className="py-2 px-2">Team</th>
                                <th scope="col" className="py-2 px-2 text-center">P</th>
                                <th scope="col" className="py-2 px-2 text-center">W</th>
                                <th scope="col" className="py-2 px-2 text-center">D</th>
                                <th scope="col" className="py-2 px-2 text-center">L</th>
                                <th scope="col" className="py-2 px-2 text-center">GD</th>
                                <th scope="col" className="py-2 px-2 text-center font-bold text-mint-300">Pts</th>
                                <th scope="col" className="py-2 pr-4 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                              {standings.map((row) => {
                                const entry = currentEntries.find((e) => e.team_id === row.team_id);
                                return (
                                  <tr key={row.team_id} className="hover:bg-white/5">
                                    <td className="py-2.5 pl-4 pr-1 text-center font-bold text-white/90">
                                      {row.position}
                                    </td>
                                    <td className="py-2.5 px-2 font-medium text-white">
                                      <div className="flex items-center gap-2">
                                        <SchoolLogo
                                          schoolName={row.school_name}
                                          logoUrl={row.school_logo_url}
                                          className="h-5 w-5 rounded bg-white p-0.5"
                                        />
                                        <span className="truncate max-w-[140px]">{row.school_name}</span>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-2 text-center font-mono text-white/80">{row.played}</td>
                                    <td className="py-2.5 px-2 text-center font-mono text-emerald-400">{row.won}</td>
                                    <td className="py-2.5 px-2 text-center font-mono text-white/60">{row.drawn}</td>
                                    <td className="py-2.5 px-2 text-center font-mono text-rose-400">{row.lost}</td>
                                    <td className="py-2.5 px-2 text-center font-mono text-white/80">
                                      {row.goal_difference > 0 ? `+${row.goal_difference}` : row.goal_difference}
                                    </td>
                                    <td className="py-2.5 px-2 text-center font-mono font-bold text-mint-300">
                                      {row.points}
                                    </td>
                                    <td className="py-2.5 pr-4 text-right">
                                      {entry && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingEntry(entry);
                                            setEditPool(entry.group_name || "");
                                            setEditSeed(entry.seed ?? "");
                                          }}
                                          className="rounded border border-white/20 bg-white/5 px-2 py-0.5 text-[10px] text-white/80 hover:bg-white/10 hover:text-white"
                                        >
                                          Edit Pool
                                        </button>
                                      )}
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
          ) : (
            /* TAB 2: AUTOMATED BRACKET GENERATOR */
            <div className="space-y-6">
              {/* Generator Configuration Panel */}
              <div className="rounded-xl border border-white/15 bg-white/5 p-6 shadow-sm">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-mint-400" />
                      Automated Bracket Generator
                    </h3>
                    <p className="mt-1 text-xs text-white/70">
                      Select bracket playoff format to create placeholder fixtures, then automatically seed them from pool standings.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      onClick={handleGenerateBracket}
                      disabled={busy}
                      className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300"
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Generate Bracket Fixtures
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleRunSeeding}
                      disabled={busy}
                      className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300"
                    >
                      <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                      Auto-Populate from Standings
                    </Button>
                  </div>
                </div>

                {/* Format Selector Cards */}
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {BRACKET_FORMATS.map((fmt) => {
                    const isSelected = selectedFormat === fmt.id;
                    return (
                      <div
                        key={fmt.id}
                        onClick={() => {
                          setSelectedFormat(fmt.id);
                          const nextPools = fmt.id === "four_pools_8_team" ? 4 : preferredPools === 0 ? 0 : 2;
                          setPreferredPools(nextPools);
                          saveTournamentBracketPreference(tournament.id, {
                            poolCount: nextPools,
                            bracketFormat: fmt.id,
                          });
                        }}
                        className={`cursor-pointer rounded-lg border p-4 transition ${
                          isSelected
                            ? "border-mint-400 bg-mint-400/10 ring-1 ring-mint-400"
                            : "border-white/15 bg-white/5 hover:border-white/30 hover:bg-white/10"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-white">{fmt.label}</span>
                          <span className="rounded bg-black/40 px-2 py-0.5 text-[10px] text-white/80">
                            {fmt.matchCount} Matches
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-white/70">{fmt.description}</p>
                        <div className="mt-3 text-[11px] font-semibold text-mint-300">
                          Recommended for {fmt.recommendedTeams}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live Bracket Fixtures List / Cards */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold uppercase tracking-wider text-white/80">
                    Playoff & Bracket Fixtures ({playoffMatches.length})
                  </h4>
                  <span className="text-xs text-white/60">
                    Placeholders automatically evaluate into assigned teams as matches conclude.
                  </span>
                </div>

                {playoffMatches.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/20 p-8 text-center text-sm text-white/70">
                    No playoff fixtures generated yet. Click "Generate Bracket Fixtures" above.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {playoffMatches.map((m) => {
                      const isHomePlaceholder =
                        !m.home_school ||
                        m.home_team_id.startsWith("placeholder") ||
                        m.home_team_id.startsWith("tbd") ||
                        m.home_team.name.startsWith("1st") ||
                        m.home_team.name.startsWith("2nd") ||
                        m.home_team.name.startsWith("Winner");

                      const isAwayPlaceholder =
                        !m.away_school ||
                        m.away_team_id.startsWith("placeholder") ||
                        m.away_team_id.startsWith("tbd") ||
                        m.away_team.name.startsWith("1st") ||
                        m.away_team.name.startsWith("2nd") ||
                        m.away_team.name.startsWith("Winner");

                      const canDelete = m.status === "scheduled" || m.status === "postponed";

                      return (
                        <div
                          key={m.id}
                          className="rounded-xl border border-white/15 bg-white/5 p-4 shadow-sm"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2 text-xs">
                            <span className="font-bold text-mint-300 truncate">{m.round || "Playoff Match"}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="rounded bg-black/40 px-2 py-0.5 text-[10px] uppercase font-mono text-white/70">
                                {m.status}
                              </span>
                              <button
                                type="button"
                                title="Edit bracket fixture"
                                onClick={() => openEditBracketMatch(m)}
                                className="rounded border border-mint-500/30 bg-mint-500/10 p-1 text-mint-300 hover:bg-mint-500/20"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  title="Delete scheduled playoff fixture"
                                  onClick={() => setDeletingMatch(m)}
                                  className="rounded border border-red-500/30 bg-red-500/10 p-1 text-red-300 hover:bg-red-500/20"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 space-y-2 text-sm">
                            {/* Home Team */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 truncate">
                                {isHomePlaceholder ? (
                                  <span className="flex h-5 w-5 items-center justify-center rounded border border-dashed border-mint-400/50 text-[10px] text-mint-400">
                                    ?
                                  </span>
                                ) : (
                                  <SchoolLogo
                                    schoolName={m.home_school?.name}
                                    logoUrl={m.home_school?.logo_url}
                                    className="h-5 w-5 rounded bg-white p-0.5"
                                  />
                                )}
                                <span className={isHomePlaceholder ? "italic text-mint-200" : "font-semibold text-white"}>
                                  {m.home_placeholder || m.home_school?.name || "TBD (Home)"}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-white">
                                {m.status === "completed" || m.status === "live" ? m.home_score : "—"}
                              </span>
                            </div>

                            {/* Away Team */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 truncate">
                                {isAwayPlaceholder ? (
                                  <span className="flex h-5 w-5 items-center justify-center rounded border border-dashed border-mint-400/50 text-[10px] text-mint-400">
                                    ?
                                  </span>
                                ) : (
                                  <SchoolLogo
                                    schoolName={m.away_school?.name}
                                    logoUrl={m.away_school?.logo_url}
                                    className="h-5 w-5 rounded bg-white p-0.5"
                                  />
                                )}
                                <span className={isAwayPlaceholder ? "italic text-mint-200" : "font-semibold text-white"}>
                                  {m.away_placeholder || m.away_school?.name || "TBD (Away)"}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-white">
                                {m.status === "completed" || m.status === "live" ? m.away_score : "—"}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-white/5 px-6 py-3">
          <div className="flex items-center gap-2 text-xs text-white/60">
            <Info className="h-4 w-4 text-mint-400" />
            <span>Pool and bracket changes instantly update public tournament tables and fixtures.</span>
          </div>
          <Button
            size="sm"
            onClick={onClose}
            className="bg-white/10 text-white hover:bg-white/20"
          >
            Done
          </Button>
        </div>
      </div>

      {/* Edit Entry Pool Modal */}
      {editingEntry && (
        <Dialog open onOpenChange={(open) => !open && setEditingEntry(null)}>
          <DialogContent className="border-white/20 bg-forest-950 text-white sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit Pool Assignment</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <label className="text-xs font-semibold text-white/70">Pool Name</label>
                <Input
                  value={editPool}
                  onChange={(e) => setEditPool(e.target.value)}
                  placeholder="e.g. Pool A, Pool B"
                  className={inputCls + " mt-1"}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-white/70">Seed Position in Pool</label>
                <Input
                  type="number"
                  min="1"
                  max="16"
                  value={editSeed}
                  onChange={(e) => setEditSeed(e.target.value ? parseInt(e.target.value, 10) : "")}
                  placeholder="e.g. 1"
                  className={inputCls + " mt-1"}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="ghost"
                onClick={() => setEditingEntry(null)}
                className="text-white/70 hover:bg-white/10"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveEntryEdit}
                disabled={busy}
                className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300"
              >
                Save Assignment
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {/* Edit Bracket Match Customization Dialog */}
      {editingMatch && (
        <Dialog open onOpenChange={(open) => !open && setEditingMatch(null)}>
          <DialogContent className="border-white/20 bg-forest-950 text-white sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Customize Bracket Fixture</DialogTitle>
              <DialogDescription className="text-xs text-white/60">
                Adjust round title, kickoff time, venue, status, or override assigned teams and seed placeholders.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-white/70">Round / Bracket Label</label>
                  <Input
                    value={matchRound}
                    onChange={(e) => setMatchRound(e.target.value)}
                    placeholder="e.g. Cup Semi-Final 1"
                    className={inputCls + " mt-1"}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-white/70">Status</label>
                  <Select value={matchStatus} onValueChange={(v) => setMatchStatus(v as MatchStatus)}>
                    <SelectTrigger className={inputCls + " mt-1"}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      <SelectItem value="scheduled">Scheduled</SelectItem>
                      <SelectItem value="postponed">Postponed / Delayed</SelectItem>
                      <SelectItem value="live">Live</SelectItem>
                      <SelectItem value="paused">Paused</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="abandoned">Abandoned</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-white/70">Date &amp; Time</label>
                  <Input
                    type="datetime-local"
                    value={matchWhen}
                    onChange={(e) => setMatchWhen(e.target.value)}
                    className={inputCls + " mt-1"}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-white/70">Venue</label>
                  <Input
                    value={matchVenue}
                    onChange={(e) => setMatchVenue(e.target.value)}
                    placeholder="Venue"
                    className={inputCls + " mt-1"}
                  />
                </div>
              </div>

              <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-white/70">Home Team</label>
                  <Select
                    value={matchHomeId}
                    onValueChange={(v) => {
                      setMatchHomeId(v);
                      if (!v.startsWith("placeholder") && !v.startsWith("tbd")) {
                        setMatchHomePlaceholder("");
                      }
                    }}
                  >
                    <SelectTrigger className={inputCls + " mt-1"}><SelectValue placeholder="Keep placeholder" /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      {(allTeams ?? []).map((v) => (
                        <SelectItem key={v.team.id} value={v.team.id}>
                          {v.school.name} ({categoryLabel(v.team.category)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-white/70">Away Team</label>
                  <Select
                    value={matchAwayId}
                    onValueChange={(v) => {
                      setMatchAwayId(v);
                      if (!v.startsWith("placeholder") && !v.startsWith("tbd")) {
                        setMatchAwayPlaceholder("");
                      }
                    }}
                  >
                    <SelectTrigger className={inputCls + " mt-1"}><SelectValue placeholder="Keep placeholder" /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      {(allTeams ?? []).map((v) => (
                        <SelectItem key={v.team.id} value={v.team.id}>
                          {v.school.name} ({categoryLabel(v.team.category)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-white/70">Home Seed Placeholder (optional)</label>
                  <Input
                    value={matchHomePlaceholder}
                    onChange={(e) => setMatchHomePlaceholder(e.target.value)}
                    placeholder="e.g. 1st Pool A"
                    className={inputCls + " mt-1"}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-white/70">Away Seed Placeholder (optional)</label>
                  <Input
                    value={matchAwayPlaceholder}
                    onChange={(e) => setMatchAwayPlaceholder(e.target.value)}
                    placeholder="e.g. 2nd Pool B"
                    className={inputCls + " mt-1"}
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingMatch(null)} className={ghostBtnCls}>
                Cancel
              </Button>
              <Button
                onClick={handleSaveBracketMatch}
                disabled={busy}
                className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300"
              >
                Save Fixture
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Confirm Delete Bracket Match Dialog */}
      {deletingMatch && (
        <Dialog open onOpenChange={(open) => !open && setDeletingMatch(null)}>
          <DialogContent className="border-white/20 bg-forest-950 text-white sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
                Delete Bracket Fixture?
              </DialogTitle>
              <DialogDescription className="text-xs text-white/70">
                Permanently remove <span className="font-semibold text-white">{deletingMatch.round || "Playoff Match"}</span> (status:{" "}
                <span className="font-mono text-white">{deletingMatch.status}</span>)?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setDeletingMatch(null)} className={ghostBtnCls}>
                Cancel
              </Button>
              <Button
                onClick={handleDeleteBracketMatch}
                disabled={busy}
                className="bg-red-600 font-bold text-white hover:bg-red-500"
              >
                Delete Fixture
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
