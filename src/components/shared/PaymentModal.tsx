import { useState } from "react";
import { Check, CreditCard, Lock, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PRICING_PLANS, processPaystackCheckout } from "@/lib/payments/paystack";
import type { Purchase, PurchaseItemType } from "@/lib/domain/types";
import { useAuth } from "@/lib/auth";

interface PaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetId: string;
  targetName: string;
  defaultPlan?: PurchaseItemType;
  onSuccess: (purchase: Purchase) => void;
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
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = PRICING_PLANS[selectedPlan];

  const handleCheckout = async () => {
    if (!email || !email.includes("@")) {
      setError("Please provide a valid email address for purchase verification.");
      return;
    }
    setError(null);
    setIsProcessing(true);

    try {
      await processPaystackCheckout({
        userEmail: email,
        userId: user?.id,
        itemType: selectedPlan,
        targetId,
        targetName,
        onSuccess: (purchase) => {
          setIsProcessing(false);
          onSuccess(purchase);
          onOpenChange(false);
        },
        onClose: () => {
          setIsProcessing(false);
        },
        onError: (err) => {
          setIsProcessing(false);
          setError(err);
        },
      });
    } catch (err) {
      setIsProcessing(false);
      setError(err instanceof Error ? err.message : "Payment processing error");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-white p-6 sm:p-8">
        <DialogHeader>
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-mint-600">
            <Lock className="h-3.5 w-3.5 text-mint-600" /> Paystack South Africa · ZAR Checkout
          </div>
          <DialogTitle className="text-2xl font-extrabold text-navy-950 mt-1">
            Unlock Match & Tournament Reports
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground mt-1">
            Access professional play-by-play statistics, shooting heatmaps, and tactical analysis for <strong>{targetName}</strong>.
          </DialogDescription>
        </DialogHeader>

        {/* Pricing Tiers */}
        <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-4 mt-4">
          {(["match_report", "monthly_pass", "tournament_pass", "season_pass"] as PurchaseItemType[]).map((key) => {
            const p = PRICING_PLANS[key];
            const isSelected = selectedPlan === key;
            return (
              <div
                key={key}
                onClick={() => setSelectedPlan(key)}
                className={`relative cursor-pointer rounded-xl border p-3 text-left transition-all ${
                  isSelected
                    ? "border-navy-800 bg-navy-50/70 ring-2 ring-navy-800/20 shadow-sm"
                    : "border-navy-900/10 bg-white hover:border-navy-900/25"
                }`}
              >
                {p.popular && (
                  <span className="absolute -top-2 right-2 rounded-full bg-mint-400 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-navy-950 shadow-xs">
                    Popular
                  </span>
                )}
                <div className="text-[11px] font-bold text-navy-900 leading-tight">{p.title}</div>
                <div className="mt-1.5 flex items-baseline gap-1">
                  <span className="text-xl font-black text-navy-950">R{p.priceZar}</span>
                  <span className="text-[9px] text-muted-foreground">{p.periodLabel}</span>
                </div>
                <div className="mt-1 text-[10px] text-muted-foreground line-clamp-2 leading-tight">
                  {p.description}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Plan Details */}
        <div className="mt-4 rounded-lg bg-cream/70 p-4 border border-navy-900/10">
          <div className="text-xs font-bold text-navy-900 uppercase tracking-wide">Included Features:</div>
          <ul className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-navy-900/80 sm:grid-cols-2">
            {plan.features.map((f) => (
              <li key={f} className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-forest-600 shrink-0" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Email verification & checkout action */}
        <div className="mt-4 space-y-3">
          <div className="space-y-1">
            <Label className="text-xs font-semibold text-navy-900">Email for Report Access & Receipt</Label>
            <Input
              type="email"
              placeholder="e.g. coach@school.co.za"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-white border-navy-900/20 text-sm"
            />
          </div>

          {error && (
            <div className="rounded-md bg-red-50 p-2 text-xs text-red-700 border border-red-200">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Secured by Paystack SA (Card · Instant EFT · SnapScan)</span>
            </div>
            <Button
              onClick={handleCheckout}
              disabled={isProcessing}
              className="w-full sm:w-auto bg-navy-800 text-cream hover:bg-navy-700 font-bold px-6 shadow-sm"
            >
              <CreditCard className="mr-2 h-4 w-4 text-mint-400" />
              {isProcessing ? "Processing..." : `Pay R${plan.priceZar} via Paystack`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
