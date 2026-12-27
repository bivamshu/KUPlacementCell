import { useCallback, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { EmptyState } from '../../../components/ui-app/EmptyState';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../../components/ui-app/PageHeader';
import { Pagination } from '../../../components/ui-app/Pagination';
import { ReasonDialog } from '../../../components/ui-app/ReasonDialog';
import { StatusBadge } from '../../../components/ui-app/StatusBadge';
import { card, dangerButton, field, secondaryButton, select } from '../../../components/ui-app/styles';
import { adminApi, messageFromError, type AdminUserDto, type Role, type UserStatus } from '../../../lib/api';
import { ADMIN_PAGE_SIZE } from '../../../lib/api/adminApi';
import { formatDate } from '../../../lib/format';
import { useLoad } from '../../../lib/useLoad';

export function UsersPage() {
  // Filters live in the URL so the overview and reports can link to a filtered list.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const role = (params.get('role') ?? '') as Role | '';
  const status = (params.get('status') ?? '') as UserStatus | '';
  const offset = Number(params.get('offset')) || 0;
  const [suspending, setSuspending] = useState<AdminUserDto | null>(null);

  const load = useCallback(
    () => adminApi.listUsers({ q, role: role || undefined, status: status || undefined }, offset),
    [q, role, status, offset]
  );
  const { data, error, setError, loading, reload } = useLoad(load);

  function setFilter(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    next.delete('offset');
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilter({ q: String(new FormData(event.currentTarget).get('q') ?? '').trim() });
  }

  async function reactivate(user: AdminUserDto) {
    try {
      await adminApi.setUserStatus(user.id, { status: 'active' });
      await reload();
    } catch (err) {
      setError(messageFromError(err));
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <PageHeader title="Users" />
      <div className="flex flex-wrap gap-2">
        <form key={q} onSubmit={search} className="flex min-w-60 flex-1 gap-2">
          <input name="q" type="search" aria-label="Search by email" placeholder="Search by email" defaultValue={q} className={field} />
          <button type="submit" className={secondaryButton}>Search</button>
        </form>
        <select aria-label="Role" className={select} value={role} onChange={(event) => setFilter({ role: event.target.value })}>
          <option value="">All roles</option>
          <option value="STUDENT">Students</option>
          <option value="COMPANY">Companies</option>
          <option value="ADMIN">Admins</option>
        </select>
        <select aria-label="Status" className={select} value={status} onChange={(event) => setFilter({ status: event.target.value })}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>
      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      {loading ? (
        <LoadingSpinner label="Loading users…" />
      ) : (
        <>
          {data?.items.length === 0 && <EmptyState title="No users found" />}
          <ul className="space-y-2">
            {data?.items.map((user) => (
              <li key={user.id} className={`${card} flex flex-wrap items-center gap-3 !p-4`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[#111827]">{user.name ?? user.email}</p>
                  <p className="break-words text-xs text-[#6B7280]">
                    {[user.email, user.role.toLowerCase(), `joined ${formatDate(user.created_at)}`, !user.email_verified && 'email not verified']
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <StatusBadge status={user.status} />
                {user.role !== 'ADMIN' &&
                  (user.status === 'suspended' ? (
                    <button type="button" className={secondaryButton} onClick={() => void reactivate(user)}>Reactivate</button>
                  ) : (
                    <button type="button" className={dangerButton} onClick={() => setSuspending(user)}>Suspend</button>
                  ))}
              </li>
            ))}
          </ul>
          {data && (
            <Pagination
              offset={offset}
              pageSize={ADMIN_PAGE_SIZE}
              total={data.total}
              onChange={(next) => {
                const updated = new URLSearchParams(params);
                updated.set('offset', String(next));
                setParams(updated);
              }}
            />
          )}
        </>
      )}
      {suspending && (
        <ReasonDialog
          title={`Suspend ${suspending.name ?? suspending.email}`}
          description="They are signed out at once and cannot sign in. The reason is kept in the audit log."
          minLength={5}
          submitLabel="Suspend user"
          onSubmit={async (reason) => {
            await adminApi.setUserStatus(suspending.id, { status: 'suspended', reason });
            await reload();
          }}
          onClose={() => setSuspending(null)}
        />
      )}
    </div>
  );
}
