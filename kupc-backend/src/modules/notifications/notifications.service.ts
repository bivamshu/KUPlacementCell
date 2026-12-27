import { analyticsEventsRepository } from '../../database/analyticsEvents.repository';
import type { NotificationRecord } from '../../database/notifications.repository';
import { notificationsRepository } from '../../database/notifications.repository';
import { AppError } from '../../utils/AppError';
import { logger } from '../../utils/logger';

export type NotificationType = 'match' | 'message' | 'verification';

export type NotificationDto = Omit<NotificationRecord, 'user_id'>;

const MAX_LISTED = 100;

function toDto({ id, type, payload, read_at, created_at }: NotificationRecord): NotificationDto {
  return { id, type, payload, read_at, created_at };
}

export const notificationsService = {
  async listMine(userId: string): Promise<NotificationDto[]> {
    return (await notificationsRepository.listRecent(userId, MAX_LISTED)).map(toDto);
  },

  async unreadCount(userId: string): Promise<{ unread: number }> {
    return { unread: await notificationsRepository.countUnread(userId) };
  },

  async markRead(userId: string, id: string): Promise<{ read: true }> {
    if (!(await notificationsRepository.markReadForUser(id, userId))) {
      throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
    }
    return { read: true };
  },

  async markAllRead(userId: string): Promise<{ read: true }> {
    await notificationsRepository.markAllReadForUser(userId);
    return { read: true };
  }
};

/** Best effort: a failed notification must never undo the action that caused it. */
export async function notify(userId: string, type: NotificationType, payload: Record<string, unknown>): Promise<void> {
  try {
    await notificationsRepository.create({ userId, type, payload });
  } catch (error) {
    logger.error('Failed to create notification', error, { userId, type });
  }
}

/** One unread notification per conversation, however many messages arrive. */
export async function notifyNewMessage(
  userId: string,
  payload: { conversation_id: string; sender_name: string }
): Promise<void> {
  try {
    if (await notificationsRepository.hasUnreadForConversation(userId, payload.conversation_id)) return;
    await notificationsRepository.create({ userId, type: 'message', payload });
  } catch (error) {
    logger.error('Failed to create message notification', error, { userId });
  }
}

/** Feeds the "active users" chart. Never blocks or fails the request. */
export function trackActivity(userId: string, eventType: 'login' | 'session_refresh'): void {
  analyticsEventsRepository
    .create({ userId, eventType })
    .catch((error) => logger.warn('Failed to record analytics event', { eventType, error: String(error?.message) }));
}
