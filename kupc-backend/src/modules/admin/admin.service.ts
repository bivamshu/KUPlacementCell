import { documentStorage } from '../../config/documentStorage';
import type { AdminCompanyRecord, AdminUserRecord, AuditLogRecord, Page } from '../../database/admin.repository';
import { adminRepository } from '../../database/admin.repository';
import { companyRequestsRepository } from '../../database/companyRequests.repository';
import { usersRepository } from '../../database/users.repository';
import { authUserCache } from '../../middleware/authUserCache';
import { AppError } from '../../utils/AppError';
import { sendCompanyReviewEmail } from '../../utils/email';
import { toVerificationDocumentDto } from '../companies/companies.mapper';
import type {
  ListCompaniesQuery,
  ListReportsQuery,
  ListUsersQuery,
  PageQuery,
  ResolveReportBody,
  ReviewCompanyBody,
  SetUserStatusBody
} from './admin.validation';

function toCompanyDto(company: AdminCompanyRecord) {
  return {
    id: company.id,
    company_name: company.company_name,
    email: company.users?.email ?? null,
    website: company.website,
    industry: company.industry,
    description: company.description,
    logo_url: company.logo_url,
    verification_status: company.verification_status,
    verification_note: company.verification_note ?? null,
    verified_at: company.verified_at,
    suspended: company.suspended ?? false,
    created_at: company.created_at,
    documents: [...company.company_verification_requests]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(toVerificationDocumentDto)
  };
}

function toUserDto(user: AdminUserRecord) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    status: user.status,
    email_verified: user.email_verified,
    created_at: user.created_at,
    name: user.students?.full_name ?? user.companies?.company_name ?? null
  };
}

function toAuditDto(log: AuditLogRecord) {
  return {
    id: log.id,
    action: log.action,
    target_id: log.target_id,
    details: log.details,
    admin_email: log.admin?.email ?? null,
    created_at: log.created_at
  };
}

async function mapPage<T, U>(page: Promise<Page<T>>, map: (item: T) => U): Promise<Page<U>> {
  const { items, total } = await page;
  return { items: items.map(map), total };
}

export const adminService = {
  listCompanies: (query: ListCompaniesQuery) => mapPage(adminRepository.listCompanies(query), toCompanyDto),

  async reviewCompany(adminId: string, companyId: string, body: ReviewCompanyBody) {
    const note = body.status === 'rejected' ? body.note : undefined;
    const company = await adminRepository.reviewCompany({ adminId, companyId, status: body.status, note });

    if (!company) {
      throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');
    }

    await authUserCache.delete(companyId);

    const user = await usersRepository.findById(companyId);
    if (user) {
      await sendCompanyReviewEmail(user.email, {
        companyName: company.company_name,
        approved: body.status === 'approved',
        note
      });
    }

    return { id: company.id, verification_status: company.verification_status };
  },

  async getDocumentUrl(documentId: string): Promise<{ url: string }> {
    const document = await companyRequestsRepository.findById(documentId);
    const url = document?.storage_path
      ? await documentStorage.signedUrl(document.storage_path)
      : document?.file_url;

    if (!url) {
      throw new AppError('Document not found', 404, 'DOCUMENT_NOT_FOUND');
    }

    return { url };
  },

  listUsers: (query: ListUsersQuery) => mapPage(adminRepository.listUsers(query), toUserDto),

  async setUserStatus(adminId: string, userId: string, body: SetUserStatusBody) {
    const user = await adminRepository.setUserStatus({
      adminId,
      userId,
      status: body.status,
      reason: body.status === 'suspended' ? body.reason : undefined
    });

    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    await authUserCache.delete(userId);
    return { id: user.id, status: user.status };
  },

  listReports: (query: ListReportsQuery) => adminRepository.listReports(query),

  async resolveReport(adminId: string, reportId: string, body: ResolveReportBody) {
    const report = await adminRepository.resolveReport({ adminId, reportId, status: body.status });

    if (!report) {
      throw new AppError('Report not found', 404, 'REPORT_NOT_FOUND');
    }

    return { id: report.id, status: report.status };
  },

  listAuditLogs: (query: PageQuery) => mapPage(adminRepository.listAuditLogs(query), toAuditDto)
};
