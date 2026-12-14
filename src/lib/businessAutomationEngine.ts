import jsPDF from 'jspdf';
import {
  Attendance,
  AutomationAlert,
  BusinessExpense,
  Enquiry,
  Evaluation,
  InternshipApplication,
  Invoice,
  Payment,
  PayrollRecord,
  Project,
  ProjectTask,
  Quotation,
  QuotationLineItem,
  ServiceSubscription,
  User,
} from '../types';
import { normalizeToCanonicalRole } from './rbac';
import { FREE_TIER_LIMITS, LocalQuotaCounters } from './resourceQuotaTracker';

/**
 * STRICT FINANCIAL INVARIANT:
 * Only payments explicitly approved/verified by an authorized Administrator count as
 * received revenue. Customer-submitted screenshots or pending records NEVER count.
 */
export function isVerifiedRevenuePayment(payment: Partial<Payment> | Record<string, any>): boolean {
  const status = String(payment?.status || '').toUpperCase();
  const verificationStatus = String(payment?.verificationStatus || '').toLowerCase();
  if (status !== 'SUCCESS') return false;
  // If verificationStatus is explicitly present, it must be 'verified'.
  // Legacy records verified before verificationStatus existed must have approvedBy or no failed/pending state.
  if (verificationStatus && verificationStatus !== 'verified') return false;
  return (Number(payment?.amount) || 0) > 0;
}

export function normalizeTimestampToDate(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value?.toDate === 'function') {
    const d = value.toDate();
    return Number.isNaN(d?.getTime?.()) ? null : d;
  }
  if (typeof value?.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function computeMonthlyRecurringEquivalent(
  amount: number,
  billingCycle: ServiceSubscription['billingCycle']
): number {
  const safeAmount = Math.max(0, Number(amount) || 0);
  if (billingCycle === 'annual') return Math.round((safeAmount / 12) * 100) / 100;
  if (billingCycle === 'quarterly') return Math.round((safeAmount / 3) * 100) / 100;
  return Math.round(safeAmount * 100) / 100;
}

export function computeQuotationTotals(items: QuotationLineItem[], taxPercent = 0): {
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
} {
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    return sum + qty * price;
  }, 0);
  const safeTax = Math.max(0, Math.min(100, Number(taxPercent) || 0));
  const taxAmount = Math.round(((subtotal * safeTax) / 100) * 100) / 100;
  const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    taxAmount,
    totalAmount,
  };
}

/**
 * Recomputes invoice verified paid amount, outstanding balance, and status strictly
 * from ADMIN-verified payments (`isVerifiedRevenuePayment`).
 * Never marks an invoice as paid from an unverified customer screenshot.
 */
export function recalculateInvoiceFromPayments(
  invoice: Pick<Invoice, 'id' | 'invoiceNumber' | 'totalAmount' | 'dueDate' | 'status'>,
  payments: Array<Partial<Payment> & { id?: string }>,
  now = new Date()
): {
  verifiedPaidAmount: number;
  outstandingAmount: number;
  status: Invoice['status'];
} {
  if (invoice.status === 'cancelled' || invoice.status === 'draft') {
    return {
      verifiedPaidAmount: 0,
      outstandingAmount: invoice.status === 'cancelled' ? 0 : Math.max(0, Number(invoice.totalAmount) || 0),
      status: invoice.status,
    };
  }

  const verifiedPaidAmount = payments
    .filter((p) => {
      if (!isVerifiedRevenuePayment(p)) return false;
      const matchesId = Boolean(invoice.id && p.invoiceId === invoice.id);
      const matchesNumber = Boolean(
        invoice.invoiceNumber && p.invoiceNumber && p.invoiceNumber === invoice.invoiceNumber
      );
      return matchesId || matchesNumber;
    })
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const total = Math.max(0, Number(invoice.totalAmount) || 0);
  const outstandingAmount = Math.max(0, Math.round((total - verifiedPaidAmount) * 100) / 100);

  let status: Invoice['status'] = 'issued';
  if (total > 0 && outstandingAmount <= 0) {
    status = 'paid';
  } else if (verifiedPaidAmount > 0 && outstandingAmount > 0) {
    status = 'partially_paid';
  } else {
    const due = normalizeTimestampToDate(invoice.dueDate);
    if (due && due.getTime() < now.getTime()) {
      status = 'overdue';
    }
  }

  return {
    verifiedPaidAmount: Math.round(verifiedPaidAmount * 100) / 100,
    outstandingAmount,
    status,
  };
}

export interface BusinessControlMetrics {
  totalEnquiries: number;
  qualifiedLeads: number;
  convertedCustomers: number;
  activeProjects: number;
  completedProjects: number;
  totalVerifiedRevenue: number;
  outstandingInvoices: number;
  outstandingInvoiceCount: number;
  businessExpenses: number;
  payrollDisbursed: number;
  netProfit: number;
  monthlyRecurringRevenue: number;
  activeSubscriptions: number;
  employeeCount: number;
  activeEmployeeCount: number;
  internCount: number;
  internshipApplications: number;
  salesConversionRate: number;
  pendingPaymentsCount: number;
}

export function computeBusinessControlMetrics(params: {
  enquiries: Enquiry[];
  users: User[];
  projects: Project[];
  payments: Payment[];
  invoices: Invoice[];
  expenses: BusinessExpense[];
  payrollRecords: PayrollRecord[];
  subscriptions: ServiceSubscription[];
  internshipApplications: InternshipApplication[];
}): BusinessControlMetrics {
  const {
    enquiries,
    users,
    projects,
    payments,
    invoices,
    expenses,
    payrollRecords,
    subscriptions,
    internshipApplications,
  } = params;

  const totalEnquiries = enquiries.length;
  const qualifiedLeads = enquiries.filter((e) =>
    ['QUALIFIED', 'QUOTATION_SENT', 'PROPOSAL', 'NEGOTIATION', 'APPROVED', 'WON', 'CONVERTED'].includes(
      String(e.status || '').toUpperCase()
    )
  ).length;

  const wonEnquiries = enquiries.filter((e) =>
    ['WON', 'CONVERTED'].includes(String(e.status || '').toUpperCase())
  ).length;
  const clientUsers = users.filter((u) => normalizeToCanonicalRole(u.role) === 'CLIENT').length;
  const convertedCustomers = Math.max(clientUsers, wonEnquiries);

  const activeProjects = projects.filter((p) =>
    ['active', 'in_progress'].includes(String(p.projectStatus || p.status || '').toLowerCase())
  ).length;
  const completedProjects = projects.filter(
    (p) => String(p.projectStatus || p.status || '').toLowerCase() === 'completed'
  ).length;

  const totalVerifiedRevenue = payments
    .filter((p) => isVerifiedRevenuePayment(p))
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const pendingPaymentsCount = payments.filter((p) =>
    ['PENDING', 'INITIATED'].includes(String(p.status || '').toUpperCase())
  ).length;

  const activeUnpaidInvoices = invoices.filter(
    (inv) => !['paid', 'cancelled', 'draft'].includes(inv.status) && (Number(inv.outstandingAmount) || 0) > 0
  );
  const outstandingInvoices = activeUnpaidInvoices.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.outstandingAmount) || 0),
    0
  );

  const directExpenses = expenses.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
  const payrollDisbursed = payrollRecords
    .filter((rec) => rec.status === 'paid')
    .reduce((sum, rec) => sum + (Number(rec.netAmount) || 0), 0);
  const businessExpenses = Math.round((directExpenses + payrollDisbursed) * 100) / 100;

  const netProfit = Math.round((totalVerifiedRevenue - businessExpenses) * 100) / 100;

  const activeSubs = subscriptions.filter((sub) =>
    ['active', 'expiring_soon', 'overdue'].includes(sub.status)
  );
  const monthlyRecurringRevenue = Math.round(
    activeSubs.reduce(
      (sum, sub) =>
        sum +
        (Number(sub.mrrEquivalent) ||
          computeMonthlyRecurringEquivalent(sub.amount, sub.billingCycle)),
      0
    ) * 100
  ) / 100;

  const employees = users.filter((u) => {
    const role = normalizeToCanonicalRole(u.role);
    return role === 'EMPLOYEE' || role === 'MENTOR';
  });
  const activeEmployeeCount = employees.filter((u) => u.isActive !== false).length;
  const internCount = users.filter(
    (u) => normalizeToCanonicalRole(u.role) === 'INTERN_STUDENT'
  ).length;

  const salesConversionRate =
    totalEnquiries > 0 ? Math.round((wonEnquiries / totalEnquiries) * 1000) / 10 : 0;

  return {
    totalEnquiries,
    qualifiedLeads,
    convertedCustomers,
    activeProjects,
    completedProjects,
    totalVerifiedRevenue: Math.round(totalVerifiedRevenue * 100) / 100,
    outstandingInvoices: Math.round(outstandingInvoices * 100) / 100,
    outstandingInvoiceCount: activeUnpaidInvoices.length,
    businessExpenses,
    payrollDisbursed: Math.round(payrollDisbursed * 100) / 100,
    netProfit,
    monthlyRecurringRevenue,
    activeSubscriptions: activeSubs.length,
    employeeCount: employees.length,
    activeEmployeeCount,
    internCount,
    internshipApplications: internshipApplications.length,
    salesConversionRate,
    pendingPaymentsCount,
  };
}

export interface ProjectProfitabilityRow {
  projectId: string;
  projectTitle: string;
  projectType: string;
  budget: number;
  verifiedRevenue: number;
  linkedExpenses: number;
  netProfit: number;
  marginPercent: number;
}

export function computeProjectProfitability(
  projects: Project[],
  payments: Payment[],
  expenses: BusinessExpense[]
): ProjectProfitabilityRow[] {
  return projects
    .map((proj) => {
      const pid = proj.id || proj.projectId || '';
      const verifiedRevenue = payments
        .filter((p) => p.projectId === pid && isVerifiedRevenuePayment(p))
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      const linkedExpenses = expenses
        .filter((e) => e.projectId === pid)
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const budget = Number(proj.budget) || 0;
      const netProfit = Math.round((verifiedRevenue - linkedExpenses) * 100) / 100;
      const marginPercent =
        verifiedRevenue > 0 ? Math.round((netProfit / verifiedRevenue) * 1000) / 10 : 0;
      return {
        projectId: pid,
        projectTitle: proj.projectTitle || proj.name || 'Untitled Project',
        projectType: proj.projectType || 'software',
        budget,
        verifiedRevenue: Math.round(verifiedRevenue * 100) / 100,
        linkedExpenses: Math.round(linkedExpenses * 100) / 100,
        netProfit,
        marginPercent,
      };
    })
    .filter((row) => row.budget > 0 || row.verifiedRevenue > 0 || row.linkedExpenses > 0)
    .sort((a, b) => b.verifiedRevenue - a.verifiedRevenue);
}

export interface MonthlyFinancialPoint {
  monthKey: string;
  label: string;
  revenue: number;
  expenses: number;
  netProfit: number;
}

export function computeMonthlyFinancialSeries(
  payments: Payment[],
  expenses: BusinessExpense[],
  payrollRecords: PayrollRecord[],
  monthsBack = 6,
  now = new Date()
): MonthlyFinancialPoint[] {
  const buckets = new Map<string, MonthlyFinancialPoint>();

  for (let i = monthsBack - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    buckets.set(monthKey, { monthKey, label, revenue: 0, expenses: 0, netProfit: 0 });
  }

  payments.forEach((p) => {
    if (!isVerifiedRevenuePayment(p)) return;
    const d = normalizeTimestampToDate(p.approvedAt || p.date || p.createdAt);
    if (!d) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.revenue += Number(p.amount) || 0;
    }
  });

  expenses.forEach((e) => {
    const d = normalizeTimestampToDate(e.expenseDate || e.createdAt);
    if (!d) return;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.expenses += Number(e.amount) || 0;
    }
  });

  payrollRecords.forEach((r) => {
    if (r.status !== 'paid') return;
    const key = r.periodMonth || '';
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.expenses += Number(r.netAmount) || 0;
    }
  });

  return Array.from(buckets.values()).map((b) => ({
    ...b,
    revenue: Math.round(b.revenue),
    expenses: Math.round(b.expenses),
    netProfit: Math.round(b.revenue - b.expenses),
  }));
}

export interface SalesFunnelStageMetric {
  stage: string;
  label: string;
  count: number;
  estimatedValue: number;
}

export function normalizePipelineStage(rawStatus?: string): string {
  const s = String(rawStatus || 'NEW').toUpperCase();
  if (s === 'PROPOSAL') return 'QUOTATION_SENT';
  if (s === 'APPROVED' || s === 'CONVERTED') return 'WON';
  if (s === 'REJECTED') return 'LOST';
  return s;
}

export function computeSalesFunnelMetrics(enquiries: Enquiry[]): SalesFunnelStageMetric[] {
  const stages: Array<{ stage: string; label: string }> = [
    { stage: 'NEW', label: 'New' },
    { stage: 'CONTACTED', label: 'Contacted' },
    { stage: 'QUALIFIED', label: 'Qualified' },
    { stage: 'QUOTATION_SENT', label: 'Quotation Sent' },
    { stage: 'NEGOTIATION', label: 'Negotiation' },
    { stage: 'WON', label: 'Won' },
    { stage: 'LOST', label: 'Lost' },
  ];

  return stages.map(({ stage, label }) => {
    const matching = enquiries.filter((e) => normalizePipelineStage(e.status) === stage);
    const estimatedValue = matching.reduce(
      (sum, e) => sum + (Number(e.quotationAmount) || Number(e.estimatedValue) || 0),
      0
    );
    return {
      stage,
      label,
      count: matching.length,
      estimatedValue: Math.round(estimatedValue),
    };
  });
}

export function computeLostLeadBreakdown(enquiries: Enquiry[]): Array<{ reason: string; count: number }> {
  const counts = new Map<string, number>();
  enquiries
    .filter((e) => normalizePipelineStage(e.status) === 'LOST')
    .forEach((e) => {
      const reason = (e.lostReason || 'Unspecified / Budget Mismatch').trim();
      counts.set(reason, (counts.get(reason) || 0) + 1);
    });
  return Array.from(counts.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);
}

export interface EmployeeProductivityRow {
  userId: string;
  name: string;
  role: string;
  assignedTasks: number;
  completedTasks: number;
  completionRate: number;
  attendanceDays: number;
  presentDays: number;
  attendanceRate: number;
  avgEvaluationScore: number | null;
}

export function computeEmployeeProductivity(params: {
  users: User[];
  tasks: ProjectTask[];
  attendances: Attendance[];
  evaluations?: Evaluation[];
}): EmployeeProductivityRow[] {
  const { users, tasks, attendances, evaluations = [] } = params;
  const workforce = users.filter((u) => {
    const role = normalizeToCanonicalRole(u.role);
    return role === 'EMPLOYEE' || role === 'MENTOR' || role === 'INTERN_STUDENT';
  });

  return workforce
    .map((u) => {
      const uid = u.uid || u.id || '';
      const userTasks = tasks.filter(
        (t) => t.assignedTo === uid || (u.email && t.assignedTo === u.email)
      );
      const completedTasks = userTasks.filter((t) => t.status === 'COMPLETED').length;
      const completionRate =
        userTasks.length > 0 ? Math.round((completedTasks / userTasks.length) * 100) : 0;

      const userAtt = attendances.filter((a) => a.userId === uid);
      const presentDays = userAtt.filter((a) =>
        ['present', 'remote', 'late'].includes(a.status)
      ).length;
      const attendanceRate =
        userAtt.length > 0 ? Math.round((presentDays / userAtt.length) * 100) : 0;

      const userEvals = evaluations.filter((ev) => ev.subjectUserId === uid);
      const avgEvaluationScore =
        userEvals.length > 0
          ? Math.round(
              userEvals.reduce((sum, ev) => {
                const max = Number(ev.maxScore) || 100;
                return sum + ((Number(ev.score) || 0) / max) * 100;
              }, 0) / userEvals.length
            )
          : null;

      return {
        userId: uid,
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'Team Member',
        role: normalizeToCanonicalRole(u.role),
        assignedTasks: userTasks.length,
        completedTasks,
        completionRate,
        attendanceDays: userAtt.length,
        presentDays,
        attendanceRate,
        avgEvaluationScore,
      };
    })
    .sort((a, b) => b.completedTasks - a.completedTasks);
}

/**
 * Evaluates all zero-cost browser-side automation rules across CRM, Finance, Projects,
 * Subscriptions, and Free-Tier Quotas without making extra database writes.
 */
export function evaluateAutomationAlerts(params: {
  enquiries: Enquiry[];
  invoices: Invoice[];
  payments: Payment[];
  tasks: ProjectTask[];
  subscriptions: ServiceSubscription[];
  payrollRecords?: PayrollRecord[];
  quotaCounters?: LocalQuotaCounters;
  now?: Date;
}): AutomationAlert[] {
  const now = params.now || new Date();
  const alerts: AutomationAlert[] = [];
  const todayIso = now.toISOString().slice(0, 10);

  // 1. Overdue Invoices
  params.invoices.forEach((inv) => {
    if (['paid', 'cancelled', 'draft'].includes(inv.status)) return;
    if ((Number(inv.outstandingAmount) || 0) <= 0) return;
    const due = normalizeTimestampToDate(inv.dueDate);
    if (due && due.getTime() < now.getTime()) {
      alerts.push({
        id: `inv-overdue-${inv.id || inv.invoiceNumber}`,
        category: 'invoice',
        severity: 'critical',
        title: `Overdue Invoice ${inv.invoiceNumber}`,
        message: `${inv.clientName} has ₹${Number(inv.outstandingAmount).toLocaleString('en-IN')} overdue since ${inv.dueDate}.`,
        targetPath: '/admin/payments',
        entityId: inv.id,
        dueDate: inv.dueDate,
      });
    }
  });

  // 2. Pending Payment Proofs awaiting Admin Verification
  const pendingProofs = params.payments.filter((p) =>
    ['PENDING', 'INITIATED'].includes(String(p.status || '').toUpperCase())
  );
  if (pendingProofs.length > 0) {
    alerts.push({
      id: 'payments-pending-review',
      category: 'invoice',
      severity: 'warning',
      title: `${pendingProofs.length} Payment Proof(s) Pending Verification`,
      message: 'Submitted customer proofs require explicit Admin verification before counting toward revenue.',
      targetPath: '/admin/payments',
    });
  }

  // 3. Subscription Renewal Reminders (within 14 days or overdue)
  params.subscriptions.forEach((sub) => {
    if (['cancelled', 'paused', 'expired'].includes(sub.status)) return;
    const renewal = normalizeTimestampToDate(sub.renewalDate);
    if (!renewal) return;
    const daysUntil = Math.ceil((renewal.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (daysUntil < 0) {
      alerts.push({
        id: `sub-overdue-${sub.id || sub.planName}`,
        category: 'subscription',
        severity: 'critical',
        title: `Subscription Overdue: ${sub.planName}`,
        message: `${sub.clientName} renewal passed ${Math.abs(daysUntil)} day(s) ago (₹${sub.amount.toLocaleString('en-IN')}).`,
        targetPath: '/admin/subscriptions',
        entityId: sub.id,
        dueDate: sub.renewalDate,
      });
    } else if (daysUntil <= 14) {
      alerts.push({
        id: `sub-renew-${sub.id || sub.planName}`,
        category: 'subscription',
        severity: daysUntil <= 3 ? 'critical' : 'warning',
        title: `Renewal Due in ${daysUntil} Day(s): ${sub.planName}`,
        message: `${sub.clientName} renews on ${sub.renewalDate} (₹${sub.amount.toLocaleString('en-IN')}).`,
        targetPath: '/admin/subscriptions',
        entityId: sub.id,
        dueDate: sub.renewalDate,
      });
    }
  });

  // 4. Overdue Project Tasks
  params.tasks.forEach((task) => {
    if (task.status === 'COMPLETED') return;
    const due = normalizeTimestampToDate(task.dueDate);
    if (due && due.getTime() < now.getTime()) {
      alerts.push({
        id: `task-overdue-${task.id || task.title}`,
        category: 'task',
        severity: 'warning',
        title: `Overdue Task: ${task.title}`,
        message: `Task deadline passed (${due.toISOString().slice(0, 10)}). Assigned to ${task.assignedTo || 'Unassigned'}.`,
        targetPath: '/admin/projects',
        entityId: task.id,
        dueDate: due.toISOString().slice(0, 10),
      });
    }
  });

  // 5. CRM Follow-up & Stale Lead Alerts
  params.enquiries.forEach((enq) => {
    const stage = normalizePipelineStage(enq.status);
    if (stage === 'WON' || stage === 'LOST') return;
    if (enq.nextFollowUpDate && enq.nextFollowUpDate <= todayIso) {
      alerts.push({
        id: `lead-followup-${enq.id || enq.email}`,
        category: 'lead',
        severity: enq.priority === 'urgent' || enq.priority === 'high' ? 'critical' : 'warning',
        title: `Lead Follow-Up Due: ${enq.company || enq.firstName || enq.name || enq.email}`,
        message: `Scheduled follow-up date ${enq.nextFollowUpDate} (${stage.replace('_', ' ')}).`,
        targetPath: '/admin/enquiries',
        entityId: enq.id,
        dueDate: enq.nextFollowUpDate,
      });
    }
  });

  // 6. Pending Human Approval Payroll Records
  const pendingPayroll = (params.payrollRecords || []).filter(
    (rec) => rec.status === 'pending_approval'
  );
  if (pendingPayroll.length > 0) {
    alerts.push({
      id: 'payroll-pending-approval',
      category: 'hr',
      severity: 'info',
      title: `${pendingPayroll.length} Salary / Stipend Record(s) Awaiting Approval`,
      message: 'Human HR/Admin sign-off is required before marking payroll or stipends approved.',
      targetPath: '/admin/payments',
    });
  }

  // 7. Spark Free-Tier Approaching Quota Warnings
  if (params.quotaCounters) {
    const readPct = (params.quotaCounters.reads / FREE_TIER_LIMITS.firestoreDailyReads) * 100;
    const writePct = (params.quotaCounters.writes / FREE_TIER_LIMITS.firestoreDailyWrites) * 100;
    if (readPct >= 70) {
      alerts.push({
        id: 'quota-reads-warning',
        category: 'quota',
        severity: readPct >= 85 ? 'critical' : 'warning',
        title: `Firestore Daily Reads at ${readPct.toFixed(1)}%`,
        message: `${params.quotaCounters.reads.toLocaleString()} / ${FREE_TIER_LIMITS.firestoreDailyReads.toLocaleString()} free Spark reads used today. Low-Read Mode recommended.`,
        targetPath: '/admin/resources',
      });
    }
    if (writePct >= 70) {
      alerts.push({
        id: 'quota-writes-warning',
        category: 'quota',
        severity: writePct >= 85 ? 'critical' : 'warning',
        title: `Firestore Daily Writes at ${writePct.toFixed(1)}%`,
        message: `${params.quotaCounters.writes.toLocaleString()} / ${FREE_TIER_LIMITS.firestoreDailyWrites.toLocaleString()} free Spark writes used today.`,
        targetPath: '/admin/resources',
      });
    }
  }

  const severityOrder: Record<AutomationAlert['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  return alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

export async function sendBrowserNotification(title: string, body: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  try {
    if (Notification.permission === 'granted') {
      new Notification(title, { body, icon: '/logo.png' });
      return true;
    }
    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        new Notification(title, { body, icon: '/logo.png' });
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates a branded formal PDF Quotation or Invoice completely free in the browser using jsPDF.
 */
export function exportCommercialDocumentPdf(params: {
  kind: 'QUOTATION' | 'INVOICE';
  documentNumber: string;
  clientName: string;
  clientEmail?: string;
  companyName?: string;
  issueDate: string;
  dueDate: string;
  status: string;
  items: QuotationLineItem[];
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  verifiedPaidAmount?: number;
  outstandingAmount?: number;
  notes?: string;
}): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;

  // Header band
  doc.setFillColor(16, 24, 40);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(245, 184, 0);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SRI CORE SOLUTIONS', margin, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(245, 184, 0);
  doc.text(`${params.kind}  •  ${params.documentNumber}`, margin, 25);

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8.5);
  doc.text(`Status: ${params.status.toUpperCase()}`, pageWidth - margin, 16, { align: 'right' });
  doc.text(`Issued: ${params.issueDate}`, pageWidth - margin, 22, { align: 'right' });
  doc.text(
    `${params.kind === 'QUOTATION' ? 'Valid Until' : 'Due Date'}: ${params.dueDate}`,
    pageWidth - margin,
    28,
    { align: 'right' }
  );

  let y = 46;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('BILL TO', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(params.clientName || 'Valued Client', margin, y);
  y += 5;
  if (params.companyName) {
    doc.text(params.companyName, margin, y);
    y += 5;
  }
  if (params.clientEmail) {
    doc.setTextColor(100, 116, 139);
    doc.text(params.clientEmail, margin, y);
    y += 5;
  }

  y += 6;
  // Line items table header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Description', margin + 2, y + 5.5);
  doc.text('Qty', pageWidth - margin - 52, y + 5.5, { align: 'right' });
  doc.text('Unit (INR)', pageWidth - margin - 28, y + 5.5, { align: 'right' });
  doc.text('Amount (INR)', pageWidth - margin - 2, y + 5.5, { align: 'right' });
  y += 12;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  params.items.forEach((item) => {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(30, 41, 59);
    doc.text(String(item.description || '').slice(0, 62), margin + 2, y);
    doc.text(String(item.quantity), pageWidth - margin - 52, y, { align: 'right' });
    doc.text(Number(item.unitPrice).toLocaleString('en-IN'), pageWidth - margin - 28, y, {
      align: 'right',
    });
    doc.text(Number(item.amount).toLocaleString('en-IN'), pageWidth - margin - 2, y, {
      align: 'right',
    });
    y += 7;
  });

  y += 4;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  const drawTotalLine = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10.5 : 9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(label, pageWidth - margin - 46, y, { align: 'right' });
    doc.text(value, pageWidth - margin - 2, y, { align: 'right' });
    y += 6.5;
  };

  drawTotalLine('Subtotal:', `INR ${params.subtotal.toLocaleString('en-IN')}`);
  drawTotalLine(`Tax (${params.taxPercent}%):`, `INR ${params.taxAmount.toLocaleString('en-IN')}`);
  drawTotalLine('Total Amount:', `INR ${params.totalAmount.toLocaleString('en-IN')}`, true);

  if (params.kind === 'INVOICE') {
    drawTotalLine(
      'Verified Payments Received:',
      `INR ${Number(params.verifiedPaidAmount || 0).toLocaleString('en-IN')}`
    );
    drawTotalLine(
      'Outstanding Balance:',
      `INR ${Number(params.outstandingAmount || 0).toLocaleString('en-IN')}`,
      true
    );
  }

  if (params.notes) {
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Notes & Payment Terms:', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(params.notes, pageWidth - margin * 2);
    doc.text(wrapped, margin, y);
  }

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'Sri Core Solutions • Zero-Cost Automated Business Portal • Verified payments only count toward settlement.',
    margin,
    285
  );

  doc.save(`${params.documentNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}
