import React, { useMemo, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  PauseCircle,
  PlayCircle,
  Plus,
  Receipt,
  Repeat,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../../lib/firebase';
import { Payment, Project, ServiceSubscription, User } from '../../types';
import { Button } from '../../components/ui/Button';
import { ShimmerTableRows } from '../../components/ui/DashboardSuspense';
import { useAuth } from '../../contexts/AuthContext';
import { logActivity } from '../../lib/activityLogger';
import {
  useAdminPayments,
  useAdminProjects,
  useAdminUsers,
} from '../../hooks/useDashboardQueries';
import {
  invalidateBusinessCaches,
  useAdminInvoices,
  useAdminSubscriptions,
} from '../../hooks/useBusinessAutomationQueries';
import {
  computeMonthlyRecurringEquivalent,
  isVerifiedRevenuePayment,
  normalizeTimestampToDate,
} from '../../lib/businessAutomationEngine';
import { trackFirestoreWrite } from '../../lib/resourceQuotaTracker';
import { normalizeToCanonicalRole } from '../../lib/rbac';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addMonthsIso(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

const SERVICE_TYPE_LABELS: Record<ServiceSubscription['serviceType'], string> = {
  maintenance: 'Maintenance & SLA',
  cloud_hosting_support: 'Cloud & Hosting Support',
  iot_monitoring: 'IoT Fleet Monitoring',
  ai_retainer: 'AI/ML Retainer',
  software_support: 'Software Support',
};

export default function AdminSubscriptions() {
  const { userProfile } = useAuth();
  const { data: subscriptions = [], isLoading } = useAdminSubscriptions();
  const { data: invoices = [] } = useAdminInvoices();
  const { data: rawPayments = [] } = useAdminPayments();
  const { data: rawProjects = [] } = useAdminProjects();
  const { data: rawUsers = [] } = useAdminUsers();

  const payments = rawPayments as Payment[];
  const projects = rawProjects as Project[];
  const users = rawUsers as User[];

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(
    null
  );

  const [form, setForm] = useState({
    planName: '',
    serviceType: 'maintenance' as ServiceSubscription['serviceType'],
    clientId: '',
    clientName: '',
    clientEmail: '',
    projectId: '',
    billingCycle: 'monthly' as ServiceSubscription['billingCycle'],
    amount: '',
    startDate: todayIso(),
    renewalDate: addMonthsIso(1),
    autoRemind: true,
    notes: '',
  });

  const clientUsers = useMemo(
    () => users.filter((u) => normalizeToCanonicalRole(u.role) === 'CLIENT'),
    [users]
  );

  const enrichedSubs = useMemo(() => {
    const now = Date.now();
    return subscriptions.map((sub) => {
      const renewalDateObj = normalizeTimestampToDate(sub.renewalDate);
      const daysUntilRenewal = renewalDateObj
        ? Math.ceil((renewalDateObj.getTime() - now) / (1000 * 60 * 60 * 24))
        : null;
      let computedHealth: ServiceSubscription['status'] = sub.status;
      if (sub.status === 'active' && daysUntilRenewal !== null) {
        if (daysUntilRenewal < 0) computedHealth = 'overdue';
        else if (daysUntilRenewal <= 14) computedHealth = 'expiring_soon';
      }
      return {
        ...sub,
        daysUntilRenewal,
        computedHealth,
      };
    });
  }, [subscriptions]);

  const metrics = useMemo(() => {
    const activeSubs = enrichedSubs.filter((s) =>
      ['active', 'expiring_soon', 'overdue'].includes(s.computedHealth)
    );
    const mrr = activeSubs.reduce(
      (sum, s) =>
        sum +
        (Number(s.mrrEquivalent) || computeMonthlyRecurringEquivalent(s.amount, s.billingCycle)),
      0
    );
    const dueSoonOrOverdue = activeSubs.filter(
      (s) => s.computedHealth === 'expiring_soon' || s.computedHealth === 'overdue'
    ).length;

    return {
      activeCount: activeSubs.length,
      mrr: Math.round(mrr * 100) / 100,
      arr: Math.round(mrr * 12 * 100) / 100,
      dueSoonOrOverdue,
    };
  }, [enrichedSubs]);

  const mrrByServiceType = useMemo(() => {
    const buckets = new Map<string, number>();
    enrichedSubs
      .filter((s) => ['active', 'expiring_soon', 'overdue'].includes(s.computedHealth))
      .forEach((s) => {
        const label = SERVICE_TYPE_LABELS[s.serviceType] || s.serviceType;
        const mrr =
          Number(s.mrrEquivalent) || computeMonthlyRecurringEquivalent(s.amount, s.billingCycle);
        buckets.set(label, Math.round(((buckets.get(label) || 0) + mrr) * 100) / 100);
      });
    return Array.from(buckets.entries()).map(([service, mrr]) => ({ service, mrr }));
  }, [enrichedSubs]);

  const subscriptionPayments = useMemo(
    () =>
      payments.filter(
        (p) => Boolean(p.subscriptionId) || p.paymentType === 'subscription'
      ),
    [payments]
  );

  const filteredSubs = useMemo(() => {
    if (statusFilter === 'all') return enrichedSubs;
    return enrichedSubs.filter(
      (s) => s.computedHealth === statusFilter || s.status === statusFilter
    );
  }, [enrichedSubs, statusFilter]);

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.planName.trim() || !form.clientName.trim() || !amount || amount <= 0) {
      setFeedback({
        message: 'Plan name, client name, and positive recurring amount are required.',
        type: 'error',
      });
      return;
    }

    setSubmitting(true);
    try {
      const mrrEquivalent = computeMonthlyRecurringEquivalent(amount, form.billingCycle);
      const selectedProject = projects.find((p) => (p.id || p.projectId) === form.projectId);

      const payload: Record<string, any> = {
        planName: form.planName.trim(),
        serviceType: form.serviceType,
        clientName: form.clientName.trim(),
        billingCycle: form.billingCycle,
        amount,
        mrrEquivalent,
        currency: 'INR',
        startDate: form.startDate || todayIso(),
        renewalDate: form.renewalDate || addMonthsIso(1),
        status: 'active',
        autoRemind: Boolean(form.autoRemind),
        createdBy: userProfile?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (form.clientId) payload.clientId = form.clientId;
      if (form.clientEmail.trim()) payload.clientEmail = form.clientEmail.trim();
      if (selectedProject) {
        payload.projectId = selectedProject.id || selectedProject.projectId;
        payload.projectName = selectedProject.projectTitle || selectedProject.name;
      }
      if (form.notes.trim()) payload.notes = form.notes.trim();

      const ref = await addDoc(collection(db, 'subscriptions'), payload);
      trackFirestoreWrite(1);

      if (selectedProject?.id) {
        await updateDoc(doc(db, 'projects', selectedProject.id), {
          maintenanceSubscriptionId: ref.id,
          maintenancePlanName: payload.planName,
          updatedAt: serverTimestamp(),
        });
        trackFirestoreWrite(1);
      }

      invalidateBusinessCaches(['subscriptions']);
      if (userProfile?.uid) {
        void logActivity(
          'SUBSCRIPTION_CREATED',
          userProfile.uid,
          ref.id,
          'subscription',
          `Created recurring plan "${payload.planName}" for ${payload.clientName} (MRR ₹${mrrEquivalent.toLocaleString('en-IN')})`
        );
      }

      setShowModal(false);
      setForm({
        planName: '',
        serviceType: 'maintenance',
        clientId: '',
        clientName: '',
        clientEmail: '',
        projectId: '',
        billingCycle: 'monthly',
        amount: '',
        startDate: todayIso(),
        renewalDate: addMonthsIso(1),
        autoRemind: true,
        notes: '',
      });
      setFeedback({ message: `Subscription "${payload.planName}" activated.`, type: 'success' });
    } catch (error) {
      console.error('Error creating subscription:', error);
      setFeedback({ message: 'Failed to create subscription plan.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendRenewalReminder = async (sub: ServiceSubscription) => {
    if (!sub.id) return;
    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        lastReminderSentAt: nowIso,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);

      if (sub.clientId) {
        await addDoc(collection(db, 'notifications'), {
          userId: sub.clientId,
          title: `Renewal Reminder: ${sub.planName}`,
          message: `Your Sri Core Solutions ${sub.planName} plan (₹${sub.amount.toLocaleString('en-IN')}) is scheduled for renewal on ${sub.renewalDate}.`,
          read: false,
          createdAt: serverTimestamp(),
        });
        trackFirestoreWrite(1);
      }

      invalidateBusinessCaches(['subscriptions']);
      if (userProfile?.uid) {
        void logActivity(
          'SUBSCRIPTION_REMINDER_SENT',
          userProfile.uid,
          sub.id,
          'subscription',
          `Sent renewal reminder for ${sub.planName} (${sub.clientName})`
        );
      }
      setFeedback({
        message: sub.clientId
          ? `In-app renewal reminder dispatched to ${sub.clientName}.`
          : `Reminder timestamp recorded for ${sub.clientName}.`,
        type: 'success',
      });
    } catch (error) {
      console.error('Error sending renewal reminder:', error);
      setFeedback({ message: 'Failed to record renewal reminder.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateRenewalInvoice = async (sub: ServiceSubscription) => {
    setSubmitting(true);
    try {
      const invoiceNumber = `SCS-SUB-${new Date().getFullYear()}-${String(
        invoices.length + 101
      ).padStart(3, '0')}`;
      const payload: Record<string, any> = {
        invoiceNumber,
        clientName: sub.clientName,
        billingType: 'subscription',
        items: [
          {
            id: `sub-item-${Date.now()}`,
            description: `${sub.planName} (${sub.billingCycle} renewal)`,
            quantity: 1,
            unitPrice: sub.amount,
            amount: sub.amount,
          },
        ],
        subtotal: sub.amount,
        taxPercent: 0,
        taxAmount: 0,
        totalAmount: sub.amount,
        verifiedPaidAmount: 0,
        outstandingAmount: sub.amount,
        currency: sub.currency || 'INR',
        issueDate: todayIso(),
        dueDate: sub.renewalDate,
        status: 'issued',
        notes: `Recurring renewal invoice for ${sub.planName}. Settles upon Admin payment verification.`,
        createdBy: userProfile?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (sub.id) payload.subscriptionId = sub.id;
      if (sub.clientId) payload.clientId = sub.clientId;
      if (sub.clientEmail) payload.clientEmail = sub.clientEmail;
      if (sub.projectId) payload.projectId = sub.projectId;
      if (sub.projectName) payload.projectName = sub.projectName;

      const ref = await addDoc(collection(db, 'invoices'), payload);
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['invoices']);

      if (userProfile?.uid) {
        void logActivity(
          'SUBSCRIPTION_INVOICE_GENERATED',
          userProfile.uid,
          ref.id,
          'invoice',
          `Generated renewal invoice ${invoiceNumber} for ${sub.planName}`
        );
      }
      setFeedback({
        message: `Renewal invoice ${invoiceNumber} created under Finance & Payments.`,
        type: 'success',
      });
    } catch (error) {
      console.error('Failed to generate renewal invoice:', error);
      setFeedback({ message: 'Failed to generate renewal invoice.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (
    sub: ServiceSubscription,
    nextStatus: ServiceSubscription['status']
  ) => {
    if (!sub.id) return;
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['subscriptions']);
      setFeedback({
        message: `${sub.planName} status updated to ${nextStatus}.`,
        type: 'success',
      });
    } catch (error) {
      console.error('Error updating subscription status', error);
      setFeedback({ message: 'Failed to update subscription status.', type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Recurring Revenue &amp; Maintenance Plans
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Track monthly retainers, AMC agreements, renewal dates, reminders, and MRR/ARR analytics.
          </p>
        </div>
        <Button onClick={() => setShowModal(true)}>
          <Plus className="w-4 h-4 mr-1.5" /> New Service Plan
        </Button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/30 dark:border-red-900 dark:text-red-200'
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

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg">
              <Repeat className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Monthly Recurring Revenue
              </p>
              <h3 className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                ₹{metrics.mrr.toLocaleString('en-IN')}
              </h3>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-lg">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Annual Run Rate</p>
              <h3 className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                ₹{metrics.arr.toLocaleString('en-IN')}
              </h3>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 rounded-lg">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Active Plans</p>
              <h3 className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {metrics.activeCount}
              </h3>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-600 rounded-lg">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Renewals Due (≤14d) / Overdue
              </p>
              <h3 className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {metrics.dueSoonOrOverdue}
              </h3>
            </div>
          </div>
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
        <div className="p-4 border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Active Subscriptions &amp; Maintenance Agreements
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'active', 'expiring_soon', 'overdue', 'paused', 'cancelled'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize ${
                  statusFilter === status
                    ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-secondary)]'
                }`}
              >
                {status.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[var(--text-secondary)]">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
              <tr>
                <th className="px-5 py-3">Plan &amp; Client</th>
                <th className="px-5 py-3">Cycle &amp; Fee</th>
                <th className="px-5 py-3">MRR</th>
                <th className="px-5 py-3">Next Renewal</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <ShimmerTableRows rows={4} cols={6} />
              ) : filteredSubs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center">
                    No recurring plans match this filter. Add a maintenance or retainer plan to
                    track MRR.
                  </td>
                </tr>
              ) : (
                filteredSubs.map((sub) => (
                  <tr
                    key={sub.id}
                    className="border-b border-[var(--border-color)] hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[var(--text-primary)]">{sub.planName}</div>
                      <div className="text-xs">
                        {sub.clientName} • {SERVICE_TYPE_LABELS[sub.serviceType]}
                        {sub.projectName ? ` • ${sub.projectName}` : ''}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">
                      <div className="font-semibold text-[var(--text-primary)]">
                        ₹{Number(sub.amount || 0).toLocaleString('en-IN')}
                      </div>
                      <div className="text-xs capitalize">{sub.billingCycle}</div>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-emerald-600 tabular-nums">
                      ₹{Number(sub.mrrEquivalent || 0).toLocaleString('en-IN')}/mo
                    </td>
                    <td className="px-5 py-3.5 text-xs tabular-nums">
                      <div className="flex items-center gap-1.5 text-[var(--text-primary)] font-medium">
                        <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                        {sub.renewalDate}
                      </div>
                      {sub.daysUntilRenewal !== null && (
                        <div
                          className={`mt-0.5 ${
                            sub.daysUntilRenewal < 0
                              ? 'text-red-600 font-semibold'
                              : sub.daysUntilRenewal <= 14
                              ? 'text-amber-600 font-semibold'
                              : ''
                          }`}
                        >
                          {sub.daysUntilRenewal < 0
                            ? `${Math.abs(sub.daysUntilRenewal)}d overdue`
                            : `In ${sub.daysUntilRenewal}d`}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`uppercase text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-md ${
                          sub.computedHealth === 'active'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : sub.computedHealth === 'expiring_soon'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            : sub.computedHealth === 'overdue'
                            ? 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {sub.computedHealth.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={submitting}
                          onClick={() => handleSendRenewalReminder(sub)}
                          title="Send renewal reminder"
                        >
                          <BellRing className="w-3.5 h-3.5 mr-1" /> Remind
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={submitting}
                          onClick={() => handleGenerateRenewalInvoice(sub)}
                          title="Generate renewal invoice"
                        >
                          <Receipt className="w-3.5 h-3.5 mr-1" /> Invoice
                        </Button>
                        {sub.status === 'paused' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleStatus(sub, 'active')}
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                          </Button>
                        ) : sub.status !== 'cancelled' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleStatus(sub, 'paused')}
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Analytics + Payment History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <h3 className="text-base font-bold text-[var(--text-primary)] mb-1">
            MRR by Service Line
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mb-4">
            Monthly recurring revenue distribution across active plans.
          </p>
          {mrrByServiceType.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[var(--text-secondary)]">
              Add active subscriptions to visualize MRR breakdown.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mrrByServiceType}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="service" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: any) => `₹${Number(val || 0).toLocaleString('en-IN')}/mo`}
                  />
                  <Bar dataKey="mrr" name="MRR" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <h3 className="text-base font-bold text-[var(--text-primary)] mb-1">
            Subscription Payment History
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mb-4">
            Payments categorized under recurring plans &amp; maintenance contracts.
          </p>
          {subscriptionPayments.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-[var(--text-secondary)]">
              No subscription payments recorded yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {subscriptionPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-[var(--border-color)]"
                >
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] font-mono">
                      Ref: {p.transactionId || p.paymentId || p.invoiceNumber || 'N/A'}
                    </div>
                  </div>
                  <span
                    className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      isVerifiedRevenuePayment(p)
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isVerifiedRevenuePayment(p) ? 'Verified' : p.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Subscription Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--border-color)] w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Create Recurring Service Plan
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSubscription} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Plan Name *</label>
                <input
                  required
                  value={form.planName}
                  onChange={(e) => setForm((p) => ({ ...p, planName: e.target.value }))}
                  placeholder="e.g. IoT Cloud Monitoring & SLA Retainer"
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Service Type</label>
                  <select
                    value={form.serviceType}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        serviceType: e.target.value as ServiceSubscription['serviceType'],
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    {Object.entries(SERVICE_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Billing Cycle</label>
                  <select
                    value={form.billingCycle}
                    onChange={(e) => {
                      const cycle = e.target.value as ServiceSubscription['billingCycle'];
                      const months = cycle === 'annual' ? 12 : cycle === 'quarterly' ? 3 : 1;
                      setForm((p) => ({
                        ...p,
                        billingCycle: cycle,
                        renewalDate: addMonthsIso(months),
                      }));
                    }}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="annual">Annual</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Existing Client (optional)
                </label>
                <select
                  value={form.clientId}
                  onChange={(e) => {
                    const u = clientUsers.find((c) => (c.uid || c.id) === e.target.value);
                    setForm((p) => ({
                      ...p,
                      clientId: e.target.value,
                      clientName: u
                        ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email
                        : p.clientName,
                      clientEmail: u?.email || p.clientEmail,
                    }));
                  }}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="">Manual Client Name</option>
                  {clientUsers.map((c) => (
                    <option key={c.uid || c.id} value={c.uid || c.id}>
                      {c.firstName} {c.lastName} ({c.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Client Name *</label>
                  <input
                    required
                    value={form.clientName}
                    onChange={(e) => setForm((p) => ({ ...p, clientName: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Linked Project</label>
                  <select
                    value={form.projectId}
                    onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {projects.map((proj) => (
                      <option key={proj.id || proj.projectId} value={proj.id || proj.projectId}>
                        {proj.projectTitle || proj.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Fee (INR) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.amount}
                    onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Renewal Date</label>
                  <input
                    type="date"
                    required
                    value={form.renewalDate}
                    onChange={(e) => setForm((p) => ({ ...p, renewalDate: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {Number(form.amount) > 0 && (
                <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg px-3 py-2">
                  Computed MRR Contribution:{' '}
                  <strong>
                    ₹
                    {computeMonthlyRecurringEquivalent(
                      Number(form.amount),
                      form.billingCycle
                    ).toLocaleString('en-IN')}
                    /month
                  </strong>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={submitting}>
                  Activate Plan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
