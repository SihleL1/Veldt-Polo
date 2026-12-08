import { useState } from "react";
import { Link } from "react-router-dom";
import { CreditCard, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { LiveMatchCard } from "@/components/shared/MatchBits";
import { EmptyState, LoadingState, ModeBanner } from "@/components/shared/States";
import { useMatches } from "@/lib/hooks/useData";
import { PaymentModal } from "@/components/shared/PaymentModal";

export default function Live() {
  const { data: live, isLoading: l1 } = useMatches({ status: "live" });
  const { data: paused, isLoading: l2 } = useMatches({ status: "paused" });
  const [paymentOpen, setPaymentOpen] = useState(false);
  const all = [...(live ?? []), ...(paused ?? [])];
  const loading = l1 || l2;

  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-mint-600">
              Veldt Polo · Live Center
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-navy-950 mt-1">Live Matches</h1>
            <p className="mt-1 text-sm text-navy-900/70">
              Official scoreboards and shot-clock timing updated live by accredited tournament scorekeepers.
            </p>
          </div>
          <Button
            onClick={() => setPaymentOpen(true)}
            className="bg-navy-800 text-cream hover:bg-navy-700 font-bold gap-2 self-start sm:self-auto shadow-sm"
          >
            <Lock className="h-4 w-4 text-mint-400" /> Unlock Match &amp; Season Passes
          </Button>
        </div>

        <div>
          {loading ? (
            <LoadingState label="Checking for live matches" />
          ) : all.length === 0 ? (
            <div className="space-y-6">
              <EmptyState
                title="Nothing in the water right now"
                hint="When a scorekeeper opens a match, the live scoreboard appears here with running game clock, 30s shot clock, score and event feed."
              />
              <div className="text-center">
                <Link to="/fixtures" className="text-sm font-semibold text-navy-700 hover:underline">
                  View upcoming fixture kickoffs →
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {all.map((m) => (
                <LiveMatchCard key={m.id} match={m} />
              ))}
            </div>
          )}
        </div>

        {/* Paid Passes Card */}
        <section className="rounded-xl border border-navy-900/10 bg-white p-6 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1 max-w-xl">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-mint-600">
                <ShieldCheck className="h-3.5 w-3.5 text-mint-600" /> Veldt Analytics Match Passes
              </div>
              <h2 className="text-lg font-bold text-navy-950">
                Unlock Official Play-by-Play &amp; Tactical Dossiers
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Follow your school's 1st team with high-definition match reports, shooting zone heatmaps, man-up/man-down efficiency, and player cap ratings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-right hidden sm:block">
                <div className="text-xs text-muted-foreground">Starting from</div>
                <div className="text-xl font-extrabold text-navy-950">R49 ZAR</div>
              </div>
              <Button
                onClick={() => setPaymentOpen(true)}
                className="bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold shadow-sm"
              >
                <CreditCard className="mr-1.5 h-4 w-4" /> View Passes
              </Button>
            </div>
          </div>
        </section>

        <PaymentModal
          open={paymentOpen}
          onOpenChange={setPaymentOpen}
          targetId="live_center"
          targetName="Veldt Polo Passes &amp; Subscriptions"
          defaultPlan="monthly_pass"
          onSuccess={() => {}}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
