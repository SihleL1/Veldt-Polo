import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Check, CreditCard, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  isPaystackConfigured,
  PRICING_PLANS,
  processPaystackCheckout,
  type VerifiedPurchase,
} from "@/lib/payments/paystack";
import type { PurchaseItemType } from "@/lib/domain/types";
import { useAuth } from "@/lib/auth";

interface PaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetId: string;
  targetName: string;
  defaultPlan?: PurchaseItemType;
  onSuccess: (purchase: VerifiedPurchase) => void;
}

export function PaymentModal({
  open,
  onOpenChange,
  targetId,
  targetName,
  defaultPlan = "match_report",
  onSuccess,
}: PaymentModalProps) {
  const { user } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<PurchaseItemType>(defaultPlan);
  const [email, setEmail] = useState(user?.email || "");
  const [stage, setStage] = useState<"idle" | "opening" | "verifying">("idle");
  const [error, setError] = useState<string | null>(null);

  const plan = PRICING_PLANS[selectedPlan];
  const paystackReady = isPaystackConfigured();
  const activeEmail = user?.email || email;
  const isBusy = stage !== "idle";

  const handleCheckout = async () => {
    if (!user) {
      setError("Please sign in to your account before purchasing so your pass stays unlocked across devices.");
      return;
    }
    if (!activeEmail || !activeEmail.includes("@")) {
      setError("Please provide a valid email address for purchase verification.");
      return;
    }
    setError(null);
    setStage("opening");

    try {
      await processPaystackCheckout({
        userEmail: activeEmail,
        userId: user.id,
        itemType: selectedPlan,
        targetId,
        targetName,
        onVerifying: () => {
          setStage("verifying");
        },
        onSuccess: (purchase) => {
          setStage("idle");
          onSuccess(purchase);
          onOpenChange(false);
        },
        onClose: () => {
          setStage((prev) => (prev === "verifying" ? "verifying" : "idle"));
        },
        onError: (err) => {
          setStage("idle");
          setError(err);
        },
      });
    } catch (err) {
      setStage("idle");
      setError(err instanceof Error ? err.message : "Payment processing error");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isBusy && onOpenChange(next)}>
      <DialogContent className="max-w-xl bg-white p-6 sm:p-8">
        <DialogHeader>
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-mint-600">
            <Lock className="h-3.5 w-3.5 text-mint-600" /> Paystack South Africa · ZAR Checkout
          </div>
          <DialogTitle className="mt-1 text-2xl font-extrabold text-navy-950">
            Unlock Match &amp; Tournament Reports
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            Access play-by-play statistics, shooting breakdowns, and match dossiers for <strong>{targetName}</strong>.
          </DialogDescription>
        </DialogHeader>

        {!paystackReady && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden />
            <span>
              Paystack checkout is awaiting live key configuration. No charges will be processed until{" "}
              <code className="font-mono">VITE_PAYSTACK_PUBLIC_KEY</code> and{" "}
              <code className="font-mono">PAYSTACK_SECRET_KEY</code> are configured.
            </span>
          </div>
        )}

        {/* Pricing Tiers */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {(["match_report", "tournament_pass", "monthly_pass", "season_pass"] as PurchaseItemType[]).map((key) => {
            const p = PRICING_PLANS[key];
            const isSelected = selectedPlan === key;
            return (
              <button
                type="button"
                key={key}
                disabled={isBusy}
                onClick={() => setSelectedPlan(key)}
                className={`relative cursor-pointer rounded-xl border p-3 text-left transition-all ${
                  isSelected
                    ? "border-navy-800 bg-navy-50/70 ring-2 ring-navy-800/20 shadow-sm"
                    : "border-navy-900/10 bg-white hover:border-navy-900/25"
                }`}
              >
                {p.popular && (
                  <span className="absolute -top-2 right-2 rounded bg-mint-400 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-navy-950">
                    Popular
                  </span>
                )}
                <div className="text-[11px] font-bold leading-tight text-navy-900">{p.title}</div>
                <div className="mt-1.5 flex items-baseline gap-1">
                  <span className="font-data text-xl font-black tabular-nums text-navy-950">R{p.priceZar}</span>
                  <span className="text-[9px] text-muted-foreground">{p.periodLabel}</span>
                </div>
                <div className="mt-1 line-clamp-2 text-[10px] leading-tight text-muted-foreground">
                  {p.description}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Plan Details */}
        <div className="mt-4 rounded-lg border border-navy-900/10 bg-cream/70 p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-navy-900">Included features</div>
          <ul className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-navy-900/80 sm:grid-cols-2">
            {plan.features.map((f) => (
              <li key={f} className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 shrink-0 text-forest-600" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Account verification & checkout action */}
        <div className="mt-4 space-y-3">
          {!user ? (
            <div className="flex flex-col gap-2 rounded-lg border border-navy-900/15 bg-navy-50/60 p-3.5 text-xs text-navy-900 sm:flex-row sm:items-center sm:justify-between">
              <span>Sign in or create a free member account to link your verified pass across devices.</span>
              <Link
                to="/login"
                onClick={() => onOpenChange(false)}
                className="inline-flex shrink-0 items-center justify-center rounded-md bg-navy-900 px-3.5 py-2 font-semibold text-cream hover:bg-navy-800"
              >
                Sign in →
              </Link>
            </div>
          ) : (
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-navy-900">Account email for receipt &amp; access</Label>
              <Input
                type="email"
                value={activeEmail}
                readOnly
                onChange={(e) => setEmail(e.target.value)}
                className="border-navy-900/20 bg-cream/40 text-sm text-navy-900"
              />
            </div>
          )}

          {stage === "verifying" && (
            <div className="flex items-center gap-2 rounded-md border border-mint-500/40 bg-mint-50 p-2.5 text-xs font-medium text-navy-900">
              <Loader2 className="h-4 w-4 animate-spin text-mint-700" />
              <span>Verifying your Paystack transaction on the server…</span>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
            <div className="space-y-1 text-center sm:text-left">
              <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground sm:justify-start">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Secured by Paystack SA · Server-verified</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Protected under our{" "}
                <Link to="/terms" onClick={() => onOpenChange(false)} className="underline hover:text-navy-900">
                  Terms
                </Link>{" "}
                &amp;{" "}
                <Link to="/refunds" onClick={() => onOpenChange(false)} className="underline hover:text-navy-900">
                  Refund Policy
                </Link>
                .
              </p>
            </div>
            <Button
              onClick={handleCheckout}
              disabled={isBusy || !user || !paystackReady}
              className="w-full bg-navy-800 px-6 font-bold text-cream shadow-sm hover:bg-navy-700 sm:w-auto"
            >
              {stage === "verifying" ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-mint-400" />
                  Verifying…
                </>
              ) : stage === "opening" ? (
                "Opening Paystack…"
              ) : (
                <>
                  <CreditCard className="mr-2 h-4 w-4 text-mint-400" />
                  Pay R{plan.priceZar} via Paystack
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
