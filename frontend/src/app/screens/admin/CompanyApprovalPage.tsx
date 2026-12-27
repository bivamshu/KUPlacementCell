import { useCallback, useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { EmptyState } from '../../../components/ui-app/EmptyState';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../../components/ui-app/PageHeader';
import { Pagination } from '../../../components/ui-app/Pagination';
import { ReasonDialog } from '../../../components/ui-app/ReasonDialog';
import { StatusBadge } from '../../../components/ui-app/StatusBadge';
import { card, dangerButton, primaryButton, select } from '../../../components/ui-app/styles';
import { adminApi, messageFromError, type AdminCompanyDto, type CompanyVerificationStatus } from '../../../lib/api';
import { ADMIN_PAGE_SIZE } from '../../../lib/api/adminApi';
import { DOCUMENT_TYPE_LABELS } from '../../../lib/documentTypes';
import { formatDate } from '../../../lib/format';
import { openSignedUrl } from '../../../lib/openSignedUrl';
import { useLoad } from '../../../lib/useLoad';

export function CompanyApprovalPage() {
  const [status, setStatus] = useState<CompanyVerificationStatus>('pending');
  const [offset, setOffset] = useState(0);
  const [rejecting, setRejecting] = useState<AdminCompanyDto | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const load = useCallback(() => adminApi.listCompanies(status, offset), [status, offset]);
  const { data, error, setError, loading, reload } = useLoad(load);

  async function approve(company: AdminCompanyDto) {
    if (!window.confirm(`Approve ${company.company_name}? It will be able to post jobs and contact students.`)) return;
    setBusyId(company.id);
    try {
      await adminApi.reviewCompany(company.id, { status: 'approved' });
      await reload();
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <PageHeader
        title="Company requests"
        description="Check the documents before approving. Oldest requests come first."
        action={
          <select
            aria-label="Status"
            className={select}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as CompanyVerificationStatus);
              setOffset(0);
            }}
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        }
      />
      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      {loading ? (
        <LoadingSpinner label="Loading companies…" />
      ) : (
        <>
          {data?.items.length === 0 && <EmptyState title={`No ${status} companies`} />}
          <ul className="space-y-3">
            {data?.items.map((company) => (
              <li key={company.id} className={`${card} space-y-3`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold text-[#111827]">{company.company_name}</h2>
                    <p className="break-words text-sm text-[#6B7280]">
                      {[company.email, company.industry, `Registered ${formatDate(company.created_at)}`].filter(Boolean).join(' · ')}
                    </p>
                    {company.website && (
                      <a href={company.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-[#2563EB] hover:underline">
                        {company.website} <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                  <StatusBadge status={company.suspended ? 'suspended' : company.verification_status} />
                </div>
                {company.description && <p className="whitespace-pre-wrap text-sm text-[#374151]">{company.description}</p>}
                {company.verification_note && <p className="text-sm text-red-700">Rejected: {company.verification_note}</p>}
                {company.documents.length === 0 ? (
                  <p className="text-sm text-[#6B7280]">No documents uploaded.</p>
                ) : (
                  <ul className="space-y-1">
                    {company.documents.map((document) => (
                      <li key={document.id}>
                        <button
                          type="button"
                          onClick={() => openSignedUrl(() => adminApi.documentUrl(document.id)).catch((err) => setError(messageFromError(err)))}
                          className="inline-flex items-center gap-1.5 text-left text-sm font-medium text-[#2563EB] hover:underline"
                        >
                          <FileText size={14} className="shrink-0" />
                          {DOCUMENT_TYPE_LABELS[document.document_type] ?? document.document_type}
                          {document.file_name && ` (${document.file_name})`} · {formatDate(document.created_at)}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-2">
                  {company.verification_status !== 'approved' && (
                    <button type="button" className={primaryButton} disabled={busyId === company.id} onClick={() => void approve(company)}>
                      Approve
                    </button>
                  )}
                  {company.verification_status !== 'rejected' && (
                    <button type="button" className={dangerButton} disabled={busyId === company.id} onClick={() => setRejecting(company)}>
                      {company.verification_status === 'approved' ? 'Withdraw approval' : 'Reject'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {data && <Pagination offset={offset} pageSize={ADMIN_PAGE_SIZE} total={data.total} onChange={setOffset} />}
        </>
      )}
      {rejecting && (
        <ReasonDialog
          title={`Reject ${rejecting.company_name}`}
          description="The company sees this note and can upload new documents."
          minLength={5}
          submitLabel="Reject company"
          onSubmit={async (note) => {
            await adminApi.reviewCompany(rejecting.id, { status: 'rejected', note });
            await reload();
          }}
          onClose={() => setRejecting(null)}
        />
      )}
    </div>
  );
}
