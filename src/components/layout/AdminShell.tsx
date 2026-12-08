import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Award, CalendarDays, ClipboardList, FileClock, Import, ListChecks,
  LayoutDashboard, Newspaper, School as SchoolIcon, Settings, ShieldCheck, Trophy, Users,
} from "lucide-react";
import { Wordmark } from "./SiteHeader";
import { ModeBanner } from "@/components/shared/States";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/schools", label: "Schools", icon: SchoolIcon },
  { to: "/admin/teams", label: "Teams", icon: Users },
  { to: "/admin/seasons", label: "Seasons", icon: CalendarDays },
  { to: "/admin/tournaments", label: "Tournaments", icon: Trophy },
  { to: "/admin/fixtures", label: "Fixtures & matches", icon: ClipboardList },
  { to: "/admin/news", label: "News & editorial", icon: Newspaper },
  { to: "/admin/scorekeepers", label: "Scorekeeper permissions", icon: ShieldCheck },
  { to: "/admin/purchases", label: "Purchases & passes", icon: Import },
  { to: "/admin/users", label: "Users & roles", icon: Users },
  { to: "/admin/rankings", label: "Rankings config", icon: Award },
  { to: "/admin/imports", label: "Imports", icon: Import },
  { to: "/admin/data-quality", label: "Data quality", icon: ListChecks },
  { to: "/admin/audit-logs", label: "Audit logs", icon: FileClock },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminShell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="console-dark min-h-screen bg-navy-950 text-white">
      <div className="border-b border-navy-800/80 bg-navy-900/70">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="[&_a]:!text-white">
            <Wordmark dark />
          </div>
          <button
            onClick={() => navigate("/")}
            className="rounded border border-navy-700 bg-navy-800/60 px-3 py-1.5 text-xs font-medium text-white/90 hover:bg-navy-800 hover:text-white"
          >
            ← Back to public site
          </button>
        </div>
      </div>
      <ModeBanner />
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 sm:px-6">
        <nav aria-label="Administration" className="hidden w-56 shrink-0 md:block">
          <ul className="sticky top-6 space-y-1">
            {LINKS.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.end}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2.5 rounded px-3 py-2 text-sm transition-colors",
                      isActive
                        ? "bg-navy-800 text-mint-400 font-semibold border-l-2 border-mint-400 shadow-sm"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )
                  }
                >
                  <l.icon className="h-4 w-4" />
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0 flex-1">
          <div className="mb-6 flex flex-wrap gap-2 md:hidden">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    "rounded-full border border-navy-700 px-3 py-1 text-xs",
                    isActive ? "bg-navy-800 font-semibold text-mint-400 border-mint-500/50" : "text-white/75 bg-navy-900/60",
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </div>
          <div className="rounded-xl border border-navy-800/80 bg-navy-900/40 p-6 text-white">
            <p className="sr-only">Signed in as {user?.name}</p>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
