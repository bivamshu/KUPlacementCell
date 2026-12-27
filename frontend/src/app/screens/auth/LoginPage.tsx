import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { ApiError } from '../../../lib/api/errors';
import { messageFromError } from '../../../lib/api/errorMessages';
import { useAuth } from '../../../lib/auth';
import { AuthShell, Field, inputClass, primaryBtnClass } from './AuthShell';

export function LoginPage() {
  const { login } = useAuth();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [unverified, setUnverified] = useState(false);
  const notice =
    params.get('registered') === 'company'
      ? 'Company registered. Sign in and upload your verification documents.'
      : params.get('notice') === 'password-changed'
        ? 'Your password was changed. Sign in with the new one.'
        : '';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setUnverified(false);
    setSubmitting(true);
    try {
      await login({ email, password }); // RequireGuest then redirects
    } catch (err) {
      setUnverified(err instanceof ApiError && err.code === 'ACCOUNT_NOT_VERIFIED');
      setError(messageFromError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Sign in"
      subtitle="Use your KUPC account credentials."
      footer={
        <>
          New here?{' '}
          <Link to="/register/student" className="font-medium text-[#2563EB] hover:underline">
            Student register
          </Link>
          {' · '}
          <Link to="/register/company" className="font-medium text-[#2563EB] hover:underline">
            Company
          </Link>
          {' · '}
          <Link to="/login/admin" className="font-medium text-[#2563EB] hover:underline">
            Admin
          </Link>
        </>
      }
    >
      {notice && (
        <div role="status" className="mb-4 rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {notice}
        </div>
      )}
      <form onSubmit={onSubmit} className="space-y-1">
        {error && (
          <div className="mb-3">
            <ErrorBanner message={error} onDismiss={() => setError('')} />
            {unverified && (
              <Link to="/verify-otp" state={{ email }} className="mt-2 inline-block text-sm font-medium text-[#2563EB] hover:underline">
                Enter or resend your verification code
              </Link>
            )}
          </div>
        )}
        <Field label="Email">
          <input
            type="email"
            required
            autoComplete="email"
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            required
            autoComplete="current-password"
            className={inputClass}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Link to="/forgot-password" className="inline-block text-sm font-medium text-[#2563EB] hover:underline">
          Forgot password?
        </Link>
        <button type="submit" disabled={submitting} className={`${primaryBtnClass} mt-2`}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  );
}
