import { useEffect, useLayoutEffect } from 'react';
import {
  createBrowserRouter, createRoutesFromElements, RouterProvider,
  Route, Navigate, Outlet, useLocation,
} from 'react-router-dom';
import useAuthStore from './store/authStore';
import useDirectoryStore from './pages/directory/store/directoryStore';
import useThemeStore from './store/themeStore';
import AuthLayout from './layouts/AuthLayout';
import AppShell from './layouts/AppShell';
import Login from './pages/auth/Login';
import Users from './pages/admin/Users';
import Settings from './pages/Settings';
import WebIndex from './pages/web/index';
import WebPages from './pages/web/Pages';
import WebStyles from './pages/web/Styles';
import WebAssets from './pages/web/Assets';
import WebTemplates from './pages/web/Templates';
import WebShell from './pages/web/WebShell';
import { HEADER_FOOTER_PATH } from './pages/web/editorRoute';
import FormsIndex from './pages/forms/index';
import FormsList from './pages/forms/FormsList';
import FormsBuilder from './pages/forms/FormsBuilder';
import Submissions from './pages/forms/Submissions';
import FormAnalytics from './pages/forms/FormAnalytics';
import FormTemplates from './pages/forms/FormTemplates';
import FormsShell from './pages/forms/FormsShell';
import EmailIndex from './pages/email/index';
import EmailShell from './pages/email/EmailShell';
import MailingLists from './pages/email/MailingLists';
import Directory from './pages/directory/index';
import DirectoryShell from './pages/directory/DirectoryShell';
import PortalShell from './pages/portal/PortalShell';
import PortalDashboard from './pages/portal/PortalDashboard';
import LoadingScreen from './components/LoadingScreen';
import Welcome from './pages/Welcome';
import SearchPage from './pages/Search';
import PublicHome from './pages/public/Home';
import FormView from './pages/public/FormView';
import WebDashboard from './pages/web/WebDashboard';
import EmailDashboard from './pages/email/EmailDashboard';
import TestEmail from './pages/email/TestEmail';
import EmailTemplates from './pages/email/EmailTemplates';
import EmailBuilder from './pages/email/builder/EmailBuilder';
import PaymentReconciliation from './pages/portal/PaymentReconciliation';
import DirectoryDashboard from './pages/directory/DirectoryDashboard';
import DirectoryLogin from './pages/directory/DirectoryLogin';
import DirectoryVerify from './pages/directory/DirectoryVerify';
import SaintLayout from './pages/directory/SaintLayout';
import DirectoryMyProfile from './pages/directory/MyProfile';


// Asks who is signed in to the Hub when one of its pages needs to know, as the
// sign-in page does, and only then: directory routes have their own session
// (SaintProtectedRoute). A saint has no Hub token, so checkAuth must not run there
// or it would clobber auth state with a spurious logout flag.
function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading, unreachable, checkAuth } = useAuthStore();
  useEffect(() => {
    if (isLoading) checkAuth();
  }, [isLoading, checkAuth]);
  if (isLoading) return <LoadingScreen unreachable={unreachable} onRetry={checkAuth} />;
  if (!isAuthenticated) return <Navigate to="/hub-admin" />;
  return children;
}

// Saint-facing guard — checks the directory session cookie (separate from
// Hub auth) and bounces to the directory login, not the admin login.
function SaintProtectedRoute({ children }) {
  const session = useDirectoryStore((s) => s.session);
  const unreachable = useDirectoryStore((s) => s.unreachable);
  const checkSession = useDirectoryStore((s) => s.checkSession);
  useEffect(() => {
    if (session === undefined) checkSession();
  }, [session, checkSession]);
  if (session === undefined) return <LoadingScreen unreachable={unreachable} onRetry={checkSession} />;
  if (!session) return <Navigate to="/directory/login" />;
  return children;
}

// Re-applies the theme on every route change: dark mode is an internal
// (admin) preference, so public routes are always forced light.
function ThemeRouteSync() {
  const location = useLocation();
  const syncThemeForPath = useThemeStore((s) => s.syncThemeForPath);
  useEffect(() => {
    syncThemeForPath(location.pathname);
  }, [location.pathname, syncThemeForPath]);
  return null;
}

// Pages for visitors and members keep their own text colours (.visitor-page in
// index.css). On <body>, so their pop-ups, which open outside the page, do too.
function VisitorPages() {
  useLayoutEffect(() => {
    document.body.classList.add('visitor-page');
    return () => document.body.classList.remove('visitor-page');
  }, []);
  return <Outlet />;
}

// Root layout: app-wide route effects, then the matched route.
function RootLayout() {
  return (
    <>
      <ThemeRouteSync />
      <Outlet />
    </>
  );
}

// A data router (rather than <BrowserRouter>) so screens can use
// useBlocker — e.g. the web editor finishes saving before you navigate away.
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<RootLayout />}>
      {/* ── Public site routes ── */}
      <Route element={<VisitorPages />}>
        <Route path="/" element={<PublicHome />} />
        <Route path="/form/:formSlug" element={<FormView />} />
        <Route path="/:slug" element={<PublicHome />} />
      </Route>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<Login />} />
      </Route>

      {/* ── Saint-facing directory (outside hub-admin) ── */}
      <Route element={<VisitorPages />}>
        <Route path="/directory/login" element={<DirectoryLogin />} />
        <Route path="/directory/verify" element={<DirectoryVerify />} />
        <Route element={<SaintProtectedRoute><SaintLayout /></SaintProtectedRoute>}>
          <Route path="/directory" element={<Directory />} />
          <Route path="/directory/me" element={<DirectoryMyProfile />} />
        </Route>
      </Route>

      {/* ── Admin backend (/hub-admin/*) ── */}
      <Route path="/hub-admin">
        {/* Login at /hub-admin */}
        <Route element={<AuthLayout />}>
          <Route index element={<Login />} />
        </Route>

        {/* Protected sub-apps */}
        <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
          {/* Welcome landing page (shown after login for multi-app users) */}
          <Route path="welcome" element={<Welcome />} />

          {/* Global search page */}
          <Route path="search" element={<SearchPage />} />

          {/* Web builder — nested under WebShell for tab nav */}
          <Route path="web" element={<WebShell />}>
            <Route index                  element={<Navigate to="/hub-admin/web/dashboard" replace />} />
            <Route path="dashboard"       element={<WebDashboard />} />
            <Route path="pages"           element={<WebPages />} />
            <Route path={HEADER_FOOTER_PATH} element={<WebIndex headerFooter />} />
            <Route path="header-footer"   element={<Navigate to={HEADER_FOOTER_PATH} replace />} />
            <Route path="styles"          element={<WebStyles />} />
            <Route path="assets"          element={<WebAssets />} />
            <Route path="templates"       element={<WebTemplates />} />
            <Route path="page-templates"  element={<Navigate to="/hub-admin/web/templates" replace />} />
            <Route path="editor"         element={<Navigate to="/hub-admin/web/pages" replace />} />
            <Route path="editor/:slug"    element={<WebIndex />} />
          </Route>

          {/* Forms — nested under FormsShell for tab nav */}
          <Route path="forms" element={<FormsShell />}>
            <Route index element={<Navigate to="/hub-admin/forms/dashboard" replace />} />
            <Route path="dashboard" element={<FormsIndex />} />
            <Route path="list" element={<FormsList />} />
            <Route path="builder/:formSlug?" element={<FormsBuilder />} />
            <Route path="submissions" element={<Submissions />} />
            <Route path="analytics/:formSlug?" element={<FormAnalytics />} />
            <Route path="templates" element={<FormTemplates />} />
          </Route>

          {/* Email — nested under EmailShell for tab nav */}
          <Route path="email" element={<EmailShell />}>
            <Route index element={<Navigate to="/hub-admin/email/dashboard" replace />} />
            <Route path="dashboard" element={<EmailDashboard />} />
            <Route path="campaigns/*" element={<EmailIndex />} />
            <Route path="builder" element={<EmailBuilder />} />
            <Route path="test" element={<TestEmail />} />
            <Route path="lists" element={<MailingLists />} />
            <Route path="templates" element={<EmailTemplates />} />
            <Route path="templates/new" element={<EmailBuilder />} />
            <Route path="templates/:id/edit" element={<EmailBuilder />} />
          </Route>

          {/* Directory — nested under DirectoryShell for tab nav */}
          <Route path="directory" element={<DirectoryShell />}>
            <Route index element={<Navigate to="/hub-admin/directory/dashboard" replace />} />
            <Route path="dashboard" element={<DirectoryDashboard />} />
            <Route path="browse" element={<Directory />} />
            <Route path="members" element={<Navigate to="/hub-admin/directory/browse?view=table" replace />} />
            <Route path="me" element={<DirectoryMyProfile />} />
          </Route>

          {/* Portal — nested under PortalShell for tab nav */}
          <Route path="portal" element={<PortalShell />}>
            <Route index element={<Navigate to="/hub-admin/portal/dashboard" replace />} />
            <Route path="dashboard" element={<PortalDashboard />} />
            <Route path="payment-reconciliation" element={<PaymentReconciliation />} />
          </Route>

          {/* Admin */}
          <Route path="admin/users" element={<Users />} />

          {/* Account settings (self-service, any authenticated user) */}
          <Route path="settings" element={<Settings />} />
        </Route>
      </Route>
    </Route>,
  ),
  { future: { v7_relativeSplatPath: true } },
);

export default function App() {
  return <RouterProvider router={router} future={{ v7_startTransition: true }} />;
}
