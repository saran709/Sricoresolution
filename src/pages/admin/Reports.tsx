import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import {
  BarChart3,
  Briefcase,
  CreditCard,
  Download,
  FileText,
  GraduationCap,
  Repeat,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '../../components/ui/Button';
import {
  useAdminAttendance,
  useAdminEnquiries,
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
  computeEmployeeProductivity,
  computeLostLeadBreakdown,
  computeMonthlyFinancialSeries,
  computeProjectProfitability,
  computeSalesFunnelMetrics,
  downloadCsvFile,
  normalizeTimestampToDate,
} from '../../lib/businessAutomationEngine';
import { ShimmerBlock } from '../../components/ui/DashboardSuspense';
import { Enquiry, Payment, Project, ProjectTask, User } from '../../types';

type AnalyticsTab =
  | 'daily'
  | 'sales'
  | 'financial'
  | 'acquisition'
  | 'profitability'
  | 'productivity';

export default function Reports() {
  const { data: rawUsers = [], isLoading: usersLoading } = useAdminUsers();
  const { data: rawProjects = [], isLoading: projectsLoading } = useAdminProjects();
  const { data: rawPayments = [], isLoading: paymentsLoading } = useAdminPayments();
  const { data: rawEnquiries = [], isLoading: enquiriesLoading } = useAdminEnquiries();
  const { data: rawTasks = [], isLoading: tasksLoading } = useAdminTasks(500);
  const { data: rawAttendance = [] } = useAdminAttendance();
  const { data: invoices = [] } = useAdminInvoices();
  const { data: expenses = [] } = useAdminExpenses();
  const { data: payrollRecords = [] } = useAdminPayrollRecords();
  const { data: subscriptions = [] } = useAdminSubscriptions();
  const { data: internshipApplications = [] } = useAdminInternshipApplications();

  const users = rawUsers as User[];
  const projects = rawProjects as Project[];
  const payments = rawPayments as Payment[];
  const enquiries = rawEnquiries as Enquiry[];
  const tasks = rawTasks as ProjectTask[];

  const [activeTab, setActiveTab] = useState<AnalyticsTab>('daily');

  const loading =
    usersLoading && projectsLoading && paymentsLoading && enquiriesLoading && tasksLoading;

  const controlMetrics = useMemo(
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

  const funnelData = useMemo(() => computeSalesFunnelMetrics(enquiries), [enquiries]);
  const lostLeadData = useMemo(() => computeLostLeadBreakdown(enquiries), [enquiries]);
  const monthlyFinance = useMemo(
    () => computeMonthlyFinancialSeries(payments, expenses, payrollRecords, 6),
    [payments, expenses, payrollRecords]
  );
  const projectProfitability = useMemo(
    () => computeProjectProfitability(projects, payments, expenses),
    [projects, payments, expenses]
  );
  const productivityRows = useMemo(
    () =>
      computeEmployeeProductivity({
        users,
        tasks,
        attendances: rawAttendance as any,
      }),
    [users, tasks, rawAttendance]
  );

  // Customer acquisition breakdown by enquiry type & last 7/30 days
  const acquisitionSummary = useMemo(() => {
    const now = Date.now();
    const dayMs = 1000 * 60 * 60 * 24;
    let last7Days = 0;
    let last30Days = 0;
    const byType = new Map<string, number>();

    enquiries.forEach((e) => {
      const created = normalizeTimestampToDate(e.createdAt);
      if (created) {
        const diffDays = (now - created.getTime()) / dayMs;
        if (diffDays <= 7) last7Days += 1;
        if (diffDays <= 30) last30Days += 1;
      }
      const key = e.enquiryType || 'general';
      byType.set(key, (byType.get(key) || 0) + 1);
    });

    return {
      last7Days,
      last30Days,
      byType: Array.from(byType.entries()).map(([channel, count]) => ({
        channel: channel.toUpperCase(),
        count,
      })),
    };
  }, [enquiries]);

  // Service-line profitability roll-up
  const serviceProfitability = useMemo(() => {
    const grouped = new Map<
      string,
      { serviceType: string; projects: number; revenue: number; expenses: number; profit: number }
    >();
    projectProfitability.forEach((row) => {
      const key = row.projectType || 'other';
      const prev = grouped.get(key) || {
        serviceType: key.toUpperCase(),
        projects: 0,
        revenue: 0,
        expenses: 0,
        profit: 0,
      };
      prev.projects += 1;
      prev.revenue += row.verifiedRevenue;
      prev.expenses += row.linkedExpenses;
      prev.profit += row.netProfit;
      grouped.set(key, prev);
    });
    return Array.from(grouped.values()).sort((a, b) => b.revenue - a.revenue);
  }, [projectProfitability]);

  const handleExportActiveCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (activeTab === 'sales') {
      downloadCsvFile(
        `sricore-weekly-sales-${today}.csv`,
        ['Pipeline Stage', 'Lead Count', 'Estimated Value (INR)'],
        funnelData.map((f) => [f.label, f.count, f.estimatedValue])
      );
      return;
    }
    if (activeTab === 'financial') {
      downloadCsvFile(
        `sricore-monthly-financial-${today}.csv`,
        ['Month', 'Verified Revenue (INR)', 'Expenses & Payroll (INR)', 'Net Profit (INR)'],
        monthlyFinance.map((m) => [m.label, m.revenue, m.expenses, m.netProfit])
      );
      return;
    }
    if (activeTab === 'profitability') {
      downloadCsvFile(
        `sricore-service-profitability-${today}.csv`,
        ['Project', 'Service Type', 'Budget (INR)', 'Verified Revenue (INR)', 'Expenses (INR)', 'Net Profit (INR)', 'Margin %'],
        projectProfitability.map((r) => [
          r.projectTitle,
          r.projectType,
          r.budget,
          r.verifiedRevenue,
          r.linkedExpenses,
          r.netProfit,
          r.marginPercent,
        ])
      );
      return;
    }
    if (activeTab === 'productivity') {
      downloadCsvFile(
        `sricore-team-productivity-${today}.csv`,
        ['Name', 'Role', 'Assigned Tasks', 'Completed Tasks', 'Completion %', 'Attendance %'],
        productivityRows.map((r) => [
          r.name,
          r.role,
          r.assignedTasks,
          r.completedTasks,
          r.completionRate,
          r.attendanceRate,
        ])
      );
      return;
    }

    downloadCsvFile(
      `sricore_executive_report_${today}.csv`,
      ['Metric', 'Value'],
      [
        ['Total Enquiries', controlMetrics.totalEnquiries],
        ['Qualified Leads', controlMetrics.qualifiedLeads],
        ['Converted Customers', controlMetrics.convertedCustomers],
        ['Sales Conversion Rate (%)', controlMetrics.salesConversionRate],
        ['Active Projects', controlMetrics.activeProjects],
        ['Completed Projects', controlMetrics.completedProjects],
        ['Total Verified Revenue (INR)', controlMetrics.totalVerifiedRevenue],
        ['Outstanding Invoices (INR)', controlMetrics.outstandingInvoices],
        ['Business Expenses + Payroll (INR)', controlMetrics.businessExpenses],
        ['Net Profit (INR)', controlMetrics.netProfit],
        ['Monthly Recurring Revenue (INR)', controlMetrics.monthlyRecurringRevenue],
        ['Employees & Mentors', controlMetrics.employeeCount],
        ['Active Interns', controlMetrics.internCount],
        ['Internship Applications', controlMetrics.internshipApplications],
      ]
    );
  };

  const handleExportPdfSummary = () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.setFillColor(16, 24, 40);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('SRI CORE SOLUTIONS — EXECUTIVE BUSINESS REPORT', 14, 15);
    doc.setFontSize(9);
    doc.setTextColor(245, 184, 0);
    doc.text(`Generated ${new Date().toISOString().slice(0, 10)} • Verified Firestore Telemetry`, 14, 23);

    let y = 42;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Key Business & Financial Performance', 14, y);
    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);

    const lines = [
      `Total Verified Revenue: INR ${controlMetrics.totalVerifiedRevenue.toLocaleString('en-IN')}`,
      `Outstanding Invoices: INR ${controlMetrics.outstandingInvoices.toLocaleString('en-IN')}`,
      `Business Expenses & Disbursed Payroll: INR ${controlMetrics.businessExpenses.toLocaleString('en-IN')}`,
      `Net Profit: INR ${controlMetrics.netProfit.toLocaleString('en-IN')}`,
      `Monthly Recurring Revenue (MRR): INR ${controlMetrics.monthlyRecurringRevenue.toLocaleString('en-IN')}`,
      `Enquiries: ${controlMetrics.totalEnquiries} (Qualified: ${controlMetrics.qualifiedLeads}, Conversion: ${controlMetrics.salesConversionRate}%)`,
      `Projects: ${controlMetrics.activeProjects} Active / ${controlMetrics.completedProjects} Completed`,
      `Workforce: ${controlMetrics.employeeCount} Staff & Mentors, ${controlMetrics.internCount} Interns, ${controlMetrics.internshipApplications} Internship Applications`,
    ];

    lines.forEach((line) => {
      doc.text(line, 14, y);
      y += 7;
    });

    doc.save(`sricore-executive-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const tabs: Array<{ id: AnalyticsTab; label: string }> = [
    { id: 'daily', label: 'Daily Business' },
    { id: 'sales', label: 'Weekly Sales & Conversion' },
    { id: 'financial', label: 'Monthly Financial Trends' },
    { id: 'acquisition', label: 'Customer Acquisition' },
    { id: 'profitability', label: 'Service Profitability' },
    { id: 'productivity', label: 'Team Productivity' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Executive Reports &amp; Business Analytics
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Daily business, weekly sales, monthly financial, acquisition, service margin, and team
            productivity insights from live Firestore records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleExportPdfSummary} className="flex items-center gap-2">
            <FileText className="w-4 h-4" /> Export PDF
          </Button>
          <Button onClick={handleExportActiveCsv} className="flex items-center gap-2">
            <Download className="w-4 h-4" /> Export Active CSV
          </Button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[var(--border-color)] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-semibold text-[var(--text-secondary)]">
              Verified Revenue
            </span>
            <span className="p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg">
              <CreditCard className="w-5 h-5" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
              {loading ? (
                <ShimmerBlock className="h-8 w-24 rounded-lg" />
              ) : (
                `₹${controlMetrics.totalVerifiedRevenue.toLocaleString('en-IN')}`
              )}
            </div>
            <p className="text-[11px] text-emerald-600 font-medium mt-1">
              Net Profit: ₹{controlMetrics.netProfit.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[var(--border-color)] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-semibold text-[var(--text-secondary)]">
              Sales Conversion
            </span>
            <span className="p-2 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-lg">
              <TrendingUp className="w-5 h-5" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
              {loading ? (
                <ShimmerBlock className="h-8 w-16 rounded-lg" />
              ) : (
                `${controlMetrics.salesConversionRate}%`
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1">
              {controlMetrics.qualifiedLeads} qualified of {controlMetrics.totalEnquiries} enquiries
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[var(--border-color)] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-semibold text-[var(--text-secondary)]">
              Monthly Recurring (MRR)
            </span>
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 rounded-lg">
              <Repeat className="w-5 h-5" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
              {loading ? (
                <ShimmerBlock className="h-8 w-20 rounded-lg" />
              ) : (
                `₹${controlMetrics.monthlyRecurringRevenue.toLocaleString('en-IN')}`
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1">
              {controlMetrics.activeSubscriptions} active maintenance / retainer plans
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[var(--border-color)] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-semibold text-[var(--text-secondary)]">
              Projects &amp; Workforce
            </span>
            <span className="p-2 bg-purple-50 dark:bg-purple-950/40 text-purple-600 rounded-lg">
              <Briefcase className="w-5 h-5" />
            </span>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
              {loading ? (
                <ShimmerBlock className="h-8 w-16 rounded-lg" />
              ) : (
                `${controlMetrics.activeProjects} Active`
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1">
              {controlMetrics.completedProjects} completed • {controlMetrics.employeeCount} staff •{' '}
              {controlMetrics.internCount} interns
            </p>
          </div>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-color)] pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950'
                : 'bg-white dark:bg-slate-900 text-[var(--text-secondary)] border border-[var(--border-color)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DAILY BUSINESS REPORT */}
      {activeTab === 'daily' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Daily Business Operations Snapshot
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: 'Total Enquiries', value: controlMetrics.totalEnquiries, sub: `${acquisitionSummary.last7Days} new in last 7 days` },
              { label: 'Converted Customers', value: controlMetrics.convertedCustomers, sub: `${controlMetrics.salesConversionRate}% conversion rate` },
              { label: 'Outstanding Invoices', value: `₹${controlMetrics.outstandingInvoices.toLocaleString('en-IN')}`, sub: `${controlMetrics.outstandingInvoiceCount} open invoice(s)` },
              { label: 'Pending Payment Proofs', value: controlMetrics.pendingPaymentsCount, sub: 'Awaiting Admin bank verification' },
              { label: 'Internship Applications', value: controlMetrics.internshipApplications, sub: `${controlMetrics.internCount} active interns` },
              { label: 'Tracked Project Tasks', value: tasks.length, sub: `${tasks.filter((t) => t.status === 'COMPLETED').length} completed` },
            ].map((item) => (
              <div
                key={item.label}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-[var(--border-color)]"
              >
                <p className="text-xs uppercase font-semibold text-[var(--text-secondary)]">
                  {item.label}
                </p>
                <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
                  {item.value}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">{item.sub}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: WEEKLY SALES & LEAD CONVERSION */}
      {activeTab === 'sales' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 shadow-sm">
            <h2 className="text-base font-bold text-[var(--text-primary)] mb-1">
              Sales Pipeline Funnel
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mb-4">
              Lead distribution across New → Contacted → Qualified → Quotation → Negotiation → Won/Lost.
            </p>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Leads" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 shadow-sm">
            <h2 className="text-base font-bold text-[var(--text-primary)] mb-1">
              Lost Lead Analysis
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mb-4">
              Primary loss reasons captured in CRM.
            </p>
            {lostLeadData.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] py-8 text-center">
                No lost leads recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {lostLeadData.map((item) => (
                  <div
                    key={item.reason}
                    className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-[var(--border-color)] text-sm"
                  >
                    <span className="text-[var(--text-primary)] font-medium">{item.reason}</span>
                    <span className="font-bold text-rose-600 tabular-nums">{item.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MONTHLY FINANCIAL & REVENUE TRENDS */}
      {activeTab === 'financial' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 shadow-sm">
          <h2 className="text-base font-bold text-[var(--text-primary)] mb-1">
            6-Month Revenue, Expense &amp; Net Profit Trend
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mb-5">
            Strictly computed from Admin-verified payments, operational expenses, and paid payroll.
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyFinance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(val: any) => `₹${Number(val || 0).toLocaleString('en-IN')}`}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Verified Revenue"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses & Payroll"
                  stroke="#f43f5e"
                  fill="#f43f5e"
                  fillOpacity={0.15}
                />
                <Area
                  type="monotone"
                  dataKey="netProfit"
                  name="Net Profit"
                  stroke="#2563eb"
                  fill="#2563eb"
                  fillOpacity={0.12}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* TAB 4: CUSTOMER ACQUISITION */}
      {activeTab === 'acquisition' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 shadow-sm">
            <h2 className="text-base font-bold text-[var(--text-primary)] mb-1">
              Inbound Demand by Category
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mb-4">
              Commercial, Student, Research, Internship, and General enquiries.
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={acquisitionSummary.byType}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="channel" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Enquiries" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Acquisition Velocity
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-[var(--border-color)]">
                <p className="text-xs text-[var(--text-secondary)] uppercase font-semibold">
                  New Leads (7 Days)
                </p>
                <div className="text-3xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
                  {acquisitionSummary.last7Days}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-[var(--border-color)]">
                <p className="text-xs text-[var(--text-secondary)] uppercase font-semibold">
                  New Leads (30 Days)
                </p>
                <div className="text-3xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
                  {acquisitionSummary.last30Days}
                </div>
              </div>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Converted customer count ({controlMetrics.convertedCustomers}) reflects active client
              accounts and WON CRM opportunities. Pair this view with free Google Analytics 4
              traffic attribution on public landing pages.
            </p>
          </div>
        </div>
      )}

      {/* TAB 5: SERVICE & PROJECT PROFITABILITY */}
      {activeTab === 'profitability' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[var(--border-color)]">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Service Line &amp; Project Profitability
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Grouped by engineering service line using verified payments and direct project expenses.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-[var(--text-secondary)]">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
                <tr>
                  <th className="px-5 py-3">Service Line</th>
                  <th className="px-5 py-3">Projects</th>
                  <th className="px-5 py-3">Verified Revenue</th>
                  <th className="px-5 py-3">Direct Expenses</th>
                  <th className="px-5 py-3 text-right">Net Margin</th>
                </tr>
              </thead>
              <tbody>
                {serviceProfitability.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center">
                      No financial project records linked yet.
                    </td>
                  </tr>
                ) : (
                  serviceProfitability.map((row) => (
                    <tr key={row.serviceType} className="border-b border-[var(--border-color)]">
                      <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)]">
                        {row.serviceType}
                      </td>
                      <td className="px-5 py-3.5 tabular-nums">{row.projects}</td>
                      <td className="px-5 py-3.5 text-emerald-600 font-semibold tabular-nums">
                        ₹{row.revenue.toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-3.5 text-rose-600 tabular-nums">
                        ₹{row.expenses.toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[var(--text-primary)]">
                        ₹{row.profit.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: EMPLOYEE & INTERN PRODUCTIVITY */}
      {activeTab === 'productivity' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[var(--border-color)] flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Employee, Mentor &amp; Intern Productivity Report
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Task completion and attendance rates calculated directly from Firestore records.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-[var(--text-secondary)]">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
                <tr>
                  <th className="px-5 py-3">Team Member</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Tasks Completed</th>
                  <th className="px-5 py-3">Completion Rate</th>
                  <th className="px-5 py-3 text-right">Attendance Rate</th>
                </tr>
              </thead>
              <tbody>
                {productivityRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center">
                      No workforce records available yet.
                    </td>
                  </tr>
                ) : (
                  productivityRows.map((row) => (
                    <tr key={row.userId} className="border-b border-[var(--border-color)]">
                      <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)]">
                        {row.name}
                      </td>
                      <td className="px-5 py-3.5 text-xs uppercase font-semibold">
                        {row.role.replace('_', ' ')}
                      </td>
                      <td className="px-5 py-3.5 tabular-nums">
                        {row.completedTasks} / {row.assignedTasks}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-blue-600 tabular-nums">
                        {row.completionRate}%
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-emerald-600 tabular-nums">
                        {row.attendanceRate}% ({row.presentDays}/{row.attendanceDays})
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
