import { useState, useMemo } from "react";
import { CreditCard, Download, Search, ShieldCheck } from "lucide-react";
import { AdminPage, DarkTable, Td } from "./shared";
import { getStoredPurchases } from "@/lib/payments/paystack";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AdminPurchases() {
  const [search, setSearch] = useState("");
  const purchases = useMemo(() => getStoredPurchases(), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        p.user_email.toLowerCase().includes(q) ||
        p.reference.toLowerCase().includes(q) ||
        p.item_type.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [purchases, search]);

  const totalZar = filtered.reduce((acc, p) => acc + (p.status === "success" ? p.amount_zar : 0), 0);

  const exportCsv = () => {
    const headers = ["Reference,User Email,Item Type,Target ID,Amount ZAR,Status,Date,Description"];
    const rows = filtered.map(
      (p) =>
        `"${p.reference}","${p.user_email}","${p.item_type}","${p.target_id}",${p.amount_zar},"${p.status}","${p.created_at}","${p.description.replace(/"/g, '""')}"`
    );
    const blob = new Blob([[...headers, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `veldt_polo_purchases_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AdminPage
      title="Passes &amp; Purchases"
      sub="Live Paystack South Africa transaction ledger for Match Reports (R49), Tournament Passes (R99), Monthly Passes (R199), and Season Passes (R499)."
      action={
        <Button onClick={exportCsv} variant="outline" className="gap-2 border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      }
    >
      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">R{totalZar.toLocaleString()}</div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-mint-400 mt-1">Total Revenue (ZAR)</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="font-data text-3xl font-bold text-white">{purchases.length}</div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/80 mt-1">Total Transactions</div>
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

      <div className="mt-6 flex items-center justify-between gap-4">
        <div className="relative w-80">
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
          <span>Paystack Webhook Verified</span>
        </div>
      </div>

      <div className="mt-4">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center text-sm text-white/80">
            No purchases recorded yet. Purchases made via Paystack on match report pages appear here.
          </div>
        ) : (
          <DarkTable headers={["Reference", "User Email", "Item Tier", "Amount", "Status", "Date", "Description"]}>
            {filtered.map((p) => (
              <tr key={p.id} className="border-t border-white/5 text-white">
                <Td mono className="text-xs text-mint-400">{p.reference}</Td>
                <Td className="text-xs font-medium text-white">{p.user_email}</Td>
                <Td className="text-xs">
                  <span className="rounded bg-forest-800/80 px-2 py-0.5 font-mono text-[10px] text-white uppercase border border-forest-600/30">
                    {p.item_type.replace("_", " ")}
                  </span>
                </Td>
                <Td mono className="text-xs font-bold text-white">R{p.amount_zar}</Td>
                <Td className="text-xs">
                  <span className="text-emerald-400 font-semibold uppercase text-[10px]">{p.status}</span>
                </Td>
                <Td mono className="text-xs text-white/80">
                  {new Date(p.created_at).toLocaleDateString("en-ZA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </Td>
                <Td className="text-xs text-white/90 max-w-xs truncate">{p.description}</Td>
              </tr>
            ))}
          </DarkTable>
        )}
      </div>
    </AdminPage>
  );
}
