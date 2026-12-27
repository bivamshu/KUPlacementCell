import { apiRequest } from './client';
import type { CompanyDashboardDto, StudentDashboardDto } from './types';

export const dashboardApi = {
  student() {
    return apiRequest<StudentDashboardDto>('/dashboard/student');
  },

  company() {
    return apiRequest<CompanyDashboardDto>('/dashboard/company');
  },
};
