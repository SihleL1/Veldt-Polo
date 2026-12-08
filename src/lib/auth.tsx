import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/data/supabase/client";
import type { Role, UserProfile } from "@/lib/domain/types";

/**
 * Production authentication context backed by Supabase Auth.
 * Roles are loaded from user_profiles_with_roles / role_assignments and
 * re-verified server-side and by Postgres Row Level Security.
 */

export interface AuthState {
  user: UserProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, name?: string) => Promise<{ error: string | null; needsConfirmation?: boolean }>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  getAccessToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
  hasRole: (...roles: Role[]) => boolean;
  isAdmin: boolean;
  isVeldtAdmin: boolean;
  mode: "supabase" | "unconfigured";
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
  if (data) {
    return {
      id: data.id,
      email: data.email,
      name: data.name,
      roles: data.roles ?? [],
      school_id: data.school_id,
      created_at: data.created_at,
    };
  }
  return {
    id: userId,
    email: email ?? "",
    name: email?.split("@")[0] ?? "Member",
    roles: ["public"],
    school_id: null,
    created_at: new Date().toISOString(),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    let mounted = true;

    // Clear any legacy demo session key left over from earlier previews
    try {
      sessionStorage.removeItem("swpza.demo.session");
      localStorage.removeItem("veldt_polo.registered_members");
    } catch {
      // ignore storage restrictions
    }

    if (!configured) {
      setLoading(false);
      return;
    }

    const sb = getSupabaseClient()!;
    sb.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        if (data.session?.user) {
          setUser(await loadProfile(data.session.user.id, data.session.user.email ?? null));
        } else {
          setUser(null);
        }
        setLoading(false);
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const { data: sub } = sb.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        setUser(await loadProfile(session.user.id, session.user.email ?? null));
      } else {
        setUser(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [configured]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      if (!isSupabaseConfigured()) {
        return {
          error: "Supabase authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Settings → Secrets.",
        };
      }
      const cleanEmail = email.trim().toLowerCase();
      const sb = getSupabaseClient()!;
      const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) {
        return { error: error.message };
      }
      if (data.user) {
        setUser(await loadProfile(data.user.id, data.user.email ?? null));
      }
      return { error: null };
    },
    [],
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      name?: string,
    ): Promise<{ error: string | null; needsConfirmation?: boolean }> => {
      if (!isSupabaseConfigured()) {
        return {
          error: "Supabase authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Settings → Secrets.",
        };
      }
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes("@")) {
        return { error: "A valid email address is required." };
      }
      if (password.length < 8) {
        return { error: "Password must be at least 8 characters." };
      }

      const sb = getSupabaseClient()!;
      const { data, error } = await sb.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { name: name?.trim() || cleanEmail.split("@")[0] },
        },
      });
      if (error) return { error: error.message };
      if (data.session?.user) {
        setUser(await loadProfile(data.session.user.id, data.session.user.email ?? null));
        return { error: null, needsConfirmation: false };
      }
      return { error: null, needsConfirmation: true };
    },
    [],
  );

  const resetPassword = useCallback(async (email: string): Promise<{ error: string | null }> => {
    if (!isSupabaseConfigured()) {
      return { error: "Authentication service is not configured yet." };
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      return { error: "Enter a valid email address." };
    }
    const sb = getSupabaseClient()!;
    const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/login`,
    });
    return { error: error ? error.message : null };
  }, []);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    const sb = getSupabaseClient();
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured()) {
      try {
        await getSupabaseClient()?.auth.signOut();
      } catch {
        // ignore network error on sign out
      }
    }
    setUser(null);
  }, []);

  const isVeldtAdmin = Boolean(
    user &&
      (user.roles.includes("admin") ||
        user.roles.includes("veldt_admin") ||
        user.roles.includes("tournament_admin") ||
        (user.email && AUTHORIZED_ADMIN_EMAILS.some((e) => e.toLowerCase() === user.email.toLowerCase()))),
  );

  const hasRole = useCallback(
    (...roles: Role[]): boolean => {
      if (!user) return false;
      if (isVeldtAdmin && (roles.includes("admin") || roles.includes("veldt_admin") || roles.includes("tournament_admin"))) {
        return true;
      }
      return roles.some((r) => {
        if (r === "veldt_admin") {
          return user.roles.includes("veldt_admin") || user.roles.includes("admin") || user.roles.includes("tournament_admin");
        }
        if (r === "tournament_admin") {
          return user.roles.includes("tournament_admin") || user.roles.includes("veldt_admin") || user.roles.includes("admin");
        }
        return user.roles.includes(r);
      });
    },
    [user, isVeldtAdmin],
  );

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      signIn,
      signUp,
      resetPassword,
      getAccessToken,
      signOut,
      hasRole,
      isAdmin: isVeldtAdmin,
      isVeldtAdmin,
      mode: configured ? "supabase" : "unconfigured",
    }),
    [user, loading, signIn, signUp, resetPassword, getAccessToken, signOut, hasRole, isVeldtAdmin, configured],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
