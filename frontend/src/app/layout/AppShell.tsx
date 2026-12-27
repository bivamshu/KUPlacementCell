import { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Bell, LogOut, Menu, Zap } from 'lucide-react';
import { ErrorBoundary } from '../../components/ui-app/ErrorBoundary';
import { LoadingSpinner } from '../../components/ui-app/LoadingSpinner';
import { notificationsApi, NOTIFICATIONS_CHANGED_EVENT } from '../../lib/api/notificationsApi';
import { useAuth } from '../../lib/auth';
import { toUiRole, type UiRole } from '../../lib/auth/roleMap';
import { usePolling } from '../../lib/usePolling';
import { ADMIN_NAV, COMPANY_NAV, STUDENT_NAV } from '../nav';

const UNREAD_POLL_MS = 30_000;

function useUnreadCount() {
  const [unread, setUnread] = useState(0);
  const refresh = useCallback(async () => {
    setUnread((await notificationsApi.unreadCount()).unread);
  }, []);

  usePolling(refresh, UNREAD_POLL_MS);

  useEffect(() => {
    const onChanged = () => void refresh().catch(() => undefined);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
  }, [refresh]);

  return unread;
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const unread = useUnreadCount();
  // Phones: a drawer over the page, closed by default. Larger screens: expanded or icons only.
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const role: UiRole = user ? toUiRole(user.role) : 'student';
  const nav = role === 'student' ? STUDENT_NAV : role === 'company' ? COMPANY_NAV : ADMIN_NAV;
  const labelClass = expanded ? '' : 'md:hidden';

  async function onLogout() {
    await logout();
    navigate('/', { replace: true });
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-[#F8FAFC] font-['Inter']">
      {drawerOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-56 shrink-0 flex-col border-r border-[#E5E7EB] bg-white transition-all duration-200 md:static md:visible md:translate-x-0 ${
          drawerOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        } ${expanded ? 'md:w-56' : 'md:w-14'}`}
      >
        <div className="flex h-14 items-center gap-2.5 border-b border-[#E5E7EB] px-4">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]">
            <Zap size={13} className="text-white" />
          </div>
          <span className={`font-bold text-[#111827] ${labelClass}`}>KUPC</span>
        </div>

        <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {nav.map((item) => (
            <NavLink
              key={item.id}
              to={`/app/${item.id}`}
              title={item.label}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#374151]'
                }`
              }
            >
              <item.icon size={16} className="shrink-0" />
              <span className={labelClass}>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[#E5E7EB] p-2">
          <button
            type="button"
            title="Sign out"
            onClick={() => void onLogout()}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-[#6B7280] hover:bg-red-50 hover:text-red-600"
          >
            <LogOut size={16} className="shrink-0" />
            <span className={labelClass}>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white px-4">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F3F4F6] md:hidden"
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            className="hidden rounded-lg p-2 text-[#6B7280] hover:bg-[#F3F4F6] md:block"
            aria-label="Toggle sidebar"
          >
            <Menu size={18} />
          </button>
          <div className="flex items-center gap-3">
            <Link
              to="/app/notifications"
              className="relative rounded-lg p-2 text-[#6B7280] hover:bg-[#F3F4F6]"
              aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
            >
              <Bell size={18} />
              {unread > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Link>
            <Link
              to={role === 'company' ? '/app/company-profile' : role === 'student' ? '/app/profile' : '/app/settings'}
              className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-[#F8FAFC]"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                {user?.email.slice(0, 2).toUpperCase()}
              </div>
              <p className="hidden text-xs font-semibold text-[#111827] sm:block">{user?.email}</p>
            </Link>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          <ErrorBoundary key={pathname.split('/')[2]}>
            <Suspense fallback={<LoadingSpinner />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
