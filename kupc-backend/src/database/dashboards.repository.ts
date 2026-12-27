import { supabaseAdmin } from '../config/supabase';

export type StudentDashboardRecord = {
  resume_score: number | null;
  match_count: number;
  liked_count: number;
  saved_count: number;
  unread_messages: number;
};

export type CompanyDashboardRecord = {
  open_jobs: number;
  draft_jobs: number;
  interested_students: number;
  match_count: number;
  unread_messages: number;
  jobs: {
    id: string;
    title: string;
    status: string;
    created_at: string;
    interested: number;
    matched: number;
  }[];
};

export type AdminOverviewRecord = {
  students: number;
  companies: number;
  pending_companies: number;
  suspended_users: number;
  open_jobs: number;
  likes: number;
  matches: number;
  messages: number;
  open_reports: number;
  top_skills: { name: string; count: number }[];
};

export type DailyActivityRecord = {
  day: string;
  signups: number;
  active_users: number;
  likes: number;
  matches: number;
  messages: number;
};

async function callRpc<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabaseAdmin.rpc(name, params);

  if (error) {
    throw error;
  }

  return data as T;
}

export const dashboardsRepository = {
  student: (studentId: string) =>
    callRpc<StudentDashboardRecord>('student_dashboard', { p_student_id: studentId }),

  company: (companyId: string) =>
    callRpc<CompanyDashboardRecord>('company_dashboard', { p_company_id: companyId }),

  adminOverview: () => callRpc<AdminOverviewRecord>('admin_overview'),

  adminDailyActivity: (days: number) =>
    callRpc<DailyActivityRecord[]>('admin_daily_activity', { p_days: days })
};
