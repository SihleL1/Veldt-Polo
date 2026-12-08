import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Clock, ShieldCheck, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge, formatKickoff } from "@/components/shared/MatchBits";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { useMatches, useSeasons, useTournaments } from "@/lib/hooks/useData";
import { useAuth } from "@/lib/auth";
import { getStoredAssignments } from "@/lib/domain/assignments";

/** Scorekeeper landing: the matches they can open in the console. */
export default function ScorekeeperList() {
  const { user, loading, hasRole, isVeldtAdmin } = useAuth();
  if (loading) return <div className="console-dark min-h-screen" />;
  if (!user || (!hasRole("scorekeeper", "tournament_admin", "admin") && !isVeldtAdmin)) {
    return <Navigate to="/login" state={{ from: "/score" }} replace />;
  }
  return <ScorekeeperListInner isVeldtAdmin={isVeldtAdmin} />;
}

function ScorekeeperListInner({ isVeldtAdmin }: { isVeldtAdmin: boolean }) {
  const { user } = useAuth();
  const { data: seasons } = useSeasons();
  const season = seasons?.[0];
  const { data: tournaments } = useTournaments();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [tournamentFilter, setTournamentFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const { data: matches, isLoading } = useMatches({
    seasonId: season?.id,
    status: (statusFilter === "all" ? "all" : statusFilter) as "all",
  });

  const assignments = useMemo(() => getStoredAssignments(), []);
  const myAssignments = useMemo(() => {
    if (isVeldtAdmin) return [];
    return assignments.filter((a) => a.user_id === user?.id || a.user_id === "demo-usr-scorekeeper");
  }, [assignments, user?.id, isVeldtAdmin]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (matches ?? [])
      .filter((m) => {
        const matchesQuery = q
          ? m.home_school.name.toLowerCase().includes(q) ||
            m.away_school.name.toLowerCase().includes(q) ||
            m.tournament_name.toLowerCase().includes(q)
          : true;
        const matchesTournament =
          tournamentFilter === "all" || m.tournament_id === tournamentFilter;
        return matchesQuery && matchesTournament;
      })
      .sort((a, b) => {
        const order: Record<string, number> = {
          live: 0,
          paused: 1,
          scheduled: 2,
          completed: 3,
          abandoned: 4,
          postponed: 5,
        };
        return (
          (order[a.status] ?? 9) - (order[b.status] ?? 9) ||
          Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at)
        );
      });
  }, [matches, search, tournamentFilter]);

  return (
    <div className="console-dark min-h-screen bg-navy-950 text-white">
      <header className="border-b border-white/10 bg-navy-900/40">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-mint-400 font-bold">
              <Trophy className="h-3.5 w-3.5" /> Veldt Polo Live Operations
            </div>
            <h1 className="mt-1 text-2xl font-bold text-white">Scorekeeper Match Console</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link to="/dashboard">Back to dashboard</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6 text-white">
        {/* Assignment & Expiry Banner */}
        {isVeldtAdmin ? (
          <div className="rounded-xl border border-mint-500/30 bg-navy-900/40 p-4 text-xs text-white flex items-center justify-between">
            <div className="flex items-center gap-2 text-mint-300 font-semibold">
              <ShieldCheck className="h-4 w-4" /> Veldt Admin Authority Active
            </div>
            <span className="text-white/80">Unrestricted match scoring permissions across all national tournaments.</span>
          </div>
        ) : (
          <div className="rounded-xl border border-forest-600/30 bg-navy-900/40 p-4 text-xs text-white space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-mint-400 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Temporary Tournament Scorekeeper Assignment
              </span>
              <span className="text-white/80 font-mono text-[11px]">24-Hour Post-Tournament Expiry Rule</span>
            </div>
            <p className="text-white/85 leading-relaxed">
              Your credentials are assigned to official tournament matches. Access automatically concludes 24 hours after the tournament championship final.
            </p>
            {myAssignments.length > 0 && (
              <div className="pt-1 flex flex-wrap gap-2">
                {myAssignments.map((a) => (
                  <span key={a.id} className="rounded bg-black/40 px-2.5 py-1 text-[11px] border border-white/10 text-white font-mono">
                    {a.tournament_name || "Tournament"}: expires {new Date(a.expires_at).toLocaleDateString("en-ZA", { month: "short", day: "numeric" })}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teams or competition…"
            className="w-72 border-white/25 bg-black/40 text-white placeholder:text-white/40"
          />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44 border-white/25 bg-black/40 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-white/20 bg-navy-950 text-white">
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="live">Live</SelectItem>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
          <Select value={tournamentFilter} onValueChange={setTournamentFilter}>
            <SelectTrigger className="w-56 border-white/25 bg-black/40 text-white">
              <SelectValue placeholder="All Tournaments" />
            </SelectTrigger>
            <SelectContent className="border-white/20 bg-navy-950 text-white">
              <SelectItem value="all">All Tournaments</SelectItem>
              {(tournaments ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <LoadingState label="Loading matches" />
        ) : filtered.length === 0 ? (
          <div className="mt-6"><EmptyState dark title="No matches found" hint="Adjust the filters, or ask a Veldt Admin to schedule matches." /></div>
        ) : (
          <ul className="mt-6 space-y-3">
            {filtered.map((m) => {
              const k = formatKickoff(m.scheduled_at);
              return (
                <li key={m.id}>
                  <Link
                    to={`/score/${m.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-5 py-4 transition-colors hover:border-mint-500/50 hover:bg-white/10"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">
                        {m.home_school.name} <span className="text-white/60">vs</span> {m.away_school.name}
                      </p>
                      <p className="mt-0.5 text-xs text-white/75">{m.tournament_name} · {k.date} {k.time} · {m.venue || "Venue TBC"}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {m.status === "live" && m.home_score + m.away_score > 0 && (
                        <span className="font-data text-lg font-bold text-white">{m.home_score}–{m.away_score}</span>
                      )}
                      <StatusBadge status={m.status} verification={m.verification} />
                      <span className="text-xs font-bold text-mint-400 group-hover:underline">Open Console →</span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
