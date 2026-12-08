import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { RankingRow } from "@/lib/domain/types";
import { SchoolBadge } from "@/components/shared/SchoolBadge";

// Deprecated: Eligibility status is no longer displayed on rankings
export function EligibilityBadge(_props: { e?: unknown }) {
  return null;
}

export function Movement({ delta }: { delta: number | undefined }) {
  if (delta === undefined || delta === 0)
    return <Minus className="h-3.5 w-3.5 text-forest-300" aria-label="No movement" />;
  if (delta > 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-600" aria-label={`Up ${delta}`}>
        <ArrowUp className="h-3.5 w-3.5" />{delta}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-red-600" aria-label={`Down ${-delta}`}>
      <ArrowDown className="h-3.5 w-3.5" />{-delta}
    </span>
  );
}

export function RankingsTable({
  rows,
  teamNames,
  movement,
}: {
  rows: RankingRow[];
  teamNames: Map<string, { name: string; teamId: string }>;
  movement?: Map<string, number>;
  showEligibility?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] text-sm">
        <caption className="sr-only">National team rankings</caption>
        <thead>
          <tr className="border-b-2 border-forest-600/20 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <th scope="col" className="py-2.5 pr-2 font-semibold w-12">#</th>
            <th scope="col" className="py-2.5 pr-2 font-semibold w-10" aria-label="Movement">Δ</th>
            <th scope="col" className="py-2.5 pr-2 font-semibold">School</th>
            <th scope="col" className="py-2.5 pr-2 text-right font-semibold">Played</th>
            <th scope="col" className="py-2.5 pr-2 text-right font-semibold">W – D – L</th>
            <th scope="col" className="py-2.5 pr-2 text-right font-semibold">Goals For</th>
            <th scope="col" className="py-2.5 pr-2 text-right font-semibold">Goals Against</th>
            <th scope="col" className="py-2.5 pr-2 text-right font-semibold">Diff</th>
            <th scope="col" className="py-2.5 pr-2 text-right font-semibold">Rating</th>
          </tr>
        </thead>
        <tbody className="font-data">
          {rows.map((r) => {
            const info = teamNames.get(r.team_id);
            return (
              <tr key={r.team_id} className="border-b border-cream-deep last:border-0 hover:bg-forest-50/60 transition-colors">
                <td className="py-3 pr-2 font-bold text-navy-950">{r.rank}</td>
                <td className="py-3 pr-2">{movement ? <Movement delta={movement.get(r.team_id)} /> : null}</td>
                <td className="py-3 pr-2 font-sans font-medium text-navy-900">
                  {info ? (
                    <Link to={`/teams/${info.teamId}`} className="inline-flex items-center gap-2.5 hover:underline hover:text-mint-600">
                      <SchoolBadge schoolName={info.name} size="sm" />
                      <span className="font-semibold">{info.name}</span>
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="py-3 pr-2 text-right">{r.games_played}</td>
                <td className="py-3 pr-2 text-right">{r.wins} – {r.draws} – {r.losses}</td>
                <td className="py-3 pr-2 text-right">{r.goals_for}</td>
                <td className="py-3 pr-2 text-right">{r.goals_against}</td>
                <td className="py-3 pr-2 text-right font-semibold">
                  {r.goal_difference > 0 ? `+${r.goal_difference}` : r.goal_difference}
                </td>
                <td className="py-3 pr-2 text-right font-bold text-navy-950 text-base">{r.score.toFixed(3)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
