import React, { Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { captureReferralCodeFromUrl } from './lib/revenueOrderEngine';
import { MainLayout } from './components/layout/MainLayout';
import {
  PrivateRoute,
  PrivateRoute as ProtectedRoute,
  AdminPrivateRoute,
  RoleWorkspaceGuard,
} from './components/PrivateRoute';
import { PagePlaceholder } from './components/ui/PagePlaceholder';
import { ScrollToTop } from './components/layout/ScrollToTop';
import {
  DashboardErrorBoundary,
  DashboardModuleSkeleton,
} from './components/ui/DashboardSuspense';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  fallbackTitle = 'Section Temporarily Unavailable'
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await factory();
    } catch (firstError) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        return await factory();
      } catch (error) {
        console.warn('Lazy module load fallback activated:', firstError, error);
        const FallbackComponent = (() => (
          <PagePlaceholder title={fallbackTitle} />
        )) as unknown as T;
        return { default: FallbackComponent };
      }
    }
  });
}

const CookieBanner = React.lazy(() =>
  import('./components/ui/CookieBanner')
    .then((m) => ({ default: m.CookieBanner }))
    .catch(() => ({ default: (() => null) as React.ComponentType }))
);

// Python Coding Assessment Platform Pages
const CodingHome = lazyWithRetry(() => import('./pages/coding/CodingHome'));
const StudentCodingDashboard = lazyWithRetry(() => import('./pages/coding/StudentCodingDashboard'));
const PracticeQuestionsPage = lazyWithRetry(() => import('./pages/coding/PracticeQuestionsPage'));
const ExamsListPage = lazyWithRetry(() => import('./pages/coding/ExamsListPage'));
const ExamTakePage = lazyWithRetry(() => import('./pages/coding/ExamTakePage'));
const PythonEditorPage = lazyWithRetry(() => import('./pages/coding/PythonEditorPage'));
const ResultsHistoryPage = lazyWithRetry(() => import('./pages/coding/ResultsHistoryPage'));
const ResultDetailPage = lazyWithRetry(() => import('./pages/coding/ResultDetailPage'));
const CertificatesPage = lazyWithRetry(() => import('./pages/coding/CertificatesPage'));
const VerifyCertificatePage = lazyWithRetry(() => import('./pages/coding/VerifyCertificatePage'));
const LeaderboardPage = lazyWithRetry(() => import('./pages/coding/LeaderboardPage'));
const EvaluatorLayout = lazyWithRetry(() => import('./pages/coding/EvaluatorLayout'));
const AdminCodingOverview = lazyWithRetry(() => import('./pages/admin/coding/AdminCodingOverview'));
const QuestionBankManager = lazyWithRetry(() => import('./pages/admin/coding/QuestionBankManager'));
const AssessmentManager = lazyWithRetry(() => import('./pages/admin/coding/AssessmentManager'));
const SubmissionsManager = lazyWithRetry(() => import('./pages/admin/coding/SubmissionsManager'));
const GroupsAndCertificatesManager = lazyWithRetry(() => import('./pages/admin/coding/GroupsAndCertificatesManager'));

// Lazy-loaded Unified Workspace Layouts
const AdminDashboardLayout = lazyWithRetry(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboardLayout }))
);
const DashboardLayout = lazyWithRetry(() =>
  import('./components/layout/DashboardLayout').then((m) => ({ default: m.DashboardLayout }))
);

import Home from './pages/Home';

// Main Pages
const About = lazyWithRetry(() => import('./pages/About'));
const Enquiry = lazyWithRetry(() => import('./pages/Enquiry'));
const Contact = lazyWithRetry(() => import('./pages/Contact'));
const InternshipRegistration = lazyWithRetry(() => import('./pages/InternshipRegistration'));
const Services = lazyWithRetry(() => import('./pages/Services'));
const ResearchServices = lazyWithRetry(() => import('./pages/services/Research'));
const SoftwareSolutions = lazyWithRetry(() => import('./pages/solutions/Software'));
const HardwareSolutions = lazyWithRetry(() => import('./pages/solutions/Hardware'));
const AISolutions = lazyWithRetry(() => import('./pages/solutions/AI'));
const ProjectDetail = lazyWithRetry(() => import('./pages/ProjectDetail'));
const Careers = lazyWithRetry(() => import('./pages/Careers'));
const ServiceDetail = lazyWithRetry(() => import('./pages/ServiceDetail'));
const Products = lazyWithRetry(() => import('./pages/Products'));
const ProductDetail = lazyWithRetry(() => import('./pages/ProductDetail'));
const Pricing = lazyWithRetry(() => import('./pages/Pricing'));
const DigitalStore = lazyWithRetry(() => import('./pages/DigitalStore'));
const Maintenance = lazyWithRetry(() => import('./pages/Maintenance'));
const Training = lazyWithRetry(() => import('./pages/Training'));
const Consultations = lazyWithRetry(() => import('./pages/Consultations'));
const Partners = lazyWithRetry(() => import('./pages/Partners'));
const Blog = lazyWithRetry(() => import('./pages/Blog'));
const FAQPage = lazyWithRetry(() => import('./pages/FAQPage'));
const Privacy = lazyWithRetry(() => import('./pages/Privacy'));
const Terms = lazyWithRetry(() => import('./pages/Terms'));
const EditorialPolicy = lazyWithRetry(() => import('./pages/EditorialPolicy'));
const PublicProfile = lazyWithRetry(() => import('./pages/PublicProfile'));

// Auth Pages
const Login = lazyWithRetry(() => import('./pages/auth/Login'));
const Register = lazyWithRetry(() => import('./pages/auth/Register'));
const VerifyEmail = lazyWithRetry(() => import('./pages/auth/VerifyEmail'));
const Setup = lazyWithRetry(() => import('./pages/auth/Setup'));
const ForgotPassword = lazyWithRetry(() => import('./pages/auth/ForgotPassword'));
const Unauthorized = lazyWithRetry(() => import('./pages/auth/Unauthorized'));

// Dashboard
const Dashboard = lazyWithRetry(() => import('./pages/dashboard/Dashboard'));

// Admin Pages
const AdminDashboard = lazyWithRetry(() => import('./pages/admin/Dashboard'));
const AdminEmployees = lazyWithRetry(() => import('./pages/admin/Employees'));
const AdminEnquiries = lazyWithRetry(() => import('./pages/admin/Enquiries'));
const AdminProjects = lazyWithRetry(() => import('./pages/admin/Projects'));
const AdminInternships = lazyWithRetry(() => import('./pages/admin/Internships'));
const AdminClients = lazyWithRetry(() => import('./pages/admin/Clients'));
const AdminAudit = lazyWithRetry(() => import('./pages/admin/Audit'));
const AdminContent = lazyWithRetry(() => import('./pages/admin/Content'));
const AdminUsers = lazyWithRetry(() => import('./pages/admin/Users'));
const AdminDocuments = lazyWithRetry(() => import('./pages/admin/Documents'));
const AdminPayments = lazyWithRetry(() => import('./pages/admin/Payments'));
const AdminDepartments = lazyWithRetry(() => import('./pages/admin/Departments'));
const AdminMentors = lazyWithRetry(() => import('./pages/admin/Mentors'));
const AdminCandidates = lazyWithRetry(() => import('./pages/admin/Candidates'));
const AdminInterns = lazyWithRetry(() => import('./pages/admin/Interns'));
const AdminAttendance = lazyWithRetry(() => import('./pages/admin/Attendance'));
const AdminLeaves = lazyWithRetry(() => import('./pages/admin/Leaves'));
const AdminVendors = lazyWithRetry(() => import('./pages/admin/Vendors'));
const AdminAnnouncements = lazyWithRetry(() => import('./pages/admin/Announcements'));
const AdminNotifications = lazyWithRetry(() => import('./pages/admin/Notifications'));
const AdminReports = lazyWithRetry(() => import('./pages/admin/Reports'));
const AdminSubscriptions = lazyWithRetry(() => import('./pages/admin/Subscriptions'));
const AdminRevenueHub = lazyWithRetry(() => import('./pages/admin/RevenueHub'));
const AdminAutomation = lazyWithRetry(() => import('./pages/admin/Automation'));
const AdminResourceControl = lazyWithRetry(() => import('./pages/admin/ResourceControl'));
const AdminSettings = lazyWithRetry(() => import('./pages/admin/Settings'));
const AdminPermissions = lazyWithRetry(() => import('./components/PermissionConfiguration'));

function ReferralTracker() {
  const location = useLocation();
  useEffect(() => {
    captureReferralCodeFromUrl(location.search);
  }, [location.search]);
  return null;
}

const PageLoader = () => (
  <div className="min-h-[60vh] bg-slate-50/50 dark:bg-slate-950/50 p-4 sm:p-6">
    <div className="max-w-7xl mx-auto">
      <DashboardModuleSkeleton variant="page" label="Loading page content..." />
    </div>
  </div>
);

export function AppRouter() {
  return (
    <>
      <ScrollToTop />
      <ReferralTracker />
      <DashboardErrorBoundary moduleName="Application View">
        <Suspense fallback={<PageLoader />}>
          <Routes>
          {/* Admin Routes protected by AdminPrivateRoute guard */}
          <Route
            path="/admin"
            element={
              <AdminPrivateRoute>
                <AdminDashboardLayout />
              </AdminPrivateRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="reports" element={<AdminReports />} />
            <Route path="audit" element={<AdminAudit />} />
            <Route path="content" element={<AdminContent />} />
            <Route path="users" element={<AdminUsers />} />
            
            <Route path="departments" element={<AdminDepartments />} />
            <Route path="employees" element={<AdminEmployees />} />
            <Route path="mentors" element={<AdminMentors />} />
            
            <Route path="enquiries" element={<AdminEnquiries />} />
            <Route path="clients" element={<AdminClients />} />
            <Route path="projects" element={<AdminProjects />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="revenue" element={<AdminRevenueHub />} />
            <Route path="subscriptions" element={<AdminSubscriptions />} />
            
            <Route path="internships" element={<AdminInternships />} />
            <Route path="candidates" element={<AdminCandidates />} />
            <Route path="interns" element={<AdminInterns />} />
            
            <Route path="attendance" element={<AdminAttendance />} />
            <Route path="leaves" element={<AdminLeaves />} />
            <Route path="documents" element={<AdminDocuments />} />
            <Route path="vendors" element={<AdminVendors />} />
            
            <Route path="announcements" element={<AdminAnnouncements />} />
            <Route path="notifications" element={<AdminNotifications />} />

            <Route path="coding-assessments" element={<AdminCodingOverview />} />
            <Route path="coding-assessments/questions" element={<QuestionBankManager />} />
            <Route path="coding-assessments/assessments" element={<AssessmentManager />} />
            <Route path="coding-assessments/submissions" element={<SubmissionsManager />} />
            <Route path="coding-assessments/groups" element={<GroupsAndCertificatesManager />} />
            <Route path="coding-assessments/certificates" element={<GroupsAndCertificatesManager />} />
            <Route path="coding-assessments/audit-logs" element={<GroupsAndCertificatesManager />} />
            
            <Route path="automation" element={<AdminAutomation />} />
            <Route path="resources" element={<AdminResourceControl />} />
            <Route path="permissions" element={<AdminPermissions />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>

          {/* Protected User Workspace Routes (Client, Employee, Mentor, Intern, Candidate) */}
          <Route
            path="/dashboard"
            element={
              <PrivateRoute>
                <DashboardLayout />
              </PrivateRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route
              path="client/*"
              element={
                <RoleWorkspaceGuard requiredRole="CLIENT">
                  <Dashboard forcedRole="CLIENT" />
                </RoleWorkspaceGuard>
              }
            />
            <Route
              path="employee/*"
              element={
                <RoleWorkspaceGuard requiredRole="EMPLOYEE">
                  <Dashboard forcedRole="EMPLOYEE" />
                </RoleWorkspaceGuard>
              }
            />
            <Route
              path="mentor/*"
              element={
                <RoleWorkspaceGuard requiredRole="MENTOR">
                  <Dashboard forcedRole="MENTOR" />
                </RoleWorkspaceGuard>
              }
            />
            <Route
              path="student/*"
              element={
                <RoleWorkspaceGuard requiredRole="INTERN_STUDENT">
                  <Dashboard forcedRole="INTERN_STUDENT" />
                </RoleWorkspaceGuard>
              }
            />
            <Route
              path="intern/*"
              element={
                <RoleWorkspaceGuard requiredRole="INTERN_STUDENT">
                  <Dashboard forcedRole="INTERN_STUDENT" />
                </RoleWorkspaceGuard>
              }
            />
            <Route path="*" element={<Dashboard />} />
          </Route>

          {/* Evaluator / Mentor Coding Assessment Studio */}
          <Route path="/evaluator/coding-assessments" element={
            <ProtectedRoute allowedRoles={['MENTOR', 'ADMINISTRATOR']}>
              <EvaluatorLayout />
            </ProtectedRoute>
          }>
            <Route index element={<AdminCodingOverview />} />
            <Route path="questions" element={<QuestionBankManager />} />
            <Route path="assessments" element={<AssessmentManager />} />
            <Route path="submissions" element={<SubmissionsManager />} />
            <Route path="groups" element={<GroupsAndCertificatesManager />} />
          </Route>

          {/* Fullscreen Exam Taking Route (outside MainLayout chrome) */}
          <Route path="/coding-assessment/exams/:examId" element={
            <ProtectedRoute>
              <ExamTakePage />
            </ProtectedRoute>
          } />
          {/* Main Application Routes */}
          <Route path="/" element={<MainLayout />}>
            <Route index element={<Home />} />
            <Route path="about" element={<About />} />
            <Route path="services" element={<Services />} />
            <Route path="services/research" element={<ResearchServices />} />
            <Route path="services/:slug" element={<ServiceDetail />} />
            <Route path="products" element={<Products />} />
            <Route path="products/:slug" element={<ProductDetail />} />
            <Route path="pricing" element={<Pricing />} />
            <Route path="digital-store" element={<DigitalStore />} />
            <Route path="maintenance" element={<Maintenance />} />
            <Route path="training" element={<Training />} />
            <Route path="consultations" element={<Consultations />} />
            <Route path="partners" element={<Partners />} />
            <Route path="blog" element={<Blog />} />
            <Route path="blog/:slug" element={<Blog />} />
            <Route path="faq" element={<FAQPage />} />
            <Route path="solutions/software" element={<SoftwareSolutions />} />
            <Route path="solutions/hardware" element={<HardwareSolutions />} />
            <Route path="solutions/ai-ml" element={<AISolutions />} />
            <Route path="internships" element={<Careers defaultType="internship" />} />
            <Route path="internships/apply" element={<InternshipRegistration />} />
            <Route path="projects" element={<Navigate to="/blog?tab=projects" replace />} />
            <Route path="portfolio" element={<Navigate to="/blog?tab=projects" replace />} />
            <Route path="projects/:slug" element={<ProjectDetail />} />
            <Route path="careers" element={<Careers />} />
            <Route path="career" element={<Careers />} />
            <Route path="contact" element={<Contact />} />
            <Route path="enquiry" element={<Enquiry />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="privacy-policy" element={<Privacy />} />
            <Route path="terms" element={<Terms />} />
            <Route path="terms-of-service" element={<Terms />} />
            <Route path="refund-policy" element={<Terms />} />
            <Route path="editorial-policy" element={<EditorialPolicy />} />
            <Route path="profile/:slug" element={<PublicProfile />} />
            
            {/* Auth Routes */}
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="signup" element={<Register />} />
            <Route path="verify-email" element={<VerifyEmail />} />
            <Route path="setup" element={<Setup />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="unauthorized" element={<Unauthorized />} />
            
            {/* Python Coding Assessment Platform Routes */}
            <Route path="coding-assessment" element={<CodingHome />} />
            <Route path="coding-assessment/editor" element={<PythonEditorPage />} />
            <Route path="coding-assessment/practice" element={<PracticeQuestionsPage />} />
            <Route path="coding-assessment/dashboard" element={
              <ProtectedRoute>
                <StudentCodingDashboard />
              </ProtectedRoute>
            } />
            <Route path="coding-assessment/exams" element={
              <ProtectedRoute>
                <ExamsListPage />
              </ProtectedRoute>
            } />
            <Route path="coding-assessment/results" element={
              <ProtectedRoute>
                <ResultsHistoryPage />
              </ProtectedRoute>
            } />
            <Route path="coding-assessment/results/:resultId" element={
              <ProtectedRoute>
                <ResultDetailPage />
              </ProtectedRoute>
            } />
            <Route path="coding-assessment/certificates" element={
              <ProtectedRoute>
                <CertificatesPage />
              </ProtectedRoute>
            } />
            <Route path="coding-assessment/leaderboard" element={
              <ProtectedRoute>
                <LeaderboardPage />
              </ProtectedRoute>
            } />

            {/* Public Certificate Verification */}
            <Route path="verify-certificate" element={<VerifyCertificatePage />} />
            <Route path="verify-certificate/:certificateId" element={<VerifyCertificatePage />} />
            
            <Route path="*" element={<PagePlaceholder title="Page Not Found" />} />
          </Route>
        </Routes>
        </Suspense>
      </DashboardErrorBoundary>
      <Suspense fallback={null}>
        <CookieBanner />
      </Suspense>
    </>
  );
}
