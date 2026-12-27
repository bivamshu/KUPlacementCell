import { apiRequest } from './client';
import type { ConversationDto, MessageDto } from './types';

export const conversationsApi = {
  listMine() {
    return apiRequest<ConversationDto[]>('/conversations/me');
  },

  /** Get or create the conversation for a match. */
  ensure(matchId: string) {
    return apiRequest<ConversationDto>('/conversations/ensure', {
      method: 'POST',
      body: { match_id: matchId },
    });
  },

  /** Oldest first. `before` is a message id: returns the page older than it. */
  listMessages(conversationId: string, options: { limit: number; before?: string }) {
    const query = new URLSearchParams({ limit: String(options.limit) });
    if (options.before) query.set('before', options.before);
    return apiRequest<MessageDto[]>(`/conversations/${conversationId}/messages?${query}`);
  },

  send(conversationId: string, content: string) {
    return apiRequest<MessageDto>(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: { content },
    });
  },

  markRead(conversationId: string) {
    return apiRequest<{ updated: number }>(`/conversations/${conversationId}/read`, { method: 'POST' });
  },
};
