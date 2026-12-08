import { useState, useMemo, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Upload, FileSpreadsheet, Download, CheckCircle2, AlertTriangle, XCircle,
  ArrowRight, RefreshCw, Trash2, Calendar, MapPin, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { repo } from "@/lib/data";
import { qk, useSeasons, useTeams, useTournaments } from "@/lib/hooks/useData";
import { categoryLabel, type TeamView, type Tournament } from "@/lib/domain/types";
import { toast } from "sonner";

export interface ParsedFixtureRow {
  id: string;
  rowNumber: number;
  rawDate: string;
  rawTime: string;
  rawHome: string;
  rawAway: string;
  rawVenue: string;
  rawRound: string;
  matchedHomeTeamId: string | null;
  matchedAwayTeamId: string | null;
  resolvedKickoff: string | null;
  status: "valid" | "warning" | "error";
  errorMessages: string[];
}

interface FixtureCsvImporterProps {
  defaultTournamentId?: string;
  onImportComplete?: (count: number) => void;
  compact?: boolean;
}

const SAMPLE_CSV = `Date,Time,Home Team,Away Team,Venue,Round
2026-03-14,09:00,Selborne College,Grey High School,Selborne Aquatic Centre,Pool A
2026-03-14,10:00,SACS,Bishops,SACS Pool,Pool A
2026-03-14,11:15,Clifton School,Hilton College,Clifton Aquatic Centre,Pool B
2026-03-14,12:30,St Stithians College,Rondebosch Boys,Saints Aquatic,Pool B
2026-03-14,13:45,Paul Roos Gimnasium,Kingwood College,Coetzenburg Pool,Pool C`;

export function FixtureCsvImporter({
  defaultTournamentId,
  onImportComplete,
  compact = false,
}: FixtureCsvImporterProps) {
  const queryClient = useQueryClient();
  const { data: seasons } = useSeasons();
  const season = seasons?.[0];
  const { data: tournaments } = useTournaments({ seasonId: season?.id });
  const { data: teams } = useTeams();

  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(defaultTournamentId || "");
  const [activeTab, setActiveTab] = useState<"upload" | "paste">("upload");
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedFixtureRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);

  const selectedTournament = useMemo(() => {
    return (tournaments ?? []).find((t) => t.id === (selectedTournamentId || defaultTournamentId));
  }, [tournaments, selectedTournamentId, defaultTournamentId]);

  useEffect(() => {
    if (tournaments && tournaments.length > 0 && !selectedTournamentId && !defaultTournamentId) {
      setSelectedTournamentId(tournaments[0].id);
    }
  }, [tournaments, selectedTournamentId, defaultTournamentId]);

  // Clean and fuzzy match a team string against available registered teams
  const findTeamMatch = (query: string): TeamView | undefined => {
    if (!query || !teams || teams.length === 0) return undefined;
    const clean = query.trim().toLowerCase().replace(/[^a-z0-9]/g, "");

    // 1. Exact match on school name or team name
    const exact = teams.find(
      (t) =>
        t.school.name.toLowerCase().replace(/[^a-z0-9]/g, "") === clean ||
        t.team.name.toLowerCase().replace(/[^a-z0-9]/g, "") === clean
    );
    if (exact) return exact;

    // 2. Common school abbreviations and aliases in South African water polo
    const aliases: Record<string, string[]> = {
      sacs: ["sacs", "southafrican", "sacshigh"],
      bishops: ["bishops", "diocesan", "bishopscollege"],
      selborne: ["selborne", "selbornecollege"],
      clifton: ["clifton", "cliftonschool"],
      ststithians: ["ststithians", "saints", "ststithianscollege"],
      hilton: ["hilton", "hiltoncollege"],
      greyhigh: ["greyhigh", "greyhighschool", "grey"],
      paulroos: ["paulroos", "prg", "paulroosgimnasium"],
      rondebosch: ["rondebosch", "rondeboschboys", "rbhs"],
      kearsney: ["kearsney", "kearsneycollege"],
      stjohns: ["stjohns", "stjohnscollege"],
      maritzburg: ["maritzburg", "maritzburgcollege", "college"],
      wynberg: ["wynberg", "wynbergboys", "wbhs"],
      michaelhouse: ["michaelhouse", "mhs"],
      reddam: ["reddam", "reddamhouse"],
      kingswood: ["kingswood", "kingswoodcollege"],
      stcharles: ["stcharles", "stcharlescollege"],
      standrews: ["standrews", "standrewscollege"],
    };

    for (const [key, searchKeys] of Object.entries(aliases)) {
      if (searchKeys.some((k) => clean.includes(k))) {
        const found = teams.find((t) => {
          const scName = t.school.name.toLowerCase().replace(/[^a-z0-9]/g, "");
          return scName.includes(key);
        });
        if (found) return found;
      }
    }

    // 3. Substring match
    return teams.find((t) => {
      const scName = t.school.name.toLowerCase().replace(/[^a-z0-9]/g, "");
      return clean.includes(scName) || scName.includes(clean);
    });
  };

  // Parse date and time into a reliable ISO timestamp
  const parseKickoff = (dateStr: string, timeStr: string): string | null => {
    try {
      const cleanDate = dateStr.trim();
      const cleanTime = (timeStr || "10:00").trim();

      // Handle DD/MM/YYYY or YYYY-MM-DD
      let isoDate = cleanDate;
      if (cleanDate.includes("/")) {
        const parts = cleanDate.split("/");
        if (parts.length === 3) {
          if (parts[0].length === 4) {
            // YYYY/MM/DD
            isoDate = `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
          } else {
            // DD/MM/YYYY
            isoDate = `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
          }
        }
      }

      // Handle HH:MM
      let normTime = cleanTime;
      if (normTime.length === 4 && normTime.includes(":")) {
        normTime = "0" + normTime;
      }
      if (!normTime.includes(":")) {
        normTime = "10:00";
      }

      const combined = `${isoDate}T${normTime}:00`;
      const parsed = new Date(combined);
      if (isNaN(parsed.getTime())) return null;
      return parsed.toISOString();
    } catch {
      return null;
    }
  };

  // Parse lines of CSV/TSV
  const parseText = (text: string) => {
    const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (rawLines.length === 0) {
      setParsedRows([]);
      return;
    }

    // Detect delimiter: comma, tab, semicolon
    const firstLine = rawLines[0];
    const delimiter = firstLine.includes("\t") ? "\t" : firstLine.includes(";") ? ";" : ",";

    // Split CSV line respecting quotes
    const splitLine = (line: string): string[] => {
      const result: string[] = [];
      let current = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"' || char === "'") {
          inQuotes = !inQuotes;
        } else if (char === delimiter && !inQuotes) {
          result.push(current.trim());
          current = "";
        } else {
          current += char;
        }
      }
      result.push(current.trim());
      return result.map((c) => c.replace(/^["']|["']$/g, "").trim());
    };

    const headerParts = splitLine(firstLine).map((h) => h.toLowerCase());

    // Map column indices
    let dateIdx = headerParts.findIndex((h) => h.includes("date") || h.includes("day"));
    let timeIdx = headerParts.findIndex((h) => h.includes("time") || h.includes("kickoff") || h.includes("start"));
    let homeIdx = headerParts.findIndex((h) => h.includes("home") || h.includes("team 1") || h.includes("school 1"));
    let awayIdx = headerParts.findIndex((h) => h.includes("away") || h.includes("team 2") || h.includes("school 2"));
    let venueIdx = headerParts.findIndex((h) => h.includes("venue") || h.includes("pool") || h.includes("location"));
    let roundIdx = headerParts.findIndex((h) => h.includes("round") || h.includes("group") || h.includes("pool") || h.includes("stage"));

    // If headers not detected, assume default columns: Date, Time, Home, Away, Venue, Round
    const hasHeader = dateIdx !== -1 || homeIdx !== -1;
    const startIndex = hasHeader ? 1 : 0;
    if (!hasHeader) {
      dateIdx = 0;
      timeIdx = 1;
      homeIdx = 2;
      awayIdx = 3;
      venueIdx = 4;
      roundIdx = 5;
    }

    const rows: ParsedFixtureRow[] = [];

    for (let i = startIndex; i < rawLines.length; i++) {
      const parts = splitLine(rawLines[i]);
      if (parts.length < 2) continue;

      const rawDate = (dateIdx !== -1 ? parts[dateIdx] : parts[0]) || "";
      const rawTime = (timeIdx !== -1 ? parts[timeIdx] : parts[1]) || "10:00";
      const rawHome = (homeIdx !== -1 ? parts[homeIdx] : parts[2]) || "";
      const rawAway = (awayIdx !== -1 ? parts[awayIdx] : parts[3]) || "";
      const rawVenue = (venueIdx !== -1 ? parts[venueIdx] : parts[4]) || "";
      const rawRound = (roundIdx !== -1 ? parts[roundIdx] : parts[5]) || "";

      const matchedHome = findTeamMatch(rawHome);
      const matchedAway = findTeamMatch(rawAway);
      const resolvedKickoff = parseKickoff(rawDate, rawTime);

      const errors: string[] = [];
      let status: "valid" | "warning" | "error" = "valid";

      if (!rawHome || !rawAway) {
        errors.push("Missing team name");
        status = "error";
      } else if (rawHome.toLowerCase() === rawAway.toLowerCase()) {
        errors.push("Same school listed for both home and away");
        status = "error";
      }

      if (!resolvedKickoff) {
        errors.push("Invalid date/time format");
        status = "error";
      }

      if (!matchedHome) {
        errors.push(`Unmatched Home: "${rawHome}"`);
        if (status !== "error") status = "warning";
      }
      if (!matchedAway) {
        errors.push(`Unmatched Away: "${rawAway}"`);
        if (status !== "error") status = "warning";
      }

      if (matchedHome && matchedAway && matchedHome.team.id === matchedAway.team.id) {
        errors.push("Identical team selected for both home and away");
        status = "error";
      }

      rows.push({
        id: `row-${i}-${Date.now()}`,
        rowNumber: i + 1,
        rawDate,
        rawTime,
        rawHome,
        rawAway,
        rawVenue,
        rawRound,
        matchedHomeTeamId: matchedHome?.team.id || null,
        matchedAwayTeamId: matchedAway?.team.id || null,
        resolvedKickoff,
        status,
        errorMessages: errors,
      });
    }

    setParsedRows(rows);
    setImportedCount(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setRawText(text);
      parseText(text);
    };
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "veldt_fixtures_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const updateRowTeam = (rowId: string, side: "home" | "away", teamId: string) => {
    setParsedRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const updated = {
          ...r,
          [side === "home" ? "matchedHomeTeamId" : "matchedAwayTeamId"]: teamId,
        };
        // Re-evaluate validation
        const homeId = side === "home" ? teamId : r.matchedHomeTeamId;
        const awayId = side === "away" ? teamId : r.matchedAwayTeamId;
        const errors: string[] = [];
        let status: "valid" | "warning" | "error" = "valid";

        if (!r.resolvedKickoff) {
          errors.push("Invalid date/time format");
          status = "error";
        }
        if (!homeId) {
          errors.push(`Unmatched Home: "${r.rawHome}"`);
          if (status !== "error") status = "warning";
        }
        if (!awayId) {
          errors.push(`Unmatched Away: "${r.rawAway}"`);
          if (status !== "error") status = "warning";
        }
        if (homeId && awayId && homeId === awayId) {
          errors.push("Teams cannot play against themselves");
          status = "error";
        }

        return { ...updated, status, errorMessages: errors };
      })
    );
  };

  const deleteRow = (rowId: string) => {
    setParsedRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  const validRows = parsedRows.filter((r) => r.status === "valid" && r.matchedHomeTeamId && r.matchedAwayTeamId && r.resolvedKickoff);
  const warningRows = parsedRows.filter((r) => r.status === "warning");
  const errorRows = parsedRows.filter((r) => r.status === "error");

  const handleExecuteImport = async () => {
    const targetTournament = selectedTournament;
    if (!targetTournament) {
      toast.error("Please select a target tournament before importing.");
      return;
    }

    if (validRows.length === 0) {
      toast.error("No valid fixtures ready to import. Please resolve unmatched teams first.");
      return;
    }

    setIsImporting(true);
    let successCount = 0;
    try {
      for (const row of validRows) {
        await repo.createMatch({
          tournament_id: targetTournament.id,
          season_id: targetTournament.season_id,
          home_team_id: row.matchedHomeTeamId!,
          away_team_id: row.matchedAwayTeamId!,
          scheduled_at: row.resolvedKickoff!,
          venue: row.rawVenue || targetTournament.venue || "Tournament Pool",
          round: row.rawRound || null,
        });
        successCount++;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.matches() }),
        queryClient.invalidateQueries({ queryKey: ["matches"] }),
        queryClient.invalidateQueries({ queryKey: ["fixtures"] }),
        queryClient.invalidateQueries({ queryKey: ["tournaments"] }),
      ]);

      setImportedCount(successCount);
      toast.success(`Successfully imported ${successCount} tournament fixtures!`);
      if (onImportComplete) onImportComplete(successCount);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error creating matches.");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className={`space-y-6 ${compact ? "p-0" : "rounded-2xl border border-navy-800 bg-navy-950 p-6 text-white shadow-xl"}`}>
      {/* Header & Tournament Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-mint-400" />
            <h3 className="text-xl font-bold text-white">Import Tournament Fixtures</h3>
          </div>
          <p className="mt-1 text-xs text-white/70">
            Upload CSV or Excel spreadsheets to schedule dozens of tournament matches in seconds with automatic school matching.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setActiveTab("paste");
              setRawText(SAMPLE_CSV);
              parseText(SAMPLE_CSV);
              toast.success("Loaded 2026 South African school tournament sample batch.");
            }}
            className="gap-1.5 border-mint-500/40 bg-mint-500/10 text-mint-300 hover:bg-mint-500/20 text-xs font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5 text-mint-400" /> Load 2026 Sample Batch
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleDownloadTemplate}
            className="gap-1.5 border-navy-700 bg-navy-900/60 text-white hover:bg-navy-800 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5 text-mint-400" /> Download CSV Template
          </Button>
        </div>
      </div>

      {/* Target Tournament Field */}
      <div className="rounded-xl border border-white/10 bg-white/5 p-4">
        <label className="text-xs font-semibold text-white/90 block mb-1.5 uppercase tracking-wider">
          Target Tournament <span className="text-red-400">*</span>
        </label>
        <Select value={selectedTournamentId} onValueChange={setSelectedTournamentId}>
          <SelectTrigger className="bg-navy-900/80 border-navy-700 text-white text-xs">
            <SelectValue placeholder="Choose tournament to receive imported fixtures…" />
          </SelectTrigger>
          <SelectContent className="bg-navy-950 border-navy-700 text-white">
            {(tournaments ?? []).map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name} ({categoryLabel(t.category)}) · {t.venue || "Venue TBC"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Input Options: File Upload vs Direct Text Paste */}
      <div className="space-y-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("upload")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "upload"
                ? "bg-mint-400 text-navy-950 font-bold shadow-sm"
                : "bg-white/5 text-white/80 hover:bg-white/10"
            }`}
          >
            Upload File (.csv, .tsv, .txt)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("paste")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "paste"
                ? "bg-mint-400 text-navy-950 font-bold shadow-sm"
                : "bg-white/5 text-white/80 hover:bg-white/10"
            }`}
          >
            Paste Spreadsheet Data
          </button>
        </div>

        {activeTab === "upload" ? (
          <div className="relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-navy-700 bg-navy-900/40 p-8 text-center transition-colors hover:border-mint-500/50">
            <Upload className="h-8 w-8 text-mint-400 mb-2" />
            <p className="text-sm font-bold text-white">
              {fileName ? fileName : "Drag & drop your fixture CSV file here"}
            </p>
            <p className="mt-1 text-xs text-white/60">
              Accepts .csv, .tsv, and exported Excel text files.
            </p>
            <input
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={handleFileUpload}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </div>
        ) : (
          <div className="space-y-2">
            <Textarea
              placeholder="Paste table data or CSV rows directly here (Date, Time, Home Team, Away Team, Venue, Round)..."
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                parseText(e.target.value);
              }}
              rows={5}
              className="bg-black/40 border-white/20 text-white font-mono text-xs placeholder:text-white/40"
            />
          </div>
        )}
      </div>

      {/* Validation Summary & Preview Table */}
      {parsedRows.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-4 text-xs">
              <span className="font-bold text-white">{parsedRows.length} Total Rows</span>
              <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" /> {validRows.length} Ready to Import
              </span>
              {warningRows.length > 0 && (
                <span className="flex items-center gap-1 text-mint-400 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" /> {warningRows.length} Need Review
                </span>
              )}
              {errorRows.length > 0 && (
                <span className="flex items-center gap-1 text-red-400 font-semibold">
                  <XCircle className="h-3.5 w-3.5" /> {errorRows.length} Errors
                </span>
              )}
            </div>

            <Button
              onClick={handleExecuteImport}
              disabled={isImporting || validRows.length === 0 || !selectedTournamentId}
              className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold gap-2 text-xs shadow-md disabled:opacity-50"
            >
              {isImporting ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Importing...
                </>
              ) : (
                <>
                  Import {validRows.length} Fixtures <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>

          {/* Interactive Preview Table */}
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/40">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/5 border-b border-white/10 text-white/70">
                <tr>
                  <th className="p-3 w-12 text-center">Row</th>
                  <th className="p-3 w-28">Status</th>
                  <th className="p-3">Kickoff</th>
                  <th className="p-3">Home Team (Auto-Matched)</th>
                  <th className="p-3">Away Team (Auto-Matched)</th>
                  <th className="p-3">Venue &amp; Round</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {parsedRows.map((row) => (
                  <tr key={row.id} className="hover:bg-white/5 transition-colors">
                    <td className="p-3 font-mono text-center text-white/60">{row.rowNumber}</td>
                    <td className="p-3">
                      {row.status === "valid" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                        </span>
                      ) : row.status === "warning" ? (
                        <span className="inline-flex items-center gap-1 text-mint-400 font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5" /> Match
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                          <XCircle className="h-3.5 w-3.5" /> Error
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="font-mono text-white">{row.rawDate} {row.rawTime}</div>
                      {row.resolvedKickoff && (
                        <div className="text-[10px] text-white/50">
                          {new Date(row.resolvedKickoff).toLocaleDateString("en-ZA", { month: "short", day: "numeric" })} · {new Date(row.resolvedKickoff).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
                        </div>
                      )}
                    </td>
                    <td className="p-3 min-w-[200px]">
                      <Select
                        value={row.matchedHomeTeamId || ""}
                        onValueChange={(val) => updateRowTeam(row.id, "home", val)}
                      >
                        <SelectTrigger className="h-8 text-xs bg-black/60 border-white/20 text-white">
                          <SelectValue placeholder={`Select: "${row.rawHome}"`} />
                        </SelectTrigger>
                        <SelectContent className="bg-forest-950 border-white/20 text-white max-h-56">
                          {(teams ?? []).map((t) => (
                            <SelectItem key={t.team.id} value={t.team.id}>
                              {t.school.name} ({categoryLabel(t.team.category)})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="text-[10px] text-white/50 truncate mt-0.5">Parsed: "{row.rawHome}"</div>
                    </td>
                    <td className="p-3 min-w-[200px]">
                      <Select
                        value={row.matchedAwayTeamId || ""}
                        onValueChange={(val) => updateRowTeam(row.id, "away", val)}
                      >
                        <SelectTrigger className="h-8 text-xs bg-black/60 border-white/20 text-white">
                          <SelectValue placeholder={`Select: "${row.rawAway}"`} />
                        </SelectTrigger>
                        <SelectContent className="bg-forest-950 border-white/20 text-white max-h-56">
                          {(teams ?? []).map((t) => (
                            <SelectItem key={t.team.id} value={t.team.id}>
                              {t.school.name} ({categoryLabel(t.team.category)})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="text-[10px] text-white/50 truncate mt-0.5">Parsed: "{row.rawAway}"</div>
                    </td>
                    <td className="p-3 text-white/80">
                      <div>{row.rawVenue || "Default Venue"}</div>
                      {row.rawRound && <div className="text-[10px] text-mint-300 font-semibold">{row.rawRound}</div>}
                    </td>
                    <td className="p-3 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => deleteRow(row.id)}
                        className="h-7 w-7 text-white/60 hover:text-red-400 hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Post Import Success Message */}
      {importedCount !== null && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-4 text-emerald-300 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              <strong>Success:</strong> {importedCount} fixtures were registered for {selectedTournament?.name}.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setParsedRows([]);
              setRawText("");
              setFileName(null);
              setImportedCount(null);
            }}
            className="border-emerald-500/40 bg-transparent text-emerald-300 hover:bg-emerald-900/40 text-xs"
          >
            Import Another Batch
          </Button>
        </div>
      )}
    </div>
  );
}
