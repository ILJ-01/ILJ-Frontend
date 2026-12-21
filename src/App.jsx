import { Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import CookieConsent from "./components/CookieConsent";
import ScrollToTop from "./components/ScrollToTop";
import LoadingSpinner from "./components/LoadingSpinner";
import DashboardLayout from "./components/dashboard/DashboardLayout";
import { ProtectedRoute, AdminRoute, RoleRoute } from "./components/auth/RouteGuards";
import Home from "./pages/Home";

// Lazy-loaded Public Pages
const ArticlesPage = lazy(() => import("./pages/ArticlesPage"));
const ArticleDetailPage = lazy(() => import("./pages/ArticleDetailPage"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const Projects = lazy(() => import("./pages/Projects"));
const Profile = lazy(() => import("./pages/Profile"));
const Form = lazy(() => import("@/pages/Form"));
const VolunteerRegistration = lazy(() => import("./pages/VolunteerRegistration"));
const Project = lazy(() => import("@/pages/Project"));
const EventRegistrationPage = lazy(() => import("./pages/EventRegistrationPage.jsx"));
const InterestsPage = lazy(() => import("./pages/InterestsPage"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const LibraryPage = lazy(() => import("./pages/LibraryPage"));
const LibraryRegistrationPage = lazy(() => import("./pages/LibraryRegistrationPage"));
const ReconnectRegistrationPage = lazy(() => import("./pages/ReconnectRegistrationPage"));
const KusumitUpdhanPage = lazy(() => import("./pages/KusumitUpdhanPage"));
const AskQuestionPage = lazy(() => import("./pages/AskQuestionPage"));
const SamarpanamPage = lazy(() => import("./pages/SamarpanamPage"));
const SourceDetailPage = lazy(() => import("./pages/SourceDetailPage"));
const SourcesIndexPage = lazy(() => import("./pages/SourcesIndexPage"));
const BlogKnowledgePodPage = lazy(() => import("./pages/BlogKnowledgePodPage"));
const DigitalJinshasanPodPage = lazy(() => import("./pages/DigitalJinshasanPodPage"));

// Lazy-loaded Admin Pages
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminAddProject = lazy(() => import("./pages/AdminAddProject"));
const AdminEditProject = lazy(() => import("./pages/AdminEditProject"));
const AdminQuestions = lazy(() => import("./pages/admin/AdminQuestions"));

// Lazy-loaded Dashboard Pages
const MyTicketsPage = lazy(() => import("./pages/dashboard/MyTicketsPage"));
const TimesheetPage = lazy(() => import("./pages/dashboard/TimesheetPage"));
const ProfilePage = lazy(() => import("./pages/dashboard/ProfilePage"));
const VolunteerIdeas = lazy(() => import("./pages/dashboard/VolunteerIdeas"));
const ManagerHub = lazy(() => import("./pages/dashboard/ManagerHub"));
const PoliciesPage = lazy(() => import("./pages/dashboard/PoliciesPage"));
const TeamLeaderHub = lazy(() => import("./pages/dashboard/TeamLeaderHub"));
const KalyanMitraHub = lazy(() => import("./pages/dashboard/KalyanMitraHub"));
const IdeasHub = lazy(() => import("./pages/dashboard/IdeasHub"));
const VolunteerSTC = lazy(() => import("./pages/dashboard/VolunteerSTC"));
const AssignedProjectsPage = lazy(() => import("./pages/dashboard/AssignedProjectsPage"));
const ItAdminHub = lazy(() => import("./pages/dashboard/ItAdminHub"));
const OnboardingHub = lazy(() => import("./pages/dashboard/OnboardingHub"));
const MasterSheet = lazy(() => import("./pages/dashboard/MasterSheet"));
const PodManagementHub = lazy(() => import("./pages/dashboard/PodManagementHub"));

const PageSuspenseFallback = () => (
  <div className="relative min-h-[60vh] w-full flex items-center justify-center">
    <LoadingSpinner />
  </div>
);

const MainLayout = ({ children }) => (
  <>
    <Navbar />
    <main className="content">{children}</main>
    <Footer />
  </>
);

function App() {
  return (
    <AuthProvider>
      <Router>
        <ScrollToTop />
        <div className="app">
          <CookieConsent />
          <Suspense fallback={<PageSuspenseFallback />}>
            <Routes>
              {/* Main Public Site */}
              <Route path="/" element={<MainLayout><Home /></MainLayout>} />
              <Route path="/articles" element={<MainLayout><ArticlesPage /></MainLayout>} />
              <Route path="/articles/:slug" element={<MainLayout><ArticleDetailPage /></MainLayout>} />
              <Route path="/blogs" element={<Navigate to="/articles" replace />} />
              <Route path="/blog/*" element={<Navigate to="/articles" replace />} />
              <Route path="/aboutus" element={<MainLayout><AboutUs /></MainLayout>} />
              <Route path="/projects" element={<MainLayout><Projects /></MainLayout>} />
              <Route path="/project/:title" element={<MainLayout><Project /></MainLayout>} />
              <Route path="/projects/:id/event-registration" element={<MainLayout><EventRegistrationPage /></MainLayout>} />
              <Route path="/profile" element={<MainLayout><Profile /></MainLayout>} />
              <Route path="/form" element={<MainLayout><Form /></MainLayout>} />
              <Route path="/volunteer-registration" element={<MainLayout><VolunteerRegistration /></MainLayout>} />
              <Route path="/policies" element={<MainLayout><div className="bg-[#f8f9fa] pt-8 pb-16"><PoliciesPage /></div></MainLayout>} />
              <Route path="/interests" element={<MainLayout><InterestsPage /></MainLayout>} />
              <Route path="/privacy-policy" element={<MainLayout><PrivacyPolicy /></MainLayout>} />
              <Route path="/terms" element={<MainLayout><TermsOfService /></MainLayout>} />
              <Route path="/library" element={<MainLayout><LibraryPage /></MainLayout>} />
              <Route path="/library-registration" element={<MainLayout><LibraryRegistrationPage /></MainLayout>} />
              <Route path="/library-registartion" element={<Navigate to="/library-registration" replace />} />
              <Route path="/reflect-questions" element={<Navigate to="/ask-question?category=Reflect" replace />} />
              <Route path="/reflect/ask-question" element={<Navigate to="/ask-question?category=Reflect" replace />} />
              <Route path="/reconnect-registration" element={<ReconnectRegistrationPage />} />
              <Route path="/kusumit-updhan" element={<MainLayout><KusumitUpdhanPage /></MainLayout>} />
              <Route path="/kusumit-updhan-registration" element={<Navigate to="/kusumit-updhan" replace />} />
              <Route path="/ask-question" element={<MainLayout><AskQuestionPage /></MainLayout>} />
              <Route path="/ask-question/:token" element={<MainLayout><AskQuestionPage /></MainLayout>} />
              <Route path="/have-a-question" element={<Navigate to="/ask-question" replace />} />
              <Route path="/ask" element={<Navigate to="/ask-question" replace />} />
              <Route path="/samarpanam" element={<MainLayout><SamarpanamPage /></MainLayout>} />
              <Route path="/samarpanam-nomination" element={<Navigate to="/samarpanam" replace />} />
              <Route path="/jainific" element={<Navigate to="/project/134f3fc8-8546-4bb3-b39a-e671bfcb0808" replace />} />
              <Route path="/jainific-feedback" element={<Navigate to="/project/134f3fc8-8546-4bb3-b39a-e671bfcb0808?open=feedback" replace />} />
              <Route path="/jainific/feedback" element={<Navigate to="/project/134f3fc8-8546-4bb3-b39a-e671bfcb0808?open=feedback" replace />} />

              {/* Scriptural Source Pages (QR codes) */}
              <Route path="/sources" element={<MainLayout><SourcesIndexPage /></MainLayout>} />
              <Route path="/source" element={<Navigate to="/sources" replace />} />
              <Route path="/source/:slug" element={<MainLayout><SourceDetailPage /></MainLayout>} />
              <Route path="/sources/:slug" element={<MainLayout><SourceDetailPage /></MainLayout>} />
              <Route path="/5qr/:slug" element={<MainLayout><SourceDetailPage /></MainLayout>} />
              <Route path="/rebirth" element={<MainLayout><SourceDetailPage forcedSlug="rebirth" /></MainLayout>} />
              <Route path="/tripadi" element={<MainLayout><SourceDetailPage forcedSlug="tripadi" /></MainLayout>} />
              <Route path="/aura" element={<MainLayout><SourceDetailPage forcedSlug="aura-and-leshya" /></MainLayout>} />
              <Route path="/leshya" element={<MainLayout><SourceDetailPage forcedSlug="aura-and-leshya" /></MainLayout>} />
              <Route path="/aura-and-leshya" element={<MainLayout><SourceDetailPage forcedSlug="aura-and-leshya" /></MainLayout>} />
              <Route path="/psychology" element={<MainLayout><SourceDetailPage forcedSlug="psychology-of-emotions" /></MainLayout>} />
              <Route path="/psychology-of-emotions" element={<MainLayout><SourceDetailPage forcedSlug="psychology-of-emotions" /></MainLayout>} />
              <Route path="/evolution" element={<MainLayout><SourceDetailPage forcedSlug="theory-of-evolution" /></MainLayout>} />
              <Route path="/theory-of-evolution" element={<MainLayout><SourceDetailPage forcedSlug="theory-of-evolution" /></MainLayout>} />
              <Route path="/karma" element={<MainLayout><SourceDetailPage forcedSlug="theory-of-karma" /></MainLayout>} />
              <Route path="/theory-of-karma" element={<MainLayout><SourceDetailPage forcedSlug="theory-of-karma" /></MainLayout>} />
              <Route path="/aparigraha" element={<MainLayout><SourceDetailPage forcedSlug="aparigraha" /></MainLayout>} />
              <Route path="/anekantvad" element={<MainLayout><SourceDetailPage forcedSlug="anekantvad" /></MainLayout>} />
              <Route path="/sustainability" element={<MainLayout><SourceDetailPage forcedSlug="sustainability" /></MainLayout>} />
              <Route path="/food-science" element={<MainLayout><SourceDetailPage forcedSlug="food-science" /></MainLayout>} />

              {/* Admin Routes */}
              <Route path="/admin" element={<AdminLogin />} />
              <Route path="/admin/dashboard" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
              <Route path="/admin/add-project" element={<AdminRoute><AdminAddProject /></AdminRoute>} />
              <Route path="/admin/edit-project/:id" element={<AdminRoute allowProjectManager><AdminEditProject /></AdminRoute>} />
              <Route path="/admin/inquiries" element={<AdminRoute><div className="p-6 md:p-8 bg-gray-50 min-h-screen"><AdminQuestions /></div></AdminRoute>} />
              <Route path="/blog-knowledge" element={<BlogKnowledgePodPage />} />
              <Route path="/digital-jinshasan" element={<DigitalJinshasanPodPage />} />

              {/* Volunteer Dashboard Routes */}
              <Route path="/dashboard" element={<Navigate to="/dashboard/assigned-projects" replace />} />
              <Route path="/dashboard/share-idea" element={<ProtectedRoute><DashboardLayout><VolunteerIdeas /></DashboardLayout></ProtectedRoute>} />
              <Route path="/dashboard/my-tickets" element={<ProtectedRoute><DashboardLayout><MyTicketsPage /></DashboardLayout></ProtectedRoute>} />
              <Route path="/dashboard/jainific-tickets" element={<Navigate to="/dashboard/my-tickets" replace />} />
              <Route path="/dashboard/tasks" element={<Navigate to="/dashboard/my-tickets" replace />} />
              <Route path="/dashboard/policies" element={<ProtectedRoute><DashboardLayout><PoliciesPage /></DashboardLayout></ProtectedRoute>} />
              <Route path="/dashboard/timesheet" element={<ProtectedRoute><DashboardLayout><TimesheetPage /></DashboardLayout></ProtectedRoute>} />
              <Route path="/dashboard/profile" element={<ProtectedRoute><DashboardLayout><ProfilePage /></DashboardLayout></ProtectedRoute>} />
              <Route path="/dashboard/stc" element={<ProtectedRoute><DashboardLayout><VolunteerSTC /></DashboardLayout></ProtectedRoute>} />
              <Route path="/dashboard/assigned-projects" element={<ProtectedRoute><DashboardLayout><AssignedProjectsPage /></DashboardLayout></ProtectedRoute>} />

              {/* Role-gated Dashboard Hubs */}
              <Route path="/dashboard/manager" element={<RoleRoute allow={(u) => Boolean(u?.isManager)}><DashboardLayout><ManagerHub /></DashboardLayout></RoleRoute>} />
              <Route path="/dashboard/team-leader" element={<RoleRoute allow={(u) => Boolean(u?.isTeamLeader || (u?.team_leader_for && u.team_leader_for.trim() !== ""))}><DashboardLayout><TeamLeaderHub /></DashboardLayout></RoleRoute>} />
              <Route path="/dashboard/kalyan-mitra" element={<RoleRoute allow={(u) => Boolean(u?.isKalyanMitra)}><DashboardLayout><KalyanMitraHub /></DashboardLayout></RoleRoute>} />
              <Route path="/dashboard/ideas" element={<RoleRoute allow={(u) => Boolean(u?.secondary_designation === "Chair Person" || u?.secondary_designation === "Vice Chair Person" || u?.isCPOrVCP)}><DashboardLayout><IdeasHub /></DashboardLayout></RoleRoute>} />
              <Route path="/dashboard/it-admin" element={<RoleRoute allow={(u) => Boolean(u?.isITAdmin)}><DashboardLayout><ItAdminHub /></DashboardLayout></RoleRoute>} />
              <Route path="/dashboard/onboarding" element={<RoleRoute allow={(u) => Boolean(u?.isOnboardingTeam)}><DashboardLayout><OnboardingHub /></DashboardLayout></RoleRoute>} />
              <Route path="/dashboard/master-sheet" element={<RoleRoute allow={(u) => Boolean(u?.isITAdmin || u?.isOnboardingTeam)}><DashboardLayout><MasterSheet /></DashboardLayout></RoleRoute>} />
              <Route path="/dashboard/pod-management" element={<RoleRoute allow={(u) => Boolean((u?.managed_projects && u.managed_projects.length > 0) || u?.isCPOrVCP)}><DashboardLayout><PodManagementHub /></DashboardLayout></RoleRoute>} />
              <Route path="/dashboard/blog-knowledge" element={<Navigate to="/blog-knowledge" replace />} />
              <Route path="/dashboard/digital-jinshasan" element={<Navigate to="/digital-jinshasan" replace />} />
            </Routes>
          </Suspense>
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
