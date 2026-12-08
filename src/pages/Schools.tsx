import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Shield, Users } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { EmptyState, LoadingState, ModeBanner } from "@/components/shared/States";
import { SchoolBadge } from "@/components/shared/SchoolBadge";
import { useMatches, useSchools, useTeams } from "@/lib/hooks/useData";
import { computeTeamStats } from "@/lib/domain/stats";
import { categoryLabel } from "@/lib/domain/types";
import { Input } from "@/components/ui/input";

export default function Schools() {
  const { data: schools, isLoading } = useSchools();
  const { data: teams } = useTeams();
  const { data: matches } = useMatches();
  const [q, setQ] = useState("");
  const [viewMode, setViewMode] = useState<"schools" | "teams">("schools");

  const provinces = useMemo(() => [...new Set((schools ?? []).map((s) => s.province))].sort(), [schools]);

  const filteredSchools = useMemo(() => {
    return (schools ?? []).filter(
      (s) => s.name.toLowerCase().includes(q.toLowerCase()) || s.province.toLowerCase().includes(q.toLowerCase()) || s.city.toLowerCase().includes(q.toLowerCase()),
    );
  }, [schools, q]);

  const filteredTeams = useMemo(() => {
    return (teams ?? []).filter((v) => {
      const text = `${v.school.name} ${v.team.name} ${v.school.province} ${categoryLabel(v.team.category)}`.toLowerCase();
      return text.includes(q.toLowerCase());
    });
  }, [teams, q]);

  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded bg-navy-900/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-navy-900 mb-2">
              <Shield className="h-3.5 w-3.5 text-forest-600" /> Member Institutions & Rosters
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-navy-950">Schools & Teams</h1>
            <p className="mt-1 text-muted-foreground">
              {provinces.length > 0 ? `${(schools ?? []).length} registered schools across ${provinces.length} provinces` : "Water polo schools across South Africa"}
            </p>
          </div>

          {/* View toggle */}
          <div className="flex rounded-lg border border-navy-900/15 bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode("schools")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === "schools"
                  ? "bg-navy-900 text-white shadow-2xs"
                  : "text-navy-900/70 hover:text-navy-950"
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>By School ({filteredSchools.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("teams")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === "teams"
                  ? "bg-navy-900 text-white shadow-2xs"
                  : "text-navy-900/70 hover:text-navy-950"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>All Teams ({filteredTeams.length})</span>
            </button>
          </div>
        </div>

        <div className="mt-6 max-w-md">
          <Input
            type="search"
            placeholder={viewMode === "schools" ? "Search schools, cities or provinces…" : "Search teams or schools…"}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search"
            className="border-navy-900/20 bg-white"
          />
        </div>

        {isLoading ? (
          <LoadingState />
        ) : viewMode === "schools" ? (
          filteredSchools.length === 0 ? (
            <div className="mt-8">
              <EmptyState title="No schools match your search" hint="Try a shorter search, or clear it to see all schools." />
            </div>
          ) : (
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredSchools.map((s) => {
                const schoolTeams = (teams ?? []).filter((v) => v.school.id === s.id && v.team.active);
                const teamIds = schoolTeams.map((v) => v.team.id);
                const schoolMatches = (matches ?? []).filter((m) => teamIds.includes(m.home_team_id) || teamIds.includes(m.away_team_id));
                const stats = teamIds.map((id) => computeTeamStats(schoolMatches, id)).reduce(
                  (acc, st) => ({ gp: acc.gp + st.games_played, w: acc.w + st.wins }),
                  { gp: 0, w: 0 },
                );
                return (
                  <div
                    key={s.id}
                    className="group flex flex-col justify-between rounded-xl border border-navy-900/10 bg-white p-5 shadow-sm transition-all hover:border-mint-500/40 hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <SchoolBadge schoolName={s.name} logoUrl={s.logo_url} size="md" />
                          <div className="min-w-0">
                            <Link to={`/schools/${s.slug}`} className="font-bold text-navy-950 group-hover:text-mint-600 transition-colors block truncate">
                              {s.name}
                            </Link>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-navy-400" /> {s.city}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded bg-navy-50 border border-navy-900/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-navy-800">
                          {s.province}
                        </span>
                      </div>

                      {/* Teams list with badges */}
                      <div className="mt-4 pt-3 border-t border-cream-deep">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Registered Teams</p>
                        <div className="flex flex-wrap gap-2">
                          {schoolTeams.map((v) => (
                            <Link
                              key={v.team.id}
                              to={`/teams/${v.team.id}`}
                              className="inline-flex items-center gap-2 rounded-md bg-cream-surface border border-navy-900/10 px-2.5 py-1 text-xs font-semibold text-navy-900 hover:border-mint-500 hover:bg-mint-50 transition-colors"
                            >
                              <SchoolBadge schoolName={s.name} logoUrl={s.logo_url} size="sm" showInitials={false} className="scale-75 -my-1 -ml-1" />
                              <span>{v.team.name.replace(s.name, "").trim() || v.team.name}</span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>

                    {stats.gp > 0 && (
                      <div className="mt-4 pt-2 border-t border-cream-deep/60 flex items-center justify-between text-xs font-data text-muted-foreground">
                        <span>{stats.gp} matches played</span>
                        <span className="font-semibold text-navy-900">{stats.w} wins</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* All Teams view with school badge next to each team */
          filteredTeams.length === 0 ? (
            <div className="mt-8">
              <EmptyState title="No teams match your search" hint="Try adjusting your filter or search terms." />
            </div>
          ) : (
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTeams.map((v) => {
                const teamMatches = (matches ?? []).filter((m) => m.home_team_id === v.team.id || m.away_team_id === v.team.id);
                const stats = computeTeamStats(teamMatches, v.team.id);
                return (
                  <Link
                    key={v.team.id}
                    to={`/teams/${v.team.id}`}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-navy-900/10 bg-white p-4 shadow-sm transition-all hover:border-mint-500/40 hover:shadow-md"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {/* School badge right next to the team */}
                      <SchoolBadge schoolName={v.school.name} logoUrl={v.school.logo_url} size="md" />
                      <div className="min-w-0">
                        <h2 className="font-bold text-navy-950 group-hover:text-mint-600 transition-colors truncate">
                          {v.team.name}
                        </h2>
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                          <span>{v.school.name}</span>
                          <span>•</span>
                          <span className="font-mono text-[10px] uppercase font-semibold text-navy-700">{v.school.province}</span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="block font-data text-xs font-bold text-navy-950">
                        {stats.wins}W - {stats.losses}L
                      </span>
                      <span className="text-[10px] uppercase font-mono text-muted-foreground">
                        {stats.games_played} GP
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
