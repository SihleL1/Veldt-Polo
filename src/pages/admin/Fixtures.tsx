import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileSpreadsheet, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AdminPage, DarkField, DarkTable, Td, ghostBtnCls, inputCls } from "./shared";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { StatusBadge, formatKickoff } from "@/components/shared/MatchBits";
import { repo } from "@/lib/data";
import { qk, useMatches, useSeasons, useTeams, useTournaments } from "@/lib/hooks/useData";
import { categoryLabel } from "@/lib/domain/types";
import type { MatchStatus, MatchView, Verification } from "@/lib/domain/types";
import { FixtureCsvImporter } from "@/components/admin/FixtureCsvImporter";

const EDITABLE_STATUSES: { id: MatchStatus; label: string }[] = [
  { id: "scheduled", label: "Scheduled" },
  { id: "postponed", label: "Postponed / Delayed" },
  { id: "live", label: "Live" },
  { id: "paused", label: "Paused" },
  { id: "completed", label: "Completed" },
  { id: "abandoned", label: "Abandoned" },
];

function toDatetimeLocalValue(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminFixtures() {
  const { data: seasons } = useSeasons();
  const season = seasons?.find((s) => s.status === "active") ?? seasons?.[0];
  const { data: tournaments } = useTournaments({ seasonId: season?.id });
  const { data: teams } = useTeams();
  const { data: matches, isLoading } = useMatches({ seasonId: season?.id });
  const queryClient = useQueryClient();

  const [tournamentId, setTournamentId] = useState("");
  const [homeId, setHomeId] = useState("");
  const [awayId, setAwayId] = useState("");
  const [when, setWhen] = useState("");
  const [venue, setVenue] = useState("");
  const [round, setRound] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState("all");
  const [importModalOpen, setImportModalOpen] = useState(false);

  // Edit match modal state
  const [editingMatch, setEditingMatch] = useState<MatchView | null>(null);
  const [editTournamentId, setEditTournamentId] = useState("");
  const [editHomeId, setEditHomeId] = useState("");
  const [editAwayId, setEditAwayId] = useState("");
  const [editWhen, setEditWhen] = useState("");
  const [editVenue, setEditVenue] = useState("");
  const [editRound, setEditRound] = useState("");
  const [editStatus, setEditStatus] = useState<MatchStatus>("scheduled");
  const [editPeriods, setEditPeriods] = useState(4);
  const [editPeriodMin, setEditPeriodMin] = useState(7);
  const [editShotClockSec, setEditShotClockSec] = useState(30);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Guarded delete dialog state
  const [deletingMatch, setDeletingMatch] = useState<MatchView | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const teamById = useMemo(() => new Map((teams ?? []).map((v) => [v.team.id, v])), [teams]);
  const filtered = useMemo(() => {
    const list = matches ?? [];
    const f = filterStatus === "all" ? list : list.filter((m) => m.status === filterStatus);
    return [...f].sort((a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at));
  }, [matches, filterStatus]);

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.matches({ seasonId: season?.id }) }),
      queryClient.invalidateQueries({ queryKey: ["matches"] }),
      queryClient.invalidateQueries({ queryKey: ["pool-standings"] }),
    ]);
  }

  async function create() {
    const tournament = (tournaments ?? []).find((t) => t.id === tournamentId);
    if (!tournament || !homeId || !awayId || !when) {
      setError("Choose a tournament, both teams and a date/time. Create the tournament first if none exist.");
      return;
    }
    if (homeId === awayId) {
      setError("A team cannot play itself.");
      return;
    }
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await repo.createMatch({
        tournament_id: tournament.id,
        season_id: tournament.season_id,
        home_team_id: homeId,
        away_team_id: awayId,
        scheduled_at: new Date(when).toISOString(),
        venue: venue.trim(),
        round: round.trim() || null,
        status: "scheduled",
        home_score: 0,
        away_score: 0,
        periods: tournament.periods,
        period_length_ms: tournament.period_length_min * 60_000,
        shot_clock_ms: tournament.shot_clock_seconds * 1000,
      });
      setWhen("");
      setSuccessMsg("Scheduled new match fixture.");
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not schedule the match.");
    } finally {
      setBusy(false);
    }
  }

  function openEditDialog(m: MatchView) {
    setEditError(null);
    setEditingMatch(m);
    setEditTournamentId(m.tournament_id);
    setEditHomeId(m.home_team_id);
    setEditAwayId(m.away_team_id);
    setEditWhen(toDatetimeLocalValue(m.scheduled_at));
    setEditVenue(m.venue || "");
    setEditRound(m.round || "");
    setEditStatus(m.status);
    setEditPeriods(m.periods || 4);
    setEditPeriodMin(Math.max(1, Math.round((m.period_length_ms || 420_000) / 60_000)));
    setEditShotClockSec(Math.max(10, Math.round((m.shot_clock_ms || 30_000) / 1000)));
  }

  async function saveMatchEdits() {
    if (!editingMatch) return;
    if (!editTournamentId || !editHomeId || !editAwayId || !editWhen) {
      setEditError("Tournament, both teams, and scheduled date/time are required.");
      return;
    }
    if (editHomeId === editAwayId) {
      setEditError("A team cannot play itself.");
      return;
    }
    const parsedTime = new Date(editWhen);
    if (Number.isNaN(parsedTime.getTime())) {
      setEditError("Please enter a valid date and time.");
      return;
    }
    if (!Number.isInteger(editPeriods) || editPeriods < 1 || editPeriods > 8) {
      setEditError("Periods must be between 1 and 8.");
      return;
    }
    if (!Number.isInteger(editPeriodMin) || editPeriodMin < 1 || editPeriodMin > 30) {
      setEditError("Period length must be between 1 and 30 minutes.");
      return;
    }
    if (!Number.isInteger(editShotClockSec) || editShotClockSec < 10 || editShotClockSec > 60) {
      setEditError("Shot clock must be between 10 and 60 seconds.");
      return;
    }

    const chosenTournament = (tournaments ?? []).find((t) => t.id === editTournamentId);
    setSavingEdit(true);
    setEditError(null);
    try {
      await repo.updateMatch(editingMatch.id, {
        tournament_id: editTournamentId,
        season_id: chosenTournament?.season_id ?? editingMatch.season_id,
        home_team_id: editHomeId,
        away_team_id: editAwayId,
        scheduled_at: parsedTime.toISOString(),
        venue: editVenue.trim(),
        round: editRound.trim() || null,
        status: editStatus,
        periods: editPeriods,
        period_length_ms: editPeriodMin * 60_000,
        shot_clock_ms: editShotClockSec * 1000,
      });
      setSuccessMsg("Updated fixture details.");
      setEditingMatch(null);
      await invalidateAll();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Could not update match.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDeleteMatch() {
    if (!deletingMatch) return;
    setDeletingBusy(true);
    setError(null);
    try {
      await repo.deleteMatch(deletingMatch.id);
      setSuccessMsg(`Deleted fixture: ${deletingMatch.home_school.name} vs ${deletingMatch.away_school.name}.`);
      setDeletingMatch(null);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete match.");
      setDeletingMatch(null);
    } finally {
      setDeletingBusy(false);
    }
  }

  async function setVerification(id: string, verification: Verification) {
    let reason = "";
    if (verification === "disputed") reason = prompt("Reason for disputing this result?") ?? "";
    if (verification === "disputed" && !reason.trim()) return;
    await repo
      .setVerification(id, verification, reason || "Verified by administrator", { id: "admin", name: "Administrator" })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not update verification."));
    await invalidateAll();
  }

  return (
    <AdminPage
      title="Fixtures & matches"
      sub="Schedule, edit, postpone, or delete scheduled fixtures. Live and completed match records are protected from deletion."
      action={
        <Button
          onClick={() => setImportModalOpen(true)}
          className="gap-2 bg-mint-400 font-bold text-navy-950 hover:bg-mint-300 text-xs shadow-sm"
        >
          <FileSpreadsheet className="h-4 w-4" /> Import CSV Fixtures
        </Button>
      }
    >
      <form
        className="grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <DarkField label="Tournament">
          <Select value={tournamentId} onValueChange={setTournamentId}>
            <SelectTrigger className={inputCls}><SelectValue placeholder="Select tournament…" /></SelectTrigger>
            <SelectContent className="border-navy-700 bg-navy-950 text-white">
              {(tournaments ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.name} ({categoryLabel(t.category)})</SelectItem>)}
            </SelectContent>
          </Select>
        </DarkField>
        <DarkField label="Home team">
          <Select value={homeId} onValueChange={setHomeId}>
            <SelectTrigger className={inputCls}><SelectValue placeholder="Home…" /></SelectTrigger>
            <SelectContent className="border-navy-700 bg-navy-950 text-white">
              {(teams ?? []).map((v) => <SelectItem key={v.team.id} value={v.team.id}>{v.school.name} ({categoryLabel(v.team.category)})</SelectItem>)}
            </SelectContent>
          </Select>
        </DarkField>
        <DarkField label="Away team">
          <Select value={awayId} onValueChange={setAwayId}>
            <SelectTrigger className={inputCls}><SelectValue placeholder="Away…" /></SelectTrigger>
            <SelectContent className="border-navy-700 bg-navy-950 text-white">
              {(teams ?? []).map((v) => <SelectItem key={v.team.id} value={v.team.id}>{v.school.name} ({categoryLabel(v.team.category)})</SelectItem>)}
            </SelectContent>
          </Select>
        </DarkField>
        <DarkField label="Date & time">
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={inputCls} />
        </DarkField>
        <DarkField label="Venue / round">
          <div className="flex gap-2">
            <Input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Venue" className={inputCls} />
            <Input value={round} onChange={(e) => setRound(e.target.value)} placeholder="Rd" className={inputCls + " w-20"} />
          </div>
        </DarkField>
        <div className="flex items-end">
          <Button type="submit" disabled={busy} className="w-full bg-mint-400 font-bold text-navy-950 hover:bg-mint-300">
            {busy ? "Saving…" : "Schedule"}
          </Button>
        </div>
        {error && <p className="lg:col-span-6 text-sm text-red-300">{error}</p>}
        {successMsg && <p className="lg:col-span-6 text-xs text-emerald-300 font-medium bg-emerald-950/40 border border-emerald-500/30 p-2.5 rounded-lg">{successMsg}</p>}
      </form>

      <div className="mt-5 flex items-center gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-white/80">Filter</span>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className={inputCls + " w-44"}><SelectValue /></SelectTrigger>
          <SelectContent className="border-white/20 bg-forest-950 text-white">
            {["all", "scheduled", "postponed", "live", "paused", "completed"].map((s) => (
              <SelectItem key={s} value={s}>{s === "all" ? "All statuses" : s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-3">
        {isLoading ? (
          <LoadingState />
        ) : filtered.length === 0 ? (
          <EmptyState dark title="No matches found" hint="Schedule matches above, or adjust the filter." />
        ) : (
          <DarkTable headers={["Date", "Match", "Score", "Status", "Verification", "Actions"]} caption="Season matches">
            {filtered.map((m) => {
              const k = formatKickoff(m.scheduled_at);
              const canDelete = m.status === "scheduled" || m.status === "postponed";
              return (
                <tr key={m.id} className="border-t border-white/5 text-white">
                  <Td mono className="whitespace-nowrap text-xs">{k.date} {k.time}</Td>
                  <Td>
                    <span className="font-semibold text-white">{m.home_school.name}</span>
                    <span className="text-white/60"> vs </span>
                    <span className="font-semibold text-white">{m.away_school.name}</span>
                    <span className="block text-[11px] text-white/75">
                      {m.tournament_name}{m.round ? ` · ${m.round}` : ""}{m.venue ? ` · ${m.venue}` : ""}
                    </span>
                  </Td>
                  <Td mono className="text-center font-bold text-white">
                    {m.status === "scheduled" || m.status === "postponed" ? "—" : `${m.home_score}–${m.away_score}`}
                  </Td>
                  <Td><StatusBadge status={m.status} verification={m.verification} /></Td>
                  <Td className="text-right">
                    {m.status === "completed" ? (
                      <span className="inline-flex gap-1.5">
                        {(["verified", "unverified", "disputed"] as Verification[]).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => void setVerification(m.id, v)}
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                              m.verification === v ? "bg-mint-400 font-bold text-navy-950 shadow-xs" : "border border-white/20 text-white/80 hover:bg-white/10 hover:text-white"
                            }`}
                          >
                            {v}
                          </button>
                        ))}
                      </span>
                    ) : (
                      <span className="text-xs text-white/60">—</span>
                    )}
                  </Td>
                  <Td className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-mint-500/30 bg-mint-500/10 text-mint-300 hover:bg-mint-500/20 text-xs font-semibold gap-1"
                        onClick={() => openEditDialog(m)}
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Delete ${m.home_school.name} vs ${m.away_school.name}`}
                          className="border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200 text-xs px-2.5"
                          onClick={() => {
                            setError(null);
                            setDeletingMatch(m);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Link to={`/score/${m.id}`} className="text-xs font-semibold text-mint-400 hover:underline whitespace-nowrap">
                        Console →
                      </Link>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </DarkTable>
        )}
      </div>
      <p className="mt-3 text-xs text-white/70">
        Team lookups resolve through the tournament's category; cross-category fixtures are prevented at the database level
        ({teamById.size} teams available). Only scheduled or postponed fixtures may be deleted.
      </p>

      {/* Edit Match Dialog */}
      {editingMatch && (
        <Dialog open={!!editingMatch} onOpenChange={(open) => !open && setEditingMatch(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle className="text-white text-lg">Edit Match Fixture</DialogTitle>
              <DialogDescription className="text-white/60 text-xs">
                Reschedule kickoff time, update venue/teams, mark a delay as postponed, or adjust match clock settings.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <DarkField label="Tournament">
                  <Select value={editTournamentId} onValueChange={setEditTournamentId}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-navy-700 bg-navy-950 text-white">
                      {(tournaments ?? []).map((t) => (
                        <SelectItem key={t.id} value={t.id}>{t.name} ({categoryLabel(t.category)})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </DarkField>
                <DarkField label="Match status">
                  <Select value={editStatus} onValueChange={(v) => setEditStatus(v as MatchStatus)}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-navy-700 bg-navy-950 text-white">
                      {EDITABLE_STATUSES.map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </DarkField>
                <DarkField label="Home team">
                  <Select value={editHomeId} onValueChange={setEditHomeId}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-navy-700 bg-navy-950 text-white">
                      {(teams ?? []).map((v) => (
                        <SelectItem key={v.team.id} value={v.team.id}>{v.school.name} ({categoryLabel(v.team.category)})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </DarkField>
                <DarkField label="Away team">
                  <Select value={editAwayId} onValueChange={setEditAwayId}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-navy-700 bg-navy-950 text-white">
                      {(teams ?? []).map((v) => (
                        <SelectItem key={v.team.id} value={v.team.id}>{v.school.name} ({categoryLabel(v.team.category)})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </DarkField>
                <DarkField label="Date & time">
                  <Input type="datetime-local" value={editWhen} onChange={(e) => setEditWhen(e.target.value)} className={inputCls} />
                </DarkField>
                <DarkField label="Venue">
                  <Input value={editVenue} onChange={(e) => setEditVenue(e.target.value)} placeholder="Venue" className={inputCls} />
                </DarkField>
                <DarkField label="Round / Stage label">
                  <Input value={editRound} onChange={(e) => setEditRound(e.target.value)} placeholder="e.g. Pool A - Round 1" className={inputCls} />
                </DarkField>
              </div>

              <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-3">
                <DarkField label="Periods (1–8)">
                  <Input
                    type="number"
                    min={1}
                    max={8}
                    value={editPeriods}
                    onChange={(e) => setEditPeriods(Number(e.target.value) || 4)}
                    className={`${inputCls} font-data`}
                  />
                </DarkField>
                <DarkField label="Period length (min)">
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    value={editPeriodMin}
                    onChange={(e) => setEditPeriodMin(Number(e.target.value) || 7)}
                    className={`${inputCls} font-data`}
                  />
                </DarkField>
                <DarkField label="Shot clock (seconds)">
                  <Input
                    type="number"
                    min={10}
                    max={60}
                    value={editShotClockSec}
                    onChange={(e) => setEditShotClockSec(Number(e.target.value) || 30)}
                    className={`${inputCls} font-data`}
                  />
                </DarkField>
              </div>

              {editError && <p className="text-xs text-red-300">{editError}</p>}
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" className={ghostBtnCls} onClick={() => setEditingMatch(null)} disabled={savingEdit}>
                Cancel
              </Button>
              <Button className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300" onClick={() => void saveMatchEdits()} disabled={savingEdit}>
                {savingEdit ? "Saving…" : "Save Changes"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Scheduled/Postponed Match Confirmation Dialog */}
      {deletingMatch && (
        <Dialog open={!!deletingMatch} onOpenChange={(open) => !open && setDeletingMatch(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-white text-lg">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
                Delete Scheduled Match?
              </DialogTitle>
              <DialogDescription className="text-white/70 text-xs leading-relaxed">
                This will permanently remove{" "}
                <span className="font-semibold text-white">
                  {deletingMatch.home_school.name} vs {deletingMatch.away_school.name}
                </span>{" "}
                ({deletingMatch.tournament_name}, status: <span className="font-mono text-white">{deletingMatch.status}</span>).
              </DialogDescription>
            </DialogHeader>

            <DialogFooter className="gap-2 sm:gap-2 mt-2">
              <Button variant="outline" className={ghostBtnCls} onClick={() => setDeletingMatch(null)} disabled={deletingBusy}>
                Cancel
              </Button>
              <Button
                className="bg-red-600 font-bold text-white hover:bg-red-500 gap-1.5"
                onClick={() => void confirmDeleteMatch()}
                disabled={deletingBusy}
              >
                <Trash2 className="h-4 w-4" />
                {deletingBusy ? "Deleting…" : "Delete Match"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Bulk CSV Fixtures Import Modal */}
      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
        <DialogContent className="max-w-4xl bg-forest-950 border-white/20 text-white p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-white flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-mint-400" /> Bulk Import Tournament Fixtures
            </DialogTitle>
          </DialogHeader>
          <div className="mt-2">
            <FixtureCsvImporter
              compact
              defaultTournamentId={tournamentId}
              onImportComplete={() => setImportModalOpen(false)}
            />
          </div>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}
