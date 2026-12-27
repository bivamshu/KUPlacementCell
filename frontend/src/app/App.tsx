import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { RequireAuth, RequireGuest } from './guards';
import { AppShell } from './layout/AppShell';
import { screensForRole, toUiRole } from '../lib/auth/roleMap';
import { useAuth } from '../lib/auth';
import { LandingPage } from './screens/LandingPage';
import { LoginPage } from './screens/auth/LoginPage';
import { RegisterStudentPage } from './screens/auth/RegisterStudentPage';
import { RegisterCompanyPage } from './screens/auth/RegisterCompanyPage';
import { VerifyOtpPage } from './screens/auth/VerifyOtpPage';
import { AdminLoginPage } from './screens/auth/AdminLoginPage';
import { ForgotPasswordPage } from './screens/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './screens/auth/ResetPasswordPage';
import { PrivacyPage } from './screens/PrivacyPage';
import type { ScreenId } from './nav';

// Loaded on demand, so visitors only download the pages they open.
const StudentProfilePage = lazy(() => import('./screens/StudentProfilePage').then((module) => ({ default: module.StudentProfilePage })));
const CompanyProfilePage = lazy(() => import('./screens/CompanyProfilePage').then((module) => ({ default: module.CompanyProfilePage })));
const ResumeAnalyzerPage = lazy(() => import('./screens/ResumeAnalyzerPage').then((module) => ({ default: module.ResumeAnalyzerPage })));
const DiscoverPage = lazy(() => import('./screens/DiscoverPage').then((module) => ({ default: module.DiscoverPage })));
const JobPostPage = lazy(() => import('./screens/JobPostPage').then((module) => ({ default: module.JobPostPage })));
const CompanyJobsPage = lazy(() => import('./screens/CompanyJobsPage').then((module) => ({ default: module.CompanyJobsPage })));
const SavedJobsPage = lazy(() => import('./screens/SavedJobsPage').then((module) => ({ default: module.SavedJobsPage })));
const JobDetailPage = lazy(() => import('./screens/JobDetailPage').then((module) => ({ default: module.JobDetailPage })));
const CompanyPublicPage = lazy(() => import('./screens/CompanyPublicPage').then((module) => ({ default: module.CompanyPublicPage })));
const CompanyInterestPage = lazy(() => import('./screens/CompanyInterestPage').then((module) => ({ default: module.CompanyInterestPage })));
const MatchesPage = lazy(() => import('./screens/MatchesPage').then((module) => ({ default: module.MatchesPage })));
const ChatPage = lazy(() => import('./screens/ChatPage').then((module) => ({ default: module.ChatPage })));
const NotificationsPage = lazy(() => import('./screens/NotificationsPage').then((module) => ({ default: module.NotificationsPage })));
const SettingsPage = lazy(() => import('./screens/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const StudentDashboard = lazy(() => import('./screens/StudentDashboard').then((module) => ({ default: module.StudentDashboard })));
const CompanyDashboard = lazy(() => import('./screens/CompanyDashboard').then((module) => ({ default: module.CompanyDashboard })));
const AdminOverviewPage = lazy(() => import('./screens/admin/AdminOverviewPage').then((module) => ({ default: module.AdminOverviewPage })));
const AnalyticsPage = lazy(() => import('./screens/admin/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage })));
const CompanyApprovalPage = lazy(() => import('./screens/admin/CompanyApprovalPage').then((module) => ({ default: module.CompanyApprovalPage })));
const UsersPage = lazy(() => import('./screens/admin/UsersPage').then((module) => ({ default: module.UsersPage })));
const ReportsPage = lazy(() => import('./screens/admin/ReportsPage').then((module) => ({ default: module.ReportsPage })));
const AuditLogPage = lazy(() => import('./screens/admin/AuditLogPage').then((module) => ({ default: module.AuditLogPage })));

function RoleGate({ screen, children }: { screen: ScreenId; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!screensForRole(toUiRole(user.role)).has(screen)) {
    return <Navigate to="/app/dashboard" replace />;
  }
  return <>{children}</>;
}

function DashboardRoute() {
  const { user } = useAuth();
  if (user?.role === 'STUDENT') return <StudentDashboard />;
  if (user?.role === 'COMPANY') return <CompanyDashboard />;
  return <AdminOverviewPage />;
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <RequireGuest>
            <LandingPage />
          </RequireGuest>
        }
      />
      <Route
        path="/login"
        element={
          <RequireGuest>
            <LoginPage />
          </RequireGuest>
        }
      />
      <Route
        path="/login/admin"
        element={
          <RequireGuest>
            <AdminLoginPage />
          </RequireGuest>
        }
      />
      <Route
        path="/register/student"
        element={
          <RequireGuest>
            <RegisterStudentPage />
          </RequireGuest>
        }
      />
      <Route
        path="/register/company"
        element={
          <RequireGuest>
            <RegisterCompanyPage />
          </RequireGuest>
        }
      />
      <Route
        path="/verify-otp"
        element={
          <RequireGuest>
            <VerifyOtpPage />
          </RequireGuest>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <RequireGuest>
            <ForgotPasswordPage />
          </RequireGuest>
        }
      />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />

      <Route element={<RequireAuth />}>
        <Route path="/app" element={<AppShell />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DashboardRoute />} />
          <Route
            path="discover"
            element={
              <RoleGate screen="discover">
                <DiscoverPage />
              </RoleGate>
            }
          />
          <Route
            path="matches"
            element={
              <RoleGate screen="matches">
                <MatchesPage />
              </RoleGate>
            }
          />
          <Route
            path="chat/:conversationId?"
            element={
              <RoleGate screen="chat">
                <ChatPage />
              </RoleGate>
            }
          />
          <Route
            path="resume"
            element={
              <RoleGate screen="resume">
                <ResumeAnalyzerPage />
              </RoleGate>
            }
          />
          <Route
            path="saved"
            element={
              <RoleGate screen="saved">
                <SavedJobsPage />
              </RoleGate>
            }
          />
          <Route
            path="jobs/:jobId"
            element={
              <RoleGate screen="discover">
                <JobDetailPage />
              </RoleGate>
            }
          />
          <Route
            path="companies/:companyId"
            element={
              <RoleGate screen="discover">
                <CompanyPublicPage />
              </RoleGate>
            }
          />
          <Route
            path="profile"
            element={
              <RoleGate screen="profile">
                <StudentProfilePage />
              </RoleGate>
            }
          />
          <Route
            path="company-profile"
            element={
              <RoleGate screen="company-profile">
                <CompanyProfilePage />
              </RoleGate>
            }
          />
          <Route
            path="job-post"
            element={
              <RoleGate screen="job-post">
                <CompanyJobsPage />
              </RoleGate>
            }
          />
          <Route
            path="job-post/new"
            element={
              <RoleGate screen="job-post">
                <JobPostPage />
              </RoleGate>
            }
          />
          <Route
            path="job-post/:jobId"
            element={
              <RoleGate screen="job-post">
                <JobPostPage />
              </RoleGate>
            }
          />
          <Route
            path="applicants"
            element={
              <RoleGate screen="applicants">
                <CompanyInterestPage />
              </RoleGate>
            }
          />
          <Route
            path="analytics"
            element={
              <RoleGate screen="analytics">
                <AnalyticsPage />
              </RoleGate>
            }
          />
          <Route
            path="company-approval"
            element={
              <RoleGate screen="company-approval">
                <CompanyApprovalPage />
              </RoleGate>
            }
          />
          <Route
            path="users"
            element={
              <RoleGate screen="users">
                <UsersPage />
              </RoleGate>
            }
          />
          <Route
            path="reports"
            element={
              <RoleGate screen="reports">
                <ReportsPage />
              </RoleGate>
            }
          />
          <Route
            path="audit-log"
            element={
              <RoleGate screen="audit-log">
                <AuditLogPage />
              </RoleGate>
            }
          />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
