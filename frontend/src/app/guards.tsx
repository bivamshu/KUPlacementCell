import { Navigate, Outlet, useLocation } from 'react-router';
import { EmptyState } from '../components/ui-app/EmptyState';
import { primaryButton } from '../components/ui-app/styles';
import { FullPageSpinner } from '../components/ui-app/LoadingSpinner';
import { useAuth } from '../lib/auth';

function ServerUnavailable() {
  const { refreshUser } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6 font-['Inter']">
      <EmptyState
        title="We can't reach KUPC right now"
        description="You are still signed in. Check your connection and try again."
        action={
          <button type="button" className={primaryButton} onClick={() => void refreshUser()}>
            Try again
          </button>
        }
      />
    </div>
  );
}

export function RequireAuth() {
  const { status, isAuthenticated } = useAuth();
  const location = useLocation();

  if (status === 'idle' || status === 'loading') {
    return <FullPageSpinner />;
  }

  if (status === 'unavailable') return <ServerUnavailable />;

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}

export function RequireGuest({ children }: { children: React.ReactNode }) {
  const { status, isAuthenticated } = useAuth();
  const location = useLocation();

  if (status === 'idle' || status === 'loading') {
    return <FullPageSpinner />;
  }

  if (status === 'unavailable') return <ServerUnavailable />;

  if (isAuthenticated) {
    // Back to the page that asked for a sign-in, if any.
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? '/app/dashboard'} replace />;
  }

  return <>{children}</>;
}
