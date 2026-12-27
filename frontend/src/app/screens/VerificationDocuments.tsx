import { useRef, useState, type FormEvent } from 'react';
import { ErrorBanner } from '../../components/ui-app/ErrorBanner';
import { StatusBadge } from '../../components/ui-app/StatusBadge';
import { card, primaryButton, select } from '../../components/ui-app/styles';
import { companiesApi, messageFromError, type DocumentType } from '../../lib/api';
import { DOCUMENT_TYPE_LABELS } from '../../lib/documentTypes';
import { formatDate } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';

/** `onUploaded` lets the page reload the company: a new document reopens a rejected application. */
export function VerificationDocuments({ onUploaded }: { onUploaded: () => Promise<void> }) {
  const { data, error, setError, reload } = useLoad(companiesApi.listDocuments);
  const [type, setType] = useState<DocumentType>('registration_certificate');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get('file');
    if (!(file instanceof File) || file.size === 0) return;
    setBusy(true);
    setError('');
    try {
      await companiesApi.uploadDocument(type, file);
      form.current?.reset();
      await Promise.all([reload(), onUploaded()]);
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-4`}>
      <div>
        <h2 className="font-semibold text-[#111827]">Verification documents</h2>
        <p className="mt-0.5 text-sm text-[#6B7280]">
          Only placement office administrators can open these. PDF, JPEG or PNG, up to 10 MB.
        </p>
      </div>
      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      <form ref={form} onSubmit={upload} className="flex flex-wrap items-center gap-2">
        <select aria-label="Document type" className={select} value={type} onChange={(event) => setType(event.target.value as DocumentType)}>
          {Object.entries(DOCUMENT_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <input name="file" type="file" required aria-label="Document file" accept="application/pdf,image/jpeg,image/png" className="min-w-0 max-w-full text-sm" />
        <button type="submit" className={primaryButton} disabled={busy}>
          {busy ? 'Uploading…' : 'Upload document'}
        </button>
      </form>
      {data && data.length > 0 && (
        <ul className="divide-y divide-[#F3F4F6]">
          {data.map((document) => (
            <li key={document.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="min-w-0 break-words text-[#374151]">
                {DOCUMENT_TYPE_LABELS[document.document_type] ?? document.document_type}
                <span className="block text-xs text-[#6B7280]">
                  {[document.file_name, formatDate(document.created_at)].filter(Boolean).join(' · ')}
                </span>
              </span>
              <StatusBadge status={document.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
