import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { authApi, messageFromError } from '../../../lib/api';
import { AuthShell, Field, inputClass, primaryBtnClass } from './AuthShell';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  // In the fragment, so the token never reaches server logs or Referer headers.
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await authApi.resetPassword(token, password);
      navigate('/login?notice=password-changed', { replace: true });
    } catch (err) {
      setError(messageFromError(err));
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Choose a new password"
      footer={
        <Link to="/forgot-password" className="font-medium text-[#2563EB] hover:underline">
          Request a new link
        </Link>
      }
    >
      {token ? (
        <form onSubmit={submit}>
          {error && (
            <div className="mb-3">
              <ErrorBanner message={error} />
            </div>
          )}
          <Field label="New password">
            <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={inputClass} value={password} onChange={(event) => setPassword(event.target.value)} />
          </Field>
          <p className="text-xs text-[#6B7280]">At least 8 characters, including a number.</p>
          <button type="submit" disabled={busy} className={`${primaryBtnClass} mt-3`}>
            {busy ? 'Saving…' : 'Save password'}
          </button>
        </form>
      ) : (
        <ErrorBanner message="This reset link is incomplete. Open the full link from your email or request a new one." />
      )}
    </AuthShell>
  );
}
