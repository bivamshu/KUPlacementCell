import { Link } from 'react-router';
import { EmptyState } from '../../components/ui-app/EmptyState';
import { ErrorBanner } from '../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../components/ui-app/PageHeader';
import { StatTile } from '../../components/ui-app/StatTile';
import { StatusBadge } from '../../components/ui-app/StatusBadge';
import { card, primaryButton } from '../../components/ui-app/styles';
import { companiesApi, dashboardApi } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';

async function load() {
  const [stats, profile] = await Promise.all([dashboardApi.company(), companiesApi.getMe()]);
  return { stats, profile };
}

export function CompanyDashboard() {
  const { data, error, loading } = useLoad(load);

  if (loading && !data) return <LoadingSpinner label="Loading dashboard…" />;
  if (!data) return <div className="p-6"><ErrorBanner message={error} /></div>;

  const { stats, profile } = data;
  const approved = profile.verification_status === 'approved';

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <PageHeader
        title={profile.company_name}
        action={approved && <Link to="/app/job-post/new" className={primaryButton}>Post a job</Link>}
      />
      {!approved && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <h2 className="font-semibold">
            {profile.verification_status === 'rejected' ? 'Your company was not verified' : 'Your company is waiting for verification'}
          </h2>
          <p className="mt-1">
            {profile.verification_note ?? 'You can post jobs once the placement office approves you.'}
          </p>
          <Link to="/app/company-profile" className="mt-2 inline-block font-semibold underline">
            Upload verification documents
          </Link>
        </section>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Open jobs" value={stats.open_jobs} to="/app/job-post" />
        <StatTile label="Draft jobs" value={stats.draft_jobs} to="/app/job-post" />
        <StatTile label="Interested students" value={stats.interested_students} to="/app/applicants" />
        <StatTile label="Matches" value={stats.match_count} to="/app/matches" />
        <StatTile label="Unread messages" value={stats.unread_messages} to="/app/chat" />
      </div>
      <section className={`${card} overflow-x-auto`}>
        <h2 className="mb-3 font-semibold text-[#111827]">Your jobs</h2>
        {stats.jobs.length === 0 ? (
          <EmptyState title="No jobs yet" description="Jobs you create appear here with the interest they get." />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-[#6B7280]">
              <tr>
                <th className="pb-2 font-medium">Title</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 pl-3 text-right font-medium">Interested</th>
                <th className="pb-2 pl-3 text-right font-medium">Matched</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {stats.jobs.map((job) => (
                <tr key={job.id}>
                  <td className="py-2.5 pr-3">
                    <Link to={`/app/job-post/${job.id}`} className="font-medium text-[#111827] hover:text-[#2563EB]">
                      {job.title}
                    </Link>
                  </td>
                  <td className="py-2.5"><StatusBadge status={job.status} /></td>
                  <td className="py-2.5 text-right tabular-nums">{job.interested}</td>
                  <td className="py-2.5 text-right tabular-nums">{job.matched}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
