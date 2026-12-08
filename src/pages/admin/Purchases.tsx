import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { AdminPage, DarkTable, Td } from "./shared";
import { fetchVerifiedPurchases, type VerifiedPurchase } from "@/lib/payments/paystack";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/shared/States";

function formatPurchaseDate(raw?: string | null): string {
  if (!raw) return "—";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-ZA", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminPurchases() {
  const [search, setSearch] = useState("");
  const [purchases, setPurchases] = useState<VerifiedPurchase[]>([]);
  const [loading, setLoading] = useState(true);

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchVerifiedPurchases("all");
      setPurchases(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPurchases();
  }, [loadPurchases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        p.user_email.toLowerCase().includes(q) ||
        p.reference.toLowerCase().includes(q) ||
        p.item_type.toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q)
    );
  }, [purchases, search]);

  const totalZar = filtered.reduce((acc, p) => acc + (p.status === "success" ? p.amount_zar : 0), 0);

  const exportCsv = () => {
    const headers = ["Reference,User Email,Item Type,Target ID,Amount ZAR,Status,Date,Description"];
    const rows = filtered.map(
      (p) =>
        `"${p.reference}","${p.user_email}","${p.item_type}","${p.target_id}",${p.amount_zar},"${p.status}","${p.created_at ?? ""}","${(p.description ?? "").replace(/"/g, '""')}"`
    );
    const blob = new Blob([[...headers, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `veldt_polo_purchases_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <AdminPage
      title="Passes & Purchases"
      sub="Server-verified Paystack South Africa transaction ledger for Match Reports (R49), Tournament Passes (R99), Monthly Passes (R199), Coach Tactical Passes (R249), and Season Passes (R499)."
      action={
        <div className="flex items-center gap-2">
          <Button
            onClick={() => void loadPurchases()}
            disabled={loading}
            variant="outline"
            className="gap-2 border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button
            onClick={exportCsv}
            disabled={filtered.length === 0}
            variant="outline"
            className="gap-2 border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        </div>
      }
    >
      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">R{totalZar.toLocaleString()}</div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-mint-400 mt-1">Verified Revenue (ZAR)</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">{purchases.length}</div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/80 mt-1">Verified Transactions</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">
            {purchases.filter((p) => p.item_type === "season_pass").length}
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/80 mt-1">Season Passes (R499)</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">
            {purchases.filter((p) => p.item_type === "match_report").length}
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/80 mt-1">Match Reports (R49)</div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50" />
          <Input
            placeholder="Search email, reference, item..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-black/40 border-white/25 text-white placeholder:text-white/40 text-xs"
          />
        </div>
        <div className="flex items-center gap-2 text-xs text-white/80">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Server &amp; Webhook Verified</span>
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-6">
            <LoadingState label="Loading verified transactions" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center text-sm text-white/80">
            No verified purchases recorded yet. Completed Paystack transactions will appear here automatically.
          </div>
        ) : (
          <DarkTable headers={["Reference", "User Email", "Item Tier", "Amount", "Status", "Date", "Description"]}>
            {filtered.map((p) => (
              <tr key={p.id} className="border-t border-white/5 text-white">
                <Td mono className="text-xs text-mint-400">{p.reference}</Td>
                <Td className="text-xs font-medium text-white">{p.user_email}</Td>
                <Td className="text-xs">
                  <span className="rounded bg-forest-800/80 px-2 py-0.5 font-mono text-[10px] text-white uppercase border border-forest-600/30">
                    {p.item_type.replace(/_/g, " ")}
                  </span>
                </Td>
                <Td mono className="text-xs font-bold text-white">R{p.amount_zar}</Td>
                <Td className="text-xs">
                  <span className="text-emerald-400 font-semibold uppercase text-[10px]">{p.status}</span>
                </Td>
                <Td mono className="text-xs text-white/80">
                  {formatPurchaseDate(p.created_at)}
                </Td>
                <Td className="text-xs text-white/90 max-w-xs truncate">{p.description || "—"}</Td>
              </tr>
            ))}
          </DarkTable>
        )}
      </div>
    </AdminPage>
  );
}
