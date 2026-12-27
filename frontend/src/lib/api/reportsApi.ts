import { apiRequest } from './client';

export const reportsApi = {
  create(targetUserId: string, reason: string) {
    return apiRequest<{ id: string }>('/reports', {
      method: 'POST',
      body: { target_user_id: targetUserId, reason },
    });
  },
};
