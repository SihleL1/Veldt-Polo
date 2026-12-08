import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Award, BarChart3, ShieldCheck, Target, Zap } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { EmptyState, LoadingState, ModeBanner, SectionHeader } from "@/components/shared/States";
import { SchoolBadge } from "@/components/shared/SchoolBadge";
import { sortLeaders } from "@/lib/domain/stats";
import { TEAM_CATEGORIES } from "@/lib/domain/types";
import { useMatches, useSeasons, useTeams } from "@/lib/hooks/useData";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type MetricCategory = "all" | "playmaking" | "goalkeeping" | "attacking" | "defense";

type MetricKey =
  | "assists_per_game"
  | "saves_per_game"
  | "save_percentage"
  | "gf_per_game"
  | "ga_per_game"
  | "goal_difference"
  | "adjusted_win_rate"
  | "steals_per_game"
  | "powerplay_conversion"
  | "turnovers_per_game";

interface MetricDef {
  key: MetricKey;
  label: string;
  desc: string;
  category: MetricCategory;
  icon: typeof Activity;
  dir: "desc" | "asc";
  fmt: (n: number) => string;
  badgeLabel?: string;
}

const METRICS: MetricDef[] = [
  {
    key: "assists_per_game",
    label: "Assist Averages",
    desc: "Perimeter feeds, center passes, and direct goal assists per match.",
    category: "playmaking",
    icon: Zap,
    dir: "desc",
    fmt: (n) => `${n.toFixed(1)} ast/g`,
    badgeLabel: "Playmaking",
  },
  {
    key: "saves_per_game",
    label: "Goalkeeper Saves Average",
    desc: "Shot-stopping output — total goalkeeper saves registered per game.",
    category: "goalkeeping",
    icon: ShieldCheck,
    dir: "desc",
    fmt: (n) => `${n.toFixed(1)} saves/g`,
    badgeLabel: "Goalkeeping",
  },
  {
    key: "save_percentage",
    label: "Goalkeeper Save Percentage",
    desc: "Ratio of shots on target successfully repelled by the goalkeeper.",
    category: "goalkeeping",
    icon: Award,
    dir: "desc",
    fmt: (n) => `${n.toFixed(1)}% SV`,
    badgeLabel: "Goalkeeping",
  },
  {
    key: "gf_per_game",
    label: "Goals Scored Per Game",
    desc: "Offensive attacking output — national average goals scored.",
    category: "attacking",
    icon: Target,
    dir: "desc",
    fmt: (n) => `${n.toFixed(1)} goals`,
    badgeLabel: "Offense",
  },
  {
    key: "ga_per_game",
    label: "Goals Conceded Per Game",
    desc: "Defensive resilience — lowest average opponent scores.",
    category: "defense",
    icon: ShieldCheck,
    dir: "asc",
    fmt: (n) => `${n.toFixed(1)} conceded`,
    badgeLabel: "Defense",
  },
  {
    key: "powerplay_conversion",
    label: "6-on-5 Extra-Man Conversion",
    desc: "Powerplay scoring efficiency when holding numerical advantage.",
    category: "attacking",
    icon: Zap,
    dir: "desc",
    fmt: (n) => `${Math.round(n)}% 6v5`,
    badgeLabel: "Special Teams",
  },
  {
    key: "steals_per_game",
    label: "Steals Per Game",
    desc: "Perimeter takeaways, entry pass disruption, and turnovers forced.",
    category: "defense",
    icon: Activity,
    dir: "desc",
    fmt: (n) => `${n.toFixed(1)} stl/g`,
    badgeLabel: "Defense",
  },
  {
    key: "goal_difference",
    label: "Goal Difference",
    desc: "Total season margin: goals scored minus goals conceded.",
    category: "attacking",
    icon: BarChart3,
    dir: "desc",
    fmt: (n) => (n > 0 ? `+${n}` : `${n}`),
    badgeLabel: "Margin",
  },
  {
    key: "adjusted_win_rate",
    label: "Adjusted Win Rate",
    desc: "Overall match win percentage with regulation draws counted as half a win.",
    category: "attacking",
    icon: Award,
    dir: "desc",
    fmt: (n) => `${Math.round(n * 100)}%`,
    badgeLabel: "Form",
  },
  {
    key: "turnovers_per_game",
    label: "Possession Ball Security",
    desc: "Offensive turnovers conceded per match — lower indicates superior ball control.",
    category: "playmaking",
    icon: Target,
    dir: "asc",
    fmt: (n) => `${n.toFixed(1)} TO/g`,
    badgeLabel: "Discipline",
  },
];

export default function Statistics() {
  const { data: seasons } = useSeasons();
  const season = seasons?.[0];
  const [category, setCategory] = useState<string>("first_team_boys");
  const [selectedFilter, setSelectedFilter] = useState<MetricCategory>("all");
  const { data: teams } = useTeams({ category });
  const { data: matches, isLoading } = useMatches({ seasonId: season?.id });
  const teamIds = (teams ?? []).map((v) => v.team.id);
  const teamMap = new Map((teams ?? []).map((v) => [v.team.id, v.school.name]));
  const nameOf = (id: string) => teamMap.get(id) ?? id;

  const displayedMetrics = selectedFilter === "all"
    ? METRICS
    : METRICS.filter((m) => m.category === selectedFilter);

  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-navy-900/10 pb-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded bg-navy-900/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-navy-900 mb-2">
              <BarChart3 className="h-3.5 w-3.5 text-forest-600" /> Season Averages
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-navy-950">Advanced Statistics &amp; Leaders</h1>
            <p className="mt-1 text-muted-foreground max-w-2xl">
              Season-to-date leaderboards for {season?.name}. Averages are calculated across all verified matches played so far this season.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-navy-900">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="w-48 bg-white border-navy-900/20"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-white">
                  {TEAM_CATEGORIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-b border-navy-900/10 pb-3">
          {[
            { id: "all", label: "All Statistics" },
            { id: "playmaking", label: "Playmaking & Assists" },
            { id: "goalkeeping", label: "Goalkeeping & Saves" },
            { id: "attacking", label: "Attacking Output" },
            { id: "defense", label: "Defense & Discipline" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedFilter(tab.id as MetricCategory)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all ${
                selectedFilter === tab.id
                  ? "bg-navy-900 text-mint-400 shadow-2xs font-bold"
                  : "bg-white text-navy-900/70 hover:bg-navy-50 hover:text-navy-950 border border-navy-900/10"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <LoadingState />
        ) : !matches || matches.length === 0 ? (
          <div className="mt-8"><EmptyState title="No matches recorded this season yet" /></div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {displayedMetrics.map((metric) => {
              const Icon = metric.icon;
              const leaders = sortLeaders(matches, teamIds, (s) => s[metric.key], metric.dir, 1).slice(0, 8);
              return (
                <div key={metric.key} className="min-w-0 flex flex-col justify-between rounded-xl border border-navy-900/10 bg-white p-6 shadow-sm hover:shadow-md transition-shadow">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="rounded-lg bg-navy-50 p-2 border border-navy-900/10 text-mint-600">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-navy-950">{metric.label}</h2>
                          <p className="text-xs text-muted-foreground mt-0.5">{metric.desc}</p>
                        </div>
                      </div>
                      {metric.badgeLabel && (
                        <span className="shrink-0 rounded bg-navy-50 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-navy-800 border border-navy-900/10">
                          {metric.badgeLabel}
                        </span>
                      )}
                    </div>

                    <div className="mt-5">
                      {leaders.length === 0 ? (
                        <EmptyState
                          title="No completed matches recorded yet"
                          hint="Team averages populate automatically as soon as season matches are finalised."
                        />
                      ) : (
                        <ol className="space-y-2">
                          {leaders.map((e, i) => {
                            const schoolName = nameOf(e.teamId);
                            const isPodium = i === 0;
                            return (
                              <li
                                key={e.teamId}
                                className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 transition-colors ${
                                  isPodium ? "bg-navy-50/80 border border-navy-900/10" : "hover:bg-cream-surface/60"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`font-mono text-xs font-bold w-5 shrink-0 ${
                                      i === 0 ? "text-navy-950 font-black" : "text-muted-foreground"
                                    }`}
                                  >
                                    #{i + 1}
                                  </span>
                                  {/* Heraldic school badge beside each team */}
                                  <SchoolBadge schoolName={schoolName} size="sm" />
                                  <Link
                                    to={`/teams/${e.teamId}`}
                                    className="font-medium text-sm text-navy-900 hover:text-mint-600 hover:underline truncate"
                                  >
                                    {schoolName}
                                  </Link>
                                </div>
                                <div className="shrink-0 font-data text-right">
                                  <span className={`text-sm ${isPodium ? "font-extrabold text-navy-950" : "font-semibold text-navy-900"}`}>
                                    {metric.fmt(e.value)}
                                  </span>
                                  <span className="ml-2 font-mono text-[10px] text-muted-foreground">
                                    {e.gamesPlayed} GP
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-cream-deep/60 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Ranked by {metric.dir === "desc" ? "highest" : "lowest"}</span>
                    <span>Season-to-date averages</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
