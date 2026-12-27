import { z } from 'zod';
import { Role } from '../auth/auth.constants';

const page = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0)
};

const params = z.object({ id: z.string().uuid() });
const note = z.string().trim().min(5).max(1000);

export const idParamsSchema = z.object({ params });

export const listCompaniesSchema = z.object({
  query: z.object({ ...page, status: z.enum(['pending', 'approved', 'rejected']).optional() })
});

/** Rejecting without saying why leaves the company with nothing to fix. */
export const reviewCompanySchema = z.object({
  params,
  body: z.discriminatedUnion('status', [
    z.object({ status: z.literal('approved') }),
    z.object({ status: z.literal('rejected'), note })
  ])
});

export const listUsersSchema = z.object({
  query: z.object({
    ...page,
    role: z.enum(Role).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    q: z.string().trim().max(254).optional()
  })
});

export const setUserStatusSchema = z.object({
  params,
  body: z.discriminatedUnion('status', [
    z.object({ status: z.literal('active') }),
    z.object({ status: z.literal('suspended'), reason: note })
  ])
});

export const listReportsSchema = z.object({
  query: z.object({ ...page, status: z.enum(['open', 'reviewed', 'dismissed']).optional() })
});

export const resolveReportSchema = z.object({
  params,
  body: z.object({ status: z.enum(['reviewed', 'dismissed']) })
});

export const activitySchema = z.object({
  query: z.object({ days: z.coerce.number().int().min(7).max(90).default(30) })
});

export const pageSchema = z.object({ query: z.object(page) });

export type ListCompaniesQuery = z.infer<typeof listCompaniesSchema>['query'];
export type ReviewCompanyBody = z.infer<typeof reviewCompanySchema>['body'];
export type ListUsersQuery = z.infer<typeof listUsersSchema>['query'];
export type SetUserStatusBody = z.infer<typeof setUserStatusSchema>['body'];
export type ListReportsQuery = z.infer<typeof listReportsSchema>['query'];
export type ResolveReportBody = z.infer<typeof resolveReportSchema>['body'];
export type PageQuery = z.infer<typeof pageSchema>['query'];
