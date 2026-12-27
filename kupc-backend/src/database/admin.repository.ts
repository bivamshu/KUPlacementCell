import { supabaseAdmin } from '../config/supabase';
import type { Role } from '../modules/auth/auth.constants';
import type { CompanyRecord } from './companies.repository';
import type { CompanyRequestRecord } from './companyRequests.repository';
import type { ReportRecord, ReportStatus } from './reports.repository';
import type { UserRecord } from './users.repository';

export type Page<T> = { items: T[]; total: number };

export type AdminCompanyRecord = CompanyRecord & {
  users: { email: string; status: string } | null;
  company_verification_requests: CompanyRequestRecord[];
};

export type AdminUserRecord = UserRecord & {
  students: { full_name: string } | null;
  companies: { company_name: string; verification_status: string } | null;
};

type ReportParty = Pick<UserRecord, 'id' | 'email' | 'role' | 'status'>;

export type AdminReportRecord = ReportRecord & {
  reviewed_at: string | null;
  reporter: ReportParty | null;
  target: ReportParty | null;
};

export type AuditLogRecord = {
  id: string;
  admin_id: string | null;
  action: string;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
  admin: { email: string } | null;
};

type PageInput = { limit: number; offset: number };

/** The admin_* SQL functions return zero rows when the target does not exist. */
async function callAdminRpc<T>(name: string, params: Record<string, unknown>): Promise<T | null> {
  const { data, error } = await supabaseAdmin.rpc(name, params);

  if (error) {
    throw error;
  }

  return ((data ?? []) as T[])[0] ?? null;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export const adminRepository = {
  async listCompanies(
    input: PageInput & { status?: CompanyRecord['verification_status'] }
  ): Promise<Page<AdminCompanyRecord>> {
    let query = supabaseAdmin
      .from('companies')
      .select('*, users(email, status), company_verification_requests(*)', { count: 'exact' })
      // Oldest first: the review queue should be worked in order.
      .order('created_at', { ascending: true })
      .order('id')
      .range(input.offset, input.offset + input.limit - 1);

    if (input.status) query = query.eq('verification_status', input.status);

    const { data, error, count } = await query;

    if (error) {
      throw error;
    }

    return { items: (data ?? []) as unknown as AdminCompanyRecord[], total: count ?? 0 };
  },

  async listUsers(
    input: PageInput & { role?: Role; status?: UserRecord['status']; q?: string }
  ): Promise<Page<AdminUserRecord>> {
    let query = supabaseAdmin
      .from('users')
      .select('*, students(full_name), companies(company_name, verification_status)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id')
      .range(input.offset, input.offset + input.limit - 1);

    if (input.role) query = query.eq('role', input.role);
    if (input.status) query = query.eq('status', input.status);
    if (input.q) query = query.ilike('email', `%${escapeLike(input.q)}%`);

    const { data, error, count } = await query;

    if (error) {
      throw error;
    }

    return { items: (data ?? []) as unknown as AdminUserRecord[], total: count ?? 0 };
  },

  async listReports(input: PageInput & { status?: ReportStatus }): Promise<Page<AdminReportRecord>> {
    let query = supabaseAdmin
      .from('reports')
      .select(
        '*, reporter:users!reports_reporter_id_fkey(id, email, role, status), target:users!reports_target_user_id_fkey(id, email, role, status)',
        { count: 'exact' }
      )
      .order('created_at', { ascending: true })
      .order('id')
      .range(input.offset, input.offset + input.limit - 1);

    if (input.status) query = query.eq('status', input.status);

    const { data, error, count } = await query;

    if (error) {
      throw error;
    }

    return { items: (data ?? []) as unknown as AdminReportRecord[], total: count ?? 0 };
  },

  async listAuditLogs(input: PageInput): Promise<Page<AuditLogRecord>> {
    const { data, error, count } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('*, admin:users(email)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id')
      .range(input.offset, input.offset + input.limit - 1);

    if (error) {
      throw error;
    }

    return { items: (data ?? []) as unknown as AuditLogRecord[], total: count ?? 0 };
  },

  reviewCompany: (input: { adminId: string; companyId: string; status: 'approved' | 'rejected'; note?: string }) =>
    callAdminRpc<CompanyRecord>('admin_review_company', {
      p_admin_id: input.adminId,
      p_company_id: input.companyId,
      p_status: input.status,
      p_note: input.note ?? null
    }),

  setUserStatus: (input: { adminId: string; userId: string; status: 'active' | 'suspended'; reason?: string }) =>
    callAdminRpc<UserRecord>('admin_set_user_status', {
      p_admin_id: input.adminId,
      p_user_id: input.userId,
      p_status: input.status,
      p_reason: input.reason ?? null
    }),

  resolveReport: (input: { adminId: string; reportId: string; status: 'reviewed' | 'dismissed' }) =>
    callAdminRpc<ReportRecord>('admin_resolve_report', {
      p_admin_id: input.adminId,
      p_report_id: input.reportId,
      p_status: input.status
    })
};
