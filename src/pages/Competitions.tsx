import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { EmptyState, LoadingState, ModeBanner } from "@/components/shared/States";
import { categoryLabel } from "@/lib/domain/types";
import { useSeasons, useTournaments } from "@/lib/hooks/useData";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function Competitions() {
  const { data: seasons } = useSeasons();
  const [seasonId, setSeasonId] = useState<string>("all");
  const { data: tournaments, isLoading } = useTournaments({
    publishedOnly: true,
    seasonId: seasonId === "all" ? undefined : seasonId,
  });

  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-forest-950">Competitions</h1>
            <p className="mt-1 text-muted-foreground">Official South African school water polo tournaments and leagues.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Season:</span>
            <Select value={seasonId} onValueChange={setSeasonId}>
              <SelectTrigger className="w-56 bg-white border-navy-900/15 text-navy-950 text-xs font-semibold">
                <SelectValue placeholder="All Seasons" />
              </SelectTrigger>
              <SelectContent className="bg-white text-navy-950">
                <SelectItem value="all">All Competitions</SelectItem>
                {(seasons ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} {s.status === "active" ? "(Active 2026)" : "(Historical Archive)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <LoadingState />
        ) : (tournaments ?? []).length === 0 ? (
          <div className="mt-8">
            <EmptyState title="No published competitions yet" hint="Published tournaments appear here with their fixtures and results." />
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(tournaments ?? []).map((t) => (
              <Link
                key={t.id}
                to={`/competitions/${t.slug}`}
                className="group flex flex-col rounded-xl border border-forest-600/15 bg-white p-6 shadow-sm transition-all hover:border-mint-500/40 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-navy-900/10 px-2 py-0.5 font-mono text-navy-900 font-bold">{t.province || "National"}</span>
                    <span className="text-muted-foreground">{categoryLabel(t.category)}</span>
                  </div>
                  {t.status === "active" && (
                    <span className="rounded bg-emerald-50 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      2026 Active
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-lg font-bold text-navy-950 group-hover:text-mint-600 transition-colors">{t.name}</h2>
                <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                  <p className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5 text-forest-600 shrink-0" /> {t.start_date} → {t.end_date}</p>
                  <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-forest-600 shrink-0" /> {t.venue || "Venues to be confirmed"}</p>
                  <p className="flex items-center gap-2"><Users className="h-3.5 w-3.5 text-forest-600 shrink-0" /> {t.entry_count} registered teams</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

export default Competitions;
