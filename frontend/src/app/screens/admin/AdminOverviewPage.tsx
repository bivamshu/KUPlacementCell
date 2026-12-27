import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../../components/ui-app/PageHeader';
import { StatTile } from '../../../components/ui-app/StatTile';
import { adminApi } from '../../../lib/api';
import { useLoad } from '../../../lib/useLoad';

export function AdminOverviewPage() {
  const { data, error, loading } = useLoad(adminApi.overview);

  if (loading && !data) return <LoadingSpinner label="Loading overview…" />;
  if (!data) return <div className="p-6"><ErrorBanner message={error} /></div>;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <PageHeader title="Overview" />
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-[#374151]">Needs attention</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Companies to review" value={data.pending_companies} to="/app/company-approval" />
          <StatTile label="Open reports" value={data.open_reports} to="/app/reports" />
        </div>
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-[#374151]">Platform</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Students" value={data.students} to="/app/users?role=STUDENT" />
          <StatTile label="Companies" value={data.companies} to="/app/users?role=COMPANY" />
          <StatTile label="Suspended users" value={data.suspended_users} to="/app/users?status=suspended" />
          <StatTile label="Open jobs" value={data.open_jobs} />
          <StatTile label="Likes" value={data.likes} />
          <StatTile label="Matches" value={data.matches} />
          <StatTile label="Messages" value={data.messages} />
        </div>
      </section>
    </div>
  );
}
