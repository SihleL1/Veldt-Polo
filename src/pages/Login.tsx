import { useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Shield, Trophy, Users, BarChart3, ArrowRight, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import { DEMO_PASSWORD } from "@/lib/data";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { ModeBanner } from "@/components/shared/States";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(4, "Password must be at least 4 characters"),
});
type FormValues = z.infer<typeof schema>;

interface RoleAccount {
  roleName: string;
  category: "admin" | "tournament" | "scorekeeper" | "coach" | "analyst";
  email: string;
  name: string;
  description: string;
  icon: typeof Shield;
}

const PRESET_ACCOUNTS: RoleAccount[] = [
  {
    roleName: "Veldt Admin",
    category: "admin",
    email: "contact@veldtanalytics.com",
    name: "Veldt Founder (Primary)",
    description: "Full platform governance, purchases, scorekeepers, news, tournaments & rankings",
    icon: Shield,
  },
  {
    roleName: "Veldt Admin",
    category: "admin",
    email: "admin@demo.swpza",
    name: "A. Mokoena (Lead Admin)",
    description: "System administration and national rankings publisher",
    icon: Shield,
  },
  {
    roleName: "Tournament Manager",
    category: "tournament",
    email: "tournament@demo.swpza",
    name: "T. Organiser (Cape Town)",
    description: "Tournament coordinator for CT Premier Cup with 24h assignment",
    icon: Trophy,
  },
  {
    roleName: "Tournament Scorekeeper",
    category: "scorekeeper",
    email: "scorekeeper@demo.swpza",
    name: "S. Operator (Table Official)",
    description: "Live table recorder with event log and undo trail",
    icon: Trophy,
  },
  {
    roleName: "School Coach",
    category: "coach",
    email: "coach@demo.swpza",
    name: "C. van Wyk (Selborne College)",
    description: "Dedicated team dossier, head-to-head records & match predictions",
    icon: Users,
  },
  {
    roleName: "School Analyst",
    category: "analyst",
    email: "analyst@demo.swpza",
    name: "N. Analyst (High Performance)",
    description: "In-depth metric breakdowns and player tactical performance",
    icon: BarChart3,
  },
];

export default function Login() {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  async function handleAuthenticate(emailToUse: string, passwordToUse: string) {
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await signIn(emailToUse.trim().toLowerCase(), passwordToUse);
      if (err) {
        setError(err);
        return;
      }
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? "/dashboard", { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed. Check your email and password.");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(values: FormValues) {
    await handleAuthenticate(values.email, values.password);
  }

  function quickFill(email: string) {
    form.setValue("email", email);
    form.setValue("password", DEMO_PASSWORD);
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6 lg:flex-row">
        {/* Left Column: Operator Credentials & One-Click Role Switcher */}
        <div className="flex-1 rounded-2xl bg-forest-950 p-6 sm:p-8 text-white shadow-xl">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-mint-400" />
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-mint-400">Operator & Demo Access</p>
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Sign in to score, coach or administer</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/80">
            Select any of the 4 platform user types below to test their dedicated features. All accounts use password:{" "}
            <span className="font-mono font-bold text-mint-300 bg-mint-500/20 px-2 py-0.5 rounded border border-mint-400/40">
              {DEMO_PASSWORD}
            </span>
          </p>

          <div className="mt-6 space-y-3">
            {PRESET_ACCOUNTS.map((acc) => {
              const Icon = acc.icon;
              return (
                <div
                  key={acc.email}
                  className="group relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-navy-800 bg-navy-900/60 p-3.5 transition-all hover:border-mint-500/50 hover:bg-navy-900"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded bg-navy-800 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-mint-400">
                        <Icon className="h-3 w-3" />
                        {acc.roleName}
                      </span>
                      <span className="text-xs font-semibold text-white truncate">{acc.name}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-mono text-xs text-white/90 truncate">{acc.email}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-white/70 line-clamp-1">{acc.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0">
                    <button
                      type="button"
                      onClick={() => quickFill(acc.email)}
                      className="rounded px-2.5 py-1 text-[11px] font-medium text-white/80 hover:text-white bg-navy-800 hover:bg-navy-700 transition-colors"
                    >
                      Fill Form
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAuthenticate(acc.email, DEMO_PASSWORD)}
                      className="inline-flex items-center gap-1 rounded bg-mint-400 px-3 py-1 text-xs font-bold text-navy-950 hover:bg-mint-300 transition-colors shadow-sm disabled:opacity-50"
                    >
                      Quick Sign-In <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 rounded-xl border border-navy-800 bg-navy-900/50 p-3.5 text-xs text-white/80">
            <p className="font-semibold text-white">Security & Row Level Enforcement:</p>
            <p className="mt-1 text-[11px] text-white/70 leading-relaxed">
              Veldt Admin is restricted to authorized Veldt Analytics administrators (<span className="text-mint-300">contact@veldtanalytics.com</span>). Tournament managers & scorekeepers expire automatically 24 hours after tournament conclusion.
            </p>
          </div>
        </div>

        {/* Right Column: Sign In / Sign Up Form */}
        <div className="flex-1 lg:max-w-md">
          <div className="rounded-2xl border border-forest-600/15 bg-white p-7 sm:p-8 shadow-sm">
            {/* Mode Switcher */}
            <div className="flex rounded-lg bg-cream/70 p-1 mb-6 border border-forest-600/10">
              <button
                type="button"
                onClick={() => { setAuthMode("signin"); setError(null); }}
                className={`flex-1 rounded-md py-1.5 text-xs font-bold transition-all ${
                  authMode === "signin"
                    ? "bg-forest-900 text-white shadow-sm"
                    : "text-forest-800 hover:text-forest-950"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode("signup"); setError(null); }}
                className={`flex-1 rounded-md py-1.5 text-xs font-bold transition-all ${
                  authMode === "signup"
                    ? "bg-forest-900 text-white shadow-sm"
                    : "text-forest-800 hover:text-forest-950"
                }`}
              >
                Create Public Account
              </button>
            </div>

            {authMode === "signin" ? (
              <>
                <h2 className="text-xl font-bold text-forest-950">Email sign-in</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Enter your email address and password to access your role console or member passes.
                </p>
                <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-forest-900">
                      Email Address
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="contact@veldtanalytics.com"
                      className="bg-cream/40 border-forest-200"
                      {...form.register("email")}
                    />
                    {form.formState.errors.email && <p className="text-xs text-red-700">{form.formState.errors.email.message}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-forest-900">
                        Password
                      </Label>
                      <span className="text-[11px] text-muted-foreground">Demo: demo1234</span>
                    </div>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="bg-cream/40 border-forest-200"
                      {...form.register("password")}
                    />
                    {form.formState.errors.password && <p className="text-xs text-red-700">{form.formState.errors.password.message}</p>}
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 leading-relaxed">
                      {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-forest-950 text-cream hover:bg-forest-900 font-semibold py-2.5 h-auto shadow"
                  >
                    {busy ? "Signing in…" : "Sign In to Veldt Polo"}
                  </Button>
                </form>
              </>
            ) : (
              <>
                <h2 className="text-xl font-bold text-forest-950">Public member registration</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Create a personal account to purchase individual match reports, subscribe to unlimited monthly passes, and follow school teams.
                </p>
                <form
                  className="mt-6 space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!signupName.trim()) {
                      setError("Full name is required.");
                      return;
                    }
                    if (!signupEmail.trim() || !signupEmail.includes("@")) {
                      setError("A valid email address is required.");
                      return;
                    }
                    if (signupPassword.length < 4) {
                      setError("Password must be at least 4 characters.");
                      return;
                    }
                    setBusy(true);
                    setError(null);
                    try {
                      const res = await signUp(signupEmail, signupPassword, signupName);
                      if (res.error) {
                        setError(res.error);
                        return;
                      }
                      const from = (location.state as { from?: string } | null)?.from;
                      navigate(from ?? "/", { replace: true });
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Registration failed.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-forest-900">
                      Full Name
                    </Label>
                    <Input
                      type="text"
                      placeholder="e.g. David Nkosi"
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      className="bg-cream/40 border-forest-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-forest-900">
                      Email Address
                    </Label>
                    <Input
                      type="email"
                      placeholder="e.g. david@example.co.za"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      className="bg-cream/40 border-forest-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-forest-900">
                      Create Password
                    </Label>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      className="bg-cream/40 border-forest-200"
                    />
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 leading-relaxed">
                      {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-forest-950 text-cream hover:bg-forest-900 font-semibold py-2.5 h-auto shadow"
                  >
                    {busy ? "Creating Account…" : "Create Member Account"}
                  </Button>
                </form>
              </>
            )}

            <div className="mt-6 border-t border-forest-100 pt-5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Public fixtures, results, national rankings, tournament standings and news require no account —{" "}
                <Link to="/" className="font-semibold text-forest-700 underline hover:text-forest-900">
                  browse from the homepage
                </Link>.
              </p>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
