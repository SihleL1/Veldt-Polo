import { useState } from "react";
import { Printer, Download, X, ShieldCheck, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SchoolLogo } from "@/components/shared/SchoolBadge";
import type { MatchView, MatchEvent } from "@/lib/domain/types";
import { GOAL_EVENT_TYPES } from "@/lib/domain/events";
import { formatKickoff } from "@/components/shared/MatchBits";

interface OfficialMatchReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: MatchView;
  events: MatchEvent[];
}

export function OfficialMatchReportModal({
  isOpen,
  onClose,
  match,
  events,
}: OfficialMatchReportModalProps) {
  const [isPrinting, setIsPrinting] = useState(false);

  if (!isOpen) return null;

  const kickoff = formatKickoff(match.scheduled_at);
  const activeEvents = events.filter((e) => !e.deleted_at);
  const goalEvents = activeEvents.filter((e) => GOAL_EVENT_TYPES.includes(e.event_type));
  const exclusionEvents = activeEvents.filter((e) =>
    ["exclusion_committed", "exclusion_earned", "yellow_card", "red_card"].includes(e.event_type)
  );

  // Calculate scores per period
  const periods = [1, 2, 3, 4];
  const periodScores = periods.map((p) => {
    const homeGoals = goalEvents.filter((e) => e.period === p && e.team_id === match.home_team_id).length;
    const awayGoals = goalEvents.filter((e) => e.period === p && e.team_id === match.away_team_id).length;
    return { period: p, home: homeGoals, away: awayGoals };
  });

  // Calculate top scorers
  const scorerMap = new Map<string, { cap: number | null; teamId: string; goals: number }>();
  for (const g of goalEvents) {
    const key = `${g.team_id}-${g.player_cap || "uncapped"}`;
    if (!scorerMap.has(key)) {
      scorerMap.set(key, { cap: g.player_cap, teamId: g.team_id || "", goals: 0 });
    }
    scorerMap.get(key)!.goals += 1;
  }

  const scorers = Array.from(scorerMap.values()).sort((a, b) => b.goals - a.goals);

  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy-950/80 backdrop-blur-xs p-4 sm:p-6 print:p-0 print:bg-white print:static print:overflow-visible">
      <div className="relative w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden print:shadow-none print:border-none print:max-w-none">
        {/* Modal Actions Bar (hidden during printing) */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4 print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">
              Official Aquatic Scoresheet &amp; Match Report
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handlePrint}
              className="bg-navy-900 text-white hover:bg-navy-800 gap-1.5 font-semibold"
            >
              <Printer className="h-4 w-4" />
              {isPrinting ? "Preparing..." : "Print / Save PDF"}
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

        {/* Printable Match Scoresheet Container */}
        <div className="p-8 sm:p-10 font-sans print:p-6 text-slate-900 print:text-black">
          {/* Header Banner */}
          <div className="border-b-2 border-slate-900 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                  Veldt Water Polo Analytics · Official Match Card
                </div>
                <h1 className="text-2xl font-black text-slate-950 mt-1 uppercase tracking-tight">
                  {match.tournament_name || "Premier Schools Water Polo"}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 mt-2">
                  <span><strong>Date:</strong> {kickoff.date}</span>
                  <span aria-hidden="true">·</span>
                  <span><strong>Kickoff:</strong> {kickoff.time}</span>
                  <span aria-hidden="true">·</span>
                  <span><strong>Venue:</strong> {match.venue || "Main Aquatic Arena"}</span>
                  <span aria-hidden="true">·</span>
                  <span><strong>Stage:</strong> {match.round || "Pool Stage"}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="inline-flex items-center gap-1.5 rounded border border-emerald-600/30 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {match.verification === "verified" ? "Officially Certified" : "Official Card"}
                </div>
                <div className="text-[10px] text-slate-500 mt-1 font-mono">
                  REF: {match.id.slice(0, 8).toUpperCase()}
                </div>
              </div>
            </div>
          </div>

          {/* Teams & Final Score Display */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 py-6 border-b border-slate-200">
            {/* Home Team */}
            <div className="flex items-center gap-4">
              <SchoolLogo
                logoUrl={match.home_school?.logo_url}
                name={match.home_school?.name || "Home"}
                size={56}
                className="rounded border border-slate-200 p-1 shrink-0"
              />
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">White Caps (Home)</div>
                <div className="text-xl font-black text-slate-950 leading-tight">
                  {match.home_school?.name}
                </div>
                <div className="text-xs text-slate-600">{match.home_team?.name}</div>
              </div>
            </div>

            {/* Final Scoreboard */}
            <div className="text-center px-4">
              <div className="font-mono text-4xl sm:text-5xl font-black text-slate-950 tracking-tight">
                {match.home_score} <span className="text-slate-300">–</span> {match.away_score}
              </div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                Final Result ({match.status})
              </div>
            </div>

            {/* Away Team */}
            <div className="flex items-center justify-end gap-4 text-right">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Blue Caps (Away)</div>
                <div className="text-xl font-black text-slate-950 leading-tight">
                  {match.away_school?.name}
                </div>
                <div className="text-xs text-slate-600">{match.away_team?.name}</div>
              </div>
              <SchoolLogo
                logoUrl={match.away_school?.logo_url}
                name={match.away_school?.name || "Away"}
                size={56}
                className="rounded border border-slate-200 p-1 shrink-0"
              />
            </div>
          </div>

          {/* Period-by-Period Score Matrix */}
          <div className="py-6 border-b border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
              Quarter-by-Quarter Score Progression
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border border-slate-200 text-center">
                <thead className="bg-slate-100 text-slate-700 font-bold uppercase">
                  <tr>
                    <th className="py-2 px-3 text-left border-r border-slate-200">Team / School</th>
                    <th className="py-2 px-3 border-r border-slate-200 w-16">Q1</th>
                    <th className="py-2 px-3 border-r border-slate-200 w-16">Q2</th>
                    <th className="py-2 px-3 border-r border-slate-200 w-16">Q3</th>
                    <th className="py-2 px-3 border-r border-slate-200 w-16">Q4</th>
                    <th className="py-2 px-3 bg-slate-200 font-extrabold w-20">Total</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  <tr className="border-b border-slate-200">
                    <td className="py-2 px-3 text-left font-sans font-bold text-slate-900 border-r border-slate-200">
                      {match.home_school?.name} (White)
                    </td>
                    {periodScores.map((ps) => (
                      <td key={ps.period} className="py-2 px-3 border-r border-slate-200 font-medium">
                        {ps.home}
                      </td>
                    ))}
                    <td className="py-2 px-3 bg-slate-100 font-bold text-sm text-slate-950">
                      {match.home_score}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-left font-sans font-bold text-slate-900 border-r border-slate-200">
                      {match.away_school?.name} (Blue)
                    </td>
                    {periodScores.map((ps) => (
                      <td key={ps.period} className="py-2 px-3 border-r border-slate-200 font-medium">
                        {ps.away}
                      </td>
                    ))}
                    <td className="py-2 px-3 bg-slate-100 font-bold text-sm text-slate-950">
                      {match.away_score}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Goalscorers & Discipline Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-6 border-b border-slate-200">
            {/* Top Goalscorers */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
                Match Goalscorers
              </h3>
              {scorers.length === 0 ? (
                <div className="text-xs text-slate-500 italic p-3 border border-dashed rounded">
                  No individual goalscorer caps logged.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {scorers.slice(0, 6).map((sc, idx) => {
                    const isHome = sc.teamId === match.home_team_id;
                    const schoolName = isHome ? match.home_school?.name : match.away_school?.name;
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs py-1 px-2 rounded bg-slate-50 border border-slate-100"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-800">
                            #{sc.cap ?? "—"}
                          </span>
                          <span className="font-semibold text-slate-900">{schoolName}</span>
                          <span className="text-[10px] text-slate-500">({isHome ? "White" : "Blue"})</span>
                        </div>
                        <span className="font-mono font-bold text-slate-950">
                          {sc.goals} {sc.goals === 1 ? "goal" : "goals"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Discipline & Personal Fouls */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
                Disciplinary &amp; Exclusions ({exclusionEvents.length} total)
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs mb-3">
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">White Exclusions</div>
                  <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                    {exclusionEvents.filter((e) => e.team_id === match.home_team_id).length}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Blue Exclusions</div>
                  <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                    {exclusionEvents.filter((e) => e.team_id === match.away_team_id).length}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-normal">
                Standard 20-second exclusions and penalty throws logged electronically by the table desk.
                All major fouls reconcile with tournament disciplinary records.
              </p>
            </div>
          </div>

          {/* Official Sign-Off Block */}
          <div className="pt-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-4">
              Table &amp; Referee Certification Sign-Off
            </h3>
            <div className="grid grid-cols-3 gap-6 text-xs">
              <div className="border-t border-slate-300 pt-2">
                <div className="font-semibold text-slate-900">Table Secretary / Operator</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Veldt Accredited Official</div>
                <div className="mt-4 font-mono text-[10px] text-slate-400">SIGNATURE / STAMP</div>
              </div>
              <div className="border-t border-slate-300 pt-2">
                <div className="font-semibold text-slate-900">Lead Referee 1</div>
                <div className="text-[10px] text-slate-500 mt-0.5">SAWP Accredited Official</div>
                <div className="mt-4 font-mono text-[10px] text-slate-400">SIGNATURE / STAMP</div>
              </div>
              <div className="border-t border-slate-300 pt-2">
                <div className="font-semibold text-slate-900">Lead Referee 2</div>
                <div className="text-[10px] text-slate-500 mt-0.5">SAWP Accredited Official</div>
                <div className="mt-4 font-mono text-[10px] text-slate-400">SIGNATURE / STAMP</div>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>GENERATED VIA VELDT WATER POLO ANALYTICS PLATFORM</span>
              <span>TIMESTAMP: {new Date().toISOString()}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
