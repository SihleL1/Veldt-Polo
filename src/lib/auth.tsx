import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/data/supabase/client";
import { checkDemoCredentials } from "@/lib/data/demo/demoRepo";
import type { Role, UserProfile } from "@/lib/domain/types";

/**
 * Authentication context. Two modes:
 *  - Supabase configured: native Supabase Auth (email + password). The signed-in
 *    user's id is auth.uid(); roles come from user_profiles/role_assignments and
 *    are enforced again by RLS on every query.
 *  - Not configured: demo mode against the clearly-labelled demonstration users.
 */

export interface AuthState {
  user: UserProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, name?: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  hasRole: (...roles: Role[]) => boolean;
  isAdmin: boolean;
  isVeldtAdmin: boolean;
  mode: "supabase" | "demo";
}

const AuthContext = createContext<AuthState | null>(null);

const AUTHORIZED_ADMIN_EMAILS = [
  "contact@veldtanalytics.com",
  "admin@veldtanalytics.com",
  "admin@veldtpolo.co.za",
  "admin@swpza.org",
];

async function loadProfile(userId: string, email: string | null): Promise<UserProfile | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data } = await sb.from("user_profiles_with_roles").select("*").eq("id", userId).maybeSingle();
  if (data) return { id: data.id, email: data.email, name: data.name, roles: data.roles ?? [], school_id: data.school_id, created_at: data.created_at };
  return { id: userId, email: email ?? "", name: email?.split("@")[0] ?? "User", roles: [], school_id: null, created_at: new Date().toISOString() };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    // Check for demo session in sessionStorage first
    const rawDemo = sessionStorage.getItem("swpza.demo.session");
    if (rawDemo) {
      try {
        const u = JSON.parse(rawDemo) as UserProfile;
        if (mounted) {
          setUser(u);
          setLoading(false);
        }
        return;
      } catch {
        sessionStorage.removeItem("swpza.demo.session");
      }
    }

    if (isSupabaseConfigured()) {
      const sb = getSupabaseClient()!;
      sb.auth.getSession().then(async ({ data }) => {
        if (!mounted) return;
        if (sessionStorage.getItem("swpza.demo.session")) return;
        if (data.session?.user) {
          setUser(await loadProfile(data.session.user.id, data.session.user.email));
        }
        setLoading(false);
      }).catch(() => {
        if (mounted) setLoading(false);
      });

      const { data: sub } = sb.auth.onAuthStateChange(async (_event, session) => {
        if (!mounted) return;
        if (sessionStorage.getItem("swpza.demo.session")) return;
        if (session?.user) {
          setUser(await loadProfile(session.user.id, session.user.email));
        } else {
          setUser(null);
        }
      });
      return () => {
        mounted = false;
        sub.subscription.unsubscribe();
      };
    } else {
      setLoading(false);
    }
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPassword = password.trim();

      // Check demonstration accounts first (seamless dual-mode)
      const demoUser = checkDemoCredentials(cleanEmail, cleanPassword);
      if (demoUser) {
        sessionStorage.setItem("swpza.demo.session", JSON.stringify(demoUser));
        setUser(demoUser);
        return { error: null };
      }

      // Check registered public member accounts in browser storage
      try {
        const rawRegistered = localStorage.getItem("veldt_polo.registered_members");
        if (rawRegistered) {
          const registered = JSON.parse(rawRegistered) as Array<{ user: UserProfile; passwordHash: string }>;
          const match = registered.find((r) => r.user.email.toLowerCase() === cleanEmail && r.passwordHash === cleanPassword);
          if (match) {
            sessionStorage.setItem("swpza.demo.session", JSON.stringify(match.user));
            setUser(match.user);
            return { error: null };
          }
        }
      } catch {
        // continue
      }

      // If not demo credentials, and Supabase is configured, authenticate via Supabase
      if (isSupabaseConfigured()) {
        const sb = getSupabaseClient()!;
        const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) {
          return {
            error: `${error.message}. If you are testing role features, use password "demo1234" with any demonstration account listed below.`
          };
        }
        sessionStorage.removeItem("swpza.demo.session");
        setUser(await loadProfile(data.user.id, data.user.email));
        return { error: null };
      }

      return { error: "Invalid email or password. Public members can create an account using the Sign Up tab." };
    },
    [],
  );

  const signUp = useCallback(
    async (email: string, password: string, name?: string): Promise<{ error: string | null }> => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPassword = password.trim();

      if (!cleanEmail || !cleanEmail.includes("@")) {
        return { error: "A valid email address is required." };
      }
      if (cleanPassword.length < 4) {
        return { error: "Password must be at least 4 characters." };
      }

      if (isSupabaseConfigured()) {
        const sb = getSupabaseClient()!;
        const { data, error } = await sb.auth.signUp({
          email: cleanEmail,
          password: cleanPassword,
          options: {
            data: { name: name || cleanEmail.split("@")[0] },
          },
        });
        if (error) return { error: error.message };
        if (data.user) {
          setUser(await loadProfile(data.user.id, data.user.email));
        }
        return { error: null };
      }

      // Local / demo registration for public members
      const newMember: UserProfile = {
        id: `usr_pub_${Date.now()}`,
        email: cleanEmail,
        name: name?.trim() || cleanEmail.split("@")[0],
        roles: ["public"],
        school_id: null,
        created_at: new Date().toISOString(),
      };

      try {
        const rawRegistered = localStorage.getItem("veldt_polo.registered_members");
        const list = rawRegistered ? JSON.parse(rawRegistered) : [];
        const existing = list.find((r: { user: UserProfile }) => r.user.email.toLowerCase() === cleanEmail);
        if (existing) {
          return { error: "An account with this email already exists. Please sign in instead." };
        }
        list.push({ user: newMember, passwordHash: cleanPassword });
        localStorage.setItem("veldt_polo.registered_members", JSON.stringify(list));
      } catch {
        // continue
      }

      sessionStorage.setItem("swpza.demo.session", JSON.stringify(newMember));
      setUser(newMember);
      return { error: null };
    },
    [],
  );

  const signOut = useCallback(async () => {
    sessionStorage.removeItem("swpza.demo.session");
    if (isSupabaseConfigured()) {
      try {
        await getSupabaseClient()?.auth.signOut();
      } catch {
        // ignore network error
      }
    }
    setUser(null);
  }, []);

  const isVeldtAdmin = Boolean(
    user && (
      user.roles.includes("admin") ||
      user.roles.includes("veldt_admin") ||
      user.roles.includes("tournament_admin") ||
      (user.email && AUTHORIZED_ADMIN_EMAILS.some((e) => e.toLowerCase() === user.email.toLowerCase()))
    )
  );

  const hasRole = useCallback(
    (...roles: Role[]): boolean => {
      if (!user) return false;
      if (isVeldtAdmin && (roles.includes("admin") || roles.includes("veldt_admin") || roles.includes("tournament_admin"))) {
        return true;
      }
      return roles.some((r) => {
        if (r === "veldt_admin") return user.roles.includes("veldt_admin") || user.roles.includes("admin") || user.roles.includes("tournament_admin");
        if (r === "tournament_admin") return user.roles.includes("tournament_admin") || user.roles.includes("veldt_admin") || user.roles.includes("admin");
        return user.roles.includes(r);
      });
    },
    [user, isVeldtAdmin],
  );

  const isDemo = Boolean(user && sessionStorage.getItem("swpza.demo.session")) || !isSupabaseConfigured();

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      signIn,
      signUp,
      signOut,
      hasRole,
      isAdmin: isVeldtAdmin,
      isVeldtAdmin,
      mode: isDemo ? "demo" : "supabase",
    }),
    [user, loading, signIn, signUp, signOut, hasRole, isVeldtAdmin, isDemo],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
