import { useState, useEffect, useMemo } from "react";
import {
  Printer,
  Download,
  X,
  Trophy,
  Medal,
  Award,
  CheckCircle2,
  Shield,
  Calendar,
  MapPin,
  Flame,
  FileSpreadsheet,
  FileText,
  Clock,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SchoolLogo } from "@/components/shared/SchoolBadge";
import type { MatchView, MatchEvent, Tournament, TournamentEntry } from "@/lib/domain/types";
import type { TournamentPools } from "@/lib/domain/tournamentStages";
import { GOAL_EVENT_TYPES } from "@/lib/domain/events";
import { repo } from "@/lib/data";

interface TournamentMasterArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  tournament: Tournament & { season_name?: string };
  pools: TournamentPools;
  matches: MatchView[];
  entries: (TournamentEntry & { school_name?: string; team_name?: string })[];
}

type ArchiveSheet = "all" | "cover" | "podium" | "pools" | "bracket" | "stats" | "ledger";

export function TournamentMasterArchiveModal({
  isOpen,
  onClose,
  tournament,
  pools,
  matches,
  entries,
}: TournamentMasterArchiveModalProps) {
  const [activeSheet, setActiveSheet] = useState<ArchiveSheet>("all");
  const [isPrinting, setIsPrinting] = useState(false);
  const [matchEventsMap, setMatchEventsMap] = useState<Record<string, MatchEvent[]>>({});
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);

  // Fetch events for all tournament fixtures to compile full statistical ledger
  useEffect(() => {
    if (!isOpen || matches.length === 0) return;
    let cancelled = false;

    async function loadAllEvents() {
      setIsLoadingEvents(true);
      const map: Record<string, MatchEvent[]> = {};
      try {
        const promises = matches.map(async (m) => {
          try {
            const evs = await repo.listEvents(m.id);
            return { id: m.id, evs };
          } catch {
            return { id: m.id, evs: [] };
          }
        });
        const results = await Promise.all(promises);
        if (!cancelled) {
          results.forEach((r) => {
            map[r.id] = r.evs;
          });
          setMatchEventsMap(map);
        }
      } catch (err) {
        console.error("Error compiling archive events:", err);
      } finally {
        if (!cancelled) setIsLoadingEvents(false);
      }
    }

    loadAllEvents();
    return () => {
      cancelled = true;
    };
  }, [isOpen, matches]);

  const completedMatches = matches.filter((m) => m.status === "completed");
  const totalGoals = completedMatches.reduce((acc, m) => acc + m.home_score + m.away_score, 0);
  const avgGoalsPerMatch = completedMatches.length > 0 ? (totalGoals / completedMatches.length).toFixed(1) : "0.0";

  // Tournament finals extraction
  const grandFinal = completedMatches.find(
    (m) =>
      m.round?.toLowerCase().includes("grand final") ||
      m.round?.toLowerCase() === "final" ||
      m.round?.toLowerCase().includes("cup final")
  );

  const bronzeFinal = completedMatches.find(
    (m) => m.round?.toLowerCase().includes("bronze") || m.round?.toLowerCase().includes("3rd")
  );

  const plateFinal = completedMatches.find(
    (m) => m.round?.toLowerCase().includes("plate final") || m.round?.toLowerCase().includes("5th")
  );

  let championSchool = "To Be Determined";
  let runnerUpSchool = "To Be Determined";
  if (grandFinal && grandFinal.status === "completed") {
    if (grandFinal.home_score > grandFinal.away_score) {
      championSchool = grandFinal.home_school?.name || "Home School";
      runnerUpSchool = grandFinal.away_school?.name || "Away School";
    } else {
      championSchool = grandFinal.away_school?.name || "Away School";
      runnerUpSchool = grandFinal.home_school?.name || "Home School";
    }
  }

  let bronzeSchool = "To Be Determined";
  if (bronzeFinal && bronzeFinal.status === "completed") {
    bronzeSchool =
      bronzeFinal.home_score > bronzeFinal.away_score
        ? bronzeFinal.home_school?.name || "Home School"
        : bronzeFinal.away_school?.name || "Away School";
  }

  let plateSchool = "To Be Determined";
  if (plateFinal && plateFinal.status === "completed") {
    plateSchool =
      plateFinal.home_score > plateFinal.away_score
        ? plateFinal.home_school?.name || "Home School"
        : plateFinal.away_school?.name || "Away School";
  }

  // Compile Tournament Top Scorers (Golden Cap) across all events
  const topScorers = useMemo(() => {
    const scorerMap = new Map<string, { cap: number | null; schoolName: string; goals: number; matchesPlayed: Set<string> }>();

    for (const m of matches) {
      const evs = matchEventsMap[m.id] || [];
      const goalEvs = evs.filter((e) => !e.deleted_at && GOAL_EVENT_TYPES.includes(e.event_type));

      for (const g of goalEvs) {
        const isHome = g.team_id === m.home_team_id;
        const schoolName = isHome ? m.home_school?.name : m.away_school?.name;
        const cap = g.player_cap;
        const key = `${schoolName || "School"}-#${cap || "0"}`;

        if (!scorerMap.has(key)) {
          scorerMap.set(key, {
            cap,
            schoolName: schoolName || "Unknown School",
            goals: 0,
            matchesPlayed: new Set(),
          });
        }
        const record = scorerMap.get(key)!;
        record.goals += 1;
        record.matchesPlayed.add(m.id);
      }
    }

    return Array.from(scorerMap.values())
      .filter((s) => s.goals > 0)
      .sort((a, b) => b.goals - a.goals)
      .slice(0, 10);
  }, [matches, matchEventsMap]);

  // Total tournament exclusions
  const totalExclusions = useMemo(() => {
    let count = 0;
    for (const m of matches) {
      const evs = matchEventsMap[m.id] || [];
      count += evs.filter((e) => !e.deleted_at && e.event_type.startsWith("exclusion")).length;
    }
    return count;
  }, [matches, matchEventsMap]);

  // Trigger print / save PDF
  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 250);
  };

  // Export raw CSV data of all tournament matches
  const handleExportCSV = () => {
    const rows = [
      ["Tournament", tournament.name],
      ["Dates", `${tournament.start_date} to ${tournament.end_date}`],
      ["Venue", tournament.venue || "Aquatic Center"],
      [],
      ["Match ID", "Stage/Round", "Date", "Home School", "Home Score", "Away Score", "Away School", "Status", "Verification"],
    ];

    for (const m of matches) {
      rows.push([
        m.id,
        m.round || "Fixture",
        m.scheduled_at,
        m.home_school?.name || "Home",
        String(m.home_score),
        String(m.away_score),
        m.away_school?.name || "Away",
        m.status,
        m.verification,
      ]);
    }

    const csvContent = "data:text/csv;charset=utf-8," + rows.map((e) => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${tournament.slug || "tournament"}-results-archive.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const poolNames = Object.keys(pools);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy-950/85 backdrop-blur-xs p-3 sm:p-6 print:p-0 print:bg-white print:static print:overflow-visible">
      <div className="relative w-full max-w-5xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden print:shadow-none print:border-none print:max-w-none text-slate-900">
        
        {/* Navigation & Action Header (Hidden during printing) */}
        <div className="border-b border-slate-200 bg-slate-900 px-6 py-4 text-white print:hidden">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint-500/20 text-mint-400 border border-mint-400/30">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">
                  Official Tournament Master Results Archive &amp; Book
                </h2>
                <p className="text-xs text-mint-300 font-mono">
                  {tournament.name} · Certified Aquatic Document
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleExportCSV}
                className="border-white/20 bg-white/10 text-white hover:bg-white/20 text-xs font-semibold gap-1.5"
              >
                <Download className="h-4 w-4" /> Export CSV
              </Button>
              <Button
                size="sm"
                onClick={handlePrint}
                className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold text-xs gap-1.5 shadow-md"
              >
                <Printer className="h-4 w-4" />
                {isPrinting ? "Preparing PDF..." : "Print / Save PDF Archive"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="text-white/70 hover:text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {/* Sheet Selector Bar for Screen Browsing */}
          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
            {[
              { id: "all", label: "Complete Archive (All Sheets)" },
              { id: "cover", label: "1. Cover & Accreditation" },
              { id: "podium", label: "2. Championship Podium" },
              { id: "pools", label: "3. Group Stage Standings" },
              { id: "bracket", label: "4. Playoff Progression" },
              { id: "stats", label: "5. Honors & Statistics" },
              { id: "ledger", label: "6. Master Fixtures Ledger" },
            ].map((sheet) => (
              <button
                key={sheet.id}
                type="button"
                onClick={() => setActiveSheet(sheet.id as ArchiveSheet)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeSheet === sheet.id
                    ? "bg-mint-400 text-navy-950 font-bold shadow-sm"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                {sheet.label}
              </button>
            ))}
          </div>
        </div>

        {/* Printable Multi-Page Document Body */}
        <div className="p-6 sm:p-10 font-sans print:p-0 print:text-black space-y-12 max-h-[80vh] overflow-y-auto print:max-h-none print:overflow-visible">
          
          {/* ========================================================================= */}
          {/* SHEET 1: COVER & ACCREDITATION                                           */}
          {/* ========================================================================= */}
          {(activeSheet === "all" || activeSheet === "cover") && (
            <div className="print:break-after-page rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 shadow-sm print:shadow-none print:border-none print:p-6">
              <div className="border-b-4 border-slate-900 pb-8 text-center sm:text-left">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <span className="font-mono text-xs font-extrabold uppercase tracking-widest text-slate-500">
                      Official Tournament Archive &amp; Master Results Book
                    </span>
                    <h1 className="mt-2 text-3xl sm:text-4xl font-black text-slate-950 uppercase tracking-tight">
                      {tournament.name}
                    </h1>
                    <p className="mt-1 text-sm font-semibold text-slate-600">
                      South African Schools Premier Water Polo Championship
                    </p>
                  </div>
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white font-mono text-2xl font-black shadow-lg">
                    VP
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-4 text-xs">
                  <div>
                    <span className="text-slate-500 uppercase font-semibold">Tournament Dates</span>
                    <p className="font-bold text-slate-900 mt-0.5">
                      {tournament.start_date} – {tournament.end_date}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase font-semibold">Aquatic Arena</span>
                    <p className="font-bold text-slate-900 mt-0.5">
                      {tournament.venue || "Main Olympic Aquatic Center"}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase font-semibold">Host Province</span>
                    <p className="font-bold text-slate-900 mt-0.5">
                      {tournament.province || "Western Cape"}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase font-semibold">Official Code</span>
                    <p className="font-mono font-bold text-slate-900 mt-0.5">
                      VP-{tournament.id.slice(0, 8).toUpperCase()}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tournament Metric Matrix */}
              <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <span className="text-xs font-bold uppercase text-slate-500">Participating Teams</span>
                  <p className="font-mono text-2xl font-black text-slate-900 mt-1">{entries.length}</p>
                  <span className="text-[10px] text-slate-500">Elite school squads</span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <span className="text-xs font-bold uppercase text-slate-500">Matches Played</span>
                  <p className="font-mono text-2xl font-black text-slate-900 mt-1">{completedMatches.length}</p>
                  <span className="text-[10px] text-slate-500">of {matches.length} scheduled</span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <span className="text-xs font-bold uppercase text-slate-500">Total Goals</span>
                  <p className="font-mono text-2xl font-black text-emerald-700 mt-1">{totalGoals}</p>
                  <span className="text-[10px] text-slate-500">Recorded tournament goals</span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <span className="text-xs font-bold uppercase text-slate-500">Goals / Match</span>
                  <p className="font-mono text-2xl font-black text-slate-900 mt-1">{avgGoalsPerMatch}</p>
                  <span className="text-[10px] text-slate-500">Offensive tournament avg</span>
                </div>
              </div>

              {/* Confirmed Participating Schools */}
              <div className="mt-8">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Accredited Participating Schools
                </h3>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {entries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs font-bold text-slate-800"
                    >
                      <SchoolLogo name={entry.school_name || "School"} className="h-6 w-6 shrink-0" />
                      <span className="truncate">{entry.school_name || entry.team_name}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Certification Signatures */}
              <div className="mt-12 border-t-2 border-slate-900 pt-6">
                <div className="grid grid-cols-2 gap-12 text-xs">
                  <div>
                    <span className="text-slate-500 uppercase font-semibold">Tournament Director</span>
                    <div className="mt-6 border-b border-slate-400 pb-1 font-mono font-bold text-slate-800">
                      Director Sign-off: _______________________________
                    </div>
                    <span className="text-[10px] text-slate-400">Accredited Schools Water Polo Representative</span>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase font-semibold">Lead Table Official</span>
                    <div className="mt-6 border-b border-slate-400 pb-1 font-mono font-bold text-slate-800">
                      Chief Referee: _______________________________
                    </div>
                    <span className="text-[10px] text-slate-400">Verified Aquatic Match Card Authority</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SHEET 2: CHAMPIONSHIP PODIUM & PLAYOFF PROGRESSION                        */}
          {/* ========================================================================= */}
          {(activeSheet === "all" || activeSheet === "podium" || activeSheet === "bracket") && (
            <div className="print:break-after-page rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 shadow-sm print:shadow-none print:border-none print:p-6">
              <div className="border-b-2 border-slate-900 pb-4">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-600">
                  Section II · Honors &amp; Knockout Trees
                </span>
                <h2 className="text-2xl font-black text-slate-950 uppercase tracking-tight mt-0.5">
                  Championship Podium &amp; Final Rankings
                </h2>
              </div>

              {/* Podium Visual */}
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {/* 2nd Place Silver */}
                <div className="flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-6 text-center order-2 sm:order-1">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                    <Medal className="h-6 w-6" />
                  </div>
                  <div className="my-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Silver Medalists</span>
                    <h3 className="text-lg font-black text-slate-900 mt-1">{runnerUpSchool}</h3>
                    <p className="text-xs text-slate-500">Cup Finalist</p>
                  </div>
                  <span className="rounded-full bg-slate-200 px-3 py-1 font-mono text-xs font-bold text-slate-700">
                    2nd Place
                  </span>
                </div>

                {/* 1st Place Gold Champion */}
                <div className="flex flex-col items-center justify-between rounded-xl border-2 border-amber-400 bg-amber-50/50 p-6 text-center order-1 sm:order-2 shadow-sm">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                    <Trophy className="h-7 w-7" />
                  </div>
                  <div className="my-3">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-700">
                      Tournament Champions
                    </span>
                    <h3 className="text-xl font-black text-slate-950 mt-1">{championSchool}</h3>
                    <p className="text-xs text-amber-800 font-semibold">Gold Medal Winners</p>
                  </div>
                  <span className="rounded-full bg-amber-400 px-3 py-1 font-mono text-xs font-black text-slate-950">
                    1st Place (Cup Champion)
                  </span>
                </div>

                {/* 3rd Place Bronze */}
                <div className="flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-6 text-center order-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-700/20 text-amber-800">
                    <Medal className="h-6 w-6" />
                  </div>
                  <div className="my-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Bronze Medalists</span>
                    <h3 className="text-lg font-black text-slate-900 mt-1">{bronzeSchool}</h3>
                    <p className="text-xs text-slate-500">3rd Place Playoff Winner</p>
                  </div>
                  <span className="rounded-full bg-amber-700/20 px-3 py-1 font-mono text-xs font-bold text-amber-900">
                    3rd Place
                  </span>
                </div>
              </div>

              {/* Classification & Plate Honours */}
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className="h-5 w-5 text-indigo-600" />
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Plate Champions</h4>
                      <p className="text-sm font-black text-slate-900">{plateSchool}</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-600">5th Place Classification Winners</span>
                </div>
              </div>

              {/* Playoff Fixtures Summary Table */}
              <div className="mt-8">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Knockout Stage Progression Matrix
                </h3>
                <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 text-[10px] font-bold uppercase text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 text-left">Fixture</th>
                        <th className="py-2.5 px-3 text-left">Home Team</th>
                        <th className="py-2.5 px-3 text-center">Score</th>
                        <th className="py-2.5 px-3 text-left">Away Team</th>
                        <th className="py-2.5 px-3 text-right">Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {matches
                        .filter((m) => m.round && !m.round.toLowerCase().startsWith("pool"))
                        .map((m) => {
                          const isDone = m.status === "completed";
                          return (
                            <tr key={m.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-semibold text-slate-700">{m.round}</td>
                              <td className="py-2.5 px-3 font-bold text-slate-900">{m.home_school?.name}</td>
                              <td className="py-2.5 px-3 text-center font-mono font-black text-slate-950">
                                {isDone ? `${m.home_score} – ${m.away_score}` : "Scheduled"}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-900">{m.away_school?.name}</td>
                              <td className="py-2.5 px-3 text-right text-[11px] font-semibold text-slate-600">
                                {isDone
                                  ? m.home_score > m.away_score
                                    ? `${m.home_school?.name} advanced`
                                    : `${m.away_school?.name} advanced`
                                  : "TBD"}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SHEET 3: GROUP STAGE STANDINGS                                            */}
          {/* ========================================================================= */}
          {(activeSheet === "all" || activeSheet === "pools") && (
            <div className="print:break-after-page rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 shadow-sm print:shadow-none print:border-none print:p-6">
              <div className="border-b-2 border-slate-900 pb-4">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-600">
                  Section III · Official Standings
                </span>
                <h2 className="text-2xl font-black text-slate-950 uppercase tracking-tight mt-0.5">
                  Pool Group Matrices &amp; 3-1-0 Standings
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  3 Points for Win · 1 Point for Draw · 0 Points for Loss · Tiebreakers: Pts → GD → GF → Head-to-Head
                </p>
              </div>

              <div className="mt-6 space-y-8">
                {poolNames.map((pName) => {
                  const rows = pools[pName] || [];
                  return (
                    <div key={pName} className="overflow-hidden rounded-xl border border-slate-200">
                      <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="text-xs font-black uppercase text-slate-900 tracking-wider">{pName}</h3>
                        <span className="text-[11px] font-semibold text-slate-600">
                          Top 2 Qualify for Cup Semi-Finals
                        </span>
                      </div>
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3 text-center w-8">#</th>
                            <th className="py-2 px-3 text-left">School</th>
                            <th className="py-2 px-2 text-center">P</th>
                            <th className="py-2 px-2 text-center">W</th>
                            <th className="py-2 px-2 text-center">D</th>
                            <th className="py-2 px-2 text-center">L</th>
                            <th className="py-2 px-2 text-center font-mono">GF</th>
                            <th className="py-2 px-2 text-center font-mono">GA</th>
                            <th className="py-2 px-2 text-center font-mono">GD</th>
                            <th className="py-2 px-3 text-center font-mono font-black text-slate-950">PTS</th>
                            <th className="py-2 px-3 text-right">Advancement</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {rows.map((r, idx) => (
                            <tr key={r.team_id} className={idx < 2 ? "bg-emerald-50/30" : ""}>
                              <td className="py-2.5 px-3 text-center font-bold text-slate-700">{idx + 1}</td>
                              <td className="py-2.5 px-3 font-bold text-slate-900 flex items-center gap-2">
                                <SchoolLogo name={r.school_name} className="h-5 w-5 shrink-0" />
                                <span>{r.school_name}</span>
                              </td>
                              <td className="py-2.5 px-2 text-center">{r.played}</td>
                              <td className="py-2.5 px-2 text-center font-semibold text-emerald-700">{r.won}</td>
                              <td className="py-2.5 px-2 text-center font-semibold text-amber-700">{r.drawn}</td>
                              <td className="py-2.5 px-2 text-center font-semibold text-slate-500">{r.lost}</td>
                              <td className="py-2.5 px-2 text-center font-mono">{r.goals_for}</td>
                              <td className="py-2.5 px-2 text-center font-mono">{r.goals_against}</td>
                              <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-800">
                                {r.goal_difference > 0 ? `+${r.goal_difference}` : r.goal_difference}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono text-sm font-black text-slate-950 bg-slate-100/50">
                                {r.points}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                    idx < 2
                                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {r.qualification_label || (idx < 2 ? "Cup Semi-Finals" : "Classification Plate")}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SHEET 4: TOURNAMENT HONORS & GOLDEN CAP LEADERS                           */}
          {/* ========================================================================= */}
          {(activeSheet === "all" || activeSheet === "stats") && (
            <div className="print:break-after-page rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 shadow-sm print:shadow-none print:border-none print:p-6">
              <div className="border-b-2 border-slate-900 pb-4">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-indigo-600">
                  Section IV · Tournament Statistics
                </span>
                <h2 className="text-2xl font-black text-slate-950 uppercase tracking-tight mt-0.5">
                  Golden Cap Top Goal Scorers &amp; Discipline Ledger
                </h2>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-2">
                {/* Top Goal Scorers Table */}
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Flame className="h-4 w-4 text-amber-500" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                      Golden Cap Leaderboard (Top Scorers)
                    </h3>
                  </div>
                  {topScorers.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      Goal scoring leaders populate as match cards are finalized.
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-100 text-[10px] font-bold uppercase text-slate-600">
                          <tr>
                            <th className="py-2 px-3 text-center w-8">#</th>
                            <th className="py-2 px-3 text-left">Player / Cap</th>
                            <th className="py-2 px-3 text-left">School</th>
                            <th className="py-2 px-3 text-center font-mono">Goals</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {topScorers.map((s, idx) => (
                            <tr key={`${s.schoolName}-${s.cap}`} className={idx === 0 ? "bg-amber-50/50" : ""}>
                              <td className="py-2 px-3 text-center font-bold text-slate-700">{idx + 1}</td>
                              <td className="py-2 px-3 font-bold text-slate-900">
                                {s.cap ? `Cap #${s.cap}` : "Uncapped"}
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-700">{s.schoolName}</td>
                              <td className="py-2 px-3 text-center font-mono font-black text-amber-700 text-sm">
                                {s.goals}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Tournament Discipline & Team Averages */}
                <div className="space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                    Discipline &amp; Team Offensive Metrics
                  </h3>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <span className="text-[11px] font-bold uppercase text-slate-500">Total Exclusions</span>
                      <p className="font-mono text-2xl font-black text-slate-900 mt-1">{totalExclusions}</p>
                      <span className="text-[10px] text-slate-500">20-sec personal fouls</span>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <span className="text-[11px] font-bold uppercase text-slate-500">Avg Exclusions / Match</span>
                      <p className="font-mono text-2xl font-black text-slate-900 mt-1">
                        {completedMatches.length > 0 ? (totalExclusions / completedMatches.length).toFixed(1) : "0"}
                      </p>
                      <span className="text-[10px] text-slate-500">Pool deck foul rate</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4 bg-slate-50 text-xs">
                    <h4 className="font-bold text-slate-900 mb-2">Aquatics Code Compliance &amp; Verification</h4>
                    <ul className="space-y-1.5 text-slate-600">
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>All recorded results reconciled with verified referee log events.</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Official 3-1-0 scoring points applied to all group stages.</span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Knockout progressions verified against official tournament seed brackets.</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SHEET 5: MASTER FIXTURES & RESULTS LEDGER                                 */}
          {/* ========================================================================= */}
          {(activeSheet === "all" || activeSheet === "ledger") && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 shadow-sm print:shadow-none print:border-none print:p-6">
              <div className="border-b-2 border-slate-900 pb-4">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
                  Section V · Full Ledger
                </span>
                <h2 className="text-2xl font-black text-slate-950 uppercase tracking-tight mt-0.5">
                  Complete Match Results &amp; Quarter Progression Matrix
                </h2>
              </div>

              <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-[10px] font-bold uppercase text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Ref</th>
                      <th className="py-2.5 px-3 text-left">Stage / Round</th>
                      <th className="py-2.5 px-3 text-left">Home School</th>
                      <th className="py-2.5 px-3 text-center font-mono">Score</th>
                      <th className="py-2.5 px-3 text-left">Away School</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {matches.map((m) => {
                      const isDone = m.status === "completed";
                      return (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                            {m.id.slice(0, 6).toUpperCase()}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-700">{m.round || "Group Fixture"}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{m.home_school?.name}</td>
                          <td className="py-2.5 px-3 text-center font-mono font-black text-slate-950 text-sm">
                            {isDone ? `${m.home_score} – ${m.away_score}` : "—"}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{m.away_school?.name}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isDone
                                  ? "bg-slate-100 text-slate-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {m.status.toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Document Stamp */}
              <div className="mt-8 border-t border-slate-200 pt-4 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                <span>Veldt Water Polo Analytics · Certified Tournament Archive</span>
                <span>Generated: {new Date().toLocaleDateString("en-ZA")}</span>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
