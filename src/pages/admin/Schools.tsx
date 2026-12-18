import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AdminPage, DarkField, DarkTable, Td, ghostBtnCls, inputCls } from "./shared";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { SchoolBadge } from "@/components/shared/SchoolBadge";
import { repo } from "@/lib/data";
import { qk, useMatches, useSchools, useTeams } from "@/lib/hooks/useData";
import type { School } from "@/lib/domain/types";
import { processBadgeImageFile } from "@/lib/utils/imageUpload";
import { Archive, ArchiveRestore, Link as LinkIcon, Pencil, Trash2, AlertTriangle, Upload, X, Image as ImageIcon } from "lucide-react";

const PROVINCE_LIST = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo",
  "Mpumalanga", "North West", "Northern Cape", "Western Cape",
];

function BadgeInputControl({
  schoolName,
  value,
  onChange,
  onError,
  previewSize = "sm",
}: {
  schoolName: string;
  value: string;
  onChange: (next: string) => void;
  onError: (msg: string | null) => void;
  previewSize?: "sm" | "md";
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const isDataUrl = value.trim().startsWith("data:image/");

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    onError(null);
    try {
      const dataUrl = await processBadgeImageFile(file);
      onChange(dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not process the selected image.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Input
          value={isDataUrl ? "" : value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={isDataUrl ? "Uploaded image attached (or paste URL)" : "https://... crest URL"}
          className={inputCls}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => void handleFileSelect(e)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="shrink-0 border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white gap-1.5 whitespace-nowrap"
          title="Upload PNG, JPG, WebP, or SVG badge image"
        >
          <Upload className="h-3.5 w-3.5 text-mint-400" />
          {uploading ? "Processing…" : "Upload"}
        </Button>
        {value.trim() && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Clear badge image"
            onClick={() => onChange("")}
            className="shrink-0 px-2 text-white/60 hover:bg-white/10 hover:text-white"
            title="Clear badge"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
        <div className="shrink-0 flex items-center justify-center p-1 rounded-full bg-white/10 border border-white/20">
          <SchoolBadge schoolName={schoolName || "School"} logoUrl={value || null} size={previewSize} />
        </div>
      </div>
      {isDataUrl && (
        <p className="flex items-center gap-1.5 text-[11px] text-mint-300">
          <ImageIcon className="h-3 w-3 shrink-0" />
          Uploaded image attached and optimized for school badge display.
        </p>
      )}
    </div>
  );
}

export default function AdminSchools() {
  const { data: schools, isLoading } = useSchools();
  const { data: teams } = useTeams();
  const { data: matches } = useMatches();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<"active" | "archived">("active");
  const [name, setName] = useState("");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [type, setType] = useState("Co-educational");
  const [logoUrl, setLogoUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Full school editing dialog state
  const [editingSchool, setEditingSchool] = useState<School | null>(null);
  const [editName, setEditName] = useState("");
  const [editProvince, setEditProvince] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editType, setEditType] = useState("Co-educational");
  const [editLogoUrl, setEditLogoUrl] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Guarded delete dialog state
  const [deletingSchool, setDeletingSchool] = useState<School | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const activeSchools = useMemo(() => (schools ?? []).filter((s) => s.active), [schools]);
  const archivedSchools = useMemo(() => (schools ?? []).filter((s) => !s.active), [schools]);
  const displayedSchools = activeTab === "active" ? activeSchools : archivedSchools;

  const schoolMatchCount = useMemo(() => {
    const map = new Map<string, number>();
    if (!teams || !matches) return map;
    const teamToSchool = new Map<string, string>();
    for (const tv of teams) teamToSchool.set(tv.team.id, tv.school.id);
    for (const m of matches) {
      const hs = teamToSchool.get(m.home_team_id);
      const as = teamToSchool.get(m.away_team_id);
      if (hs) map.set(hs, (map.get(hs) ?? 0) + 1);
      if (as && as !== hs) map.set(as, (map.get(as) ?? 0) + 1);
    }
    return map;
  }, [teams, matches]);

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.schools }),
      queryClient.invalidateQueries({ queryKey: qk.teams }),
      queryClient.invalidateQueries({ queryKey: ["schools"] }),
      queryClient.invalidateQueries({ queryKey: ["teams"] }),
      queryClient.invalidateQueries({ queryKey: ["tournaments"] }),
      queryClient.invalidateQueries({ queryKey: ["matches"] }),
    ]);
  }

  async function create() {
    if (!name.trim()) {
      setError("School name is required.");
      return;
    }
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const created = await repo.upsertSchool({
        name: name.trim(),
        province: province || "Unknown",
        city: city.trim(),
        type: type || null,
        logo_url: logoUrl.trim() || null,
      });
      const schoolName = created.name;
      setName("");
      setCity("");
      setLogoUrl("");
      setSuccessMsg(`Successfully added "${schoolName}". Competitive 1st teams were auto-provisioned across fixtures, tournaments, and directories.`);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the school.");
    } finally {
      setBusy(false);
    }
  }

  function openEditDialog(s: School) {
    setError(null);
    setEditError(null);
    setEditingSchool(s);
    setEditName(s.name);
    setEditProvince(s.province || "");
    setEditCity(s.city || "");
    setEditType(s.type || "Co-educational");
    setEditLogoUrl(s.logo_url || "");
  }

  async function saveSchoolEdits() {
    if (!editingSchool) return;
    if (!editName.trim()) {
      setEditError("School name cannot be blank.");
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await repo.upsertSchool({
        id: editingSchool.id,
        name: editName.trim(),
        province: editProvince || "Unknown",
        city: editCity.trim(),
        type: editType || null,
        logo_url: editLogoUrl.trim() || null,
      });
      setEditingSchool(null);
      setSuccessMsg(`Saved changes to "${editName.trim()}".`);
      await invalidateAll();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Could not update the school.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function toggleActive(id: string, active: boolean) {
    setError(null);
    try {
      await repo.archiveSchool(id, !active);
      setDeletingSchool(null);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update school status.");
    }
  }

  async function confirmDeleteSchool() {
    if (!deletingSchool) return;
    setDeletingBusy(true);
    setError(null);
    try {
      await repo.deleteSchool(deletingSchool.id);
      setSuccessMsg(`Permanently deleted "${deletingSchool.name}".`);
      setDeletingSchool(null);
      await invalidateAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete school.");
    } finally {
      setDeletingBusy(false);
    }
  }

  const deletingHasMatches = deletingSchool ? (schoolMatchCount.get(deletingSchool.id) ?? 0) > 0 : false;

  return (
    <AdminPage
      title="Schools & Badges"
      sub="Register, edit, archive, or delete participating schools and official school crests. Paste a badge image URL or upload an image file directly."
    >
      <form
        className="grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 lg:grid-cols-[1.3fr_1fr_0.9fr_0.9fr_2fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <DarkField label="School name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Selborne College" className={inputCls} />
        </DarkField>
        <DarkField label="Province">
          <Select value={province} onValueChange={setProvince}>
            <SelectTrigger className={inputCls}><SelectValue placeholder="Select…" /></SelectTrigger>
            <SelectContent className="border-white/20 bg-forest-950 text-white">
              {PROVINCE_LIST.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
        </DarkField>
        <DarkField label="City">
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className={inputCls} />
        </DarkField>
        <DarkField label="Type">
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
            <SelectContent className="border-white/20 bg-forest-950 text-white">
              {["Boys", "Girls", "Co-educational"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
        </DarkField>
        <DarkField label="Badge Image (URL or Upload)">
          <BadgeInputControl
            schoolName={name}
            value={logoUrl}
            onChange={setLogoUrl}
            onError={setError}
          />
        </DarkField>
        <div className="flex items-end">
          <Button type="submit" disabled={busy} className="w-full bg-mint-400 font-bold text-navy-950 hover:bg-mint-300 whitespace-nowrap">
            {busy ? "Saving…" : "Add school"}
          </Button>
        </div>
        {error && <p className="lg:col-span-6 text-sm text-red-300">{error}</p>}
        {successMsg && <p className="lg:col-span-6 text-xs text-emerald-300 font-medium bg-emerald-950/40 border border-emerald-500/30 p-2.5 rounded-lg">{successMsg}</p>}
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
            Active Schools ({activeSchools.length})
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
            Archived ({archivedSchools.length})
          </button>
        </div>
      </div>

      <div className="mt-4">
        {isLoading ? (
          <LoadingState />
        ) : displayedSchools.length === 0 ? (
          <EmptyState
            dark
            title={activeTab === "active" ? "No active schools registered" : "No archived schools"}
            hint={activeTab === "active" ? "Register a school using the form above or restore an archived entry." : "Schools moved to the archive will appear here."}
          />
        ) : (
          <DarkTable headers={["Badge", "School", "Province", "City", "Type", "Status", "Actions"]} caption="Schools directory">
            {displayedSchools.map((s) => (
              <tr key={s.id} className="border-t border-white/5 text-white">
                <Td className="w-12">
                  <div className="flex items-center justify-center">
                    <SchoolBadge schoolName={s.name} logoUrl={s.logo_url} size="sm" />
                  </div>
                </Td>
                <Td className="font-semibold text-white">
                  <div>{s.name}</div>
                  {s.logo_url && (
                    <div className="text-[10px] text-mint-400/80 truncate max-w-xs flex items-center gap-1 mt-0.5 font-mono">
                      {s.logo_url.startsWith("data:image/") ? (
                        <>
                          <ImageIcon className="h-2.5 w-2.5 shrink-0" />
                          <span>Uploaded badge image</span>
                        </>
                      ) : (
                        <>
                          <LinkIcon className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{s.logo_url}</span>
                        </>
                      )}
                    </div>
                  )}
                </Td>
                <Td>{s.province}</Td>
                <Td>{s.city}</Td>
                <Td>{s.type}</Td>
                <Td mono className="text-xs">
                  {s.active ? <span className="text-emerald-300 font-semibold">active</span> : <span className="text-white/60">archived</span>}
                </Td>
                <Td className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-mint-500/30 bg-mint-500/10 text-mint-300 hover:bg-mint-500/20 text-xs font-semibold gap-1"
                      onClick={() => openEditDialog(s)}
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className={ghostBtnCls + " gap-1"}
                      onClick={() => void toggleActive(s.id, s.active)}
                    >
                      {s.active ? <Archive className="h-3 w-3" /> : <ArchiveRestore className="h-3 w-3" />}
                      {s.active ? "Archive" : "Restore"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Delete ${s.name}`}
                      className="border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200 text-xs px-2.5"
                      onClick={() => {
                        setError(null);
                        setDeletingSchool(s);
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

      {/* Modal dialog to edit full school record & crest */}
      {editingSchool && (
        <Dialog open={!!editingSchool} onOpenChange={(open) => !open && setEditingSchool(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-white text-lg">Edit School Details</DialogTitle>
              <DialogDescription className="text-white/60 text-xs">
                Update registration details or crest badge for <span className="text-white font-semibold">{editingSchool.name}</span>.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="flex items-center justify-center p-4 bg-white/5 rounded-xl border border-white/10 gap-4">
                <SchoolBadge schoolName={editName || editingSchool.name} logoUrl={editLogoUrl || null} size="lg" />
                <div className="text-left">
                  <p className="text-xs text-white/50 uppercase tracking-wider font-semibold">Live Preview</p>
                  <p className="text-sm font-bold text-white">{editName || editingSchool.name}</p>
                  <p className="text-[11px] text-white/60">
                    {editLogoUrl.trim().startsWith("data:image/")
                      ? "Uploaded custom crest image"
                      : editLogoUrl.trim()
                      ? "Custom crest image URL"
                      : "Default or heraldic crest"}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-white/70 block mb-1">School Name</label>
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="School name"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-white/70 block mb-1">Province</label>
                  <Select value={editProvince} onValueChange={setEditProvince}>
                    <SelectTrigger className={inputCls}><SelectValue placeholder="Select…" /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      {PROVINCE_LIST.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium text-white/70 block mb-1">City</label>
                  <Input
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    placeholder="City"
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-white/70 block mb-1">School Type</label>
                  <Select value={editType} onValueChange={setEditType}>
                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-white/20 bg-forest-950 text-white">
                      {["Boys", "Girls", "Co-educational"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-white/70 block mb-1">Official Badge Image (Paste URL or Upload File)</label>
                  <BadgeInputControl
                    schoolName={editName || editingSchool.name}
                    value={editLogoUrl}
                    onChange={setEditLogoUrl}
                    onError={setEditError}
                  />
                </div>
              </div>
              {editError && <p className="text-xs text-red-300">{editError}</p>}
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                variant="outline"
                className={ghostBtnCls}
                onClick={() => setEditingSchool(null)}
                disabled={savingEdit}
              >
                Cancel
              </Button>
              <Button
                className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300"
                onClick={() => void saveSchoolEdits()}
                disabled={savingEdit}
              >
                {savingEdit ? "Saving…" : "Save Changes"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Match-guarded permanent delete confirmation dialog */}
      {deletingSchool && (
        <Dialog open={!!deletingSchool} onOpenChange={(open) => !open && setDeletingSchool(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-white text-lg">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
                {deletingHasMatches ? "Archive Instead of Deleting" : "Delete School Permanently?"}
              </DialogTitle>
              <DialogDescription className="text-white/70 text-xs leading-relaxed">
                {deletingHasMatches ? (
                  <>
                    <span className="font-semibold text-white">{deletingSchool.name}</span> already has{" "}
                    <span className="font-mono font-bold text-mint-300">
                      {schoolMatchCount.get(deletingSchool.id)} recorded match(es)
                    </span>{" "}
                    on file. To protect national rankings and official scorecards, schools with match history cannot be permanently deleted.
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-white">{deletingSchool.name}</span> has zero recorded matches. Deleting it will permanently remove this school and its empty team entries.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>

            <DialogFooter className="gap-2 sm:gap-2 mt-2">
              <Button
                variant="outline"
                className={ghostBtnCls}
                onClick={() => setDeletingSchool(null)}
                disabled={deletingBusy}
              >
                Cancel
              </Button>
              {deletingHasMatches ? (
                deletingSchool.active && (
                  <Button
                    className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300 gap-1.5"
                    onClick={() => void toggleActive(deletingSchool.id, deletingSchool.active)}
                  >
                    <Archive className="h-4 w-4" /> Archive School Instead
                  </Button>
                )
              ) : (
                <Button
                  className="bg-red-600 font-bold text-white hover:bg-red-500 gap-1.5"
                  onClick={() => void confirmDeleteSchool()}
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
