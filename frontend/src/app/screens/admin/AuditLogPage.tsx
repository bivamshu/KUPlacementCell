import { useCallback, useState } from 'react';
import { EmptyState } from '../../../components/ui-app/EmptyState';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../../components/ui-app/PageHeader';
import { Pagination } from '../../../components/ui-app/Pagination';
import { card } from '../../../components/ui-app/styles';
import { adminApi, type AuditLogDto } from '../../../lib/api';
import { ADMIN_PAGE_SIZE } from '../../../lib/api/adminApi';
import { useLoad } from '../../../lib/useLoad';

const ACTIONS: Record<string, string> = {
  'company.approved': 'approved the company',
  'company.rejected': 'rejected the company',
  'user.suspended': 'suspended',
  'user.active': 'reactivated',
  'report.reviewed': 'marked a report reviewed',
  'report.dismissed': 'dismissed a report',
};

function describe({ action, details }: AuditLogDto) {
  const subject = details?.company_name ?? details?.email;
  return [ACTIONS[action] ?? action, subject].filter(Boolean).join(' ');
}

export function AuditLogPage() {
  const [offset, setOffset] = useState(0);
  const load = useCallback(() => adminApi.listAuditLogs(offset), [offset]);
  const { data, error, loading } = useLoad(load);

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <PageHeader title="Audit log" description="Every approval, suspension and report decision." />
      {error && <ErrorBanner message={error} />}
      {loading ? (
        <LoadingSpinner label="Loading audit log…" />
      ) : (
        <>
          {data?.items.length === 0 && <EmptyState title="No admin actions yet" />}
          <ul className="space-y-2">
            {data?.items.map((log) => {
              const reason = log.details?.note ?? log.details?.reason;
              return (
                <li key={log.id} className={`${card} !p-4 text-sm`}>
                  <p className="break-words text-[#111827]">
                    <span className="font-medium">{log.admin_email ?? 'A deleted admin'}</span> {describe(log)}
                  </p>
                  {reason ? <p className="mt-1 break-words text-[#374151]">Reason: {String(reason)}</p> : null}
                  <p className="mt-1 text-xs text-[#6B7280]">{new Date(log.created_at).toLocaleString()}</p>
                </li>
              );
            })}
          </ul>
          {data && <Pagination offset={offset} pageSize={ADMIN_PAGE_SIZE} total={data.total} onChange={setOffset} />}
        </>
      )}
    </div>
  );
}
