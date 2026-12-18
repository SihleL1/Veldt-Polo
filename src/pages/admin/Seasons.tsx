import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AdminPage, DarkField, DarkTable, Td, ghostBtnCls, inputCls } from "./shared";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { repo } from "@/lib/data";
import { qk, useSeasons } from "@/lib/hooks/useData";
import type { Season, SeasonStatus } from "@/lib/domain/types";
import {
  canSeasonBeUpcoming,
  deriveSeasonStatus,
  todayIsoDate,
  validateSeasonInput,
} from "@/lib/domain/seasonRules";

export default function AdminSeasons() {
  const { data: seasons, isLoading } = useSeasons();
  const queryClient = useQueryClient();
  const today = todayIsoDate();

  const [name, setName] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [status, setStatus] = useState<SeasonStatus>("active");
  const [statusTouched, setStatusTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit season modal state
  const [editing, setEditing] = useState<Season | null>(null);
  const [editName, setEditName] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editStatus, setEditStatus] = useState<SeasonStatus>("active");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const createAllowsUpcoming = canSeasonBeUpcoming(start, today);
  const editAllowsUpcoming = canSeasonBeUpcoming(editStart, today);

  function handleCreateDateChange(nextStart: string, nextEnd: string) {
    setStart(nextStart);
    setEnd(nextEnd);
    const derived = deriveSeasonStatus(nextStart, nextEnd, today);
    if (!statusTouched || (status === "upcoming" && !canSeasonBeUpcoming(nextStart, today))) {
      setStatus(derived);
    }
  }

  function handleEditDateChange(nextStart: string, nextEnd: string) {
    setEditStart(nextStart);
    setEditEnd(nextEnd);
    const derived = deriveSeasonStatus(nextStart, nextEnd, today);
    if (editStatus === "upcoming" && !canSeasonBeUpcoming(nextStart, today)) {
      setEditStatus(derived);
    }
  }

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.seasons }),
      queryClient.invalidateQueries({ queryKey: ["tournaments"] }),
      queryClient.invalidateQueries({ queryKey: ["matches"] }),
    ]);
  }

  async function create() {
    const resolvedStatus =
      status === "upcoming" && !canSeasonBeUpcoming(start, today)
        ? deriveSeasonStatus(start, end, today)
        : status;
    const validationErr = validateSeasonInput(
      { name, start_date: start, end_date: end, status: resolvedStatus },
      today,
    );
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const saved = await repo.upsertSeason({
        name: name.trim(),
        start_date: start,
        end_date: end,
        status: resolvedStatus,
      });
      setName("");
      setStart("");
      setEnd("");
      setStatus("active");
      setStatusTouched(false);
      setSuccessMsg(`Created season "${saved.name}" (${saved.status}).`);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the season.");
    } finally {
      setBusy(false);
    }
  }

  function openEdit(s: Season) {
    setEditError(null);
    setEditing(s);
    setEditName(s.name);
    setEditStart(s.start_date);
    setEditEnd(s.end_date);
    setEditStatus(
      s.status === "upcoming" && !canSeasonBeUpcoming(s.start_date, today)
        ? deriveSeasonStatus(s.start_date, s.end_date, today)
        : s.status,
    );
  }

  async function saveEdit() {
    if (!editing) return;
    const validationErr = validateSeasonInput(
      { name: editName, start_date: editStart, end_date: editEnd, status: editStatus },
      today,
    );
    if (validationErr) {
      setEditError(validationErr);
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await repo.upsertSeason({
        id: editing.id,
        name: editName.trim(),
        start_date: editStart,
        end_date: editEnd,
        status: editStatus,
      });
      setSuccessMsg(`Saved changes to "${editName.trim()}".`);
      setEditing(null);
      await invalidateAll();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Could not update the season.");
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <AdminPage
      title="Seasons"
      sub="A season scopes every tournament, match, ranking config and snapshot. Status auto-calculates from dates ('upcoming' applies only before the start date)."
    >
      <form
        className="grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <DarkField label="Season name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. 2026 Season" className={inputCls} />
        </DarkField>
        <DarkField label="Start date">
          <Input
            type="date"
            value={start}
            onChange={(e) => handleCreateDateChange(e.target.value, end)}
            className={inputCls}
          />
        </DarkField>
        <DarkField label="End date">
          <Input
            type="date"
            value={end}
            onChange={(e) => handleCreateDateChange(start, e.target.value)}
            className={inputCls}
          />
        </DarkField>
        <DarkField
          label="Status"
          hint={
            start && !createAllowsUpcoming
              ? "Started/past dates cannot be upcoming"
              : "Auto-set from dates"
          }
        >
          <Select
            value={status}
            onValueChange={(v) => {
              setStatusTouched(true);
              setStatus(v as SeasonStatus);
            }}
          >
            <SelectTrigger className={inputCls}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-white/20 bg-forest-950 text-white">
              <SelectItem value="upcoming" disabled={!createAllowsUpcoming}>
                Upcoming {!createAllowsUpcoming && "(requires future start date)"}
              </SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </DarkField>
        <div className="flex items-end">
          <Button type="submit" disabled={busy} className="w-full bg-mint-400 font-bold text-navy-950 hover:bg-mint-300">
            {busy ? "Saving…" : "Add season"}
          </Button>
        </div>
        {error && <p className="sm:col-span-5 text-sm text-red-300">{error}</p>}
        {successMsg && <p className="sm:col-span-5 text-xs text-emerald-300 font-medium bg-emerald-950/40 border border-emerald-500/30 p-2.5 rounded-lg">{successMsg}</p>}
      </form>

      <div className="mt-5">
        {isLoading ? (
          <LoadingState />
        ) : !seasons || seasons.length === 0 ? (
          <EmptyState dark title="No seasons yet" hint="Create the first season above." />
        ) : (
          <DarkTable headers={["Season", "Start", "End", "Status", "Actions"]} caption="Seasons">
            {seasons.map((s) => (
              <tr key={s.id} className="border-t border-white/5">
                <Td className="font-medium">{s.name}</Td>
                <Td mono>{s.start_date}</Td>
                <Td mono>{s.end_date}</Td>
                <Td mono className="text-xs">
                  <span className={s.status === "active" ? "text-mint-300 font-semibold" : s.status === "completed" ? "text-white/60" : "text-emerald-300"}>
                    {s.status}
                  </span>
                </Td>
                <Td className="text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-mint-500/30 bg-mint-500/10 text-mint-300 hover:bg-mint-500/20 text-xs font-semibold gap-1"
                    onClick={() => openEdit(s)}
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </Button>
                </Td>
              </tr>
            ))}
          </DarkTable>
        )}
      </div>

      {/* Edit Season Modal */}
      {editing && (
        <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-white text-lg">Edit Season</DialogTitle>
              <DialogDescription className="text-white/60 text-xs">
                Update dates or status for <span className="text-white font-semibold">{editing.name}</span>.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <DarkField label="Season name">
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} className={inputCls} />
              </DarkField>
              <div className="grid gap-3 sm:grid-cols-2">
                <DarkField label="Start date">
                  <Input
                    type="date"
                    value={editStart}
                    onChange={(e) => handleEditDateChange(e.target.value, editEnd)}
                    className={inputCls}
                  />
                </DarkField>
                <DarkField label="End date">
                  <Input
                    type="date"
                    value={editEnd}
                    onChange={(e) => handleEditDateChange(editStart, e.target.value)}
                    className={inputCls}
                  />
                </DarkField>
              </div>
              <DarkField
                label="Status"
                hint={
                  editAllowsUpcoming
                    ? `Recommended by date: ${deriveSeasonStatus(editStart, editEnd, today)}`
                    : `"Upcoming" is disabled because start date (${editStart || "unset"}) is today or earlier.`
                }
              >
                <div className="flex items-center gap-2">
                  <Select value={editStatus} onValueChange={(v) => setEditStatus(v as SeasonStatus)}>
                    <SelectTrigger className={inputCls}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      <SelectItem value="upcoming" disabled={!editAllowsUpcoming}>
                        Upcoming {!editAllowsUpcoming && "(requires future start date)"}
                      </SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={ghostBtnCls + " shrink-0 text-xs"}
                    onClick={() => setEditStatus(deriveSeasonStatus(editStart, editEnd, today))}
                  >
                    Auto
                  </Button>
                </div>
              </DarkField>
              {editError && <p className="text-xs text-red-300">{editError}</p>}
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                variant="outline"
                className={ghostBtnCls}
                onClick={() => setEditing(null)}
                disabled={savingEdit}
              >
                Cancel
              </Button>
              <Button
                className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300"
                onClick={() => void saveEdit()}
                disabled={savingEdit}
              >
                {savingEdit ? "Saving…" : "Save Changes"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </AdminPage>
  );
}
