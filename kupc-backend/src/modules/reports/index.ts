import { Router } from 'express';
import { z } from 'zod';
import { reportsRepository } from '../../database/reports.repository';
import { usersRepository } from '../../database/users.repository';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { reportRateLimiter } from '../../middleware/rateLimiter';
import { validate } from '../../middleware/validate';
import { successResponse } from '../../utils/apiResponse';
import { AppError } from '../../utils/AppError';
import { Role } from '../auth';

const createReportSchema = z.object({
  body: z
    .object({
      target_user_id: z.string().uuid(),
      reason: z.string().trim().min(10).max(1000)
    })
    .strip()
});

type CreateReportBody = z.infer<typeof createReportSchema>['body'];

export const reportsRouter = Router();

/** Students report companies and companies report students. */
reportsRouter.post(
  '/',
  authenticate,
  authorize(Role.STUDENT, Role.COMPANY),
  reportRateLimiter,
  validate(createReportSchema),
  async (req, res) => {
    const reporter = req.user!;
    const body = req.body as CreateReportBody;
    const target = await usersRepository.findById(body.target_user_id);
    const reportableRole = reporter.role === Role.STUDENT ? Role.COMPANY : Role.STUDENT;

    if (!target || target.role !== reportableRole) {
      throw new AppError('User not found', 404, 'REPORT_TARGET_NOT_FOUND');
    }

    if (await reportsRepository.findOpen(reporter.id, target.id)) {
      throw new AppError('You already have an open report about this account', 409, 'REPORT_ALREADY_OPEN');
    }

    const report = await reportsRepository.create({
      reporterId: reporter.id,
      targetUserId: target.id,
      reason: body.reason
    });

    res.status(201).json(successResponse({ id: report.id, status: report.status }, 'Report submitted'));
  }
);
