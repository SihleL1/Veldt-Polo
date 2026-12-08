import type { ReactNode } from "react";
import { Database, Loader2 } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/data/supabase/client";

export function SectionHeader({
  title, action, sub, light,
}: { title: ReactNode; action?: ReactNode; sub?: string; light?: boolean }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className={`text-xl font-bold tracking-tight ${light ? "text-white" : "text-forest-950"}`}>{title}</h2>
        {sub && <p className={`mt-0.5 text-sm ${light ? "text-white/80" : "text-muted-foreground"}`}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title, hint, icon, dark,
}: { title: string; hint?: string; icon?: ReactNode; dark?: boolean }) {
  if (dark) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 bg-black/20 px-6 py-10 text-center">
        <div className="text-white/60">{icon ?? <Database className="h-6 w-6" />}</div>
        <p className="font-semibold text-white">{title}</p>
        {hint && <p className="max-w-sm text-sm text-white/80">{hint}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-forest-600/25 bg-white/60 px-6 py-10 text-center">
      <div className="text-forest-400">{icon ?? <Database className="h-6 w-6" />}</div>
      <p className="font-medium text-forest-950">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground" role="status" aria-live="polite">
      <Loader2 className="h-5 w-5 animate-spin" />
      <span className="text-sm">{label}…</span>
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {message}
    </div>
  );
}

/**
 * Honest-mode banner. When Supabase credentials are configured nothing shows;
 * otherwise every page carries a clear notice that data is demonstration data.
 */
export function ModeBanner() {
  if (isSupabaseConfigured()) return null;
  return (
    <div className="border-b border-navy-800 bg-navy-950 text-cream/85">
      <div className="mx-auto max-w-7xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:px-6">
        <div className="flex items-center gap-2">
          <Database className="h-3.5 w-3.5 text-mint-400 shrink-0" />
          <span>
            <strong className="text-white">Local preview mode</strong> — Connect your Supabase environment keys to enable live database records, member sign-in, and verified Paystack passes.
          </span>
        </div>
        <a
          href="/login"
          className="font-semibold text-mint-400 hover:text-mint-300 underline underline-offset-2"
        >
          Account &amp; Setup
        </a>
      </div>
    </div>
  );
}

export const DEMO_TAG = (
  <span className="rounded bg-navy-900 border border-mint-500/30 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-mint-300">
    demo data
  </span>
);
