import type { AppRepo, EventInput, MatchFilter } from "./repo";
import { DemoRepo } from "./demo/demoRepo";
import { SupabaseRepo } from "./supabase/supaRepo";
import { isSupabaseConfigured } from "./supabase/client";
import type {
  AuditLog,
  ClockState,
  Match,
  MatchEvent,
  MatchView,
  NewsArticle,
  Player,
  RankingConfig,
  RankingSnapshot,
  RosterEntry,
  Role,
  School,
  Season,
  Team,
  TeamView,
  Tournament,
  TournamentEntry,
  UserProfile,
  Verification,
} from "@/lib/domain/types";

/**
 * DualRepo routes strictly to Supabase whenever Supabase credentials are
 * configured (both reads and writes), surfacing real database errors instead
 * of silently writing to the in-memory demo store. DemoRepo is used only when
 * Supabase is not configured (local preview without credentials).
 */
export class DualRepo implements AppRepo {
  mode: "supabase" | "demo" = "demo";
  private supa: SupabaseRepo | null = null;
  private demo: DemoRepo;

  constructor() {
    this.demo = new DemoRepo();
    if (isSupabaseConfigured()) {
      this.supa = new SupabaseRepo();
      this.mode = "supabase";
    }
  }

  private run<T>(supaFn: (s: SupabaseRepo) => Promise<T>, demoFn: () => Promise<T>): Promise<T> {
    if (this.supa) return supaFn(this.supa);
    return demoFn();
  }

  // ---------- Schools ----------
  listSchools(): Promise<School[]> {
    return this.run((s) => s.listSchools(), () => this.demo.listSchools());
  }

  getSchool(slugOrId: string): Promise<School | null> {
    return this.run((s) => s.getSchool(slugOrId), () => this.demo.getSchool(slugOrId));
  }

  upsertSchool(input: Partial<School> & { name: string }): Promise<School> {
    return this.run((s) => s.upsertSchool(input), () => this.demo.upsertSchool(input));
  }

  archiveSchool(id: string, active: boolean): Promise<void> {
    return this.run((s) => s.archiveSchool(id, active), () => this.demo.archiveSchool(id, active));
  }

  deleteSchool(id: string): Promise<void> {
    return this.run((s) => s.deleteSchool(id), () => this.demo.deleteSchool(id));
  }

  // ---------- Teams ----------
  listTeams(filter?: { schoolId?: string; category?: string }): Promise<TeamView[]> {
    return this.run((s) => s.listTeams(filter), () => this.demo.listTeams(filter));
  }

  getTeam(id: string): Promise<TeamView | null> {
    return this.run((s) => s.getTeam(id), () => this.demo.getTeam(id));
  }

  upsertTeam(input: Partial<Team> & { school_id: string; name: string; category: string }): Promise<Team> {
    return this.run((s) => s.upsertTeam(input), () => this.demo.upsertTeam(input));
  }

  archiveTeam(id: string, active: boolean): Promise<void> {
    return this.run((s) => s.archiveTeam(id, active), () => this.demo.archiveTeam(id, active));
  }

  deleteTeam(id: string): Promise<void> {
    return this.run((s) => s.deleteTeam(id), () => this.demo.deleteTeam(id));
  }

  // ---------- Seasons ----------
  listSeasons(): Promise<Season[]> {
    return this.run((s) => s.listSeasons(), () => this.demo.listSeasons());
  }

  upsertSeason(input: Partial<Season> & { name: string }): Promise<Season> {
    return this.run((s) => s.upsertSeason(input), () => this.demo.upsertSeason(input));
  }

  // ---------- Tournaments ----------
  listTournaments(filter?: { seasonId?: string; publishedOnly?: boolean }): Promise<(Tournament & { season_name: string; entry_count: number })[]> {
    return this.run((s) => s.listTournaments(filter), () => this.demo.listTournaments(filter));
  }

  getTournament(slugOrId: string): Promise<(Tournament & { season_name: string }) | null> {
    return this.run((s) => s.getTournament(slugOrId), () => this.demo.getTournament(slugOrId));
  }

  upsertTournament(input: Partial<Tournament> & { name: string; season_id: string }): Promise<Tournament> {
    return this.run((s) => s.upsertTournament(input), () => this.demo.upsertTournament(input));
  }

  setTournamentPublished(id: string, published: boolean): Promise<void> {
    return this.run((s) => s.setTournamentPublished(id, published), () => this.demo.setTournamentPublished(id, published));
  }

  listEntries(tournamentId: string): Promise<(TournamentEntry & { team_name: string; school_name: string })[]> {
    return this.run((s) => s.listEntries(tournamentId), () => this.demo.listEntries(tournamentId));
  }

  addEntry(tournamentId: string, teamId: string, groupName: string | null): Promise<void> {
    return this.run((s) => s.addEntry(tournamentId, teamId, groupName), () => this.demo.addEntry(tournamentId, teamId, groupName));
  }

  removeEntry(entryId: string): Promise<void> {
    return this.run((s) => s.removeEntry(entryId), () => this.demo.removeEntry(entryId));
  }

  getTournamentPoolStandings(tournamentId: string) {
    return this.run((s) => s.getTournamentPoolStandings(tournamentId), () => this.demo.getTournamentPoolStandings(tournamentId));
  }

  autoAssignTournamentPlayoffs(tournamentId: string) {
    return this.run((s) => s.autoAssignTournamentPlayoffs(tournamentId), () => this.demo.autoAssignTournamentPlayoffs(tournamentId));
  }

  updateTournamentEntry(entryId: string, input: { group_name?: string | null; seed?: number | null }) {
    return this.run((s) => s.updateTournamentEntry(entryId, input), () => this.demo.updateTournamentEntry(entryId, input));
  }

  batchUpdateEntries(tournamentId: string, updates: Array<{ id: string; group_name: string | null; seed: number | null }>) {
    return this.run((s) => s.batchUpdateEntries(tournamentId, updates), () => this.demo.batchUpdateEntries(tournamentId, updates));
  }

  generatePoolMatches(tournamentId: string, poolNames?: string[]) {
    return this.run((s) => s.generatePoolMatches(tournamentId, poolNames), () => this.demo.generatePoolMatches(tournamentId, poolNames));
  }

  generateBracketFixtures(tournamentId: string, format: import("@/lib/services/poolBracketService").BracketFormat) {
    return this.run((s) => s.generateBracketFixtures(tournamentId, format), () => this.demo.generateBracketFixtures(tournamentId, format));
  }

  // ---------- Matches ----------
  listMatches(filter?: MatchFilter): Promise<MatchView[]> {
    return this.run((s) => s.listMatches(filter), () => this.demo.listMatches(filter));
  }

  getMatch(id: string): Promise<MatchView | null> {
    return this.run((s) => s.getMatch(id), () => this.demo.getMatch(id));
  }

  createMatch(input: Partial<Match> & { tournament_id: string; season_id: string; home_team_id: string; away_team_id: string; scheduled_at: string }): Promise<Match> {
    return this.run((s) => s.createMatch(input), () => this.demo.createMatch(input));
  }

  updateMatch(id: string, input: Partial<Match>): Promise<Match> {
    return this.run((s) => s.updateMatch(id, input), () => this.demo.updateMatch(id, input));
  }

  deleteMatch(id: string): Promise<void> {
    return this.run((s) => s.deleteMatch(id), () => this.demo.deleteMatch(id));
  }

  persistClock(id: string, clock: ClockState, possession: Match["possession"], status: Match["status"]): Promise<Match> {
    return this.run((s) => s.persistClock(id, clock, possession, status), () => this.demo.persistClock(id, clock, possession, status));
  }

  listEvents(matchId: string): Promise<MatchEvent[]> {
    return this.run((s) => s.listEvents(matchId), () => this.demo.listEvents(matchId));
  }

  recordEvent(input: EventInput, operatorId: string): Promise<{ event: MatchEvent; match: Match }> {
    return this.run((s) => s.recordEvent(input, operatorId), () => this.demo.recordEvent(input, operatorId));
  }

  undoEvent(eventId: string, reason: string, actorId: string, actorName: string): Promise<{ event: MatchEvent; match: Match }> {
    return this.run((s) => s.undoEvent(eventId, reason, actorId, actorName), () => this.demo.undoEvent(eventId, reason, actorId, actorName));
  }

  finaliseMatch(id: string, actor: { id: string; name: string }): Promise<Match> {
    return this.run((s) => s.finaliseMatch(id, actor), () => this.demo.finaliseMatch(id, actor));
  }

  setVerification(id: string, verification: Verification, reason: string, actor: { id: string; name: string }): Promise<Match> {
    return this.run((s) => s.setVerification(id, verification, reason, actor), () => this.demo.setVerification(id, verification, reason, actor));
  }

  // ---------- Players & rosters ----------
  listPlayers(schoolId?: string): Promise<Player[]> {
    return this.run((s) => s.listPlayers(schoolId), () => this.demo.listPlayers(schoolId));
  }

  upsertPlayer(input: Partial<Player> & { school_id: string; name: string }): Promise<Player> {
    return this.run((s) => s.upsertPlayer(input), () => this.demo.upsertPlayer(input));
  }

  listRoster(teamId: string, seasonId: string): Promise<(RosterEntry & { player_name: string })[]> {
    return this.run((s) => s.listRoster(teamId, seasonId), () => this.demo.listRoster(teamId, seasonId));
  }

  setRoster(entry: Partial<RosterEntry> & { team_id: string; season_id: string; player_id: string; cap_number: number }): Promise<void> {
    return this.run((s) => s.setRoster(entry), () => this.demo.setRoster(entry));
  }

  removeRoster(entryId: string): Promise<void> {
    return this.run((s) => s.removeRoster(entryId), () => this.demo.removeRoster(entryId));
  }

  // ---------- Rankings ----------
  listRankingConfigs(seasonId?: string): Promise<RankingConfig[]> {
    return this.run((s) => s.listRankingConfigs(seasonId), () => this.demo.listRankingConfigs(seasonId));
  }

  upsertRankingConfig(input: Partial<RankingConfig> & { season_id: string; category: string }): Promise<RankingConfig> {
    return this.run((s) => s.upsertRankingConfig(input), () => this.demo.upsertRankingConfig(input));
  }

  listRankingSnapshots(filter?: { publishedOnly?: boolean; seasonId?: string; category?: string }): Promise<RankingSnapshot[]> {
    return this.run((s) => s.listRankingSnapshots(filter), () => this.demo.listRankingSnapshots(filter));
  }

  saveRankingSnapshot(snapshot: Omit<RankingSnapshot, "id" | "calculated_at"> & { id?: string }, actor: { id: string; name: string }): Promise<RankingSnapshot> {
    return this.run((s) => s.saveRankingSnapshot(snapshot, actor), () => this.demo.saveRankingSnapshot(snapshot, actor));
  }

  // ---------- News ----------
  listNews(): Promise<NewsArticle[]> {
    return this.run((s) => s.listNews(), () => this.demo.listNews());
  }

  upsertNewsArticle(input: Partial<NewsArticle> & { title: string; summary: string; content: string }): Promise<NewsArticle> {
    return this.run((s) => s.upsertNewsArticle(input), () => this.demo.upsertNewsArticle(input));
  }

  deleteNewsArticle(id: string): Promise<void> {
    return this.run((s) => s.deleteNewsArticle(id), () => this.demo.deleteNewsArticle(id));
  }

  // ---------- Users & roles ----------
  listUsers(): Promise<UserProfile[]> {
    return this.run((s) => s.listUsers(), () => this.demo.listUsers());
  }

  setUserRoles(userId: string, roles: Role[], actor: { id: string; name: string }): Promise<void> {
    return this.run((s) => s.setUserRoles(userId, roles, actor), () => this.demo.setUserRoles(userId, roles, actor));
  }

  inviteUser(input: { email: string; name: string; roles: Role[] }, actor: { id: string; name: string }): Promise<UserProfile> {
    return this.run((s) => s.inviteUser(input, actor), () => this.demo.inviteUser(input, actor));
  }

  // ---------- Audit ----------
  listAuditLogs(limit = 100): Promise<AuditLog[]> {
    return this.run((s) => s.listAuditLogs(limit), () => this.demo.listAuditLogs(limit));
  }
}
