import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ErrorBanner } from '../../components/ui-app/ErrorBanner';
import { PageHeader } from '../../components/ui-app/PageHeader';
import { card, dangerButton, field, primaryButton } from '../../components/ui-app/styles';
import { authApi, messageFromError } from '../../lib/api';
import { useAuth } from '../../lib/auth';

function PasswordField({ label, value, onChange, isNew }: { label: string; value: string; onChange: (value: string) => void; isNew?: boolean }) {
  return (
    <label className="block text-sm font-medium text-[#374151]">
      {label}
      <input
        type="password"
        required
        minLength={isNew ? 8 : undefined}
        maxLength={72}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        className={`${field} mt-1`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function ChangePassword({ onDone }: { onDone: () => Promise<void> }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await authApi.changePassword(current, next);
      await onDone();
    } catch (err) {
      setError(messageFromError(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-3`}>
      <h2 className="font-semibold text-[#111827]">Change password</h2>
      <p className="text-sm text-[#6B7280]">You will be signed out on every device and can sign in with the new password.</p>
      {error && <ErrorBanner message={error} />}
      <PasswordField label="Current password" value={current} onChange={setCurrent} />
      <PasswordField label="New password" value={next} onChange={setNext} isNew />
      <button type="submit" className={primaryButton} disabled={busy}>
        {busy ? 'Changing…' : 'Change password'}
      </button>
    </form>
  );
}

function DeleteAccount({ onDone }: { onDone: () => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!window.confirm('Delete your account permanently? This cannot be undone.')) return;
    setBusy(true);
    setError('');
    try {
      await authApi.deleteAccount(password);
      await onDone();
    } catch (err) {
      setError(messageFromError(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-3 border-red-200`}>
      <h2 className="font-semibold text-red-700">Delete account</h2>
      <p className="text-sm text-[#6B7280]">
        Removes your profile, files, matches and messages permanently, for you and the people you matched with.
      </p>
      {error && <ErrorBanner message={error} />}
      <PasswordField label="Confirm with your password" value={password} onChange={setPassword} />
      <button type="submit" className={dangerButton} disabled={busy}>
        {busy ? 'Deleting…' : 'Delete my account'}
      </button>
    </form>
  );
}

export function SettingsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function leave(to: string) {
    await logout();
    navigate(to, { replace: true });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-6">
      <PageHeader title="Settings" description={`Signed in as ${user?.email}`} />
      <ChangePassword onDone={() => leave('/login?notice=password-changed')} />
      {user?.role !== 'ADMIN' && <DeleteAccount onDone={() => leave('/')} />}
      <Link to="/privacy" className="inline-block text-sm font-medium text-[#2563EB] hover:underline">
        How KUPC uses your data
      </Link>
    </div>
  );
}
