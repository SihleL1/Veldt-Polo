import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AdminPage, DarkField, ghostBtnCls, inputCls } from "./shared";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { repo } from "@/lib/data";
import { qk, useEntries, useSeasons, useTeams, useTournaments } from "@/lib/hooks/useData";
import { TEAM_CATEGORIES, categoryLabel, type Tournament, type TournamentStatus } from "@/lib/domain/types";
import {
  BRACKET_FORMATS,
  type BracketFormat,
  getTournamentBracketPreference,
  recommendedFormatForPools,
  saveTournamentBracketPreference,
} from "@/lib/services/poolBracketService";
import { TournamentPoolManager } from "./TournamentPoolManager";

const TOURNAMENT_STATUSES: { id: TournamentStatus; label: string }[] = [
  { id: "scheduled", label: "Scheduled" },
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

export default function AdminTournaments() {
  const { data: seasons } = useSeasons();
  const season = seasons?.find((s) => s.status === "active") ?? seasons?.[0];
  const { data: tournaments, isLoading } = useTournaments({ seasonId: season?.id });
  const queryClient = useQueryClient();

  // Create form state
  const [name, setName] = useState("");
  const [category, setCategory] = useState(TEAM_CATEGORIES[0].id);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [venue, setVenue] = useState("");
  const [province, setProvince] = useState("");
  const [periods, setPeriods] = useState(4);
  const [periodLengthMin, setPeriodLengthMin] = useState(7);
  const [shotClockSeconds, setShotClockSeconds] = useState(30);
  const [poolCount, setPoolCount] = useState<0 | 2 | 4>(2);
  const [bracketFormat, setBracketFormat] = useState<BracketFormat>("cup_4_team");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [openEntries, setOpenEntries] = useState<string | null>(null);
  const [managedTournament, setManagedTournament] = useState<Tournament | null>(null);

  // Edit tournament modal state
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState(TEAM_CATEGORIES[0].id);
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editVenue, setEditVenue] = useState("");
  const [editProvince, setEditProvince] = useState("");
  const [editStatus, setEditStatus] = useState<TournamentStatus>("scheduled");
  const [editPeriods, setEditPeriods] = useState(4);
  const [editPeriodLengthMin, setEditPeriodLengthMin] = useState(7);
  const [editShotClockSeconds, setEditShotClockSeconds] = useState(30);
  const [editPoolCount, setEditPoolCount] = useState<0 | 2 | 4>(2);
  const [editBracketFormat, setEditBracketFormat] = useState<BracketFormat>("cup_4_team");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const selectedPreset = BRACKET_FORMATS.find((f) => f.id === bracketFormat);
  const editSelectedPreset = BRACKET_FORMATS.find((f) => f.id === editBracketFormat);

  function clampRules(p: number, len: number, sc: number): string | null {
    if (!Number.isInteger(p) || p < 1 || p > 8) return "Periods must be between 1 and 8.";
    if (!Number.isInteger(len) || len < 1 || len > 30) return "Period length must be between 1 and 30 minutes.";
    if (!Number.isInteger(sc) || sc < 10 || sc > 60) return "Shot clock must be between 10 and 60 seconds.";
    return null;
  }

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.tournaments({ seasonId: season?.id }) }),
      queryClient.invalidateQueries({ queryKey: ["tournaments"] }),
      queryClient.invalidateQueries({ queryKey: ["tournament"] }),
    ]);
  }

  async function create() {
    if (!name.trim() || !season || !startDate || !province.trim()) {
      setError("Tournament name, start date and province are required (and a season must exist).");
      return;
    }
    const resolvedEnd = endDate || startDate;
    if (resolvedEnd < startDate) {
      setError("End date must be on or after the start date.");
      return;
    }
    const ruleErr = clampRules(periods, periodLengthMin, shotClockSeconds);
    if (ruleErr) {
      setError(ruleErr);
      return;
    }

    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const created = await repo.upsertTournament({
        name: name.trim(),
        season_id: season.id,
        category,
        start_date: startDate,
        end_date: resolvedEnd,
        venue: venue.trim(),
        province: province.trim(),
        status: "scheduled",
        published: false,
        periods,
        period_length_min: periodLengthMin,
        shot_clock_seconds: shotClockSeconds,
      });
      saveTournamentBracketPreference(created.id, { poolCount, bracketFormat });
      setName("");
      setVenue("");
      setStartDate("");
      setEndDate("");
      setSuccessMsg(
        `Created "${created.name}" (${periods} × ${periodLengthMin}m, ${shotClockSeconds}s shot clock, ${
          poolCount === 0 ? "Knockout Only" : `${poolCount} Pools`
        } · ${selectedPreset?.label ?? bracketFormat}).`,
      );
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the tournament.");
    } finally {
      setBusy(false);
    }
  }

  function openEdit(t: Tournament) {
    const pref = getTournamentBracketPreference(t.id);
    setEditError(null);
    setEditingTournament(t);
    setEditName(t.name);
    setEditCategory(t.category);
    setEditStartDate(t.start_date);
    setEditEndDate(t.end_date || t.start_date);
    setEditVenue(t.venue || "");
    setEditProvince(t.province || "");
    setEditStatus(t.status);
    setEditPeriods(t.periods || 4);
    setEditPeriodLengthMin(t.period_length_min || 7);
    setEditShotClockSeconds(t.shot_clock_seconds || 30);
    setEditPoolCount(pref.poolCount);
    setEditBracketFormat(pref.bracketFormat);
  }

  async function saveEdit() {
    if (!editingTournament) return;
    if (!editName.trim() || !editStartDate || !editProvince.trim()) {
      setEditError("Tournament name, start date, and province are required.");
      return;
    }
    const resolvedEnd = editEndDate || editStartDate;
    if (resolvedEnd < editStartDate) {
      setEditError("End date must be on or after the start date.");
      return;
    }
    const ruleErr = clampRules(editPeriods, editPeriodLengthMin, editShotClockSeconds);
    if (ruleErr) {
      setEditError(ruleErr);
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    try {
      await repo.upsertTournament({
        id: editingTournament.id,
        name: editName.trim(),
        season_id: editingTournament.season_id,
        category: editCategory,
        start_date: editStartDate,
        end_date: resolvedEnd,
        venue: editVenue.trim(),
        province: editProvince.trim(),
        status: editStatus,
        periods: editPeriods,
        period_length_min: editPeriodLengthMin,
        shot_clock_seconds: editShotClockSeconds,
      });
      saveTournamentBracketPreference(editingTournament.id, {
        poolCount: editPoolCount,
        bracketFormat: editBracketFormat,
      });
      setSuccessMsg(`Saved changes to "${editName.trim()}".`);
      setEditingTournament(null);
      await invalidateAll();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Could not update tournament.");
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <AdminPage
      title="Tournaments"
      sub="Configure tournament dates, competition rules (periods, period length, shot clock), and automated pool & bracket breakdown presets."
    >
      <form
        className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <DarkField label="Tournament name">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cape Town Premier Tournament" className={inputCls} />
            </DarkField>
          </div>
          <DarkField label="Category">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
              <SelectContent className="border-white/20 bg-forest-950 text-white">
                {TEAM_CATEGORIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </DarkField>
          <DarkField label="Start date">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (!endDate) setEndDate(e.target.value);
              }}
              className={inputCls}
            />
          </DarkField>
          <DarkField label="End date">
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
          </DarkField>
          <DarkField label="Province">
            <Input value={province} onChange={(e) => setProvince(e.target.value)} placeholder="Province" className={inputCls} />
          </DarkField>
        </div>

        <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.7fr_0.8fr_0.8fr_1fr_1.6fr_auto]">
          <DarkField label="Venue">
            <Input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Venue" className={inputCls} />
          </DarkField>
          <DarkField label="Periods (1–8)">
            <Input
              type="number"
              min={1}
              max={8}
              value={periods}
              onChange={(e) => setPeriods(Number(e.target.value) || 4)}
              className={`${inputCls} font-data`}
            />
          </DarkField>
          <DarkField label="Period Min (1–30)">
            <Input
              type="number"
              min={1}
              max={30}
              value={periodLengthMin}
              onChange={(e) => setPeriodLengthMin(Number(e.target.value) || 7)}
              className={`${inputCls} font-data`}
            />
          </DarkField>
          <DarkField label="Shot Clock (s)">
            <Input
              type="number"
              min={10}
              max={60}
              value={shotClockSeconds}
              onChange={(e) => setShotClockSeconds(Number(e.target.value) || 30)}
              className={`${inputCls} font-data`}
            />
          </DarkField>
          <DarkField label="Pool Split">
            <Select
              value={String(poolCount)}
              onValueChange={(v) => {
                const count = Number(v) as 0 | 2 | 4;
                setPoolCount(count);
                setBracketFormat(recommendedFormatForPools(count));
              }}
            >
              <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
              <SelectContent className="border-white/20 bg-forest-950 text-white">
                <SelectItem value="2">2 Pools (A &amp; B)</SelectItem>
                <SelectItem value="4">4 Pools (A–D)</SelectItem>
                <SelectItem value="0">Knockout Only</SelectItem>
              </SelectContent>
            </Select>
          </DarkField>
          <DarkField label="Automated Bracket Breakdown">
            <Select value={bracketFormat} onValueChange={(v) => setBracketFormat(v as BracketFormat)}>
              <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
              <SelectContent className="border-white/20 bg-forest-950 text-white">
                {BRACKET_FORMATS.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.label} ({f.matchCount} matches)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </DarkField>
          <div className="flex items-end">
            <Button type="submit" disabled={busy} className="w-full bg-mint-400 font-bold text-navy-950 hover:bg-mint-300 whitespace-nowrap">
              {busy ? "Saving…" : "Add Tournament"}
            </Button>
          </div>
        </div>

        {selectedPreset && (
          <p className="text-[11px] text-white/70">
            Bracket breakdown: <span className="text-mint-300 font-semibold">{selectedPreset.label}</span> — {selectedPreset.description} ({selectedPreset.recommendedTeams}). Customize individual pools &amp; playoff matches anytime via <span className="text-white font-semibold">Pools &amp; Bracket</span>.
          </p>
        )}
        {error && <p className="text-sm text-red-300">{error}</p>}
        {successMsg && <p className="text-xs text-emerald-300 font-medium bg-emerald-950/40 border border-emerald-500/30 p-2.5 rounded-lg">{successMsg}</p>}
      </form>

      <div className="mt-5">
        {isLoading ? (
          <LoadingState />
        ) : !tournaments || tournaments.length === 0 ? (
          <EmptyState dark title="No tournaments this season yet" />
        ) : (
          <div className="space-y-3">
            {tournaments.map((t) => {
              const pref = getTournamentBracketPreference(t.id);
              const fmt = BRACKET_FORMATS.find((f) => f.id === pref.bracketFormat);
              return (
                <div key={t.id} className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-white">{t.name}</p>
                      <p className="mt-0.5 text-xs text-white/75">
                        {categoryLabel(t.category)} · {t.venue || "Venue TBC"}, {t.province} · {t.start_date}
                        {t.end_date && t.end_date !== t.start_date ? ` → ${t.end_date}` : ""} ·{" "}
                        <span className="font-data">{t.entry_count} teams</span> ·{" "}
                        <span className="font-data">{t.periods} × {t.period_length_min} min, {t.shot_clock_seconds}s shot clock</span>
                        {fmt ? ` · ${pref.poolCount === 0 ? "Knockout" : `${pref.poolCount} Pools`} (${fmt.label})` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-mono text-[11px] uppercase tracking-wider ${t.published ? "text-emerald-300" : "text-white/60"}`}>
                        {t.published ? "published" : "draft"}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-mint-500/30 bg-mint-500/10 text-mint-300 hover:bg-mint-500/20 text-xs font-semibold gap-1"
                        onClick={() => openEdit(t)}
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-mint-400/40 bg-mint-400/10 text-mint-300 hover:bg-mint-400/20 hover:text-mint-200 font-semibold"
                        onClick={() => setManagedTournament(t)}
                      >
                        <Trophy className="mr-1.5 h-3.5 w-3.5 text-mint-400" />
                        Pools &amp; Bracket
                      </Button>
                      <Button size="sm" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => setOpenEntries(openEntries === t.id ? null : t.id)}>
                        Entries
                      </Button>
                      <Button
                        size="sm"
                        className={t.published ? "border border-white/20 bg-transparent text-white hover:bg-white/10" : "bg-mint-400 font-bold text-navy-950 hover:bg-mint-300"}
                        onClick={async () => {
                          await repo.setTournamentPublished(t.id, !t.published).catch(() => undefined);
                          await invalidateAll();
                        }}
                      >
                        {t.published ? "Unpublish" : "Publish"}
                      </Button>
                    </div>
                  </div>
                  {openEntries === t.id && <EntriesPanel tournamentId={t.id} />}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Tournament Rules & Bracket Modal */}
      {editingTournament && (
        <Dialog open={!!editingTournament} onOpenChange={(open) => !open && setEditingTournament(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle className="text-white text-lg">Edit Tournament &amp; Competition Rules</DialogTitle>
              <DialogDescription className="text-white/60 text-xs">
                Adjust dates, periods, shot clock, pool split, and bracket breakdown preset for <span className="text-white font-semibold">{editingTournament.name}</span>.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <DarkField label="Tournament name">
                    <Input value={editName} onChange={(e) => setEditName(e.target.value)} className={inputCls} />
                  </DarkField>
                </div>
                <DarkField label="Category">
                  <Select value={editCategory} onValueChange={setEditCategory}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      {TEAM_CATEGORIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </DarkField>
                <DarkField label="Tournament status">
                  <Select value={editStatus} onValueChange={(v) => setEditStatus(v as TournamentStatus)}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      {TOURNAMENT_STATUSES.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </DarkField>
                <DarkField label="Start date">
                  <Input type="date" value={editStartDate} onChange={(e) => setEditStartDate(e.target.value)} className={inputCls} />
                </DarkField>
                <DarkField label="End date">
                  <Input type="date" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} className={inputCls} />
                </DarkField>
                <DarkField label="Venue">
                  <Input value={editVenue} onChange={(e) => setEditVenue(e.target.value)} className={inputCls} />
                </DarkField>
                <DarkField label="Province">
                  <Input value={editProvince} onChange={(e) => setEditProvince(e.target.value)} className={inputCls} />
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
                    value={editPeriodLengthMin}
                    onChange={(e) => setEditPeriodLengthMin(Number(e.target.value) || 7)}
                    className={`${inputCls} font-data`}
                  />
                </DarkField>
                <DarkField label="Shot clock (seconds)">
                  <Input
                    type="number"
                    min={10}
                    max={60}
                    value={editShotClockSeconds}
                    onChange={(e) => setEditShotClockSeconds(Number(e.target.value) || 30)}
                    className={`${inputCls} font-data`}
                  />
                </DarkField>
              </div>

              <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
                <DarkField label="Pool Split">
                  <Select
                    value={String(editPoolCount)}
                    onValueChange={(v) => {
                      const count = Number(v) as 0 | 2 | 4;
                      setEditPoolCount(count);
                      setEditBracketFormat(recommendedFormatForPools(count));
                    }}
                  >
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      <SelectItem value="2">2 Pools (Pool A &amp; B)</SelectItem>
                      <SelectItem value="4">4 Pools (Pool A–D)</SelectItem>
                      <SelectItem value="0">Knockout Only</SelectItem>
                    </SelectContent>
                  </Select>
                </DarkField>
                <DarkField label="Automated Bracket Breakdown">
                  <Select value={editBracketFormat} onValueChange={(v) => setEditBracketFormat(v as BracketFormat)}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      {BRACKET_FORMATS.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.label} ({f.matchCount} matches)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </DarkField>
              </div>

              {editSelectedPreset && (
                <p className="text-[11px] text-white/70">
                  {editSelectedPreset.description} ({editSelectedPreset.recommendedTeams}).
                </p>
              )}
              {editError && <p className="text-xs text-red-300">{editError}</p>}
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" className={ghostBtnCls} onClick={() => setEditingTournament(null)} disabled={savingEdit}>
                Cancel
              </Button>
              <Button className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300" onClick={() => void saveEdit()} disabled={savingEdit}>
                {savingEdit ? "Saving…" : "Save Changes"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {managedTournament && (
        <TournamentPoolManager
          tournament={managedTournament}
          onClose={() => setManagedTournament(null)}
        />
      )}
    </AdminPage>
  );
}

function EntriesPanel({ tournamentId }: { tournamentId: string }) {
  const { data: entries, isLoading } = useEntries(tournamentId);
  const { data: teams } = useTeams();
  const queryClient = useQueryClient();
  const [teamId, setTeamId] = useState("");
  const [group, setGroup] = useState("");

  return (
    <div className="mt-4 rounded-lg border border-white/10 bg-black/20 p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-white/80">Entries</p>
      {isLoading ? (
        <LoadingState />
      ) : (
        <>
          <ul className="mt-2 space-y-1 text-sm">
            {(entries ?? []).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3">
                <span className="text-white">{e.school_name} — {e.team_name}{e.group_name ? ` · ${e.group_name}` : ""}</span>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-white/20 bg-transparent text-white/80 hover:bg-white/10 hover:text-white"
                  onClick={async () => {
                    await repo.removeEntry(e.id).catch(() => undefined);
                    await queryClient.invalidateQueries({ queryKey: qk.entries(tournamentId) });
                  }}
                >
                  Remove
                </Button>
              </li>
            ))}
            {(entries ?? []).length === 0 && <li className="text-white/70">No entries yet — add teams below.</li>}
          </ul>
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!teamId) return;
              await repo.addEntry(tournamentId, teamId, group.trim() || null).catch(() => undefined);
              setTeamId("");
              setGroup("");
              await queryClient.invalidateQueries({ queryKey: qk.entries(tournamentId) });
            }}
          >
            <Select value={teamId} onValueChange={setTeamId}>
              <SelectTrigger className={inputCls + " w-64"}><SelectValue placeholder="Add team…" /></SelectTrigger>
              <SelectContent className="border-white/20 bg-forest-950 text-white">
                {(teams ?? []).map((v) => <SelectItem key={v.team.id} value={v.team.id}>{v.school.name} ({categoryLabel(v.team.category)})</SelectItem>)}
              </SelectContent>
            </Select>
            <Input value={group} onChange={(e) => setGroup(e.target.value)} placeholder="Pool group (optional)" className={inputCls + " w-44"} />
            <Button type="submit" className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300">Add entry</Button>
          </form>
        </>
      )}
    </div>
  );
}
