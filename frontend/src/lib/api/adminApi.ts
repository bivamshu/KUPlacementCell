import { apiRequest } from './client';
import type {
  AdminCompanyDto,
  AdminOverviewDto,
  AdminReportDto,
  AdminUserDto,
  AuditLogDto,
  CompanyVerificationStatus,
  DailyActivityDto,
  Page,
  ReportStatus,
  Role,
  UserStatus,
} from './types';

export const ADMIN_PAGE_SIZE = 20;

function listQuery(offset: number, filters: Record<string, string | undefined> = {}): string {
  const query = new URLSearchParams({ limit: String(ADMIN_PAGE_SIZE), offset: String(offset) });
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  return query.toString();
}

export const adminApi = {
  overview() {
    return apiRequest<AdminOverviewDto>('/admin/overview');
  },

  activity(days: number) {
    return apiRequest<DailyActivityDto[]>(`/admin/activity?days=${days}`);
  },

  listCompanies(status: CompanyVerificationStatus, offset: number) {
    return apiRequest<Page<AdminCompanyDto>>(`/admin/companies?${listQuery(offset, { status })}`);
  },

  reviewCompany(id: string, review: { status: 'approved' } | { status: 'rejected'; note: string }) {
    return apiRequest<{ id: string }>(`/admin/companies/${id}/review`, { method: 'POST', body: review });
  },

  documentUrl(id: string) {
    return apiRequest<{ url: string }>(`/admin/verification-documents/${id}/url`);
  },

  listUsers(filters: { q?: string; role?: Role; status?: UserStatus }, offset: number) {
    return apiRequest<Page<AdminUserDto>>(`/admin/users?${listQuery(offset, filters)}`);
  },

  setUserStatus(id: string, change: { status: 'active' } | { status: 'suspended'; reason: string }) {
    return apiRequest<{ id: string }>(`/admin/users/${id}/status`, { method: 'PATCH', body: change });
  },

  listReports(status: ReportStatus, offset: number) {
    return apiRequest<Page<AdminReportDto>>(`/admin/reports?${listQuery(offset, { status })}`);
  },

  resolveReport(id: string, status: 'reviewed' | 'dismissed') {
    return apiRequest<{ id: string }>(`/admin/reports/${id}`, { method: 'PATCH', body: { status } });
  },

  listAuditLogs(offset: number) {
    return apiRequest<Page<AuditLogDto>>(`/admin/audit-logs?${listQuery(offset)}`);
  },
};
