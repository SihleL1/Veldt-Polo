import { useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, CheckCircle2, Lock, Shield, Trophy, Users, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { ModeBanner } from "@/components/shared/States";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});
type FormValues = z.infer<typeof schema>;

const ACCESS_TIERS = [
  {
    title: "Public Members & Parents",
    description: "Purchase individual match reports, tournament passes, or all-access monthly and season passes synced across devices.",
    icon: Users,
  },
  {
    title: "Coaches & School Analysts",
    description: "Review verified team dossiers, period-by-period trends, exclusion efficiency, and the Coach Tactical Suite.",
    icon: BarChart3,
  },
  {
    title: "Accredited Table Scorekeepers",
    description: "Operate live match clocks, 30-second shot clocks, and full play-by-play event logging on the pool deck.",
    icon: Trophy,
  },
  {
    title: "Tournament & Platform Administrators",
    description: "Manage schools, teams, fixture schedules, news bulletins, ranking snapshots, and verified Paystack ledgers.",
    icon: Shield,
  },
];

export default function Login() {
  const { signIn, signUp, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const supabaseReady = isSupabaseConfigured();

  const [authMode, setAuthMode] = useState<"signin" | "signup" | "reset">("signin");
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: FormValues) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { error: err } = await signIn(values.email.trim().toLowerCase(), values.password);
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

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!signupName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (!signupEmail.trim() || !signupEmail.includes("@")) {
      setError("A valid email address is required.");
      return;
    }
    if (signupPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setBusy(true);
    try {
      const res = await signUp(signupEmail, signupPassword, signupName);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.needsConfirmation) {
        setNotice("Account created. Check your email inbox to confirm your address before signing in.");
        setAuthMode("signin");
        form.setValue("email", signupEmail.trim().toLowerCase());
        return;
      }
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? "/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await resetPassword(resetEmail);
      if (res.error) {
        setError(res.error);
        return;
      }
      setNotice("If an account exists for that email, a password reset link has been sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-stretch gap-8 px-4 py-12 sm:px-6 lg:flex-row">
        {/* Left Column: Institutional Access Overview */}
        <section className="flex flex-1 flex-col justify-between rounded-2xl bg-navy-950 p-7 sm:p-10 text-white shadow-sm">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-mint-400">
              Veldt Polo · Account Access
            </p>
            <h1 className="mt-3 max-w-lg text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Official competition portal for schools, coaches, and members
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/75">
              Public fixtures, results, national rankings, pool standings, and news are freely accessible without an account. Sign in to unlock purchased match dossiers, score live fixtures, or administer tournaments.
            </p>

            <div className="mt-8 divide-y divide-white/10 border-t border-b border-white/10">
              {ACCESS_TIERS.map(({ title, description, icon: Icon }) => (
                <div key={title} className="flex items-start gap-3.5 py-4">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-mint-400" aria-hidden />
                  <div>
                    <h2 className="text-sm font-semibold text-white">{title}</h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-white/70">{description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 flex items-center gap-2 text-xs text-white/60">
            <Lock className="h-3.5 w-3.5 shrink-0 text-mint-400" aria-hidden />
            <span>
              Need accredited coach, scorekeeper, or school admin access? Contact{" "}
              <a href="mailto:contact@veldtanalytics.com" className="text-mint-300 underline hover:text-mint-200">
                contact@veldtanalytics.com
              </a>
              .
            </span>
          </div>
        </section>

        {/* Right Column: Sign In / Registration / Password Reset */}
        <section className="flex w-full flex-col justify-center lg:max-w-md">
          <div className="rounded-2xl border border-navy-900/10 bg-white p-7 sm:p-8 shadow-sm">
            {!supabaseReady && (
              <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden />
                <span>
                  Live authentication is awaiting configuration. Add <code className="font-mono">VITE_SUPABASE_URL</code> and{" "}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in Settings → Secrets to enable sign-in.
                </span>
              </div>
            )}

            {/* Mode Switcher */}
            {authMode !== "reset" && (
              <div className="mb-6 flex rounded-lg border border-navy-900/10 bg-cream/70 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signin");
                    setError(null);
                  }}
                  className={`flex-1 rounded-md py-2 text-xs font-bold transition-colors ${
                    authMode === "signin"
                      ? "bg-navy-900 text-white shadow-sm"
                      : "text-navy-800 hover:text-navy-950"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signup");
                    setError(null);
                  }}
                  className={`flex-1 rounded-md py-2 text-xs font-bold transition-colors ${
                    authMode === "signup"
                      ? "bg-navy-900 text-white shadow-sm"
                      : "text-navy-800 hover:text-navy-950"
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {notice && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
                <span>{notice}</span>
              </div>
            )}

            {authMode === "signin" ? (
              <>
                <h2 className="text-xl font-bold text-navy-950">Email sign-in</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sign in with your verified email address and password.
                </p>
                <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs font-semibold text-navy-900">
                      Email address
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@school.co.za"
                      className="border-navy-900/20 bg-white"
                      {...form.register("email")}
                    />
                    {form.formState.errors.email && (
                      <p className="text-xs text-red-700">{form.formState.errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password" className="text-xs font-semibold text-navy-900">
                        Password
                      </Label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(form.getValues("email") || "");
                          setAuthMode("reset");
                          setError(null);
                          setNotice(null);
                        }}
                        className="text-xs font-medium text-forest-700 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="border-navy-900/20 bg-white"
                      {...form.register("password")}
                    />
                    {form.formState.errors.password && (
                      <p className="text-xs text-red-700">{form.formState.errors.password.message}</p>
                    )}
                  </div>

                  {error && (
                    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-800">
                      {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={busy || !supabaseReady}
                    className="h-auto w-full bg-navy-900 py-2.5 font-semibold text-cream hover:bg-navy-800"
                  >
                    {busy ? "Signing in…" : "Sign In"}
                  </Button>
                </form>
              </>
            ) : authMode === "signup" ? (
              <>
                <h2 className="text-xl font-bold text-navy-950">Create member account</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Register to purchase match reports, tournament passes, or monthly all-access passes across your devices.
                </p>
                <form className="mt-6 space-y-4" onSubmit={handleSignUp} noValidate>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-name" className="text-xs font-semibold text-navy-900">
                      Full name
                    </Label>
                    <Input
                      id="signup-name"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. David Nkosi"
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      className="border-navy-900/20 bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-email" className="text-xs font-semibold text-navy-900">
                      Email address
                    </Label>
                    <Input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      placeholder="e.g. david@example.co.za"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      className="border-navy-900/20 bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-password" className="text-xs font-semibold text-navy-900">
                      Create password
                    </Label>
                    <Input
                      id="signup-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Minimum 8 characters"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      className="border-navy-900/20 bg-white"
                    />
                  </div>

                  {error && (
                    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-800">
                      {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={busy || !supabaseReady}
                    className="h-auto w-full bg-mint-400 py-2.5 font-bold text-navy-950 hover:bg-mint-300"
                  >
                    {busy ? "Creating account…" : "Create Member Account"}
                  </Button>
                </form>
              </>
            ) : (
              <>
                <h2 className="text-xl font-bold text-navy-950">Reset your password</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Enter the email address associated with your account and we will send a password reset link.
                </p>
                <form className="mt-6 space-y-4" onSubmit={handleReset} noValidate>
                  <div className="space-y-1.5">
                    <Label htmlFor="reset-email" className="text-xs font-semibold text-navy-900">
                      Email address
                    </Label>
                    <Input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@school.co.za"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className="border-navy-900/20 bg-white"
                    />
                  </div>

                  {error && (
                    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-800">
                      {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={busy || !supabaseReady}
                    className="h-auto w-full bg-navy-900 py-2.5 font-semibold text-cream hover:bg-navy-800"
                  >
                    {busy ? "Sending link…" : "Send Reset Link"}
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("signin");
                      setError(null);
                    }}
                    className="block w-full text-center text-xs font-medium text-forest-700 hover:underline"
                  >
                    ← Back to sign in
                  </button>
                </form>
              </>
            )}

            <div className="mt-6 space-y-2 border-t border-cream-deep pt-5 text-xs leading-relaxed text-muted-foreground">
              <p>
                By continuing, you agree to our{" "}
                <Link to="/terms" className="font-medium text-forest-700 underline hover:text-forest-900">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link to="/privacy" className="font-medium text-forest-700 underline hover:text-forest-900">
                  Privacy &amp; POPIA Policy
                </Link>
                .
              </p>
              <p>
                Looking for public scores?{" "}
                <Link to="/" className="font-semibold text-forest-700 underline hover:text-forest-900">
                  Browse from the homepage
                </Link>
                .
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
