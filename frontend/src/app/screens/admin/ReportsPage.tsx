import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '../../../components/ui-app/EmptyState';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../../components/ui-app/PageHeader';
import { Pagination } from '../../../components/ui-app/Pagination';
import { StatusBadge } from '../../../components/ui-app/StatusBadge';
import { card, primaryButton, secondaryButton, select } from '../../../components/ui-app/styles';
import { adminApi, messageFromError, type AdminReportDto, type ReportStatus } from '../../../lib/api';
import { ADMIN_PAGE_SIZE } from '../../../lib/api/adminApi';
import { formatDate } from '../../../lib/format';
import { useLoad } from '../../../lib/useLoad';

function UserLink({ user }: { user: AdminReportDto['target'] }) {
  if (!user) return <>a deleted account</>;
  return (
    <Link to={`/app/users?q=${encodeURIComponent(user.email)}`} className="font-medium text-[#2563EB] hover:underline">
      {user.email}
    </Link>
  );
}

export function ReportsPage() {
  const [status, setStatus] = useState<ReportStatus>('open');
  const [offset, setOffset] = useState(0);
  const load = useCallback(() => adminApi.listReports(status, offset), [status, offset]);
  const { data, error, setError, loading, reload } = useLoad(load);

  async function close(id: string, outcome: 'reviewed' | 'dismissed') {
    try {
      await adminApi.resolveReport(id, outcome);
      await reload();
    } catch (err) {
      setError(messageFromError(err));
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <PageHeader
        title="Reports"
        description="Open the reported user to suspend them, then mark the report reviewed."
        action={
          <select
            aria-label="Status"
            className={select}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as ReportStatus);
              setOffset(0);
            }}
          >
            <option value="open">Open</option>
            <option value="reviewed">Reviewed</option>
            <option value="dismissed">Dismissed</option>
          </select>
        }
      />
      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      {loading ? (
        <LoadingSpinner label="Loading reports…" />
      ) : (
        <>
          {data?.items.length === 0 && <EmptyState title={`No ${status} reports`} />}
          <ul className="space-y-3">
            {data?.items.map((report) => (
              <li key={report.id} className={`${card} space-y-3`}>
                <div className="flex flex-wrap items-start justify-between gap-2 text-sm text-[#374151]">
                  <p>
                    <UserLink user={report.reporter} /> reported <UserLink user={report.target} /> on {formatDate(report.created_at)}
                  </p>
                  {report.target?.status === 'suspended' && <StatusBadge status="suspended" />}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm text-[#111827]">{report.reason}</p>
                {report.status === 'open' && (
                  <div className="flex gap-2">
                    <button type="button" className={primaryButton} onClick={() => void close(report.id, 'reviewed')}>Mark reviewed</button>
                    <button type="button" className={secondaryButton} onClick={() => void close(report.id, 'dismissed')}>Dismiss</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {data && <Pagination offset={offset} pageSize={ADMIN_PAGE_SIZE} total={data.total} onChange={setOffset} />}
        </>
      )}
    </div>
  );
}
