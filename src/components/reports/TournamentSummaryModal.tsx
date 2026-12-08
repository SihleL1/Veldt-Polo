import { useState } from "react";
import { Printer, Download, X, Trophy, Medal, Award, CheckCircle2, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SchoolLogo } from "@/components/shared/SchoolBadge";
import type { MatchView, Tournament, TournamentEntry } from "@/lib/domain/types";
import type { TournamentPools } from "@/lib/domain/tournamentStages";

interface TournamentSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  tournament: Tournament & { season_name?: string };
  pools: TournamentPools;
  matches: MatchView[];
  entries: (TournamentEntry & { school_name?: string; team_name?: string })[];
}

export function TournamentSummaryModal({
  isOpen,
  onClose,
  tournament,
  pools,
  matches,
  entries,
}: TournamentSummaryModalProps) {
  const [isPrinting, setIsPrinting] = useState(false);

  if (!isOpen) return null;

  const completedMatches = matches.filter((m) => m.status === "completed");
  const totalGoals = completedMatches.reduce((acc, m) => acc + m.home_score + m.away_score, 0);

  // Find championship match (Grand Final)
  const grandFinal = completedMatches.find(
    (m) => m.round?.toLowerCase().includes("grand final") || m.round?.toLowerCase() === "final" || m.round?.toLowerCase().includes("cup final")
  );

  const bronzeFinal = completedMatches.find(
    (m) => m.round?.toLowerCase().includes("bronze") || m.round?.toLowerCase().includes("3rd")
  );

  // Extract champion and runner-up
  let championSchool = "TBD";
  let runnerUpSchool = "TBD";
  if (grandFinal && grandFinal.status === "completed") {
    if (grandFinal.home_score > grandFinal.away_score) {
      championSchool = grandFinal.home_school?.name || "Home School";
      runnerUpSchool = grandFinal.away_school?.name || "Away School";
    } else {
      championSchool = grandFinal.away_school?.name || "Away School";
      runnerUpSchool = grandFinal.home_school?.name || "Home School";
    }
  }

  let bronzeSchool = "TBD";
  if (bronzeFinal && bronzeFinal.status === "completed") {
    bronzeSchool =
      bronzeFinal.home_score > bronzeFinal.away_score
        ? bronzeFinal.home_school?.name || "Home School"
        : bronzeFinal.away_school?.name || "Away School";
  }

  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy-950/80 backdrop-blur-xs p-4 sm:p-6 print:p-0 print:bg-white print:static print:overflow-visible">
      <div className="relative w-full max-w-5xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden print:shadow-none print:border-none print:max-w-none">
        {/* Modal Actions Bar (hidden during printing) */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4 print:hidden">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" />
            <h2 className="text-base font-bold text-slate-900">
              Official Tournament Summary &amp; Director Sheet
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handlePrint}
              className="bg-navy-900 text-white hover:bg-navy-800 gap-1.5 font-semibold"
            >
              <Printer className="h-4 w-4" />
              {isPrinting ? "Preparing..." : "Print / Export PDF"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-slate-500 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Printable Tournament Summary Body */}
        <div className="p-8 sm:p-10 font-sans print:p-6 text-slate-900 print:text-black">
          {/* Tournament Header */}
          <div className="border-b-2 border-slate-900 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                  Veldt Water Polo Analytics · Director Bulletin
                </div>
                <h1 className="text-3xl font-black text-slate-950 mt-1 uppercase tracking-tight">
                  {tournament.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 mt-2">
                  <span><strong>Season:</strong> {tournament.season_name || "2026 Season"}</span>
                  <span aria-hidden="true">·</span>
                  <span><strong>Category:</strong> 1st Team Boys</span>
                  <span aria-hidden="true">·</span>
                  <span><strong>Format:</strong> Pool Stages &amp; Playoff Brackets</span>
                  <span aria-hidden="true">·</span>
                  <span><strong>Entries:</strong> {entries.length} Schools</span>
                </div>
              </div>
              <div className="text-right">
                <div className="inline-flex items-center gap-1.5 rounded border border-amber-500/30 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900">
                  <Award className="h-3.5 w-3.5 text-amber-600" />
                  Official Tournament Record
                </div>
                <div className="text-[10px] text-slate-500 mt-1 font-mono">
                  {completedMatches.length} Matches Completed · {totalGoals} Goals
                </div>
              </div>
            </div>
          </div>

          {/* Tournament Podium Honours Banner */}
          <div className="grid grid-cols-3 gap-4 py-6 border-b border-slate-200 text-center">
            {/* Runner-Up */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
              <div className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-slate-200 text-slate-700 mx-auto mb-1">
                <Medal className="h-4 w-4" />
              </div>
              <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Silver Medalist (2nd)</div>
              <div className="text-base font-black text-slate-900 mt-0.5">{runnerUpSchool}</div>
            </div>

            {/* Champion */}
            <div className="p-4 rounded-xl border-2 border-amber-400 bg-amber-50/50">
              <div className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-amber-400 text-amber-950 mx-auto mb-1">
                <Trophy className="h-4 w-4" />
              </div>
              <div className="text-[10px] uppercase font-extrabold text-amber-800 tracking-wider">Tournament Champion (1st)</div>
              <div className="text-lg font-black text-slate-950 mt-0.5">{championSchool}</div>
            </div>

            {/* Bronze */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
              <div className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-amber-700/20 text-amber-800 mx-auto mb-1">
                <Medal className="h-4 w-4" />
              </div>
              <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Bronze Medalist (3rd)</div>
              <div className="text-base font-black text-slate-900 mt-0.5">{bronzeSchool}</div>
            </div>
          </div>

          {/* Official Pool Standings (3 for Win, 1 for Draw, 0 for Loss) */}
          <div className="py-6 border-b border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">
                  Pool Stage Final Standings
                </h3>
                <p className="text-[11px] text-slate-500">
                  Official 3-1-0 points system (Win = 3 pts, Draw = 1 pt, Loss = 0 pts). Tiebreaker: Points &gt; GD &gt; GF &gt; Head-to-Head.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {Object.entries(pools).map(([poolName, standings]) => (
                <div key={poolName} className="rounded-lg border border-slate-200 overflow-hidden">
                  <div className="bg-slate-100 px-3 py-2 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-bold text-xs uppercase tracking-wide text-slate-800">{poolName}</span>
                    <span className="text-[10px] text-slate-500">{standings.length} Teams</span>
                  </div>
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-1.5 px-2.5 w-6">#</th>
                        <th className="py-1.5 px-2">School</th>
                        <th className="py-1.5 px-1.5 text-center">P</th>
                        <th className="py-1.5 px-1.5 text-center">W</th>
                        <th className="py-1.5 px-1.5 text-center">D</th>
                        <th className="py-1.5 px-1.5 text-center">L</th>
                        <th className="py-1.5 px-1.5 text-center">GD</th>
                        <th className="py-1.5 px-2 text-right font-bold">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {standings.map((team, idx) => (
                        <tr
                          key={team.team_id}
                          className={idx < 2 ? "bg-emerald-50/30" : ""}
                        >
                          <td className="py-1.5 px-2.5 font-bold text-slate-700">{team.position}</td>
                          <td className="py-1.5 px-2 font-sans font-semibold text-slate-900 truncate max-w-[120px]">
                            {team.school_name}
                          </td>
                          <td className="py-1.5 px-1.5 text-center text-slate-600">{team.played}</td>
                          <td className="py-1.5 px-1.5 text-center text-slate-600">{team.won}</td>
                          <td className="py-1.5 px-1.5 text-center text-slate-600">{team.drawn}</td>
                          <td className="py-1.5 px-1.5 text-center text-slate-600">{team.lost}</td>
                          <td className="py-1.5 px-1.5 text-center font-semibold text-slate-700">
                            {team.goal_difference > 0 ? `+${team.goal_difference}` : team.goal_difference}
                          </td>
                          <td className="py-1.5 px-2 text-right font-extrabold text-sm text-slate-950">
                            {team.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </div>

          {/* Key Playoff Matches Matrix */}
          <div className="py-6 border-b border-slate-200">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 mb-3">
              Playoff Bracket &amp; Classification Results
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {matches
                .filter(
                  (m) =>
                    m.round &&
                    !m.round.toLowerCase().startsWith("pool") &&
                    !m.round.toLowerCase().startsWith("group")
                )
                .slice(0, 6)
                .map((m) => (
                  <div key={m.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 text-xs">
                    <div className="font-bold text-[10px] text-slate-500 uppercase tracking-wide mb-1">
                      {m.round}
                    </div>
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span className="truncate max-w-[130px]">{m.home_school?.name || m.home_placeholder || "TBD"}</span>
                      <span className="font-mono font-bold">{m.status === "completed" ? m.home_score : "—"}</span>
                    </div>
                    <div className="flex items-center justify-between font-semibold text-slate-900 mt-1">
                      <span className="truncate max-w-[130px]">{m.away_school?.name || m.away_placeholder || "TBD"}</span>
                      <span className="font-mono font-bold">{m.status === "completed" ? m.away_score : "—"}</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Tournament Certification Signatures */}
          <div className="pt-6">
            <div className="grid grid-cols-2 gap-8 text-xs">
              <div className="border-t border-slate-300 pt-2">
                <div className="font-semibold text-slate-900">Tournament Director</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Organizing Committee Chairperson</div>
                <div className="mt-4 font-mono text-[10px] text-slate-400">CERTIFIED TRUE RECORD</div>
              </div>
              <div className="border-t border-slate-300 pt-2">
                <div className="font-semibold text-slate-900">Chief Table Delegate</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Veldt Water Polo Analytics</div>
                <div className="mt-4 font-mono text-[10px] text-slate-400">ELECTRONIC VALIDATION HASH</div>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>VELDT TOURNAMENT MANAGEMENT SUITE</span>
              <span>DATE ISSUED: {new Date().toLocaleDateString("en-ZA", { year: "numeric", month: "long", day: "numeric" })}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
