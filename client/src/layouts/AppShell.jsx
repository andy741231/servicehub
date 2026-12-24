import { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Outlet, Link, NavLink, useLocation } from 'react-router-dom';
import {
  Globe, ClipboardList, Mail, Users, BookOpen, LayoutDashboard, X,
  ChevronRight, ChevronLeft, Files, Palette, Images, LayoutTemplate,
  Wrench, Inbox, BarChart3, Copy, UserPlus, FileText, Send, IdCard,
} from 'lucide-react';
import { APP_IDS } from 'shared';
import { isEditorPath } from '../pages/web/editorRoute';
import useAuthStore from '../store/authStore';
import LoggedOutBanner from '../components/LoggedOutBanner';
import TopBar, { TopBarProvider } from '../components/TopBar';

// `path`: the app's first page, which its name in the menu leads to. `children`: its other sections.
export const APPS = [
  {
    id: APP_IDS.WEB, label: 'Website', path: '/hub-admin/web/dashboard', Icon: Globe,
    children: [
      { label: 'Pages',           path: '/hub-admin/web/pages',         Icon: Files },
      { label: 'Styles',          path: '/hub-admin/web/styles',        Icon: Palette },
      { label: 'Assets',          path: '/hub-admin/web/assets',        Icon: Images },
      { label: 'Templates',       path: '/hub-admin/web/templates',     Icon: LayoutTemplate },
    ],
  },
  {
    id: APP_IDS.FORMS, label: 'Form Builder', path: '/hub-admin/forms/dashboard', Icon: ClipboardList,
    children: [
      { label: 'Forms',       path: '/hub-admin/forms/list',       Icon: ClipboardList },
      { label: 'Builder',     path: '/hub-admin/forms/builder',    Icon: Wrench },
      { label: 'Submissions', path: '/hub-admin/forms/submissions', Icon: Inbox },
      { label: 'Analytics',   path: '/hub-admin/forms/analytics',  Icon: BarChart3 },
      { label: 'Templates',   path: '/hub-admin/forms/templates',  Icon: Copy },
    ],
  },
  {
    id: APP_IDS.EMAIL, label: 'Email Sender', path: '/hub-admin/email/dashboard', Icon: Mail,
    children: [
      { label: 'Campaigns',     path: '/hub-admin/email/campaigns', Icon: Mail },
      { label: 'Builder',       path: '/hub-admin/email/builder',   Icon: Wrench },
      { label: 'Mailing Lists', path: '/hub-admin/email/lists',     Icon: UserPlus },
      { label: 'Test Email',    path: '/hub-admin/email/test',      Icon: Send },
      { label: 'Templates',     path: '/hub-admin/email/templates', Icon: FileText },
    ],
  },
  {
    id: APP_IDS.DIRECTORY, label: 'Directory', path: '/hub-admin/directory/dashboard', Icon: BookOpen,
    children: [
      { label: 'Browse',     path: '/hub-admin/directory/browse',    Icon: BookOpen },
      { label: 'My Profile', path: '/hub-admin/directory/me',        Icon: IdCard },
    ],
  },
  {
    id: APP_IDS.PORTAL, label: 'Portal', path: '/hub-admin/portal/dashboard', Icon: LayoutDashboard,
    children: [
      { label: 'Payment Reconciliation', path: '/hub-admin/portal/payment-reconciliation', Icon: Inbox },
    ],
  },
];

// ── Menu ─────────────────────────────────────────────────────────────────
const inApp = (app, pathname) => `${pathname}/`.startsWith(`/hub-admin/${app.id}/`);

const ROW = 'flex w-full min-h-[44px] items-center gap-3 rounded-base px-3 text-left text-body transition-colors duration-150 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const rowLook = (on, name) => (on
  ? 'bg-primary-light font-semibold text-primary'
  : `hover:bg-surface-raised hover:text-text-base ${name ? 'font-semibold text-text-base' : 'font-medium text-muted'}`);

/** One row: a link that is marked while you are on its page, or on one below it (`exact`: only its own). */
function Row({ to, exact, name, Icon, onClick, children }) {
  return (
    <li>
      <NavLink to={to} end={exact} onClick={onClick} data-focus-first={name ? '' : undefined} className={({ isActive }) => `${ROW} ${rowLook(isActive, name)}`}>
        {({ isActive }) => (
          <>
            <Icon className={`h-5 w-5 shrink-0 ${isActive || name ? 'text-primary' : 'text-subtle'}`} aria-hidden="true" />
            <span className="truncate">{children}</span>
          </>
        )}
      </NavLink>
    </li>
  );
}

/** Group label in the list of apps ("Apps", "Admin"). */
function SectionLabel({ children }) {
  return <h2 className="select-none px-3 pb-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-subtle">{children}</h2>;
}

/**
 * The menu goes with the page: in an app it has the app's name, which leads to
 * its first page, and its sections; anywhere else it lists the apps. "All apps"
 * looks at that list without leaving the page. (With one app there is no list.)
 * onPicked: a page was picked, not only an app.
 */
function SideMenu({ apps, admin, onPicked }) {
  const { pathname } = useLocation();
  const [listedOn, setListedOn] = useState(null); // the page "All apps" was pressed on
  if (listedOn && listedOn !== pathname) setListedOn(null);
  const here = apps.find((app) => inApp(app, pathname)) || (apps.length === 1 ? apps[0] : null);
  const app = listedOn === pathname ? null : here;

  // What comes in slides in from its side. Not on the first look.
  const level = app?.id || 'apps';
  const [shown, setShown] = useState({ level, slide: '' });
  if (shown.level !== level) setShown({ level, slide: app ? 'drill-enter-forward' : 'drill-enter-back' });

  // The row that was pressed is gone with its list: focus goes on to the app's name there.
  const menuRef = useRef(null);
  const pressed = useRef(false);
  useLayoutEffect(() => {
    if (pressed.current) menuRef.current.querySelector('[data-focus-first]')?.focus();
    pressed.current = false;
  }, [level]);

  return (
    <div ref={menuRef} key={level} className={`flex-1 overflow-y-auto overflow-x-hidden px-2 py-2 ${shown.slide}`}>
      {app ? (
        <>
          {apps.length > 1 && (
            <div className="mb-2 border-b border-border-soft pb-2">
              <button type="button" onClick={() => { pressed.current = true; setListedOn(pathname); }} className={`${ROW} ${rowLook(false)}`}>
                <span className="flex w-5 shrink-0 justify-center"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></span>
                All apps
              </button>
            </div>
          )}
          <ul aria-label={app.label} className="space-y-0.5">
            <Row to={app.path} exact name Icon={app.Icon} onClick={onPicked}>{app.label}</Row>
            {app.children.map((child) => <Row key={child.path} to={child.path} Icon={child.Icon} onClick={onPicked}>{child.label}</Row>)}
          </ul>
        </>
      ) : (
        <>
          {apps.length > 0 && <SectionLabel>Apps</SectionLabel>}
          <ul className="space-y-0.5">
            {apps.map((one) => {
              const inside = one === here;
              return (
                <li key={one.id}>
                  <Link
                    to={one.path}
                    aria-current={inside ? 'true' : undefined}
                    data-focus-first={inside ? '' : undefined}
                    onClick={(e) => {
                      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // in a new tab
                      pressed.current = true;
                      if (!inside) return;
                      e.preventDefault(); // you are in it: back to its sections, on the same page
                      setListedOn(null);
                    }}
                    className={`group ${ROW} ${rowLook(inside)}`}
                  >
                    <one.Icon className={`h-5 w-5 shrink-0 ${inside ? 'text-primary' : 'text-subtle'}`} aria-hidden="true" />
                    <span className="flex-1 truncate">{one.label}</span>
                    <ChevronRight className={`h-4 w-4 shrink-0 transition-transform duration-150 ease-out group-hover:translate-x-0.5 ${inside ? 'text-primary' : 'text-subtle'}`} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
          {admin && (
            <div className="pt-3">
              <SectionLabel>Admin</SectionLabel>
              <ul><Row to="/hub-admin/admin/users" Icon={Users} onClick={onPicked}>Users &amp; Roles</Row></ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AppShell() {
  const { user } = useAuthStore();
  const location = useLocation();
  const editorRoute = isEditorPath(location.pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  // In a small window the menu opens over the page: focus goes into it, and back
  // to the button when it shuts. Escape shuts it, and so does going on with Tab.
  const sidebarRef = useRef(null);
  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const sidebar = sidebarRef.current;
    const button = document.activeElement;
    (sidebar.querySelector('[aria-current]') || sidebar.querySelector('li a') || sidebar.querySelector('button')).focus();
    const onKey = (e) => { if (e.key === 'Escape') closeSidebar(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (sidebar.contains(document.activeElement)) button?.focus();
    };
  }, [sidebarOpen, closeSidebar]);

  const hasSuperAdminRole = user?.roles?.includes('super_admin');
  const hasAdminRole = user?.roles?.includes('admin');

  const accessibleApps = useMemo(
    () => APPS.filter((app) => user?.permissions?.includes(app.id) || hasAdminRole || hasSuperAdminRole),
    [user, hasAdminRole, hasSuperAdminRole],
  );

  return (
    <div className="min-h-screen bg-background flex">

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-[55] lg:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      {/* Sidebar. In a small window, shut, it is not only out of sight: nothing in it can be reached. */}
      <aside
        ref={sidebarRef}
        role="navigation"
        aria-label="Main navigation"
        onBlur={(e) => { if (sidebarOpen && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) closeSidebar(); }}
        aria-hidden={editorRoute ? 'true' : undefined}
        inert={editorRoute ? '' : undefined}
        className={`fixed lg:sticky top-0 left-0 h-screen w-[280px] bg-surface border-r border-border flex flex-col z-[60] duration-200 ease-out lg:visible lg:translate-x-0 lg:z-auto ${
          sidebarOpen ? 'translate-x-0 transition-[translate]' : '-translate-x-full invisible transition-[translate,visibility]'
        }`}
      >
        {/* Brand row — fixed h-14 so it lines up with the TopBar border. */}
        <div className="px-6 border-b border-border shrink-0 h-14 flex items-center">
          <div className="flex items-center w-full">
            <Link
              to="/hub-admin/"
              onClick={closeSidebar}
              className="text-lg font-bold text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 rounded-base transition-colors duration-150 shrink-0"
            >
              Service Hub
            </Link>
            <button
              onClick={closeSidebar}
              className="ml-auto lg:hidden p-2 rounded-base text-muted hover:bg-surface-raised hover:text-text-base transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <SideMenu apps={accessibleApps} admin={hasSuperAdminRole} onPicked={closeSidebar} />
      </aside>

      {/* Main content — global TopBar + sub-app outlet */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <TopBarProvider>
          <div inert={editorRoute ? '' : undefined}>
            <LoggedOutBanner />
            <TopBar onMenuClick={() => setSidebarOpen(true)} menuOpen={sidebarOpen} />
          </div>
          <main id="main-content" role="main" className="flex-1 overflow-y-auto bg-background animate-page-in">
            <Outlet />
          </main>
        </TopBarProvider>
      </div>
    </div>
  );
}

export default AppShell;
