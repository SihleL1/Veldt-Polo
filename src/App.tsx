import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth";
import { RequireAuth } from "@/components/layout/Guards";
import { AdminShell } from "@/components/layout/AdminShell";

// Public
import Home from "./pages/Home";
import Live from "./pages/Live";
import Fixtures from "./pages/Fixtures";
import Results from "./pages/Results";
import Rankings from "./pages/Rankings";
import Statistics from "./pages/Statistics";
import { Competitions } from "./pages/Competitions";
import CompetitionDetail from "./pages/CompetitionDetail";
import Schools from "./pages/Schools";
import SchoolProfile from "./pages/SchoolProfile";
import TeamProfile from "./pages/TeamProfile";
import MatchReport from "./pages/MatchReport";
import News from "./pages/News";
import { PrivacyPolicy, TermsOfService, RefundPolicy } from "./pages/Legal";

// Auth
import Login from "./pages/Login";

// Private dashboards
import DashboardOverview from "./pages/dashboard/Overview";
import DashboardTeam from "./pages/dashboard/MyTeam";
import DashboardAnalytics from "./pages/dashboard/Analytics";
import DashboardAICoach from "./pages/dashboard/AICoach";
import DashboardReports from "./pages/dashboard/Reports";

// Operations
import ScorekeeperList from "./pages/score/ScorekeeperList";
import ScoreConsole from "./pages/score/ScoreConsole";

// Admin
import AdminOverview from "./pages/admin/Overview";
import AdminSchools from "./pages/admin/Schools";
import AdminTeams from "./pages/admin/Teams";
import AdminSeasons from "./pages/admin/Seasons";
import AdminTournaments from "./pages/admin/Tournaments";
import AdminFixtures from "./pages/admin/Fixtures";
import AdminUsers from "./pages/admin/Users";
import RankingsAdmin from "./pages/admin/RankingsAdmin";
import AdminImports from "./pages/admin/Imports";
import AdminDataQuality from "./pages/admin/DataQuality";
import AdminAuditLogs from "./pages/admin/AuditLogs";
import AdminSettings from "./pages/admin/Settings";
import AdminPurchases from "./pages/admin/Purchases";
import ScorekeeperAssignments from "./pages/admin/ScorekeeperAssignments";
import AdminNews from "./pages/admin/NewsAdmin";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, refetchOnWindowFocus: true, retry: 1 },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <Routes>
            {/* 8 Primary Navigation Destinations & Public Views */}
            <Route path="/" element={<Home />} />
            <Route path="/live" element={<Live />} />
            <Route path="/standings" element={<Rankings />} />
            <Route path="/tournaments" element={<Competitions />} />
            <Route path="/tournaments/:slug" element={<CompetitionDetail />} />
            <Route path="/fixtures" element={<Fixtures />} />
            <Route path="/teams" element={<Schools />} />
            <Route path="/statistics" element={<Statistics />} />
            <Route path="/news" element={<News />} />

            {/* Backwards compatible aliases */}
            <Route path="/competitions" element={<Navigate to="/tournaments" replace />} />
            <Route path="/competitions/:slug" element={<CompetitionDetail />} />
            <Route path="/rankings" element={<Rankings />} />
            <Route path="/results" element={<Results />} />
            <Route path="/schools" element={<Schools />} />
            <Route path="/schools/:slug" element={<SchoolProfile />} />
            <Route path="/teams/:id" element={<TeamProfile />} />
            <Route path="/matches/:id" element={<MatchReport />} />

            {/* Legal */}
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/refunds" element={<RefundPolicy />} />

            {/* Auth */}
            <Route path="/login" element={<Login />} />

            {/* Private dashboards (Coach & Analyst) */}
            <Route path="/dashboard" element={<RequireAuth><DashboardOverview /></RequireAuth>} />
            <Route path="/dashboard/team" element={<RequireAuth><DashboardTeam /></RequireAuth>} />
            <Route path="/dashboard/analytics" element={<RequireAuth><DashboardAnalytics /></RequireAuth>} />
            <Route path="/dashboard/ai-coach" element={<RequireAuth><DashboardAICoach /></RequireAuth>} />
            <Route path="/dashboard/reports" element={<RequireAuth><DashboardReports /></RequireAuth>} />

            {/* Operations (Tournament Scorekeepers & Veldt Admin) */}
            <Route path="/score" element={<RequireAuth roles={["scorekeeper", "tournament_admin", "admin", "veldt_admin"]}><ScorekeeperList /></RequireAuth>} />
            <Route path="/score/:matchId" element={<RequireAuth roles={["scorekeeper", "tournament_admin", "admin", "veldt_admin"]}><ScoreConsole /></RequireAuth>} />
            <Route path="/scorekeeper" element={<Navigate to="/score" replace />} />

            {/* Veldt Admin Console (Restricted to Veldt Admin) */}
            <Route path="/admin" element={<RequireAuth roles={["admin", "veldt_admin", "tournament_admin"]}><AdminShell /></RequireAuth>}>
              <Route index element={<AdminOverview />} />
              <Route path="schools" element={<AdminSchools />} />
              <Route path="teams" element={<AdminTeams />} />
              <Route path="seasons" element={<AdminSeasons />} />
              <Route path="tournaments" element={<AdminTournaments />} />
              <Route path="fixtures" element={<AdminFixtures />} />
              <Route path="scorekeepers" element={<ScorekeeperAssignments />} />
              <Route path="purchases" element={<AdminPurchases />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="rankings" element={<RankingsAdmin />} />
              <Route path="news" element={<AdminNews />} />
              <Route path="imports" element={<AdminImports />} />
              <Route path="data-quality" element={<AdminDataQuality />} />
              <Route path="audit-logs" element={<AdminAuditLogs />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>

            <Route path="/home" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
