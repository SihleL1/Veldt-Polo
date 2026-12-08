import type { ReactNode } from "react";

/** Shared dark admin primitives so every admin page looks and behaves alike. */

export function AdminPage({ title, sub, action, children }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
          {sub && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/80">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="py-5 text-white">{children}</div>
    </div>
  );
}

export function DarkTable({ headers, children, caption }: { headers: string[]; children: ReactNode; caption?: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-white/15 bg-black/20">
      <table className="w-full text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-white/20 bg-black/40 text-left text-[11px] uppercase tracking-wider text-white/80 font-bold">
            {headers.map((h, i) => (
              <th key={h} scope="col" className={`px-3 py-2.5 font-bold ${i === headers.length - 1 ? "text-right" : ""}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 text-white">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className, mono }: { children?: ReactNode; className?: string; mono?: boolean }) {
  return <td className={`px-3 py-2 text-white/95 ${mono ? "font-data" : ""} ${className ?? ""}`}>{children}</td>;
}

export function DarkField({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1">
      <span className="text-xs font-semibold uppercase tracking-wider text-white/90">{label}</span>
      {children}
      {hint && <p className="text-[11px] text-white/70">{hint}</p>}
    </div>
  );
}

export const inputCls = "border-white/25 bg-black/40 text-white placeholder:text-white/40 focus-visible:ring-mint-400";
export const ghostBtnCls = "border border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white";
