import { useCallback } from 'react';
import { Bell, Heart, MessageSquare, Shield } from 'lucide-react';
import { useNavigate } from 'react-router';
import { EmptyState } from '../../components/ui-app/EmptyState';
import { ErrorBanner } from '../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../components/ui-app/PageHeader';
import { secondaryButton } from '../../components/ui-app/styles';
import { messageFromError, notificationsApi, type NotificationDto } from '../../lib/api';
import { emitNotificationsChanged } from '../../lib/api/notificationsApi';
import { formatWhen } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';

function describe(notification: NotificationDto) {
  switch (notification.type) {
    case 'match':
      return {
        icon: Heart,
        text: `${notification.payload.company_name} matched with you for ${notification.payload.job_title}.`,
        to: '/app/matches',
      };
    case 'message':
      return {
        icon: MessageSquare,
        text: `New messages from ${notification.payload.sender_name}.`,
        to: `/app/chat/${notification.payload.conversation_id}`,
      };
    case 'verification':
      return {
        icon: Shield,
        text:
          notification.payload.status === 'approved'
            ? 'Your company is verified. You can now post jobs.'
            : `Your company was not verified: ${notification.payload.note ?? 'see your profile for details'}`,
        to: '/app/company-profile',
      };
  }
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const { data, setData, error, setError, loading } = useLoad(notificationsApi.listMine);
  const markReadLocally = useCallback(
    (matches: (item: NotificationDto) => boolean) =>
      setData((items) => items?.map((item) => (matches(item) ? { ...item, read_at: new Date().toISOString() } : item)) ?? null),
    [setData]
  );

  async function open(notification: NotificationDto) {
    navigate(describe(notification).to);
    if (!notification.read_at) {
      await notificationsApi.markRead(notification.id).catch(() => undefined);
      emitNotificationsChanged();
    }
  }

  async function markAll() {
    try {
      await notificationsApi.markAllRead();
      markReadLocally((item) => !item.read_at);
      emitNotificationsChanged();
    } catch (err) {
      setError(messageFromError(err));
    }
  }

  if (loading && !data) return <LoadingSpinner label="Loading notifications…" />;

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-6">
      <PageHeader
        title="Notifications"
        action={
          data?.some((item) => !item.read_at) && (
            <button type="button" className={secondaryButton} onClick={() => void markAll()}>
              Mark all read
            </button>
          )
        }
      />
      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      {data?.length === 0 && (
        <EmptyState title="Nothing yet" description="Matches and messages will show up here." icon={<Bell className="text-[#E5E7EB]" size={40} />} />
      )}
      <ul className="space-y-2">
        {data?.map((notification) => {
          const { icon: Icon, text } = describe(notification);
          return (
            <li key={notification.id}>
              <button
                type="button"
                onClick={() => void open(notification)}
                className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left hover:border-[#2563EB] ${
                  notification.read_at ? 'border-[#E5E7EB] bg-white' : 'border-blue-200 bg-[#EFF6FF]'
                }`}
              >
                <Icon size={18} className="mt-0.5 shrink-0 text-[#2563EB]" />
                <span className="min-w-0 flex-1 break-words text-sm text-[#111827]">
                  {!notification.read_at && <span className="sr-only">Unread: </span>}
                  {text}
                </span>
                <span className="shrink-0 text-xs text-[#6B7280]">{formatWhen(notification.created_at)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
