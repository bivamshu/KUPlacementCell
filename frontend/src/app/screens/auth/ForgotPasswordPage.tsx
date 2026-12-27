import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { authApi, messageFromError } from '../../../lib/api';
import { AuthShell, Field, inputClass, primaryBtnClass } from './AuthShell';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await authApi.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle={sent ? undefined : 'We will email you a link to choose a new one.'}
      footer={
        <Link to="/login" className="font-medium text-[#2563EB] hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <p role="status" className="text-sm text-[#374151]">
          If {email} has an account, a reset link is on its way. It works for one hour. Check your spam folder too.
        </p>
      ) : (
        <form onSubmit={submit}>
          {error && (
            <div className="mb-3">
              <ErrorBanner message={error} />
            </div>
          )}
          <Field label="Email">
            <input type="email" required autoComplete="email" className={inputClass} value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <button type="submit" disabled={busy} className={`${primaryBtnClass} mt-2`}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
