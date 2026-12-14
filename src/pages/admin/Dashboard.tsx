import React, { useMemo } from 'react';
import {
  Users,
  Briefcase,
  MessageSquare,
  GraduationCap,
  Clock,
  AlertCircle,
  FileText,
  TrendingUp,
  IndianRupee,
  Wallet,
  Receipt,
  Repeat,
  Target,
  CheckCircle2,
  UserCheck,
  BellRing,
  Cpu,
  ArrowRight,
  Gauge,
  ShoppingBag,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { useAuth } from '../../contexts/AuthContext';
import { useRBAC } from '../../contexts/RBACContext';
import { useWebsiteSettings } from '../../contexts/WebsiteSettingsContext';
import { CanonicalRole, normalizeToCanonicalRole } from '../../lib/rbac';
import { RoleGreetingHeader } from '../../components/dashboard/RoleGreetingHeader';
import {
  DashboardModuleSkeleton,
  DashboardSuspense,
} from '../../components/ui/DashboardSuspense';
import {
  prefetchSidebarTarget,
  useAdminEnquiries,
  useAdminOverview,
  useAdminPayments,
  useAdminProjects,
  useAdminTasks,
  useAdminUsers,
} from '../../hooks/useDashboardQueries';
import {
  useAdminExpenses,
  useAdminInternshipApplications,
  useAdminInvoices,
  useAdminPayrollRecords,
  useAdminSubscriptions,
} from '../../hooks/useBusinessAutomationQueries';
import {
  computeBusinessControlMetrics,
  evaluateAutomationAlerts,
} from '../../lib/businessAutomationEngine';
import { getLocalQuotaCounters } from '../../lib/resourceQuotaTracker';
import { useAdminProductOrders } from '../../hooks/useRevenueQueries';
import { computeRevenueByStream } from '../../lib/revenueOrderEngine';
import { Payment } from '../../types';

const WorkspaceGuide = React.lazy(() =>
  import('../../components/dashboard/WorkspaceGuide').then((m) => ({ default: m.WorkspaceGuide }))
);
const StructuredOperationsPipeline = React.lazy(() =>
  import('../../components/dashboard/StructuredOperationsPipeline').then((m) => ({
    default: m.StructuredOperationsPipeline,
  }))
);
const RBACManagement = React.lazy(() =>
  import('../../components/admin/RBACManagement').then((m) => ({ default: m.RBACManagement }))
);
const SystemInsights = React.lazy(() =>
  import('../../components/SystemInsights').then((m) => ({ default: m.SystemInsights }))
);
const UserActivity = React.lazy(() =>
  import('../../components/UserActivity').then((m) => ({ default: m.UserActivity }))
);
const UserManagement = React.lazy(() =>
  import('../../components/UserManagement').then((m) => ({ default: m.UserManagement }))
);
const ProjectTracker = React.lazy(() =>
  import('../../components/dashboard/ProjectTracker').then((m) => ({ default: m.ProjectTracker }))
);

function formatINR(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`;
}

export default function AdminDashboard() {
  const { currentUser, userProfile } = useAuth();
  const { activeRole, simulatedRole } = useRBAC();
  const { settings } = useWebsiteSettings();

  const effectiveRole: CanonicalRole =
    activeRole || normalizeToCanonicalRole(userProfile?.role);
  const isAdminView = effectiveRole === 'ADMIN';
  const displayName =
    userProfile?.firstName || userProfile?.lastName
      ? `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim()
      : currentUser?.email || undefined;

  const isSignedIn = Boolean(currentUser?.uid);
  const { data, isLoading: loading } = useAdminOverview(isSignedIn);

  // Live Firestore datasets powering Module 1 (Business Control Centre)
  const { data: allUsers = [] } = useAdminUsers(isSignedIn && isAdminView);
  const { data: allProjects = [] } = useAdminProjects(isSignedIn && isAdminView);
  const { data: allEnquiries = [] } = useAdminEnquiries(isSignedIn && isAdminView);
  const { data: rawPayments = [] } = useAdminPayments(isSignedIn && isAdminView);
  const { data: allTasks = [] } = useAdminTasks(300, isSignedIn && isAdminView);
  const { data: allInvoices = [] } = useAdminInvoices(isSignedIn && isAdminView);
  const { data: allExpenses = [] } = useAdminExpenses(isSignedIn && isAdminView);
  const { data: allPayroll = [] } = useAdminPayrollRecords(isSignedIn && isAdminView);
  const { data: allSubscriptions = [] } = useAdminSubscriptions(isSignedIn && isAdminView);
  const { data: allInternApps = [] } = useAdminInternshipApplications(isSignedIn && isAdminView);
  const { data: allProductOrders = [] } = useAdminProductOrders(isSignedIn && isAdminView);

  const payments = rawPayments as Payment[];
  const pendingOrdersCount = useMemo(
    () =>
      allProductOrders.filter(
        (o) => o.status === 'payment_submitted' || o.status === 'pending_payment'
      ).length,
    [allProductOrders]
  );
  const totalStreamVerifiedRevenue = useMemo(
    () =>
      computeRevenueByStream(payments, allProductOrders).reduce(
        (sum, s) => sum + s.verifiedRevenue,
        0
      ),
    [payments, allProductOrders]
  );

  const controlMetrics = useMemo(
    () =>
      computeBusinessControlMetrics({
        enquiries: allEnquiries,
        users: allUsers,
        projects: allProjects,
        payments,
        invoices: allInvoices,
        expenses: allExpenses,
        payrollRecords: allPayroll,
        subscriptions: allSubscriptions,
        internshipApplications: allInternApps,
      }),
    [
      allEnquiries,
      allUsers,
      allProjects,
      payments,
      allInvoices,
      allExpenses,
      allPayroll,
      allSubscriptions,
      allInternApps,
    ]
  );

  const liveAlerts = useMemo(
    () =>
      isAdminView
        ? evaluateAutomationAlerts({
            enquiries: allEnquiries,
            invoices: allInvoices,
            payments,
            tasks: allTasks,
            subscriptions: allSubscriptions,
            payrollRecords: allPayroll,
            quotaCounters: getLocalQuotaCounters(),
          })
        : [],
    [isAdminView, allEnquiries, allInvoices, payments, allTasks, allSubscriptions, allPayroll]
  );

  const stats = data?.stats || {
    employees: 0,
    activeEmployees: 0,
    interns: 0,
    mentors: 0,
    clients: 0,
    activeProjects: 0,
    totalProjects: 0,
    pendingEnquiries: 0,
    internApplications: 0,
    pendingPayments: 0,
  };
  const activities = data?.activities || [];
  const tasks = data?.tasks || [];

  const statCardsByRole: Record<
    CanonicalRole,
    Array<{
      name: string;
      value: string | number;
      subtitle: string;
      icon: typeof Users;
      iconBg: string;
      iconColor: string;
      link: string;
    }>
  > = {
    ADMIN: [
      {
        name: 'Total Verified Revenue',
        value: formatINR(controlMetrics.totalVerifiedRevenue),
        subtitle: 'Admin-verified settlements only',
        icon: IndianRupee,
        iconBg: 'bg-emerald-600/10',
        iconColor: 'text-emerald-600 dark:text-emerald-400',
        link: '/admin/payments',
      },
      {
        name: 'Outstanding Invoices',
        value: formatINR(controlMetrics.outstandingInvoices),
        subtitle: `${controlMetrics.outstandingInvoiceCount} unpaid invoice(s)`,
        icon: Receipt,
        iconBg: 'bg-amber-500/10',
        iconColor: 'text-amber-600 dark:text-amber-400',
        link: '/admin/payments',
      },
      {
        name: 'Business Expenses',
        value: formatINR(controlMetrics.businessExpenses),
        subtitle: `Incl. ${formatINR(controlMetrics.payrollDisbursed)} paid payroll`,
        icon: Wallet,
        iconBg: 'bg-rose-500/10',
        iconColor: 'text-rose-600 dark:text-rose-400',
        link: '/admin/payments',
      },
      {
        name: 'Net Profit',
        value: formatINR(controlMetrics.netProfit),
        subtitle: 'Verified revenue minus expenses',
        icon: TrendingUp,
        iconBg: controlMetrics.netProfit >= 0 ? 'bg-emerald-600/10' : 'bg-rose-600/10',
        iconColor:
          controlMetrics.netProfit >= 0
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-rose-600 dark:text-rose-400',
        link: '/admin/reports',
      },
      {
        name: 'Monthly Recurring Revenue',
        value: formatINR(controlMetrics.monthlyRecurringRevenue),
        subtitle: `${controlMetrics.activeSubscriptions} active subscription(s)`,
        icon: Repeat,
        iconBg: 'bg-indigo-600/10',
        iconColor: 'text-indigo-600 dark:text-indigo-400',
        link: '/admin/subscriptions',
      },
      {
        name: 'Total Enquiries',
        value: controlMetrics.totalEnquiries,
        subtitle: `${controlMetrics.qualifiedLeads} qualified leads`,
        icon: MessageSquare,
        iconBg: 'bg-blue-600/10',
        iconColor: 'text-blue-600 dark:text-blue-400',
        link: '/admin/enquiries',
      },
      {
        name: 'Sales Conversion Rate',
        value: `${controlMetrics.salesConversionRate}%`,
        subtitle: `${controlMetrics.convertedCustomers} converted customer(s)`,
        icon: Target,
        iconBg: 'bg-[#101828]',
        iconColor: 'text-[#F5B800]',
        link: '/admin/enquiries',
      },
      {
        name: 'Active / Completed Projects',
        value: `${controlMetrics.activeProjects} / ${controlMetrics.completedProjects}`,
        subtitle: `${allProjects.length} total portfolio records`,
        icon: Briefcase,
        iconBg: 'bg-teal-600/10',
        iconColor: 'text-teal-600 dark:text-teal-400',
        link: '/admin/projects',
      },
      {
        name: 'Employee Count',
        value: controlMetrics.employeeCount,
        subtitle: `${controlMetrics.activeEmployeeCount} active staff & mentors`,
        icon: UserCheck,
        iconBg: 'bg-[#101828]',
        iconColor: 'text-[#F5B800]',
        link: '/admin/employees',
      },
      {
        name: 'Internship Applications',
        value: controlMetrics.internshipApplications,
        subtitle: `${controlMetrics.internCount} enrolled interns`,
        icon: GraduationCap,
        iconBg: 'bg-purple-600/10',
        iconColor: 'text-purple-600 dark:text-purple-400',
        link: '/admin/candidates',
      },
      {
        name: 'Qualified Leads',
        value: controlMetrics.qualifiedLeads,
        subtitle: 'Qualified, quoted & negotiation',
        icon: CheckCircle2,
        iconBg: 'bg-cyan-600/10',
        iconColor: 'text-cyan-600 dark:text-cyan-400',
        link: '/admin/enquiries',
      },
      {
        name: 'Pending Payment Proofs',
        value: controlMetrics.pendingPaymentsCount,
        subtitle: 'Require manual admin verification',
        icon: FileText,
        iconBg: 'bg-orange-500/10',
        iconColor: 'text-orange-600 dark:text-orange-400',
        link: '/admin/payments',
      },
    ],
    MENTOR: [
      { name: 'Assigned Cohort Interns', value: stats.interns, subtitle: 'Active trainees', icon: GraduationCap, iconBg: 'bg-[#101828]', iconColor: 'text-[#F5B800]', link: '/admin/interns' },
      { name: 'Pending Applications', value: stats.internApplications, subtitle: 'Awaiting review', icon: Users, iconBg: 'bg-[#1570EF]/10', iconColor: 'text-[#1570EF]', link: '/admin/candidates' },
      { name: 'Active Projects', value: stats.activeProjects, subtitle: `${stats.totalProjects} total`, icon: Briefcase, iconBg: 'bg-[#16A36A]/10', iconColor: 'text-[#16A36A]', link: '/admin/projects' },
      { name: 'Tasks Under Review', value: tasks.filter((t) => t.status === 'REVIEW').length, subtitle: `${tasks.length} tracked`, icon: Clock, iconBg: 'bg-[#F79009]/10', iconColor: 'text-[#F79009]', link: '/admin/reports' },
    ],
    EMPLOYEE: [
      { name: 'Active Projects', value: stats.activeProjects, subtitle: `${stats.totalProjects} total`, icon: Briefcase, iconBg: 'bg-[#16A36A]/10', iconColor: 'text-[#16A36A]', link: '/admin/projects' },
      { name: 'Open Sprint Tasks', value: tasks.filter((t) => t.status !== 'COMPLETED').length, subtitle: `${tasks.length} tracked`, icon: Clock, iconBg: 'bg-[#1570EF]/10', iconColor: 'text-[#1570EF]', link: '/admin/projects' },
      { name: 'Active Team Members', value: stats.activeEmployees, subtitle: `${stats.employees} total`, icon: Users, iconBg: 'bg-[#101828]', iconColor: 'text-[#F5B800]', link: '/admin/employees' },
      { name: 'Pending Enquiries', value: stats.pendingEnquiries, subtitle: 'Inbound requests', icon: MessageSquare, iconBg: 'bg-[#F79009]/10', iconColor: 'text-[#F79009]', link: '/admin/enquiries' },
    ],
    CLIENT: [
      { name: 'Active Projects', value: stats.activeProjects, subtitle: `${stats.totalProjects} total`, icon: Briefcase, iconBg: 'bg-[#16A36A]/10', iconColor: 'text-[#16A36A]', link: '/admin/projects' },
      { name: 'Pending Enquiries', value: stats.pendingEnquiries, subtitle: 'Open requests', icon: MessageSquare, iconBg: 'bg-[#F79009]/10', iconColor: 'text-[#F79009]', link: '/admin/enquiries' },
      { name: 'Pending Payments', value: stats.pendingPayments, subtitle: 'Awaiting review', icon: FileText, iconBg: 'bg-[#D92D20]/10', iconColor: 'text-[#D92D20]', link: '/admin/payments' },
      { name: 'Delivery Engineers', value: stats.activeEmployees, subtitle: 'Assigned staff', icon: Users, iconBg: 'bg-[#101828]', iconColor: 'text-[#F5B800]', link: '/admin/employees' },
    ],
    INTERN_STUDENT: [
      { name: 'Open Internship Cohorts', value: stats.internApplications, subtitle: 'Active applications', icon: GraduationCap, iconBg: 'bg-[#101828]', iconColor: 'text-[#F5B800]', link: '/admin/internships' },
      { name: 'Available Mentors', value: stats.mentors, subtitle: 'Faculty guides', icon: Users, iconBg: 'bg-[#1570EF]/10', iconColor: 'text-[#1570EF]', link: '/admin/mentors' },
      { name: 'Active Projects', value: stats.activeProjects, subtitle: `${stats.totalProjects} total`, icon: Briefcase, iconBg: 'bg-[#16A36A]/10', iconColor: 'text-[#16A36A]', link: '/admin/projects' },
      { name: 'Active Assignments', value: tasks.length, subtitle: 'Tracked milestones', icon: Clock, iconBg: 'bg-[#F79009]/10', iconColor: 'text-[#F79009]', link: '/admin/reports' },
    ],
  };

  const statCards = statCardsByRole[effectiveRole] || statCardsByRole.ADMIN;

  return (
    <div className="space-y-6">
      {/* Personalized Role-Aware Greeting & Quick Action Header */}
      <RoleGreetingHeader
        role={effectiveRole}
        displayName={displayName}
        logoUrl={settings?.logoUrl || '/logo.png'}
        isSimulated={Boolean(simulatedRole)}
      />

      {/* Module 1: Business Control Centre Command Bar & Live Automation Alerts */}
      {isAdminView && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--border-color)] p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-[#F5B800]">
                Business Control Centre · Zero-Cost Spark Tier
              </p>
              <h2 className="text-lg font-bold text-[var(--text-primary)] mt-0.5">
                Live Organizational Telemetry & Financial Health
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                All figures computed directly from live Cloud Firestore records. Only Admin-verified payments count toward revenue.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/admin/revenue"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Revenue Hub ({pendingOrdersCount} pending · {formatINR(totalStreamVerifiedRevenue)})
              </Link>
              <Link
                to="/admin/automation"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#101828] text-[#F5B800] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <Cpu className="w-3.5 h-3.5" />
                Automation Engine ({liveAlerts.length})
              </Link>
              <Link
                to="/admin/subscriptions"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[#F5B800] transition-colors whitespace-nowrap shrink-0"
              >
                <Repeat className="w-3.5 h-3.5 text-indigo-500" />
                Recurring Revenue
              </Link>
              <Link
                to="/admin/resources"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[#F5B800] transition-colors whitespace-nowrap shrink-0"
              >
                <Gauge className="w-3.5 h-3.5 text-emerald-500" />
                Free-Tier Quotas
              </Link>
            </div>
          </div>

          {liveAlerts.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--border-color)]">
              {liveAlerts.slice(0, 3).map((alert) => (
                <Link
                  key={alert.id}
                  to={alert.targetPath}
                  className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 transition-colors ${
                    alert.severity === 'critical'
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200'
                      : alert.severity === 'warning'
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                      : 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/60 text-blue-900 dark:text-blue-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold flex items-center gap-1.5">
                      <BellRing className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{alert.title}</span>
                    </div>
                    <p className="opacity-85 mt-0.5 line-clamp-2">{alert.message}</p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-70" />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Metric Cards */}
      {loading ? (
        <DashboardModuleSkeleton
          variant="cards"
          count={8}
          label="Loading overview metrics..."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((stat) => (
            <Link
              key={stat.name}
              to={stat.link}
              onMouseEnter={() =>
                prefetchSidebarTarget({
                  path: stat.link,
                  effectiveRole,
                  userProfile: userProfile as any,
                })
              }
              onFocus={() =>
                prefetchSidebarTarget({
                  path: stat.link,
                  effectiveRole,
                  userProfile: userProfile as any,
                })
              }
              className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[var(--border-color)] hover:border-[#F5B800] shadow-xs transition-colors flex items-center gap-3.5 group"
            >
              <div className={`p-3 rounded-xl ${stat.iconBg} shrink-0`}>
                <stat.icon className={`w-6 h-6 ${stat.iconColor}`} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">
                  {stat.name}
                </p>
                <p className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5 truncate">
                  {stat.value}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {stat.subtitle}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Structured 5-Stage Standard Operating Procedure Pipeline */}
      <DashboardSuspense variant="panel" moduleName="Structured Operations Pipeline">
        <StructuredOperationsPipeline role={effectiveRole} />
      </DashboardSuspense>

      {/* Dismissible Quick Start Guide tailored to Active Role */}
      <DashboardSuspense variant="panel" moduleName="Quick Start Guide">
        <WorkspaceGuide role={effectiveRole} />
      </DashboardSuspense>

      {/* Real-Time Project Tracker (Statuses, Milestones, and Deadlines) */}
      <div className="mt-8">
        <DashboardSuspense variant="table" moduleName="Project Tracker">
          <ProjectTracker maxItems={6} />
        </DashboardSuspense>
      </div>

      {/* Centralized Five-Role RBAC, Permission Engine & Dynamic Limits Management */}
      <div className="mt-8">
        <DashboardSuspense variant="panel" moduleName="Role & Permission Engine">
          <RBACManagement />
        </DashboardSuspense>
      </div>

      {/* System Insights Widget (30-Day Registration Trends & Engagement Metrics) */}
      <div className="mt-8">
        <DashboardSuspense variant="chart" moduleName="System Insights">
          <SystemInsights />
        </DashboardSuspense>
      </div>

      {/* User Activity Widget (30-Day Role Login Frequency & Resource Usage — Admin & Mentor Only) */}
      <div className="mt-8">
        <DashboardSuspense variant="chart" moduleName="User Activity Analytics">
          <UserActivity />
        </DashboardSuspense>
      </div>

      {/* Embedded User Management Interface */}
      <div className="mt-8">
        <DashboardSuspense variant="table" moduleName="User Directory">
          <UserManagement compact maxRows={8} />
        </DashboardSuspense>
      </div>

      {/* Recent Activities & Attention Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
          <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/40">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Recent Operations & Audit Log
            </h2>
            <Link to="/admin/audit" className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">
              View Full Log
            </Link>
          </div>
          <div className="p-0">
            {activities.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.map((activity) => (
                  <li key={activity.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded">
                          {activity.action}
                        </span>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-200 mt-1">
                          {activity.details}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                        {activity.timestamp?.toDate
                          ? format(activity.timestamp.toDate(), 'MMM d, h:mm a')
                          : 'Recent'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
                No recent activity events logged yet.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
          <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/40">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              Tasks Requiring Technical Attention
            </h2>
          </div>
          <div className="p-0">
            {tasks.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {tasks.map((task) => (
                  <li key={task.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Assigned: <strong className="text-slate-700 dark:text-slate-300">{task.assignedTo || 'Unassigned'}</strong> • {task.projectId || 'General'}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${
                          task.status === 'TODO'
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                            : task.status === 'IN_PROGRESS'
                            ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                            : task.status === 'BLOCKED'
                            ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                            : task.status === 'REVIEW'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {task.status?.replace('_', ' ')}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
                No active tasks found.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
