import { apiRequest } from './client';
import type { NotificationDto } from './types';

export const NOTIFICATIONS_CHANGED_EVENT = 'kupc:notifications-changed';

/** Lets the header badge update without waiting for its next poll. */
export function emitNotificationsChanged(): void {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

export const notificationsApi = {
  listMine() {
    return apiRequest<NotificationDto[]>('/notifications');
  },

  unreadCount() {
    return apiRequest<{ unread: number }>('/notifications/unread-count');
  },

  markRead(id: string) {
    return apiRequest<{ read: true }>(`/notifications/${id}/read`, { method: 'POST' });
  },

  markAllRead() {
    return apiRequest<{ read: true }>('/notifications/read-all', { method: 'POST' });
  },
};
