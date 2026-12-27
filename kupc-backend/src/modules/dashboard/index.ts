import { Router } from 'express';
import { dashboardsRepository } from '../../database/dashboards.repository';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { successResponse } from '../../utils/apiResponse';
import { Role } from '../auth';

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);

dashboardRouter.get('/student', authorize(Role.STUDENT), async (req, res) => {
  res.json(successResponse(await dashboardsRepository.student(req.user!.id), 'Dashboard retrieved'));
});

// companies.id === users.id in this schema
dashboardRouter.get('/company', authorize(Role.COMPANY), async (req, res) => {
  res.json(successResponse(await dashboardsRepository.company(req.user!.id), 'Dashboard retrieved'));
});
