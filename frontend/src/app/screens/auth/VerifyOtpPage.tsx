import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { authApi } from '../../../lib/api';
import { messageFromError } from '../../../lib/api/errorMessages';
import { useAuth } from '../../../lib/auth';
import { AuthShell, Field, inputClass, primaryBtnClass } from './AuthShell';

export function VerifyOtpPage() {
  const { acceptTokens } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const emailFromState = (location.state as { email?: string } | null)?.email ?? '';
  const [email, setEmail] = useState(emailFromState);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resent, setResent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function onResend() {
    setError('');
    setResent(false);
    setCooldown(60);
    try {
      await authApi.resendOtp(email);
      setResent(true);
    } catch (err) {
      setError(messageFromError(err));
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const tokens = await authApi.verifyOtp({ email, otp });
      await acceptTokens(tokens.access_token, tokens.refresh_token);
      navigate('/app/dashboard', { replace: true });
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Verify email"
      subtitle="Enter the 6-digit code sent to your KU email."
      footer={
        <>
          Wrong email?{' '}
          <Link to="/register/student" className="font-medium text-[#2563EB] hover:underline">
            Register again
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit}>
        {error && (
          <div className="mb-3">
            <ErrorBanner message={error} onDismiss={() => setError('')} />
          </div>
        )}
        <Field label="Email">
          <input
            type="email"
            required
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Verification code">
          <input
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            placeholder="••••••"
            className={`${inputClass} tracking-[0.4em]`}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </Field>
        <button type="submit" disabled={submitting || otp.length !== 6} className={`${primaryBtnClass} mt-2`}>
          {submitting ? 'Verifying…' : 'Verify & continue'}
        </button>
        {resent && (
          <p role="status" className="mt-3 text-sm text-green-700">
            If this account needs verifying, a new code is on its way.
          </p>
        )}
        <button
          type="button"
          disabled={!email || cooldown > 0}
          onClick={() => void onResend()}
          className="mt-3 text-sm font-medium text-[#2563EB] hover:underline disabled:text-[#6B7280] disabled:no-underline"
        >
          {cooldown > 0 ? `Send another code in ${cooldown}s` : 'Send a new code'}
        </button>
      </form>
    </AuthShell>
  );
}
