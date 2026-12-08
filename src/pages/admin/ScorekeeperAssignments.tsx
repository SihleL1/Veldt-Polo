import { useState, useMemo } from "react";
import { Clock, Plus, ShieldAlert, ShieldCheck, UserCheck, XCircle } from "lucide-react";
import { AdminPage, DarkTable, Td } from "./shared";
import { getStoredAssignments, saveAssignment, revokeAssignment } from "@/lib/domain/assignments";
import { useTournaments, useUsers } from "@/lib/hooks/useData";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TournamentAssignment } from "@/lib/domain/types";

export default function ScorekeeperAssignments() {
  const { data: tournaments } = useTournaments();
  const { data: users } = useUsers();
  const [assignments, setAssignments] = useState<TournamentAssignment[]>(() => getStoredAssignments());
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedTournamentId, setSelectedTournamentId] = useState("");

  const handleRevoke = (id: string) => {
    revokeAssignment(id);
    setAssignments(getStoredAssignments());
  };

  const handleCreateAssignment = () => {
    if (!selectedUserId || !selectedTournamentId) return;
    const tourney = tournaments?.find((t) => t.id === selectedTournamentId);
    const user = users?.find((u) => u.id === selectedUserId);

    // Calculate automated expiry: 24 hours after tournament end date
    const endDate = tourney?.end_date ? new Date(tourney.end_date) : new Date();
    const expiryDate = new Date(endDate.getTime() + 24 * 60 * 60 * 1000); // 24 hours after

    const newAssignment: TournamentAssignment = {
      id: `asgn_${Date.now()}`,
      user_id: selectedUserId,
      tournament_id: selectedTournamentId,
      tournament_name: tourney?.name || "Tournament",
      granted_by: "contact@veldtanalytics.com",
      granted_at: new Date().toISOString(),
      expires_at: expiryDate.toISOString(),
      revoked_at: null,
    };

    saveAssignment(newAssignment);
    setAssignments(getStoredAssignments());
    setModalOpen(false);
    setSelectedUserId("");
    setSelectedTournamentId("");
  };

  const now = new Date();

  return (
    <AdminPage
      title="Tournament Scorekeeper Assignments"
      sub="Manage temporary tournament table official permissions. Credentials automatically expire 24 hours after the tournament end date in compliance with competition integrity rules."
      action={
        <Button onClick={() => setModalOpen(true)} className="gap-2 bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold">
          <Plus className="h-4 w-4" /> Assign Scorekeeper
        </Button>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">
            {assignments.filter((a) => !a.revoked_at && new Date(a.expires_at) > now).length}
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 mt-1">Active Assignments</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">
            {assignments.filter((a) => !a.revoked_at && new Date(a.expires_at) <= now).length}
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400 mt-1">Expired (24h Elapsed)</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">
            {assignments.filter((a) => a.revoked_at).length}
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-red-400 mt-1">Revoked Permissions</div>
        </div>
      </div>

      <DarkTable headers={["Scorekeeper User", "Assigned Tournament", "Granted By", "Expires (24h Rule)", "Status", "Actions"]}>
        {assignments.map((a) => {
          const u = users?.find((usr) => usr.id === a.user_id);
          const isExpired = new Date(a.expires_at) <= now;
          const isRevoked = !!a.revoked_at;
          const isActive = !isExpired && !isRevoked;

          return (
            <tr key={a.id} className="border-t border-white/5 text-white">
              <Td className="text-xs font-medium text-white">
                {u?.name || "Official Scorekeeper"}
                <span className="block text-[10px] text-white/70 font-mono">{u?.email || a.user_id}</span>
              </Td>
              <Td className="text-xs font-semibold text-mint-300">{a.tournament_name || a.tournament_id}</Td>
              <Td className="text-xs text-white/80">{a.granted_by}</Td>
              <Td mono className="text-xs text-white/90">
                {new Date(a.expires_at).toLocaleString("en-ZA", { dateStyle: "short", timeStyle: "short" })}
              </Td>
              <Td>
                {isActive && (
                  <span className="rounded bg-emerald-950/80 text-emerald-300 px-2 py-0.5 text-[10px] font-bold uppercase border border-emerald-500/30">
                    Active
                  </span>
                )}
                {isExpired && !isRevoked && (
                  <span className="rounded bg-amber-950/80 text-amber-300 px-2 py-0.5 text-[10px] font-bold uppercase border border-amber-500/30">
                    Expired (24h)
                  </span>
                )}
                {isRevoked && (
                  <span className="rounded bg-red-950/80 text-red-300 px-2 py-0.5 text-[10px] font-bold uppercase border border-red-500/30">
                    Revoked
                  </span>
                )}
              </Td>
              <Td>
                {isActive && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleRevoke(a.id)}
                    className="text-red-400 hover:text-red-300 hover:bg-red-950/40 text-xs h-7 px-2"
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1" /> Revoke
                  </Button>
                )}
              </Td>
            </tr>
          );
        })}
      </DarkTable>

      {/* Assignment Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md bg-navy-950 text-white border-white/15">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-white">Assign Tournament Scorekeeper</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2 text-white">
            <div className="space-y-1">
              <Label className="text-xs text-white/80">Select Scorekeeper User</Label>
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger className="border-white/25 bg-black/40 text-white text-xs">
                  <SelectValue placeholder="Select user..." />
                </SelectTrigger>
                <SelectContent className="bg-navy-900 border-white/10 text-white">
                  {(users ?? []).map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.name} ({u.email})</SelectItem>
                  ))}
                  <SelectItem value="demo-usr-scorekeeper">Demo Scorekeeper (scorekeeper@swpza.org)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-white/80">Assign To Tournament</Label>
              <Select value={selectedTournamentId} onValueChange={setSelectedTournamentId}>
                <SelectTrigger className="border-white/25 bg-black/40 text-white text-xs">
                  <SelectValue placeholder="Select tournament..." />
                </SelectTrigger>
                <SelectContent className="bg-navy-900 border-white/10 text-white">
                  {(tournaments ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name} ({t.province})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <p className="text-xs text-white/80 leading-relaxed bg-black/40 p-3 rounded border border-white/10">
              <strong>Automated 24h Expiry:</strong> Access will be restricted strictly to matches in this tournament and will automatically expire 24 hours after the tournament's scheduled end date.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setModalOpen(false)} className="text-white/80 hover:text-white">
                Cancel
              </Button>
              <Button
                onClick={handleCreateAssignment}
                disabled={!selectedUserId || !selectedTournamentId}
                className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold"
              >
                Grant Temporary Access
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}
