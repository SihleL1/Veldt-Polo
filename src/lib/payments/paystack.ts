/**
 * Paystack South Africa payment integration for Veldt Polo.
 * Handles ZAR payments for Individual Match Reports (R49),
 * Tournament Passes (R99), Monthly All-Access Passes (R199),
 * Coach Tactical Passes (R249), and Full Season Passes (R499).
 *
 * Security model:
 * - Browser opens Paystack Inline using public key (VITE_PAYSTACK_PUBLIC_KEY).
 * - On completion, transaction reference is verified server-side at
 *   POST /api/payments/verify against Paystack's API (PAYSTACK_SECRET_KEY)
 *   and persisted in Supabase `purchases`.
 * - No client-side free fallback or localStorage entitlement writes.
 */

import { getSupabaseClient, isSupabaseConfigured } from "@/lib/data/supabase/client";
import type { Purchase, PurchaseItemType } from "@/lib/domain/types";

export interface VerifiedPurchase extends Purchase {
  expires_at?: string | null;
  verified_at?: string | null;
  currency?: string;
}

export interface PricingPlan {
  id: PurchaseItemType;
  title: string;
  priceZar: number;
  priceCents: number;
  periodLabel: string;
  description: string;
  features: string[];
  popular?: boolean;
}

export const PRICING_PLANS: Record<PurchaseItemType, PricingPlan> = {
  match_report: {
    id: "match_report",
    title: "Individual Match Report",
    priceZar: 49,
    priceCents: 4900,
    periodLabel: "Per match",
    description: "In-depth tactical report for this single completed fixture.",
    features: [
      "Complete play-by-play event timeline",
      "Shooting zone breakdown & conversion %",
      "Exclusion & man-up / man-down performance",
      "Player cap plus/minus ratings",
      "Goalkeeper save quadrant matrix",
      "Downloadable print & PDF summary",
    ],
  },
  monthly_pass: {
    id: "monthly_pass",
    title: "Monthly All-Access Pass",
    priceZar: 199,
    priceCents: 19900,
    periodLabel: "Per month",
    popular: true,
    description: "Unlimited monthly access to all school match reports nationwide.",
    features: [
      "Unlimited access to ALL match reports across SA",
      "Full event logs, video tags & timeline replays",
      "Complete tournament and festival match archives",
      "Player offensive and defensive efficiency cards",
      "Cancel or pause anytime with 1-click in profile",
    ],
  },
  tournament_pass: {
    id: "tournament_pass",
    title: "Tournament Pass",
    priceZar: 99,
    priceCents: 9900,
    periodLabel: "Per tournament",
    description: "All matches, team profiles, and playoff breakdowns for this tournament.",
    features: [
      "Access to ALL match reports in this competition",
      "Tournament pool standings & tie-break metrics",
      "Full knockout bracket breakdown",
      "Leading goal scorers and exclusion records",
      "Team head-to-head scouting compare",
      "Priority live scoring updates",
    ],
  },
  season_pass: {
    id: "season_pass",
    title: "National Season Pass",
    priceZar: 499,
    priceCents: 49900,
    periodLabel: "Full 2026 season",
    description: "Unrestricted institutional access across all SA schools and competitions.",
    features: [
      "Unrestricted access to every match report nationwide",
      "All tournaments & national festival passes included",
      "National rankings breakdown & historical archive",
      "Advanced school analytics & coach tactical dossiers",
      "Exclusive Veldt Analytics weekly national digest",
      "Unlimited PDF report exports",
    ],
  },
  coach_ai_pass: {
    id: "coach_ai_pass",
    title: "Coach Tactical Pass",
    priceZar: 249,
    priceCents: 24900,
    periodLabel: "Per month",
    description: "Full tactical scouting and match debrief suite for school coaches & analysts.",
    features: [
      "Pre-match opponent scouting dossiers",
      "Turnover, press & zone defensive vulnerability breakdown",
      "Post-match event log tactical debrief & turning points",
      "Lineup rotation, foul trouble & cap allocation guidance",
      "Interactive tactical desk grounded in match records",
    ],
  },
};

export function getPaystackPublicKey(): string | null {
  const raw = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY as string | undefined;
  if (!raw || !raw.trim() || raw.includes("placeholder") || raw === "pk_test_veldt_public_key") {
    return null;
  }
  return raw.trim();
}

export function isPaystackConfigured(): boolean {
  return Boolean(getPaystackPublicKey());
}

/**
 * Fetch verified purchases from the backend API (falling back to RLS-protected
 * Supabase SELECT when the browser has a valid Supabase session).
 */
export async function fetchVerifiedPurchases(scope: "self" | "all" = "self"): Promise<VerifiedPurchase[]> {
  if (!isSupabaseConfigured()) return [];
  const sb = getSupabaseClient();
  if (!sb) return [];

  const { data: sessionData } = await sb.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return [];

  try {
    const res = await fetch(`/api/payments/purchases?scope=${scope}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const payload = (await res.json()) as { purchases?: VerifiedPurchase[] };
      return payload.purchases ?? [];
    }
  } catch {
    // Fall through to direct RLS-protected Supabase query
  }

  try {
    const { data, error } = await sb
      .from("purchases")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (!error && data) {
      return data as VerifiedPurchase[];
    }
  } catch {
    // ignore
  }
  return [];
}

/**
 * Evaluate entitlement strictly against server-verified purchases.
 */
export function hasVerifiedAccess(
  purchases: VerifiedPurchase[],
  params: {
    userEmail?: string | null;
    matchId?: string;
    tournamentId?: string | null;
    seasonId?: string | null;
    requiresCoachAi?: boolean;
    userRoles?: string[];
  },
): boolean {
  if (!params.userEmail) return false;

  if (params.requiresCoachAi) {
    if (
      params.userRoles &&
      (params.userRoles.includes("admin") ||
        params.userRoles.includes("veldt_admin") ||
        params.userRoles.includes("tournament_admin") ||
        params.userRoles.includes("coach") ||
        params.userRoles.includes("analyst"))
    ) {
      return true;
    }
  }

  const nowIso = new Date().toISOString();
  const emailLower = params.userEmail.toLowerCase();

  return purchases.some((p) => {
    if (p.status !== "success") return false;
    if (p.user_email.toLowerCase() !== emailLower) return false;
    if (p.expires_at && p.expires_at <= nowIso) return false;

    if (params.requiresCoachAi) {
      return p.item_type === "coach_ai_pass" || p.item_type === "season_pass";
    }
    if (p.item_type === "season_pass" || p.item_type === "monthly_pass") return true;
    if (p.item_type === "tournament_pass" && params.tournamentId && p.target_id === params.tournamentId) return true;
    if (p.item_type === "match_report" && params.matchId && p.target_id === params.matchId) return true;
    return false;
  });
}

declare global {
  interface Window {
    PaystackPop?: {
      setup: (options: Record<string, unknown>) => {
        openIframe: () => void;
      };
    };
  }
}

function loadPaystackScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.PaystackPop) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://js.paystack.co/v1/inline.js"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.PaystackPop)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://js.paystack.co/v1/inline.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.PaystackPop));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface PaymentOptions {
  userEmail: string;
  userId?: string;
  itemType: PurchaseItemType;
  targetId: string;
  targetName: string;
  onVerifying?: () => void;
  onSuccess: (purchase: VerifiedPurchase) => void;
  onClose?: () => void;
  onError?: (err: string) => void;
}

export async function processPaystackCheckout(options: PaymentOptions): Promise<void> {
  const publicKey = getPaystackPublicKey();
  if (!publicKey) {
    options.onError?.("Online payments are not configured yet. Please try again later or contact support.");
    return;
  }

  const sb = getSupabaseClient();
  const { data: sessionData } = sb ? await sb.auth.getSession() : { data: { session: null } };
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    options.onError?.("Please sign in to your account before purchasing a pass so your access syncs across devices.");
    return;
  }

  const plan = PRICING_PLANS[options.itemType];
  const ref = `VP_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  const scriptLoaded = await loadPaystackScript();
  if (!scriptLoaded || !window.PaystackPop) {
    options.onError?.("Could not load Paystack checkout. Please check your internet connection and disable script blockers, then retry.");
    return;
  }

  try {
    const handler = window.PaystackPop.setup({
      key: publicKey,
      email: options.userEmail,
      amount: plan.priceCents,
      currency: "ZAR",
      ref,
      metadata: {
        user_id: options.userId || sessionData.session?.user.id,
        item_type: options.itemType,
        target_id: options.targetId,
        description: `${plan.title} · ${options.targetName}`,
        custom_fields: [
          { display_name: "Item", variable_name: "item_type", value: options.itemType },
          { display_name: "Target ID", variable_name: "target_id", value: options.targetId },
          { display_name: "Description", variable_name: "description", value: `${plan.title} - ${options.targetName}` },
        ],
      },
      callback: (response: { reference?: string }) => {
        const verifiedRef = response.reference || ref;
        options.onVerifying?.();

        fetch("/api/payments/verify", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            reference: verifiedRef,
            itemType: options.itemType,
            targetId: options.targetId,
            targetName: options.targetName,
          }),
        })
          .then(async (res) => {
            const payload = (await res.json().catch(() => ({}))) as {
              success?: boolean;
              purchase?: VerifiedPurchase;
              error?: string;
            };
            if (!res.ok || !payload.success || !payload.purchase) {
              options.onError?.(
                payload.error ||
                  `Payment verification failed for reference ${verifiedRef}. Please contact contact@veldtanalytics.com.`,
              );
              return;
            }
            options.onSuccess(payload.purchase);
          })
          .catch(() => {
            options.onError?.(
              `Network error while verifying payment ${verifiedRef}. Your receipt will sync shortly via webhook, or contact support.`,
            );
          });
      },
      onClose: () => {
        options.onClose?.();
      },
    });

    handler.openIframe();
  } catch (err) {
    options.onError?.(
      err instanceof Error ? err.message : "Could not open Paystack checkout window. Please try again.",
    );
  }
}
