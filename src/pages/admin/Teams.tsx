import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AdminPage, DarkField, DarkTable, Td, ghostBtnCls, inputCls } from "./shared";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { repo } from "@/lib/data";
import { qk, useMatches, useSchools, useTeams } from "@/lib/hooks/useData";
import { TEAM_CATEGORIES, categoryLabel, type TeamView } from "@/lib/domain/types";
import { SchoolBadge } from "@/components/shared/SchoolBadge";
import { AlertTriangle, Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";

export default function AdminTeams() {
  const { data: teams, isLoading } = useTeams();
  const { data: schools } = useSchools();
  const { data: matches } = useMatches();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<"active" | "archived">("active");
  const [schoolId, setSchoolId] = useState("");
  const [category, setCategory] = useState<string>(TEAM_CATEGORIES[0].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit Team dialog state
  const [editingTeam, setEditingTeam] = useState<TeamView | null>(null);
  const [editName, setEditName] = useState("");
  const [editSchoolId, setEditSchoolId] = useState("");
  const [editCategory, setEditCategory] = useState<string>(TEAM_CATEGORIES[0].id);
  const [editAgeGroup, setEditAgeGroup] = useState("U19");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete Team dialog state
  const [deletingTeam, setDeletingTeam] = useState<TeamView | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const activeTeams = useMemo(() => (teams ?? []).filter((v) => v.team.active), [teams]);
  const archivedTeams = useMemo(() => (teams ?? []).filter((v) => !v.team.active), [teams]);
  const displayedTeams = activeTab === "active" ? activeTeams : archivedTeams;

  const teamMatchCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of matches ?? []) {
      map.set(m.home_team_id, (map.get(m.home_team_id) ?? 0) + 1);
      if (m.away_team_id !== m.home_team_id) {
        map.set(m.away_team_id, (map.get(m.away_team_id) ?? 0) + 1);
      }
    }
    return map;
  }, [matches]);

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.teams }),
      queryClient.invalidateQueries({ queryKey: ["teams"] }),
      queryClient.invalidateQueries({ queryKey: ["matches"] }),
      queryClient.invalidateQueries({ queryKey: ["tournaments"] }),
    ]);
  }

  async function create() {
    if (!schoolId) {
      setError("Choose a school first.");
      return;
    }
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const school = schools?.find((s) => s.id === schoolId);
      const cat = TEAM_CATEGORIES.find((c) => c.id === category)!;
      const created = await repo.upsertTeam({
        school_id: schoolId,
        name: `${school?.name ?? "Team"} ${cat.label}`,
        category,
        age_group: "U19",
        gender: cat.gender,
      });
      setSuccessMsg(`Created team "${created.name}".`);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the team.");
    } finally {
      setBusy(false);
    }
  }

  function openEditDialog(v: TeamView) {
    setError(null);
    setEditingTeam(v);
    setEditName(v.team.name);
    setEditSchoolId(v.team.school_id);
    setEditCategory(v.team.category);
    setEditAgeGroup(v.team.age_group || "U19");
  }

  async function saveTeamEdits() {
    if (!editingTeam) return;
    if (!editName.trim()) {
      setError("Team name cannot be blank.");
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const cat = TEAM_CATEGORIES.find((c) => c.id === editCategory);
      await repo.upsertTeam({
        id: editingTeam.team.id,
        school_id: editSchoolId || editingTeam.team.school_id,
        name: editName.trim(),
        category: editCategory,
        age_group: editAgeGroup.trim() || "U19",
        gender: cat?.gender ?? editingTeam.team.gender,
      });
      setEditingTeam(null);
      setSuccessMsg(`Updated team "${editName.trim()}".`);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the team.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function toggleActive(id: string, active: boolean) {
    setError(null);
    try {
      await repo.archiveTeam(id, !active);
      setDeletingTeam(null);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update team status.");
    }
  }

  async function confirmDeleteTeam() {
    if (!deletingTeam) return;
    setDeletingBusy(true);
    setError(null);
    try {
      await repo.deleteTeam(deletingTeam.team.id);
      setSuccessMsg(`Permanently deleted team "${deletingTeam.team.name}".`);
      setDeletingTeam(null);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete team.");
    } finally {
      setDeletingBusy(false);
    }
  }

  const deletingHasMatches = deletingTeam ? (teamMatchCount.get(deletingTeam.team.id) ?? 0) > 0 : false;

  return (
    <AdminPage
      title="Teams"
      sub="Teams belong to a school and compete in a category. Rankings are computed per category, never across them."
    >
      <form
        className="grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:grid-cols-[2fr_1.5fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <DarkField label="School">
          <Select value={schoolId} onValueChange={setSchoolId}>
            <SelectTrigger className={inputCls}><SelectValue placeholder="Select school…" /></SelectTrigger>
            <SelectContent className="border-white/20 bg-forest-950 text-white">
              {(schools ?? []).filter((s) => s.active).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </DarkField>
        <DarkField label="Category">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
            <SelectContent className="border-white/20 bg-forest-950 text-white">
              {TEAM_CATEGORIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </DarkField>
        <div className="flex items-end">
          <Button type="submit" disabled={busy} className="w-full bg-mint-400 font-bold text-navy-950 hover:bg-mint-300">
            {busy ? "Saving…" : "Add team"}
          </Button>
        </div>
        {error && <p className="sm:col-span-3 text-sm text-red-300">{error}</p>}
        {successMsg && <p className="sm:col-span-3 text-xs text-emerald-300 font-medium bg-emerald-950/40 border border-emerald-500/30 p-2.5 rounded-lg">{successMsg}</p>}
      </form>

      {/* Active vs Archived Tabs */}
      <div className="mt-6 flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("active")}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === "active"
                ? "bg-mint-400 text-navy-950 font-bold shadow-sm"
                : "bg-white/5 text-white/75 hover:bg-white/10 hover:text-white"
            }`}
          >
            Active Teams ({activeTeams.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("archived")}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === "archived"
                ? "bg-mint-400 text-navy-950 font-bold shadow-sm"
                : "bg-white/5 text-white/75 hover:bg-white/10 hover:text-white"
            }`}
          >
            Archived ({archivedTeams.length})
          </button>
        </div>
      </div>

      <div className="mt-4">
        {isLoading ? (
          <LoadingState />
        ) : displayedTeams.length === 0 ? (
          <EmptyState
            dark
            title={activeTab === "active" ? "No active teams yet" : "No archived teams"}
            hint={activeTab === "active" ? "Register schools first, then add their teams above." : "Archived teams will appear here and can be restored anytime."}
          />
        ) : (
          <DarkTable headers={["Team", "School", "Category", "Age group", "Status", "Actions"]} caption="Registered teams">
            {displayedTeams.map((v) => (
              <tr key={v.team.id} className="border-t border-white/5 text-white">
                <Td className="font-semibold text-white">
                  <div className="flex items-center gap-2.5">
                    <SchoolBadge schoolName={v.school.name} logoUrl={v.school.logo_url} size="sm" />
                    <span>{v.team.name}</span>
                  </div>
                </Td>
                <Td>{v.school.name}</Td>
                <Td>{categoryLabel(v.team.category)}</Td>
                <Td mono>{v.team.age_group}</Td>
                <Td mono className="text-xs">
                  {v.team.active ? <span className="text-emerald-300 font-semibold">active</span> : <span className="text-white/60">archived</span>}
                </Td>
                <Td className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-mint-500/30 bg-mint-500/10 text-mint-300 hover:bg-mint-500/20 text-xs font-semibold gap-1"
                      onClick={() => openEditDialog(v)}
                    >
                      <Pencil className="h-3 w-3" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className={ghostBtnCls + " gap-1"}
                      onClick={() => void toggleActive(v.team.id, v.team.active)}
                    >
                      {v.team.active ? <Archive className="h-3 w-3" /> : <ArchiveRestore className="h-3 w-3" />}
                      {v.team.active ? "Archive" : "Restore"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Delete ${v.team.name}`}
                      className="border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200 text-xs px-2.5"
                      onClick={() => {
                        setError(null);
                        setDeletingTeam(v);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </DarkTable>
        )}
      </div>

      {/* Edit Team modal */}
      {editingTeam && (
        <Dialog open={!!editingTeam} onOpenChange={(open) => !open && setEditingTeam(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-white text-lg">Edit Team Details</DialogTitle>
              <DialogDescription className="text-white/60 text-xs">
                Modify team label, school link, category, or age group.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div>
                <label className="text-xs font-medium text-white/70 block mb-1">Team Name</label>
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="text-xs font-medium text-white/70 block mb-1">School</label>
                <Select value={editSchoolId} onValueChange={setEditSchoolId}>
                  <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                  <SelectContent className="border-white/20 bg-forest-950 text-white">
                    {(schools ?? []).map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-white/70 block mb-1">Category</label>
                  <Select value={editCategory} onValueChange={setEditCategory}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      {TEAM_CATEGORIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium text-white/70 block mb-1">Age Group</label>
                  <Input value={editAgeGroup} onChange={(e) => setEditAgeGroup(e.target.value)} placeholder="U19" className={inputCls} />
                </div>
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" className={ghostBtnCls} onClick={() => setEditingTeam(null)} disabled={savingEdit}>
                Cancel
              </Button>
              <Button className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300" onClick={() => void saveTeamEdits()} disabled={savingEdit}>
                {savingEdit ? "Saving…" : "Save Changes"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Guarded Delete modal */}
      {deletingTeam && (
        <Dialog open={!!deletingTeam} onOpenChange={(open) => !open && setDeletingTeam(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-white text-lg">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
                {deletingHasMatches ? "Archive Instead of Deleting" : "Delete Team Permanently?"}
              </DialogTitle>
              <DialogDescription className="text-white/70 text-xs leading-relaxed">
                {deletingHasMatches ? (
                  <>
                    <span className="font-semibold text-white">{deletingTeam.team.name}</span> has{" "}
                    <span className="font-mono font-bold text-mint-300">
                      {teamMatchCount.get(deletingTeam.team.id)} recorded match(es)
                    </span>{" "}
                    in the database. To keep scorecards and season standings intact, archive this team instead of deleting it.
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-white">{deletingTeam.team.name}</span> has no recorded matches. Deleting it removes this team permanently.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-2 mt-2">
              <Button variant="outline" className={ghostBtnCls} onClick={() => setDeletingTeam(null)} disabled={deletingBusy}>
                Cancel
              </Button>
              {deletingHasMatches ? (
                deletingTeam.team.active && (
                  <Button
                    className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300 gap-1.5"
                    onClick={() => void toggleActive(deletingTeam.team.id, deletingTeam.team.active)}
                  >
                    <Archive className="h-4 w-4" /> Archive Team Instead
                  </Button>
                )
              ) : (
                <Button
                  className="bg-red-600 font-bold text-white hover:bg-red-500 gap-1.5"
                  onClick={() => void confirmDeleteTeam()}
                  disabled={deletingBusy}
                >
                  <Trash2 className="h-4 w-4" />
                  {deletingBusy ? "Deleting…" : "Delete Permanently"}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </AdminPage>
  );
}
