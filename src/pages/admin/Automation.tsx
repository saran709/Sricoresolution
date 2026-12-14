import React, { useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  GitBranch,
  Play,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { logActivity } from '../../lib/activityLogger';
import {
  useAdminEnquiries,
  useAdminPayments,
  useAdminProjects,
  useAdminTasks,
  useAdminUsers,
} from '../../hooks/useDashboardQueries';
import {
  invalidateBusinessCaches,
  useAdminAutomationLogs,
  useAdminExpenses,
  useAdminInternshipApplications,
  useAdminInvoices,
  useAdminPayrollRecords,
  useAdminSubscriptions,
} from '../../hooks/useBusinessAutomationQueries';
import {
  computeBusinessControlMetrics,
  computeMonthlyFinancialSeries,
  downloadCsvFile,
  evaluateAutomationAlerts,
  sendBrowserNotification,
} from '../../lib/businessAutomationEngine';
import {
  getLocalQuotaCounters,
  trackAutomationRun,
  trackFirestoreWrite,
} from '../../lib/resourceQuotaTracker';
import { AutomationAlert, Enquiry, Payment, Project, ProjectTask, User } from '../../types';

export default function AdminAutomation() {
  const { userProfile } = useAuth();
  const { data: rawEnquiries = [] } = useAdminEnquiries();
  const { data: rawUsers = [] } = useAdminUsers();
  const { data: rawProjects = [] } = useAdminProjects();
  const { data: rawPayments = [] } = useAdminPayments();
  const { data: rawTasks = [] } = useAdminTasks(400);
  const { data: invoices = [] } = useAdminInvoices();
  const { data: expenses = [] } = useAdminExpenses();
  const { data: payrollRecords = [] } = useAdminPayrollRecords();
  const { data: subscriptions = [] } = useAdminSubscriptions();
  const { data: internshipApplications = [] } = useAdminInternshipApplications();
  const { data: automationLogs = [] } = useAdminAutomationLogs();

  const enquiries = rawEnquiries as Enquiry[];
  const users = rawUsers as User[];
  const projects = rawProjects as Project[];
  const payments = rawPayments as Payment[];
  const tasks = rawTasks as ProjectTask[];

  const [categoryFilter, setCategoryFilter] = useState<'all' | AutomationAlert['category']>('all');
  const [runningSweep, setRunningSweep] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(
    null
  );

  const quotaCounters = getLocalQuotaCounters();

  const alerts = useMemo(
    () =>
      evaluateAutomationAlerts({
        enquiries,
        invoices,
        payments,
        tasks,
        subscriptions,
        payrollRecords,
        quotaCounters,
      }),
    [enquiries, invoices, payments, tasks, subscriptions, payrollRecords, quotaCounters]
  );

  const metrics = useMemo(
    () =>
      computeBusinessControlMetrics({
        enquiries,
        users,
        projects,
        payments,
        invoices,
        expenses,
        payrollRecords,
        subscriptions,
        internshipApplications,
      }),
    [
      enquiries,
      users,
      projects,
      payments,
      invoices,
      expenses,
      payrollRecords,
      subscriptions,
      internshipApplications,
    ]
  );

  const filteredAlerts = useMemo(() => {
    if (categoryFilter === 'all') return alerts;
    return alerts.filter((a) => a.category === categoryFilter);
  }, [alerts, categoryFilter]);

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;

  const handleEnableBrowserNotifications = async () => {
    const granted = await sendBrowserNotification(
      'Sri Core Solutions Automation Active',
      'Browser alerts enabled for overdue invoices, renewals, tasks, and Spark quota notices.'
    );
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifStatus(Notification.permission);
    }
    setFeedback({
      message: granted
        ? 'Browser notifications enabled.'
        : 'Browser notifications are blocked or unsupported in this browser.',
      type: granted ? 'success' : 'error',
    });
  };

  const handleRunAutomationSweep = async () => {
    if (!userProfile?.uid) return;
    setRunningSweep(true);
    try {
      const status = criticalCount > 0 ? 'warning' : 'completed';
      const summary = `Evaluated ${enquiries.length} leads, ${invoices.length} invoices, ${subscriptions.length} subscriptions, ${tasks.length} tasks -> ${alerts.length} alert(s) (${criticalCount} critical).`;

      const ref = await addDoc(collection(db, 'automationLogs'), {
        ruleName: 'Full Business Operations Sweep',
        triggerType: 'manual',
        status,
        alertsGenerated: alerts.length,
        summary,
        metricsSnapshot: {
          verifiedRevenue: metrics.totalVerifiedRevenue,
          outstandingInvoices: metrics.outstandingInvoices,
          mrr: metrics.monthlyRecurringRevenue,
          activeProjects: metrics.activeProjects,
          criticalAlerts: criticalCount,
        },
        executedBy: userProfile.uid,
        executedAt: serverTimestamp(),
      });

      trackAutomationRun(1);
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['automationLogs']);

      void logActivity(
        'AUTOMATION_SWEEP_EXECUTED',
        userProfile.uid,
        ref.id,
        'automation',
        summary
      );

      if (notifStatus === 'granted' && criticalCount > 0) {
        await sendBrowserNotification(
          `Sri Core Alert: ${criticalCount} Critical Action(s)`,
          alerts[0]?.title || 'Open Automation Engine to review overdue items.'
        );
      }

      setFeedback({
        message: `Zero-cost automation sweep completed: ${alerts.length} active alert(s) logged.`,
        type: 'success',
      });
    } catch (error) {
      console.error('Automation sweep failed:', error);
      setFeedback({ message: 'Failed to log automation sweep.', type: 'error' });
    } finally {
      setRunningSweep(false);
    }
  };

  const handleExportDailyReport = () => {
    const today = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `sricore-daily-report-${today}.csv`,
      ['KPI', 'Current Value'],
      [
        ['Date', today],
        ['Verified Revenue (INR)', metrics.totalVerifiedRevenue],
        ['Outstanding Invoices (INR)', metrics.outstandingInvoices],
        ['Business Expenses + Payroll (INR)', metrics.businessExpenses],
        ['Net Profit (INR)', metrics.netProfit],
        ['Monthly Recurring Revenue (INR)', metrics.monthlyRecurringRevenue],
        ['Total Enquiries', metrics.totalEnquiries],
        ['Qualified Leads', metrics.qualifiedLeads],
        ['Sales Conversion Rate (%)', metrics.salesConversionRate],
        ['Active Projects', metrics.activeProjects],
        ['Completed Projects', metrics.completedProjects],
        ['Active Alerts', alerts.length],
      ]
    );
  };

  const handleExportMonthlyReport = () => {
    const series = computeMonthlyFinancialSeries(payments, expenses, payrollRecords, 6);
    downloadCsvFile(
      `sricore-monthly-financial-report-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Month', 'Verified Revenue (INR)', 'Expenses & Payroll (INR)', 'Net Profit (INR)'],
      series.map((s) => [s.label, s.revenue, s.expenses, s.netProfit])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Zap className="w-6 h-6 text-amber-500" /> Zero-Cost Automation Engine
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Browser-side deterministic rules, overdue alerts, renewal reminders, reports, and free
            GitHub Actions CI checks — zero Cloud Functions or paid schedulers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleExportDailyReport}>
            <Download className="w-4 h-4 mr-1.5" /> Daily CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportMonthlyReport}>
            <Download className="w-4 h-4 mr-1.5" /> Monthly CSV
          </Button>
          <Button size="sm" isLoading={runningSweep} onClick={handleRunAutomationSweep}>
            <Play className="w-4 h-4 mr-1.5" /> Run Automation Sweep
          </Button>
        </div>
      </div>

      {/* Security Architecture Guarantee */}
      <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-start gap-3 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
        <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
        <div>
          <strong>Zero-Secret Architecture:</strong> No Firebase service-account keys, Admin
          credentials, or private API secrets are stored in frontend code or GitHub Actions. All
          privileged mutations are enforced strictly by Cloud Firestore Security Rules for verified
          Administrator sessions.
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Active Alerts
          </div>
          <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
            {alerts.length}
          </div>
          <div className="text-xs text-red-600 font-medium mt-1">
            {criticalCount} critical • {warningCount} warning
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Browser Notifications
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-sm font-bold capitalize text-[var(--text-primary)]">
              {notifStatus}
            </span>
            <Button size="sm" variant="outline" onClick={handleEnableBrowserNotifications}>
              {notifStatus === 'granted' ? (
                <>
                  <Bell className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Test
                </>
              ) : (
                <>
                  <BellOff className="w-3.5 h-3.5 mr-1" /> Enable
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase text-[var(--text-secondary)]">
            Sweeps Run Today
          </div>
          <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
            {quotaCounters.automationRuns}
          </div>
          <div className="text-xs text-[var(--text-secondary)] mt-1">
            0 Firebase Functions billed
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase text-[var(--text-secondary)] flex items-center gap-1">
            <GitBranch className="w-3.5 h-3.5 text-blue-600" /> GitHub Actions CI
          </div>
          <div className="text-sm font-bold text-emerald-600 mt-2">Daily Schedule Configured</div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-1 font-mono truncate">
            sricore-zero-cost-automation.yml
          </div>
        </div>
      </div>

      {/* Live Alerts Feed */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
        <div className="p-4 border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Live Operational Alerts &amp; Triggers
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'invoice', 'subscription', 'task', 'lead', 'hr', 'quota'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-secondary)]'
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-secondary)]">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            All automated checks in this category are clear.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-color)]">
            {filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      alert.severity === 'critical'
                        ? 'bg-red-100 text-red-700'
                        : alert.severity === 'warning'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {alert.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {alert.message}
                    </div>
                  </div>
                </div>
                <Link
                  to={alert.targetPath}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline shrink-0"
                >
                  Resolve <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Automation Run Audit History */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
        <div className="p-4 border-b border-[var(--border-color)] flex items-center gap-2">
          <Cpu className="w-4 h-4 text-blue-600" />
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Immutable Automation Audit History
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[var(--text-secondary)]">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
              <tr>
                <th className="px-5 py-3">Rule</th>
                <th className="px-5 py-3">Summary</th>
                <th className="px-5 py-3">Alerts</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Executed</th>
              </tr>
            </thead>
            <tbody>
              {automationLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center">
                    No automation sweeps logged yet. Click &ldquo;Run Automation Sweep&rdquo; above.
                  </td>
                </tr>
              ) : (
                automationLogs.map((log) => (
                  <tr key={log.id} className="border-b border-[var(--border-color)]">
                    <td className="px-5 py-3 font-semibold text-[var(--text-primary)]">
                      {log.ruleName}
                      <div className="text-[11px] font-normal capitalize text-[var(--text-secondary)]">
                        Trigger: {log.triggerType.replace('_', ' ')}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs">{log.summary}</td>
                    <td className="px-5 py-3 font-semibold tabular-nums">{log.alertsGenerated}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          log.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.status === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right text-xs">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {log.executedAt?.toDate
                          ? new Date(log.executedAt.toDate()).toLocaleString()
                          : 'Just now'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
