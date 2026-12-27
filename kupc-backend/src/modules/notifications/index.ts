import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate';
import { validate } from '../../middleware/validate';
import { successResponse } from '../../utils/apiResponse';
import { notificationsService } from './notifications.service';

const idSchema = z.object({ params: z.object({ id: z.string().uuid() }) });

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

notificationsRouter.get('/', async (req, res) => {
  res.json(successResponse(await notificationsService.listMine(req.user!.id), 'Notifications retrieved'));
});

notificationsRouter.get('/unread-count', async (req, res) => {
  res.json(successResponse(await notificationsService.unreadCount(req.user!.id), 'Unread count retrieved'));
});

notificationsRouter.post('/read-all', async (req, res) => {
  res.json(successResponse(await notificationsService.markAllRead(req.user!.id), 'Notifications marked read'));
});

notificationsRouter.post('/:id/read', validate(idSchema), async (req, res) => {
  const data = await notificationsService.markRead(req.user!.id, req.params.id as string);
  res.json(successResponse(data, 'Notification marked read'));
});
