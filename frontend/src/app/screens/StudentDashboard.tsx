import { Link } from 'react-router';
import { ErrorBanner } from '../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../components/ui-app/PageHeader';
import { StatTile } from '../../components/ui-app/StatTile';
import { card, primaryButton } from '../../components/ui-app/styles';
import { dashboardApi, studentsApi } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';

async function load() {
  const [stats, profile] = await Promise.all([dashboardApi.student(), studentsApi.getMe()]);
  return { stats, profile };
}

export function StudentDashboard() {
  const { data, error, loading } = useLoad(load);

  if (loading && !data) return <LoadingSpinner label="Loading dashboard…" />;
  if (!data) return <div className="p-6"><ErrorBanner message={error} /></div>;

  const { stats, profile } = data;
  const steps = [
    { done: Boolean(profile.department && profile.graduation_year), label: 'Add your department and graduation year', to: '/app/profile' },
    { done: Boolean(profile.active_resume), label: 'Upload your resume for a score and feedback', to: '/app/resume' },
    { done: stats.liked_count > 0, label: 'Like a job on Discover', to: '/app/discover' },
  ].filter(({ done }) => !done);

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <PageHeader
        title={`Hello, ${profile.full_name}`}
        action={<Link to="/app/discover" className={primaryButton}>Find jobs</Link>}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Matches" value={stats.match_count} to="/app/matches" />
        <StatTile label="Unread messages" value={stats.unread_messages} to="/app/chat" />
        <StatTile label="Jobs liked" value={stats.liked_count} />
        <StatTile label="Jobs saved" value={stats.saved_count} to="/app/saved" />
        <StatTile label="Resume score" value={stats.resume_score ?? '–'} to="/app/resume" />
      </div>
      {steps.length > 0 && (
        <section className={card}>
          <h2 className="font-semibold text-[#111827]">Next steps</h2>
          <ul className="mt-2 divide-y divide-[#F3F4F6]">
            {steps.map((step) => (
              <li key={step.to}>
                <Link to={step.to} className="block py-2.5 text-sm font-medium text-[#2563EB] hover:underline">
                  {step.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
