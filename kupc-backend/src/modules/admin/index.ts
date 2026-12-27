import { Router } from 'express';
import { dashboardsRepository } from '../../database/dashboards.repository';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { successResponse } from '../../utils/apiResponse';
import { Role } from '../auth';
import { adminService } from './admin.service';
import {
  activitySchema,
  idParamsSchema,
  listCompaniesSchema,
  listReportsSchema,
  listUsersSchema,
  pageSchema,
  resolveReportSchema,
  reviewCompanySchema,
  setUserStatusSchema,
  type ListCompaniesQuery,
  type ListReportsQuery,
  type ListUsersQuery,
  type PageQuery
} from './admin.validation';

export const adminRouter = Router();

adminRouter.use(authenticate, authorize(Role.ADMIN));

adminRouter.get('/dashboard', (req, res) => {
  res.status(200).json(successResponse({ ok: true, role: req.user!.role }, 'Admin dashboard'));
});

adminRouter.get('/overview', async (_req, res) => {
  res.json(successResponse(await dashboardsRepository.adminOverview(), 'Overview retrieved'));
});

adminRouter.get('/activity', validate(activitySchema), async (req, res) => {
  const { days } = req.query as unknown as { days: number };
  res.json(successResponse(await dashboardsRepository.adminDailyActivity(days), 'Activity retrieved'));
});

adminRouter.get('/companies', validate(listCompaniesSchema), async (req, res) => {
  const data = await adminService.listCompanies(req.query as unknown as ListCompaniesQuery);
  res.json(successResponse(data, 'Companies retrieved'));
});

adminRouter.post('/companies/:id/review', validate(reviewCompanySchema), async (req, res) => {
  const data = await adminService.reviewCompany(req.user!.id, req.params.id as string, req.body);
  res.json(successResponse(data, 'Company reviewed'));
});

adminRouter.get('/verification-documents/:id/url', validate(idParamsSchema), async (req, res) => {
  res.json(successResponse(await adminService.getDocumentUrl(req.params.id as string), 'Document link created'));
});

adminRouter.get('/users', validate(listUsersSchema), async (req, res) => {
  const data = await adminService.listUsers(req.query as unknown as ListUsersQuery);
  res.json(successResponse(data, 'Users retrieved'));
});

adminRouter.patch('/users/:id/status', validate(setUserStatusSchema), async (req, res) => {
  const data = await adminService.setUserStatus(req.user!.id, req.params.id as string, req.body);
  res.json(successResponse(data, 'User status updated'));
});

adminRouter.get('/reports', validate(listReportsSchema), async (req, res) => {
  const data = await adminService.listReports(req.query as unknown as ListReportsQuery);
  res.json(successResponse(data, 'Reports retrieved'));
});

adminRouter.patch('/reports/:id', validate(resolveReportSchema), async (req, res) => {
  const data = await adminService.resolveReport(req.user!.id, req.params.id as string, req.body);
  res.json(successResponse(data, 'Report updated'));
});

adminRouter.get('/audit-logs', validate(pageSchema), async (req, res) => {
  const data = await adminService.listAuditLogs(req.query as unknown as PageQuery);
  res.json(successResponse(data, 'Audit log retrieved'));
});
