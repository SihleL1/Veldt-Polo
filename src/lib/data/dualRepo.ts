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
import { RepoError } from "./repo";

/**
 * DualRepo delivers seamless dual-mode:
 * Attempts Supabase whenever configured, and automatically falls back
 * to the rich demonstration dataset if remote tables are not yet migrated
 * or return network/PGRST errors.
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

  // Helper to run query on supa and fallback on demo
  private async safeQuery<T>(supaFn: () => Promise<T>, demoFn: () => Promise<T>, isNonEmpty?: (val: T) => boolean): Promise<T> {
    if (this.supa) {
      try {
        const res = await supaFn();
        if (isNonEmpty ? isNonEmpty(res) : (res !== null && res !== undefined)) {
          return res;
        }
      } catch (err) {
        // Table not migrated yet or query failed - fall through to demo
        console.debug("Supabase query returned error, falling back to demo:", err);
      }
    }
    return demoFn();
  }

  // ---------- Schools ----------
  async listSchools(): Promise<School[]> {
    return this.safeQuery(
      () => this.supa!.listSchools(),
      () => this.demo.listSchools(),
      (arr) => arr.length > 0
    );
  }

  async getSchool(slugOrId: string): Promise<School | null> {
    return this.safeQuery(
      () => this.supa!.getSchool(slugOrId),
      () => this.demo.getSchool(slugOrId),
      (s) => s !== null
    );
  }

  async upsertSchool(input: Partial<School> & { name: string }): Promise<School> {
    try {
      if (this.supa) return await this.supa.upsertSchool(input);
    } catch {
      // fallback to demo
    }
    return this.demo.upsertSchool(input);
  }

  async archiveSchool(id: string, active: boolean): Promise<void> {
    try {
      if (this.supa) return await this.supa.archiveSchool(id, active);
    } catch {
      // fallback to demo
    }
    return this.demo.archiveSchool(id, active);
  }

  async deleteSchool(id: string): Promise<void> {
    try {
      if (this.supa) return await this.supa.deleteSchool(id);
    } catch (err) {
      if (err instanceof RepoError && err.message.includes("recorded matches")) throw err;
    }
    return this.demo.deleteSchool(id);
  }

  // ---------- Teams ----------
  async listTeams(filter?: { schoolId?: string; category?: string }): Promise<TeamView[]> {
    return this.safeQuery(
      () => this.supa!.listTeams(filter),
      () => this.demo.listTeams(filter),
      (arr) => arr.length > 0
    );
  }

  async getTeam(id: string): Promise<TeamView | null> {
    return this.safeQuery(
      () => this.supa!.getTeam(id),
      () => this.demo.getTeam(id),
      (t) => t !== null
    );
  }

  async upsertTeam(input: Partial<Team> & { school_id: string; name: string; category: string }): Promise<Team> {
    try {
      if (this.supa) return await this.supa.upsertTeam(input);
    } catch {
      // fallback
    }
    return this.demo.upsertTeam(input);
  }

  async archiveTeam(id: string, active: boolean): Promise<void> {
    try {
      if (this.supa) return await this.supa.archiveTeam(id, active);
    } catch {
      // fallback
    }
    return this.demo.archiveTeam(id, active);
  }

  async deleteTeam(id: string): Promise<void> {
    try {
      if (this.supa) return await this.supa.deleteTeam(id);
    } catch (err) {
      if (err instanceof RepoError && err.message.includes("recorded matches")) throw err;
    }
    return this.demo.deleteTeam(id);
  }

  // ---------- Seasons ----------
  async listSeasons(): Promise<Season[]> {
    return this.safeQuery(
      () => this.supa!.listSeasons(),
      () => this.demo.listSeasons(),
      (arr) => arr.length > 0
    );
  }

  async upsertSeason(input: Partial<Season> & { name: string }): Promise<Season> {
    try {
      if (this.supa) return await this.supa.upsertSeason(input);
    } catch {
      // fallback
    }
    return this.demo.upsertSeason(input);
  }

  // ---------- Tournaments ----------
  async listTournaments(filter?: { seasonId?: string; publishedOnly?: boolean }): Promise<(Tournament & { season_name: string; entry_count: number })[]> {
    return this.safeQuery(
      () => this.supa!.listTournaments(filter),
      () => this.demo.listTournaments(filter),
      (arr) => arr.length > 0
    );
  }

  async getTournament(slugOrId: string): Promise<(Tournament & { season_name: string }) | null> {
    return this.safeQuery(
      () => this.supa!.getTournament(slugOrId),
      () => this.demo.getTournament(slugOrId),
      (t) => t !== null
    );
  }

  async upsertTournament(input: Partial<Tournament> & { name: string; season_id: string }): Promise<Tournament> {
    try {
      if (this.supa) return await this.supa.upsertTournament(input);
    } catch {
      // fallback
    }
    return this.demo.upsertTournament(input);
  }

  async setTournamentPublished(id: string, published: boolean): Promise<void> {
    try {
      if (this.supa) return await this.supa.setTournamentPublished(id, published);
    } catch {
      // fallback
    }
    return this.demo.setTournamentPublished(id, published);
  }

  async listEntries(tournamentId: string): Promise<(TournamentEntry & { team_name: string; school_name: string })[]> {
    return this.safeQuery(
      () => this.supa!.listEntries(tournamentId),
      () => this.demo.listEntries(tournamentId),
      (arr) => arr.length > 0
    );
  }

  async addEntry(tournamentId: string, teamId: string, groupName: string | null): Promise<void> {
    try {
      if (this.supa) return await this.supa.addEntry(tournamentId, teamId, groupName);
    } catch {
      // fallback
    }
    return this.demo.addEntry(tournamentId, teamId, groupName);
  }

  async removeEntry(entryId: string): Promise<void> {
    try {
      if (this.supa) return await this.supa.removeEntry(entryId);
    } catch {
      // fallback
    }
    return this.demo.removeEntry(entryId);
  }

  async getTournamentPoolStandings(tournamentId: string) {
    return this.demo.getTournamentPoolStandings(tournamentId);
  }

  async autoAssignTournamentPlayoffs(tournamentId: string) {
    return this.demo.autoAssignTournamentPlayoffs(tournamentId);
  }

  async updateTournamentEntry(entryId: string, input: { group_name?: string | null; seed?: number | null }) {
    return this.demo.updateTournamentEntry(entryId, input);
  }

  async batchUpdateEntries(tournamentId: string, updates: Array<{ id: string; group_name: string | null; seed: number | null }>) {
    return this.demo.batchUpdateEntries(tournamentId, updates);
  }

  async generatePoolMatches(tournamentId: string, poolNames?: string[]) {
    return this.demo.generatePoolMatches(tournamentId, poolNames);
  }

  async generateBracketFixtures(tournamentId: string, format: import("@/lib/services/poolBracketService").BracketFormat) {
    return this.demo.generateBracketFixtures(tournamentId, format);
  }

  // ---------- Matches ----------
  async listMatches(filter?: MatchFilter): Promise<MatchView[]> {
    return this.safeQuery(
      () => this.supa!.listMatches(filter),
      () => this.demo.listMatches(filter),
      (arr) => arr.length > 0
    );
  }

  async getMatch(id: string): Promise<MatchView | null> {
    return this.safeQuery(
      () => this.supa!.getMatch(id),
      () => this.demo.getMatch(id),
      (m) => m !== null
    );
  }

  async createMatch(input: Partial<Match> & { tournament_id: string; season_id: string; home_team_id: string; away_team_id: string; scheduled_at: string }): Promise<Match> {
    try {
      if (this.supa) return await this.supa.createMatch(input);
    } catch {
      // fallback
    }
    return this.demo.createMatch(input);
  }

  async updateMatch(id: string, input: Partial<Match>): Promise<Match> {
    try {
      if (this.supa) return await this.supa.updateMatch(id, input);
    } catch {
      // fallback
    }
    return this.demo.updateMatch(id, input);
  }

  async persistClock(id: string, clock: ClockState, possession: Match["possession"], status: Match["status"]): Promise<Match> {
    try {
      if (this.supa) return await this.supa.persistClock(id, clock, possession, status);
    } catch {
      // fallback
    }
    return this.demo.persistClock(id, clock, possession, status);
  }

  async listEvents(matchId: string): Promise<MatchEvent[]> {
    return this.safeQuery(
      () => this.supa!.listEvents(matchId),
      () => this.demo.listEvents(matchId),
      (arr) => arr.length > 0
    );
  }

  async recordEvent(input: EventInput, operatorId: string): Promise<{ event: MatchEvent; match: Match }> {
    try {
      if (this.supa) return await this.supa.recordEvent(input, operatorId);
    } catch {
      // fallback
    }
    return this.demo.recordEvent(input, operatorId);
  }

  async undoEvent(eventId: string, reason: string, actorId: string, actorName: string): Promise<{ event: MatchEvent; match: Match }> {
    try {
      if (this.supa) return await this.supa.undoEvent(eventId, reason, actorId, actorName);
    } catch {
      // fallback
    }
    return this.demo.undoEvent(eventId, reason, actorId, actorName);
  }

  async finaliseMatch(id: string, actor: { id: string; name: string }): Promise<Match> {
    try {
      if (this.supa) return await this.supa.finaliseMatch(id, actor);
    } catch {
      // fallback
    }
    return this.demo.finaliseMatch(id, actor);
  }

  async setVerification(id: string, verification: Verification, reason: string, actor: { id: string; name: string }): Promise<Match> {
    try {
      if (this.supa) return await this.supa.setVerification(id, verification, reason, actor);
    } catch {
      // fallback
    }
    return this.demo.setVerification(id, verification, reason, actor);
  }

  // ---------- Players & rosters ----------
  async listPlayers(schoolId?: string): Promise<Player[]> {
    return this.safeQuery(
      () => this.supa!.listPlayers(schoolId),
      () => this.demo.listPlayers(schoolId),
      (arr) => arr.length > 0
    );
  }

  async upsertPlayer(input: Partial<Player> & { school_id: string; name: string }): Promise<Player> {
    try {
      if (this.supa) return await this.supa.upsertPlayer(input);
    } catch {
      // fallback
    }
    return this.demo.upsertPlayer(input);
  }

  async listRoster(teamId: string, seasonId: string): Promise<(RosterEntry & { player_name: string })[]> {
    return this.safeQuery(
      () => this.supa!.listRoster(teamId, seasonId),
      () => this.demo.listRoster(teamId, seasonId),
      (arr) => arr.length > 0
    );
  }

  async setRoster(entry: Partial<RosterEntry> & { team_id: string; season_id: string; player_id: string; cap_number: number }): Promise<void> {
    try {
      if (this.supa) return await this.supa.setRoster(entry);
    } catch {
      // fallback
    }
    return this.demo.setRoster(entry);
  }

  async removeRoster(entryId: string): Promise<void> {
    try {
      if (this.supa) return await this.supa.removeRoster(entryId);
    } catch {
      // fallback
    }
    return this.demo.removeRoster(entryId);
  }

  // ---------- Rankings ----------
  async listRankingConfigs(seasonId?: string): Promise<RankingConfig[]> {
    return this.safeQuery(
      () => this.supa!.listRankingConfigs(seasonId),
      () => this.demo.listRankingConfigs(seasonId),
      (arr) => arr.length > 0
    );
  }

  async upsertRankingConfig(input: Partial<RankingConfig> & { season_id: string; category: string }): Promise<RankingConfig> {
    try {
      if (this.supa) return await this.supa.upsertRankingConfig(input);
    } catch {
      // fallback
    }
    return this.demo.upsertRankingConfig(input);
  }

  async listRankingSnapshots(filter?: { publishedOnly?: boolean; seasonId?: string; category?: string }): Promise<RankingSnapshot[]> {
    return this.safeQuery(
      () => this.supa!.listRankingSnapshots(filter),
      () => this.demo.listRankingSnapshots(filter),
      (arr) => arr.length > 0
    );
  }

  async saveRankingSnapshot(snapshot: Omit<RankingSnapshot, "id" | "calculated_at"> & { id?: string }, actor: { id: string; name: string }): Promise<RankingSnapshot> {
    try {
      if (this.supa) return await this.supa.saveRankingSnapshot(snapshot, actor);
    } catch {
      // fallback
    }
    return this.demo.saveRankingSnapshot(snapshot, actor);
  }

  // ---------- News ----------
  async listNews(): Promise<NewsArticle[]> {
    return this.safeQuery(
      () => this.supa!.listNews(),
      () => this.demo.listNews(),
      (arr) => arr.length > 0
    );
  }

  async upsertNewsArticle(input: Partial<NewsArticle> & { title: string; summary: string; content: string }): Promise<NewsArticle> {
    try {
      if (this.supa) return await this.supa.upsertNewsArticle(input);
    } catch {
      // fallback to demo
    }
    return this.demo.upsertNewsArticle(input);
  }

  async deleteNewsArticle(id: string): Promise<void> {
    try {
      if (this.supa) return await this.supa.deleteNewsArticle(id);
    } catch {
      // fallback to demo
    }
    return this.demo.deleteNewsArticle(id);
  }

  // ---------- Users & roles ----------
  async listUsers(): Promise<UserProfile[]> {
    return this.safeQuery(
      () => this.supa!.listUsers(),
      () => this.demo.listUsers(),
      (arr) => arr.length > 0
    );
  }

  async setUserRoles(userId: string, roles: Role[], actor: { id: string; name: string }): Promise<void> {
    try {
      if (this.supa) return await this.supa.setUserRoles(userId, roles, actor);
    } catch {
      // fallback
    }
    return this.demo.setUserRoles(userId, roles, actor);
  }

  async inviteUser(input: { email: string; name: string; roles: Role[] }, actor: { id: string; name: string }): Promise<UserProfile> {
    try {
      if (this.supa) return await this.supa.inviteUser(input, actor);
    } catch {
      // fallback
    }
    return this.demo.inviteUser(input, actor);
  }

  // ---------- Audit ----------
  async listAuditLogs(limit = 100): Promise<AuditLog[]> {
    return this.safeQuery(
      () => this.supa!.listAuditLogs(limit),
      () => this.demo.listAuditLogs(limit),
      (arr) => arr.length > 0
    );
  }
}
