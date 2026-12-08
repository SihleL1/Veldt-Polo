import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Home,
  LogOut,
  Menu,
  Newspaper,
  Radio,
  Shield,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetClose } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export function VeldtLogoIcon({
  className = "h-9 w-9",
  dark = false,
}: {
  className?: string;
  dark?: boolean;
}) {
  return (
    <img
      src={dark ? "/assets/aistudio/logo-icon-light.png" : "/assets/aistudio/logo-icon_a21e45cc.png"}
      alt="Veldt Analytics"
      className={cn("object-contain shrink-0", className)}
      loading="eager"
    />
  );
}

export function VeldtCrest({ className = "h-9 w-9", dark = false }: { className?: string; dark?: boolean }) {
  return <VeldtLogoIcon className={className} dark={dark} />;
}

export function Wordmark({ dark = false }: { dark?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 group shrink-0">
      <VeldtLogoIcon dark={dark} className="h-10 w-10 transition-transform group-hover:scale-105" />
      <span className="leading-tight">
        <span className={cn("block text-base font-extrabold tracking-tight uppercase", dark ? "text-cream" : "text-navy-900")}>
          Veldt Polo
        </span>
        <span className={cn("block text-[10px] font-bold tracking-[0.22em] uppercase", dark ? "text-mint-400" : "text-forest-600")}>
          Veldt Analytics
        </span>
      </span>
    </Link>
  );
}

// 8 Primary navigation destinations explicitly specified in requirements
const NAV = [
  { to: "/", label: "Home", end: true, icon: Home, description: "Overview & today's highlights" },
  { to: "/live", label: "Live", icon: Radio, badge: "LIVE", description: "Real-time match scoring & passes" },
  { to: "/standings", label: "Standings", icon: Trophy, description: "National pool tables & rankings" },
  { to: "/tournaments", label: "Tournaments", icon: CalendarDays, description: "SACS, Clifton, St Stithians & more" },
  { to: "/fixtures", label: "Fixtures", icon: Calendar, description: "Upcoming matches & calendar" },
  { to: "/teams", label: "Teams", icon: Users, description: "School squads, rosters & caps" },
  { to: "/statistics", label: "Advanced Statistics", shortLabel: "Statistics", icon: BarChart3, description: "Player ratings, goals & efficiency" },
  { to: "/news", label: "News", icon: Newspaper, description: "Editorial bulletins & tournament wraps" },
];

export function SiteHeader() {
  const { user, signOut, hasRole, isAdmin, isVeldtAdmin } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const link = (active: boolean) =>
    cn(
      "whitespace-nowrap px-1 py-1 text-sm font-medium transition-colors hover:text-navy-700",
      active ? "text-navy-950 font-semibold" : "text-navy-900/70",
      active && "relative after:absolute after:-bottom-1.5 after:left-0 after:h-0.5 after:w-full after:bg-mint-500",
    );

  const handleNavClick = (to: string) => {
    setDrawerOpen(false);
    navigate(to);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-cream-deep bg-cream/95 backdrop-blur supports-[backdrop-filter]:bg-cream/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Wordmark />

        {/* Desktop Navigation: 8 Required Links on wide screens */}
        <nav aria-label="Primary" className="hidden items-center gap-5 xl:flex">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => link(isActive)}>
              {n.label}
              {n.badge && (
                <span className="ml-1.5 inline-flex items-center rounded-full bg-red-600 px-1.5 py-0.2 text-[9px] font-bold text-white uppercase tracking-wider animate-pulse">
                  {n.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Tablet Compact Links (1024px - 1279px) */}
        <div className="hidden lg:flex xl:hidden items-center gap-4">
          {NAV.slice(0, 4).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => link(isActive)}>
              {n.shortLabel || n.label}
              {n.badge && (
                <span className="ml-1 inline-flex items-center rounded-full bg-red-600 px-1 py-0.1 text-[8px] font-bold text-white uppercase">
                  {n.badge}
                </span>
              )}
            </NavLink>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-1 text-sm font-medium text-navy-900/70 hover:text-navy-950">
              More <ChevronDown className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="bg-white">
              {NAV.slice(4).map((n) => (
                <DropdownMenuItem key={n.to} onClick={() => navigate(n.to)}>
                  <n.icon className="mr-2 h-4 w-4 text-mint-600" />
                  {n.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Right side: User Account & Mobile Drawer Menu Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="gap-2 border-navy-600/30 bg-white">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-800 font-mono text-[10px] font-bold text-cream">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline font-medium text-navy-950">{user.name}</span>
                  <ChevronDown className="h-4 w-4 text-navy-600" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 bg-white">
                <DropdownMenuLabel className="font-normal">
                  <span className="block text-sm font-bold text-navy-950">{user.name}</span>
                  <span className="block text-xs text-muted-foreground">{user.email}</span>
                  <span className="mt-1 inline-block rounded bg-navy-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-navy-700">
                    {isVeldtAdmin ? "Veldt Admin" : user.roles.join(" · ") || "Public Access"}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/dashboard")}>
                  Coach &amp; Analyst Dashboard
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/dashboard/ai-coach")}>
                  <Target className="mr-2 h-4 w-4 text-mint-500" /> Coach Tactical Suite
                </DropdownMenuItem>
                {isVeldtAdmin && (
                  <DropdownMenuItem onClick={() => navigate("/admin")}>
                    <Shield className="mr-2 h-4 w-4 text-forest-600" /> Veldt Admin Console
                  </DropdownMenuItem>
                )}
                {(hasRole("scorekeeper", "tournament_admin", "admin") || isVeldtAdmin) && (
                  <DropdownMenuItem onClick={() => navigate("/score")}>
                    <Trophy className="mr-2 h-4 w-4 text-forest-600" /> Match Scorekeeper Console
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/live")}>
                  <CreditCard className="mr-2 h-4 w-4 text-mint-600" /> Subscriptions &amp; Passes
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut()} className="text-red-700">
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button size="sm" className="hidden sm:inline-flex bg-navy-800 text-cream hover:bg-navy-700 shadow-sm font-medium" onClick={() => navigate("/login")}>
              Sign in / Register
            </Button>
          )}

          {/* Mobile & Tablet Slide-out Drawer Navigation Trigger (< xl) */}
          <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="xl:hidden border-navy-600/30 bg-white text-navy-900 hover:bg-navy-50"
                aria-label="Open Navigation Menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-[85vw] max-w-sm bg-navy-950 text-cream border-l border-navy-800 p-0 flex flex-col justify-between"
            >
              <div className="flex flex-col h-full overflow-y-auto">
                {/* Header */}
                <div className="p-5 border-b border-navy-800/80 bg-navy-900/70 flex items-center justify-between">
                  <Wordmark dark />
                  <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                </div>

                {/* Live Match Alert Strip */}
                <div className="px-5 py-2.5 bg-navy-900/90 border-b border-navy-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-mint-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-mint-500"></span>
                    </span>
                    <span className="text-xs font-semibold text-mint-300">Live Match Central</span>
                  </div>
                  <button
                    onClick={() => handleNavClick("/live")}
                    className="text-[11px] font-bold uppercase tracking-wider text-mint-400 hover:text-mint-300"
                  >
                    View Scores →
                  </button>
                </div>

                {/* Primary Nav Links */}
                <div className="p-4 space-y-1">
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-navy-400">
                    Public Navigation
                  </div>
                  {NAV.map((n) => {
                    const Icon = n.icon;
                    return (
                      <NavLink
                        key={n.to}
                        to={n.to}
                        end={n.end}
                        onClick={() => setDrawerOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                            isActive
                              ? "bg-navy-800 text-mint-400 font-semibold border-l-4 border-mint-400"
                              : "text-cream/90 hover:bg-navy-900 hover:text-white"
                          )
                        }
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="h-4 w-4 text-mint-400 shrink-0" />
                          <span>{n.label}</span>
                        </div>
                        {n.badge ? (
                          <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            {n.badge}
                          </span>
                        ) : (
                          <ChevronRight className="h-4 w-4 text-navy-600" />
                        )}
                      </NavLink>
                    );
                  })}
                </div>

                {/* Special Paid Suites & Consoles */}
                <div className="p-4 border-t border-navy-800/80 bg-navy-900/50 space-y-2">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-mint-400">
                    Coaching &amp; Match Passes
                  </div>
                  <button
                    onClick={() => handleNavClick("/dashboard/ai-coach")}
                    className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-left bg-navy-800/60 hover:bg-navy-800 text-cream transition-colors border border-mint-500/30"
                  >
                    <div className="flex items-center gap-2.5">
                      <Target className="h-4 w-4 text-mint-400" />
                      <div>
                        <div className="font-semibold text-xs text-white">Coach Tactical Suite</div>
                        <div className="text-[11px] text-cream/70">Scouting, debriefs &amp; lineups</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold uppercase rounded bg-mint-500/20 text-mint-300 px-1.5 py-0.5">
                      PRO
                    </span>
                  </button>

                  <button
                    onClick={() => handleNavClick("/live")}
                    className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-left bg-navy-800/60 hover:bg-navy-800 text-cream transition-colors border border-navy-700/60"
                  >
                    <div className="flex items-center gap-2.5">
                      <CreditCard className="h-4 w-4 text-mint-400" />
                      <div>
                        <div className="font-semibold text-xs text-white">Subscriptions &amp; Passes</div>
                        <div className="text-[11px] text-cream/70">Paystack monthly &amp; per-match passes</div>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-navy-500" />
                  </button>

                  {user && (
                    <button
                      onClick={() => handleNavClick("/dashboard")}
                      className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-left bg-navy-800/60 hover:bg-navy-800 text-cream transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <Users className="h-4 w-4 text-forest-400" />
                        <span className="text-xs font-semibold">Coach &amp; Analyst Dashboard</span>
                      </div>
                      <ChevronRight className="h-4 w-4 text-navy-500" />
                    </button>
                  )}

                  {isVeldtAdmin && (
                    <button
                      onClick={() => handleNavClick("/admin")}
                      className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-left bg-navy-900 hover:bg-navy-850 text-mint-200 transition-colors border border-mint-700/40"
                    >
                      <div className="flex items-center gap-2.5">
                        <Shield className="h-4 w-4 text-mint-400" />
                        <span className="text-xs font-bold">Admin Console &amp; CSV Fixture Import</span>
                      </div>
                      <ChevronRight className="h-4 w-4 text-mint-400" />
                    </button>
                  )}
                </div>

                {/* Footer User Profile or Login CTA */}
                <div className="p-4 mt-auto border-t border-navy-800 bg-navy-950">
                  {user ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-800 font-mono text-sm font-bold text-cream border border-navy-700">
                          {user.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-sm truncate text-white">{user.name}</div>
                          <div className="text-xs text-cream/60 truncate">{user.email}</div>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          signOut();
                          setDrawerOpen(false);
                        }}
                        className="w-full border-navy-700 bg-navy-900 text-cream hover:bg-red-950 hover:text-red-200"
                      >
                        <LogOut className="mr-2 h-4 w-4" /> Sign out
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Button
                        className="w-full bg-mint-400 text-navy-950 hover:bg-mint-300 font-bold"
                        onClick={() => handleNavClick("/login")}
                      >
                        Sign in / Register
                      </Button>
                      <p className="text-[11px] text-center text-cream/60">
                        Access live match passes, team rosters &amp; tactical debriefs
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-navy-800/40 bg-navy-950 text-white/80">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-md space-y-4">
          <div className="inline-block">
            <Wordmark dark />
          </div>
          <p className="text-sm leading-relaxed text-white/80">
            Official fixtures, live pool-deck scoring, and national standings across South African schools water polo.
            Published by <strong>Veldt Analytics</strong>.
          </p>
          <p className="text-xs text-white/60">
            Headquartered in Cape Town &amp; Johannesburg · contact@veldtanalytics.com
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2.5 text-sm">
          {NAV.map((l) => (
            <Link key={l.to} to={l.to} className="hover:text-mint-400 transition-colors">{l.label}</Link>
          ))}
          <Link to="/login" className="hover:text-mint-400 transition-colors">Sign in</Link>
        </nav>
      </div>
      <div className="border-t border-white/10 py-5">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-white/55 sm:px-6 md:flex-row">
          <p className="text-center md:text-left">
            © {new Date().getFullYear()} Veldt Analytics. All rights reserved. Data verified across participating South African schools and tournaments.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <Link to="/privacy" className="hover:text-mint-400 transition-colors">Privacy &amp; POPIA</Link>
            <Link to="/terms" className="hover:text-mint-400 transition-colors">Terms of Service</Link>
            <Link to="/refunds" className="hover:text-mint-400 transition-colors">Refund Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
