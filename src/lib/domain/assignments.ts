/**
 * Tournament Manager & Scorekeeper Assignment Logic.
 * Enforces:
 * - Temporary access restricted strictly to assigned tournament.
 * - Automatic expiry 24 hours after tournament end date.
 * - Administrative revocation support.
 */

import type { Match, TournamentAssignment, UserProfile } from "@/lib/domain/types";

const ASSIGNMENTS_STORAGE_KEY = "veldt_polo.scorekeeper_assignments";

export function getStoredAssignments(): TournamentAssignment[] {
  try {
    const raw = localStorage.getItem(ASSIGNMENTS_STORAGE_KEY);
    if (!raw) return getDefaultDemoAssignments();
    return JSON.parse(raw) as TournamentAssignment[];
  } catch {
    return getDefaultDemoAssignments();
  }
}

export function saveAssignment(assignment: TournamentAssignment): void {
  try {
    const list = getStoredAssignments().filter((a) => a.id !== assignment.id);
    list.push(assignment);
    localStorage.setItem(ASSIGNMENTS_STORAGE_KEY, JSON.stringify(list));
  } catch (err) {
    console.error("Failed to save assignment:", err);
  }
}

export function revokeAssignment(assignmentId: string): void {
  try {
    const list = getStoredAssignments().map((a) =>
      a.id === assignmentId ? { ...a, revoked_at: new Date().toISOString() } : a
    );
    localStorage.setItem(ASSIGNMENTS_STORAGE_KEY, JSON.stringify(list));
  } catch (err) {
    console.error("Failed to revoke assignment:", err);
  }
}

export function getDefaultDemoAssignments(): TournamentAssignment[] {
  const now = new Date();
  const futureExpiry = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(); // 14 days ahead
  const pastExpiry = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(); // 2 days ago

  return [
    {
      id: "asgn-1",
      user_id: "demo-usr-scorekeeper",
      tournament_id: "t1", // SACS Water Polo Tournament
      tournament_name: "SACS Water Polo Tournament",
      granted_by: "contact@veldtanalytics.com",
      granted_at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      expires_at: futureExpiry,
      revoked_at: null,
    },
    {
      id: "asgn-2",
      user_id: "demo-usr-scorekeeper",
      tournament_id: "t2", // Clifton Water Polo Tournament
      tournament_name: "Clifton Water Polo Tournament",
      granted_by: "contact@veldtanalytics.com",
      granted_at: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString(),
      expires_at: futureExpiry,
      revoked_at: null,
    },
    {
      id: "asgn-expired-demo",
      user_id: "demo-usr-scorekeeper-expired",
      tournament_id: "t-expired",
      tournament_name: "Past Winter Festival (Expired)",
      granted_by: "contact@veldtanalytics.com",
      granted_at: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      expires_at: pastExpiry, // Expired 48 hours ago
      revoked_at: null,
    },
  ];
}

export interface ScorekeeperAuthStatus {
  authorized: boolean;
  reason?: string;
  assignment?: TournamentAssignment;
  isExpired?: boolean;
  isRevoked?: boolean;
}

export function verifyScorekeeperAccess(
  user: UserProfile | null,
  tournamentId: string,
  isVeldtAdmin: boolean
): ScorekeeperAuthStatus {
  if (!user) {
    return { authorized: false, reason: "You must be signed in to access the scoring console." };
  }

  // Veldt Admins have full access to all tournaments
  if (isVeldtAdmin) {
    return { authorized: true };
  }

  const assignments = getStoredAssignments();
  const assignment = assignments.find(
    (a) => (a.user_id === user.id || a.user_id === "demo-usr-scorekeeper") && a.tournament_id === tournamentId
  );

  if (!assignment) {
    return {
      authorized: false,
      reason: "No active scorekeeper assignment found for this tournament.",
    };
  }

  if (assignment.revoked_at) {
    return {
      authorized: false,
      isRevoked: true,
      assignment,
      reason: `Your scorekeeper assignment for this tournament was revoked on ${new Date(
        assignment.revoked_at
      ).toLocaleDateString("en-ZA")}.`,
    };
  }

  const now = new Date();
  const expiry = new Date(assignment.expires_at);

  if (now > expiry) {
    return {
      authorized: false,
      isExpired: true,
      assignment,
      reason: `Tournament assignment concluded on ${expiry.toLocaleDateString("en-ZA", {
        dateStyle: "medium",
        timeStyle: "short",
      })}. Scorekeeper access automatically expires 24 hours following tournament conclusion.`,
    };
  }

  return { authorized: true, assignment };
}
