import { useEffect, useRef, useState, type FormEvent } from 'react';
import { messageFromError } from '../../lib/api/errorMessages';
import { ErrorBanner } from './ErrorBanner';
import { field, primaryButton, secondaryButton } from './styles';

/** Asks for a written reason, then runs `onSubmit`. Stays open and shows the error if that fails. */
export function ReasonDialog({
  title,
  description,
  minLength,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string;
  description: string;
  minLength: number;
  submitLabel: string;
  onSubmit: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(reason.trim());
      onClose();
    } catch (err) {
      setError(messageFromError(err));
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-[#E5E7EB] p-5 backdrop:bg-black/40"
    >
      <form onSubmit={submit} className="space-y-3">
        <h2 className="text-lg font-bold text-[#111827]">{title}</h2>
        <p className="text-sm text-[#6B7280]">{description}</p>
        {error && <ErrorBanner message={error} />}
        <textarea
          autoFocus
          required
          aria-label="Reason"
          rows={4}
          maxLength={1000}
          className={`${field} resize-none`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={primaryButton} disabled={busy || reason.trim().length < minLength}>
            {busy ? 'Sending…' : submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
