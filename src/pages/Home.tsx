import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, Calendar, ChevronRight, Clock, Radio, Sparkles, Trophy, Users, X } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { LiveMatchCard, formatKickoff } from "@/components/shared/MatchBits";
import { EmptyState, LoadingState, ModeBanner, SectionHeader } from "@/components/shared/States";
import { useMatches, useNews, usePublishedRanking, useSeasons, useTeams } from "@/lib/hooks/useData";
import { DEMO_TAG, isDemoMode } from "@/lib/data";
import type { NewsArticle, RankingRow } from "@/lib/domain/types";
import { SchoolBadge } from "@/components/shared/SchoolBadge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export default function Home() {
  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main>
        <Hero />
        <div className="mx-auto max-w-7xl space-y-16 px-4 py-8 sm:px-6">
          <LiveStrip />
          <SeasonLeaders />
          <FixturesAndResults />
          <LatestNewsSection />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Hero() {
  const { data: seasons } = useSeasons();
  const season = seasons?.[0];
  return (
    <section className="relative overflow-hidden bg-navy-900 text-cream">
      <div
        aria-hidden
        className="absolute inset-0 opacity-30"
        style={{
          background:
            "radial-gradient(60% 90% at 85% 10%, rgba(16,45,25,0.9) 0%, rgba(7,21,36,0) 60%), radial-gradient(40% 60% at 15% 90%, rgba(14,165,233,0.25) 0%, rgba(3,10,18,0) 70%)",
        }}
      />
      <div
        aria-hidden
        className="absolute -right-24 -top-24 h-96 w-96 rounded-full border-[28px] border-mint-500/10 pointer-events-none"
      />
      <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-24">
        <div className="inline-flex items-center gap-2 rounded bg-navy-800/90 px-3 py-1 font-mono text-xs font-semibold uppercase tracking-[0.25em] text-mint-400 border border-mint-500/30">
          South African Schools Water Polo
        </div>
        <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight md:text-6xl text-cream">
          Veldt Polo
        </h1>
        <p className="mt-3 max-w-2xl text-lg font-medium text-cream/90">
          Official fixtures, live pool-deck scoring, tournament tables, and national school rankings.
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-cream/60">
          <span>{season ? `${season.name} · Official Match Centre, Results & School Rankings` : "Fixtures, results and national rankings"}</span>
          {isDemoMode() && <span className="text-mint-400 font-mono text-xs font-semibold">{DEMO_TAG}</span>}
        </p>
        <div className="mt-8 flex flex-wrap gap-3.5">
          <Link
            to="/rankings"
            className="inline-flex items-center gap-2 rounded-md bg-mint-400 px-5 py-2.5 text-sm font-bold text-navy-950 transition-all hover:bg-mint-300 shadow-sm"
          >
            National Rankings <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/live"
            className="inline-flex items-center gap-2 rounded-md border border-navy-600/40 bg-navy-800/80 px-5 py-2.5 text-sm font-semibold text-cream transition-colors hover:bg-navy-700"
          >
            Live Matches
          </Link>
          <Link
            to="/news"
            className="inline-flex items-center gap-2 rounded-md border border-cream/20 px-5 py-2.5 text-sm font-semibold text-cream/80 transition-colors hover:bg-cream/10"
          >
            Latest News
          </Link>
        </div>
      </div>
    </section>
  );
}

function LiveStrip() {
  const { data: matches, isLoading } = useMatches({ status: "live" });
  const { data: paused } = useMatches({ status: "paused" });
  const live = [...(matches ?? []), ...(paused ?? [])].slice(0, 4);
  if (isLoading) return <LoadingState label="Checking for live matches" />;
  return (
    <section aria-labelledby="live-heading">
      <SectionHeader
        title={<span id="live-heading">Live Now</span>}
        sub={live.length === 0 ? "No matches in progress right now. Check upcoming fixtures for kickoff times." : undefined}
        action={<Link to="/live" className="text-sm font-semibold text-forest-700 hover:text-forest-900">All live matches →</Link>}
      />
      {live.length === 0 ? (
        <EmptyState title="No matches are live right now" hint="Live scoreboards appear here when table scorekeepers start official match clocks." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {live.map((m) => <LiveMatchCard key={m.id} match={m} />)}
        </div>
      )}
    </section>
  );
}

/**
 * Requirement 1: "Replace 'Featured Competitions' with 'Season Leaders',
 * featuring separate Boys Schools and Girls Schools leaderboards and a link to full rankings."
 */
function SeasonLeaders() {
  const { data: seasons } = useSeasons();
  const season = seasons?.[0];
  const { data: rankingBoys, isLoading: lBoys } = usePublishedRanking(season?.id, "first_team_boys");
  const { data: rankingGirls, isLoading: lGirls } = usePublishedRanking(season?.id, "first_team_girls");
  const { data: teamsBoys } = useTeams({ category: "first_team_boys" });
  const { data: teamsGirls } = useTeams({ category: "first_team_girls" });

  const boysMap = new Map((teamsBoys ?? []).map((v) => [v.team.id, v.school.name]));
  const girlsMap = new Map((teamsGirls ?? []).map((v) => [v.team.id, v.school.name]));

  const topBoys = rankingBoys?.current.rows.slice(0, 5) ?? [];
  const topGirls = rankingGirls?.current.rows.slice(0, 5) ?? [];

  return (
    <section aria-labelledby="leaders-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-forest-600/15 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-mint-500">
            <Trophy className="h-4 w-4 text-mint-500" /> Veldt Analytics Standings
          </div>
          <h2 id="leaders-heading" className="text-2xl font-extrabold text-forest-950 mt-1">
            Season Leaders
          </h2>
          <p className="text-sm text-forest-800/70">
            Official South African school rankings across First Team Boys and First Team Girls competitions.
          </p>
        </div>
        <Link
          to="/rankings"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-forest-700 hover:text-forest-900 group shrink-0"
        >
          View Full National Rankings
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 text-mint-500" />
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Boys Schools Leaderboard */}
        <div className="rounded-xl border border-forest-600/15 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-cream-deep pb-3">
            <div>
              <h3 className="text-lg font-bold text-forest-950">Boys Schools Leaderboard</h3>
              <p className="text-xs text-muted-foreground">First Team Boys · Top 5</p>
            </div>
            <Link to="/rankings" className="text-xs font-semibold text-forest-700 hover:underline">
              Full table →
            </Link>
          </div>

          {lBoys ? (
            <LoadingState label="Loading boys leaders" />
          ) : topBoys.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Rankings calculating for current season.</div>
          ) : (
            <LeaderTable rows={topBoys} names={boysMap} />
          )}
        </div>

        {/* Girls Schools Leaderboard */}
        <div className="rounded-xl border border-forest-600/15 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-cream-deep pb-3">
            <div>
              <h3 className="text-lg font-bold text-forest-950">Girls Schools Leaderboard</h3>
              <p className="text-xs text-muted-foreground">First Team Girls · Top 5</p>
            </div>
            <Link to="/rankings" className="text-xs font-semibold text-forest-700 hover:underline">
              Full table →
            </Link>
          </div>

          {lGirls ? (
            <LoadingState label="Loading girls leaders" />
          ) : topGirls.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Rankings calculating for current season.</div>
          ) : (
            <LeaderTable rows={topGirls} names={girlsMap} />
          )}
        </div>
      </div>
    </section>
  );
}

function LeaderTable({ rows, names }: { rows: RankingRow[]; names: Map<string, string> }) {
  return (
    <div className="overflow-x-auto mt-3">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-cream-deep text-left text-[11px] uppercase tracking-wider text-muted-foreground">
            <th className="py-2 pr-2 font-semibold">Rank</th>
            <th className="py-2 pr-2 font-semibold">School</th>
            <th className="py-2 pr-2 text-right font-semibold">P</th>
            <th className="py-2 pr-2 text-right font-semibold">W</th>
            <th className="py-2 pr-2 text-right font-semibold">Diff</th>
            <th className="py-2 text-right font-semibold">Rating</th>
          </tr>
        </thead>
        <tbody className="font-data">
          {rows.map((r) => {
            const schoolName = names.get(r.team_id) || "School";
            return (
              <tr key={r.team_id} className="border-b border-cream-deep last:border-0 hover:bg-forest-50/50 transition-colors">
                <td className="py-2.5 pr-2 font-bold text-forest-950">
                  <span className={`inline-flex items-center justify-center h-6 w-6 rounded-full text-xs font-bold ${
                    r.rank === 1 ? "bg-amber-400 text-navy-950 font-bold shadow-sm" : r.rank === 2 ? "bg-slate-200 text-slate-800" : r.rank === 3 ? "bg-amber-100 text-amber-900" : "bg-cream-deep text-forest-800"
                  }`}>
                    {r.rank}
                  </span>
                </td>
                <td className="py-2.5 pr-2 font-sans font-medium text-forest-900">
                  <Link to={`/teams/${r.team_id}`} className="inline-flex items-center gap-2 hover:underline hover:text-mint-600">
                    <SchoolBadge schoolName={schoolName} size="sm" />
                    <span>{schoolName}</span>
                  </Link>
                </td>
                <td className="py-2.5 pr-2 text-right text-muted-foreground">{r.games_played}</td>
                <td className="py-2.5 pr-2 text-right font-semibold text-forest-800">{r.wins}</td>
                <td className="py-2.5 pr-2 text-right text-xs font-semibold">
                  {r.goal_difference > 0 ? `+${r.goal_difference}` : r.goal_difference}
                </td>
                <td className="py-2 text-right font-bold text-forest-900">{r.score.toFixed(3)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FixturesAndResults() {
  const { data: upcoming, isLoading: l1 } = useMatches({ status: "scheduled", limit: 5 });
  const { data: results, isLoading: l2 } = useMatches({ status: "completed", limit: 5 });
  return (
    <section className="grid gap-6 lg:grid-cols-2" aria-label="Fixtures and results">
      <div className="min-w-0 rounded-xl border border-forest-600/15 bg-white p-5 sm:p-6 shadow-sm">
        <SectionHeader title="Upcoming Fixtures" action={<Link to="/fixtures" className="text-sm font-semibold text-forest-700 hover:underline">All fixtures →</Link>} />
        {l1 ? <LoadingState /> : upcoming && upcoming.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-cream-deep text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-semibold">Date</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Home</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Away</th>
                  <th scope="col" className="hidden py-2 pr-3 font-semibold md:table-cell">Tournament</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.map((m) => {
                  const k = formatKickoff(m.scheduled_at);
                  return (
                    <tr key={m.id} className="border-b border-cream-deep last:border-0 hover:bg-forest-50/40">
                      <td className="whitespace-nowrap py-2.5 pr-3 font-data text-xs">{k.date}</td>
                      <td className="py-2.5 pr-3 text-sm font-medium">{m.home_school.name}</td>
                      <td className="py-2.5 pr-3 text-sm font-medium">{m.away_school.name}</td>
                      <td className="hidden py-2.5 pr-3 text-xs text-muted-foreground md:table-cell">{m.tournament_name}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No upcoming fixtures scheduled" hint="Upcoming tournament fixtures will be scheduled here." />
        )}
      </div>
      <div className="min-w-0 rounded-xl border border-forest-600/15 bg-white p-5 sm:p-6 shadow-sm">
        <SectionHeader title="Recent Results" action={<Link to="/results" className="text-sm font-semibold text-forest-700 hover:underline">All results →</Link>} />
        {l2 ? <LoadingState /> : results && results.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-cream-deep text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-semibold">Date</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Match Score</th>
                  <th scope="col" className="hidden py-2 pr-3 font-semibold md:table-cell">Tournament</th>
                </tr>
              </thead>
              <tbody>
                {results.map((m) => {
                  const k = formatKickoff(m.scheduled_at);
                  return (
                    <tr key={m.id} className="border-b border-cream-deep last:border-0 hover:bg-forest-50/40">
                      <td className="whitespace-nowrap py-2.5 pr-3 font-data text-xs">{k.date}</td>
                      <td className="py-2.5 pr-3 text-sm">
                        <Link to={`/matches/${m.id}`} className="font-data font-semibold text-forest-950 hover:underline">
                          {m.home_school.name} {m.home_score} – {m.away_score} {m.away_school.name}
                        </Link>
                      </td>
                      <td className="hidden py-2.5 pr-3 text-xs text-muted-foreground md:table-cell">{m.tournament_name}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No results yet" hint="Results appear once matches are completed and verified." />
        )}
      </div>
    </section>
  );
}

/**
 * Requirement 1: "Add a 'Latest News' section at the bottom."
 */
function LatestNewsSection() {
  const { data: newsList } = useNews();
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const articles = (newsList ?? []).slice(0, 3);

  return (
    <section aria-labelledby="news-heading" className="space-y-6 pt-4 border-t border-forest-600/15">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="news-heading" className="text-2xl font-extrabold text-forest-950">
            Latest News
          </h2>
          <p className="text-sm text-forest-800/70">
            Tournament previews, weekend match wraps, and national standings coverage.
          </p>
        </div>
        <Link to="/news" className="text-sm font-bold text-forest-700 hover:text-forest-900 group inline-flex items-center gap-1">
          All news <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 text-mint-500" />
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {articles.map((art) => (
          <article
            key={art.id}
            onClick={() => setActiveArticle(art)}
            className="group cursor-pointer rounded-xl border border-forest-600/15 bg-white p-5 shadow-sm transition-all hover:shadow-md hover:border-forest-600/30 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-muted-foreground pb-2">
                <span className="font-semibold text-mint-600 uppercase tracking-wider text-[10px]">
                  {art.category}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {art.read_time}
                </span>
              </div>
              <h3 className="font-bold text-forest-950 text-base leading-snug group-hover:text-forest-700 transition-colors mt-1">
                {art.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-forest-900/70 line-clamp-3">
                {art.summary}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-cream-deep flex items-center justify-between text-xs text-muted-foreground">
              <span>{new Date(art.published_at).toLocaleDateString("en-ZA", { month: "short", day: "numeric", year: "numeric" })}</span>
              <span className="font-semibold text-forest-700 group-hover:underline">Read article →</span>
            </div>
          </article>
        ))}
      </div>

      {/* Reader Dialog */}
      <Dialog open={!!activeArticle} onOpenChange={(open) => !open && setActiveArticle(null)}>
        <DialogContent className="max-w-2xl bg-white max-h-[85vh] overflow-y-auto">
          {activeArticle && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-mint-600">
                  <span>{activeArticle.category}</span>
                  <span>·</span>
                  <span>{activeArticle.read_time}</span>
                </div>
                <DialogTitle className="text-2xl font-bold text-forest-950 mt-1">
                  {activeArticle.title}
                </DialogTitle>
                <DialogDescription className="text-sm font-medium text-forest-800/80 italic mt-1">
                  {activeArticle.subtitle}
                </DialogDescription>
                <div className="text-xs text-muted-foreground mt-2">
                  By {activeArticle.author} · {new Date(activeArticle.published_at).toLocaleDateString("en-ZA", { dateStyle: "long" })}
                </div>
              </DialogHeader>
              <div className="mt-4 space-y-4 text-sm leading-relaxed text-forest-900/90 whitespace-pre-line border-t border-cream-deep pt-4">
                {activeArticle.content}
              </div>
              <div className="mt-6 pt-4 border-t border-cream-deep flex flex-wrap gap-2">
                {activeArticle.tags.map((t) => (
                  <span key={t} className="rounded bg-cream-deep px-2 py-0.5 text-xs font-mono text-forest-800">
                    #{t}
                  </span>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
