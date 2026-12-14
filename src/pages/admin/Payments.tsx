import React, { useMemo, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle,
  CheckCircle2,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Search,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../../lib/firebase';
import {
  BusinessExpense,
  Invoice,
  Payment,
  PayrollRecord,
  Project,
  Quotation,
  QuotationLineItem,
  User,
} from '../../types';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { logActivity } from '../../lib/activityLogger';
import { useAuth } from '../../contexts/AuthContext';
import { ShimmerTableRows } from '../../components/ui/DashboardSuspense';
import { sanitizeSafeHttpUrl } from '../../components/ui/DriveLinkInput';
import { queryClient } from '../../lib/queryClient';
import {
  dashboardQueryKeys,
  invalidateAdminCaches,
  useAdminPayments,
  useAdminProjects,
  useAdminUsers,
} from '../../hooks/useDashboardQueries';
import {
  invalidateBusinessCaches,
  useAdminExpenses,
  useAdminInvoices,
  useAdminPayrollRecords,
  useAdminQuotations,
} from '../../hooks/useBusinessAutomationQueries';
import {
  computeMonthlyFinancialSeries,
  computeProjectProfitability,
  computeQuotationTotals,
  downloadCsvFile,
  exportCommercialDocumentPdf,
  isVerifiedRevenuePayment,
  recalculateInvoiceFromPayments,
} from '../../lib/businessAutomationEngine';
import { trackFirestoreWrite } from '../../lib/resourceQuotaTracker';
import { normalizeToCanonicalRole } from '../../lib/rbac';

type FinanceTab = 'payments' | 'quotations' | 'invoices' | 'expenses_payroll' | 'profitability';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function currentPeriodMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

export default function AdminPayments() {
  const { userProfile } = useAuth();
  const { data: rawPayments = [], isLoading: loadingPayments } = useAdminPayments();
  const { data: rawProjects = [] } = useAdminProjects();
  const { data: rawUsers = [] } = useAdminUsers();
  const { data: quotations = [], isLoading: loadingQuotations } = useAdminQuotations();
  const { data: invoices = [], isLoading: loadingInvoices } = useAdminInvoices();
  const { data: expenses = [], isLoading: loadingExpenses } = useAdminExpenses();
  const { data: payrollRecords = [], isLoading: loadingPayroll } = useAdminPayrollRecords();

  const payments = rawPayments as Payment[];
  const projects = rawProjects as Project[];
  const users = rawUsers as User[];

  const [activeTab, setActiveTab] = useState<FinanceTab>('payments');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(
    null
  );

  // Modals
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showPayrollModal, setShowPayrollModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Human-approval confirm dialog for payroll/stipend decisions
  const [payrollConfirm, setPayrollConfirm] = useState<{
    record: PayrollRecord;
    targetStatus: 'approved' | 'paid' | 'on_hold';
  } | null>(null);

  // Form states
  const [paymentForm, setPaymentForm] = useState({
    clientId: '',
    projectId: '',
    invoiceId: '',
    paymentType: 'advance' as Payment['paymentType'],
    amount: '',
    method: 'UPI_QR',
    transactionId: '',
    markVerifiedNow: false,
    notes: '',
  });

  const [quoteForm, setQuoteForm] = useState({
    clientId: '',
    clientName: '',
    clientEmail: '',
    companyName: '',
    serviceCategory: 'Software Engineering',
    description: 'Core engineering implementation & delivery',
    quantity: '1',
    unitPrice: '',
    taxPercent: '18',
    advancePercent: '40',
    validUntil: addDaysIso(15),
    notes: '40% advance upon approval, 60% upon verified delivery.',
  });

  const [invoiceForm, setInvoiceForm] = useState({
    clientId: '',
    clientName: '',
    clientEmail: '',
    projectId: '',
    billingType: 'advance' as Invoice['billingType'],
    description: 'Project milestone / advance billing',
    quantity: '1',
    unitPrice: '',
    taxPercent: '18',
    issueDate: todayIsoDate(),
    dueDate: addDaysIso(14),
    notes: 'Please upload UTR / transfer reference. Invoices are settled only after Admin verification.',
  });

  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: 'infrastructure' as BusinessExpense['category'],
    amount: '',
    expenseDate: todayIsoDate(),
    projectId: '',
    vendorName: '',
    paymentMethod: 'UPI / Bank Transfer',
    receiptUrl: '',
    notes: '',
  });

  const [payrollForm, setPayrollForm] = useState({
    userId: '',
    recordType: 'salary' as PayrollRecord['recordType'],
    periodMonth: currentPeriodMonth(),
    baseAmount: '',
    bonusAmount: '0',
    deductions: '0',
    notes: '',
  });

  const clientUsers = useMemo(
    () => users.filter((u) => normalizeToCanonicalRole(u.role) === 'CLIENT'),
    [users]
  );

  const workforceUsers = useMemo(
    () =>
      users.filter((u) => {
        const r = normalizeToCanonicalRole(u.role);
        return r === 'EMPLOYEE' || r === 'MENTOR' || r === 'INTERN_STUDENT';
      }),
    [users]
  );

  // Core KPIs (strictly verified revenue!)
  const stats = useMemo(() => {
    let totalCollected = 0;
    let pending = 0;
    let successful = 0;
    let failed = 0;
    let refunds = 0;
    let internshipRevenue = 0;
    let projectRevenue = 0;
    let subscriptionRevenue = 0;

    payments.forEach((data) => {
      if (isVerifiedRevenuePayment(data)) {
        const amt = Number(data.amount) || 0;
        totalCollected += amt;
        successful++;
        if (data.paymentType === 'internship_fee') internshipRevenue += amt;
        if (data.paymentType === 'subscription') subscriptionRevenue += amt;
        if (
          data.paymentType === 'advance' ||
          data.paymentType === 'milestone' ||
          data.paymentType === 'final'
        ) {
          projectRevenue += amt;
        }
      } else if (data.status === 'PENDING' || data.status === 'INITIATED') {
        pending++;
      } else if (data.status === 'FAILED') {
        failed++;
      } else if (data.status === 'REFUNDED') {
        refunds++;
      }
    });

    const outstandingReceivables = invoices
      .filter((inv) => !['paid', 'cancelled', 'draft'].includes(inv.status))
      .reduce((sum, inv) => sum + Math.max(0, Number(inv.outstandingAmount) || 0), 0);

    const directExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const paidPayroll = payrollRecords
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + (Number(p.netAmount) || 0), 0);
    const totalExpenses = Math.round((directExpenses + paidPayroll) * 100) / 100;
    const netProfit = Math.round((totalCollected - totalExpenses) * 100) / 100;

    return {
      totalCollected: Math.round(totalCollected * 100) / 100,
      pending,
      successful,
      failed,
      refunds,
      internshipRevenue,
      projectRevenue,
      subscriptionRevenue,
      outstandingReceivables: Math.round(outstandingReceivables * 100) / 100,
      directExpenses: Math.round(directExpenses * 100) / 100,
      paidPayroll: Math.round(paidPayroll * 100) / 100,
      totalExpenses,
      netProfit,
    };
  }, [payments, invoices, expenses, payrollRecords]);

  const monthlySeries = useMemo(
    () => computeMonthlyFinancialSeries(payments, expenses, payrollRecords, 6),
    [payments, expenses, payrollRecords]
  );

  const projectProfitability = useMemo(
    () => computeProjectProfitability(projects, payments, expenses),
    [projects, payments, expenses]
  );

  const patchPaymentInCache = (paymentId: string, patch: Partial<Payment>) => {
    queryClient.setQueryData<Record<string, any>[]>(
      dashboardQueryKeys.adminPayments,
      (prev) => (prev || []).map((item) => (item.id === paymentId ? { ...item, ...patch } : item))
    );
  };

  /**
   * Synchronizes linked invoice balance strictly from Admin-verified payments.
   */
  const syncLinkedInvoiceAfterPaymentChange = async (
    changedPayment: Payment,
    updatedPaymentsList: Payment[]
  ) => {
    const linkedInvoice = invoices.find(
      (inv) =>
        (changedPayment.invoiceId && inv.id === changedPayment.invoiceId) ||
        (changedPayment.invoiceNumber && inv.invoiceNumber === changedPayment.invoiceNumber)
    );
    if (!linkedInvoice?.id) return;

    const recalc = recalculateInvoiceFromPayments(linkedInvoice, updatedPaymentsList);
    await updateDoc(doc(db, 'invoices', linkedInvoice.id), {
      verifiedPaidAmount: recalc.verifiedPaidAmount,
      outstandingAmount: recalc.outstandingAmount,
      status: recalc.status,
      updatedAt: serverTimestamp(),
    });
    trackFirestoreWrite(1);
    invalidateBusinessCaches(['invoices']);
  };

  const handleVerifyPayment = async (payment: Payment) => {
    if (!payment.id) return;
    const previousSnapshot = queryClient.getQueryData<Record<string, any>[]>(
      dashboardQueryKeys.adminPayments
    );

    const updatedPayment: Payment = {
      ...payment,
      status: 'SUCCESS',
      verificationStatus: 'verified',
      approvedBy: userProfile?.uid || undefined,
    };

    patchPaymentInCache(payment.id, {
      status: 'SUCCESS',
      verificationStatus: 'verified',
      approvedBy: userProfile?.uid || undefined,
    });
    setFeedback({
      message: `Payment of ₹${payment.amount?.toLocaleString('en-IN') || 0} verified by Admin and credited to received revenue.`,
      type: 'success',
    });

    try {
      await updateDoc(doc(db, 'payments', payment.id), {
        status: 'SUCCESS',
        verificationStatus: 'verified',
        approvedAt: serverTimestamp(),
        approvedBy: userProfile?.uid || null,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);

      const updatedPaymentsList = payments.map((p) => (p.id === payment.id ? updatedPayment : p));
      await syncLinkedInvoiceAfterPaymentChange(updatedPayment, updatedPaymentsList);

      invalidateAdminCaches(['overview']);

      if (userProfile?.uid) {
        void logActivity(
          'PAYMENT_VERIFIED',
          userProfile.uid,
          payment.id,
          'payment',
          `Verified payment of ₹${payment.amount} (Ref: ${payment.transactionId || payment.paymentId || 'N/A'})`
        );
      }
    } catch (error) {
      console.error('Error verifying payment', error);
      if (previousSnapshot) {
        queryClient.setQueryData(dashboardQueryKeys.adminPayments, previousSnapshot);
      }
      setFeedback({ message: 'Failed to verify payment.', type: 'error' });
    }
  };

  const handleRejectPayment = async (payment: Payment) => {
    if (!payment.id) return;
    const reason = 'Invalid UTR / Payment not received in bank statement';
    const previousSnapshot = queryClient.getQueryData<Record<string, any>[]>(
      dashboardQueryKeys.adminPayments
    );

    patchPaymentInCache(payment.id, {
      status: 'FAILED',
      verificationStatus: 'failed',
      notes: reason,
    });
    setFeedback({
      message: 'Payment proof rejected. No revenue or invoice credit was applied.',
      type: 'success',
    });

    try {
      await updateDoc(doc(db, 'payments', payment.id), {
        status: 'FAILED',
        verificationStatus: 'failed',
        notes: reason,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);

      invalidateAdminCaches(['overview']);

      if (userProfile?.uid) {
        void logActivity(
          'PAYMENT_REJECTED',
          userProfile.uid,
          payment.id,
          'payment',
          `Rejected payment of ₹${payment.amount}: ${reason}`
        );
      }
    } catch (error) {
      console.error('Error rejecting payment', error);
      if (previousSnapshot) {
        queryClient.setQueryData(dashboardQueryKeys.adminPayments, previousSnapshot);
      }
      setFeedback({ message: 'Failed to reject payment.', type: 'error' });
    }
  };

  const handleRefund = async (payment: Payment) => {
    if (!payment.id) return;
    if (payment.status !== 'SUCCESS') {
      setFeedback({ message: 'Can only refund verified successful payments.', type: 'error' });
      return;
    }

    const previousSnapshot = queryClient.getQueryData<Record<string, any>[]>(
      dashboardQueryKeys.adminPayments
    );

    const refundedPayment: Payment = {
      ...payment,
      status: 'REFUNDED',
    };

    patchPaymentInCache(payment.id, { status: 'REFUNDED' });
    setFeedback({
      message: `Refund recorded for payment ${payment.paymentId || payment.id}.`,
      type: 'success',
    });

    try {
      await updateDoc(doc(db, 'payments', payment.id), {
        status: 'REFUNDED',
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);

      const updatedPaymentsList = payments.map((p) => (p.id === payment.id ? refundedPayment : p));
      await syncLinkedInvoiceAfterPaymentChange(refundedPayment, updatedPaymentsList);

      invalidateAdminCaches(['overview']);

      if (userProfile?.uid) {
        void logActivity(
          'PAYMENT_REFUNDED',
          userProfile.uid,
          payment.id,
          'payment',
          `Refunded ₹${payment.amount}`
        );
      }
    } catch (error) {
      console.error('Error processing refund', error);
      if (previousSnapshot) {
        queryClient.setQueryData(dashboardQueryKeys.adminPayments, previousSnapshot);
      }
      setFeedback({ message: 'Failed to process refund.', type: 'error' });
    }
  };

  const handleCreatePaymentRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(paymentForm.amount);
    if (!amount || amount <= 0) {
      setFeedback({ message: 'Please enter a valid positive payment amount.', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const selectedInvoice = invoices.find((inv) => inv.id === paymentForm.invoiceId);
      const selectedProject = projects.find(
        (p) => (p.id || p.projectId) === (paymentForm.projectId || selectedInvoice?.projectId)
      );
      const resolvedClientId =
        paymentForm.clientId || selectedInvoice?.clientId || selectedProject?.clientId || 'offline-client';

      const payload: Record<string, any> = {
        clientId: resolvedClientId,
        amount,
        currency: 'INR',
        date: serverTimestamp(),
        paymentType: paymentForm.paymentType,
        method: paymentForm.method || 'UPI_QR',
        transactionId: paymentForm.transactionId.trim() || `TXN-${Date.now().toString().slice(-6)}`,
        paymentId: paymentForm.transactionId.trim() || `PAY-${Date.now().toString().slice(-6)}`,
        status: paymentForm.markVerifiedNow ? 'SUCCESS' : 'PENDING',
        verificationStatus: paymentForm.markVerifiedNow ? 'verified' : 'pending',
        notes: paymentForm.notes.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (selectedProject) {
        payload.projectId = selectedProject.id || selectedProject.projectId;
        payload.projectName = selectedProject.projectTitle || selectedProject.name;
      }
      if (selectedInvoice?.id) {
        payload.invoiceId = selectedInvoice.id;
        payload.invoiceNumber = selectedInvoice.invoiceNumber;
      }
      if (paymentForm.markVerifiedNow) {
        payload.approvedAt = serverTimestamp();
        payload.approvedBy = userProfile?.uid || 'admin';
      }

      const ref = await addDoc(collection(db, 'payments'), payload);
      trackFirestoreWrite(1);

      if (paymentForm.markVerifiedNow && selectedInvoice?.id) {
        const syntheticPayment: Payment = {
          id: ref.id,
          ...(payload as any),
        };
        await syncLinkedInvoiceAfterPaymentChange(syntheticPayment, [syntheticPayment, ...payments]);
      }

      invalidateAdminCaches(['payments', 'overview']);
      if (userProfile?.uid) {
        void logActivity(
          'PAYMENT_RECORDED',
          userProfile.uid,
          ref.id,
          'payment',
          `Recorded ₹${amount.toLocaleString('en-IN')} (${payload.status})`
        );
      }

      setShowPaymentModal(false);
      setPaymentForm({
        clientId: '',
        projectId: '',
        invoiceId: '',
        paymentType: 'advance',
        amount: '',
        method: 'UPI_QR',
        transactionId: '',
        markVerifiedNow: false,
        notes: '',
      });
      setFeedback({
        message: paymentForm.markVerifiedNow
          ? 'Admin-verified payment recorded and applied to revenue.'
          : 'Pending payment recorded. Verify after confirming bank/UPI credit.',
        type: 'success',
      });
    } catch (error) {
      console.error('Error creating payment:', error);
      setFeedback({ message: 'Failed to save payment record.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Number(quoteForm.quantity) || 1);
    const unitPrice = Number(quoteForm.unitPrice) || 0;
    const taxPercent = Math.max(0, Math.min(100, Number(quoteForm.taxPercent) || 0));
    const advancePercent = Math.max(0, Math.min(100, Number(quoteForm.advancePercent) || 0));

    if (!quoteForm.clientName.trim() || unitPrice <= 0) {
      setFeedback({ message: 'Client name and unit price are required.', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const items: QuotationLineItem[] = [
        {
          id: `item-${Date.now()}`,
          description: quoteForm.description.trim() || 'Engineering services',
          quantity: qty,
          unitPrice,
          amount: Math.round(qty * unitPrice * 100) / 100,
        },
      ];
      const totals = computeQuotationTotals(items, taxPercent);
      const quoteNumber = `SCS-QT-${new Date().getFullYear()}-${String(
        quotations.length + 101
      ).padStart(3, '0')}`;

      const payload: Record<string, any> = {
        quoteNumber,
        clientName: quoteForm.clientName.trim(),
        serviceCategory: quoteForm.serviceCategory.trim(),
        items,
        subtotal: totals.subtotal,
        taxPercent,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
        advancePercent,
        currency: 'INR',
        validUntil: quoteForm.validUntil || addDaysIso(15),
        status: 'sent',
        createdBy: userProfile?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (quoteForm.clientId) payload.clientId = quoteForm.clientId;
      if (quoteForm.clientEmail.trim()) payload.clientEmail = quoteForm.clientEmail.trim();
      if (quoteForm.companyName.trim()) payload.companyName = quoteForm.companyName.trim();
      if (quoteForm.notes.trim()) payload.notes = quoteForm.notes.trim();

      const ref = await addDoc(collection(db, 'quotations'), payload);
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['quotations']);

      if (userProfile?.uid) {
        void logActivity(
          'QUOTATION_CREATED',
          userProfile.uid,
          ref.id,
          'quotation',
          `Created quotation ${quoteNumber} for ${payload.clientName} (₹${totals.totalAmount.toLocaleString('en-IN')})`
        );
      }

      setShowQuotationModal(false);
      setQuoteForm({
        clientId: '',
        clientName: '',
        clientEmail: '',
        companyName: '',
        serviceCategory: 'Software Engineering',
        description: 'Core engineering implementation & delivery',
        quantity: '1',
        unitPrice: '',
        taxPercent: '18',
        advancePercent: '40',
        validUntil: addDaysIso(15),
        notes: '40% advance upon approval, 60% upon verified delivery.',
      });
      setFeedback({ message: `Quotation ${quoteNumber} created.`, type: 'success' });
    } catch (error) {
      console.error('Error creating quotation:', error);
      setFeedback({ message: 'Failed to create quotation.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateQuotationStatus = async (
    quote: Quotation,
    status: Quotation['status']
  ) => {
    if (!quote.id) return;
    try {
      await updateDoc(doc(db, 'quotations', quote.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['quotations']);
      setFeedback({
        message: `Quotation ${quote.quoteNumber} updated to ${status.replace('_', ' ')}.`,
        type: 'success',
      });
    } catch (error) {
      console.error('Failed to update quotation status', error);
      setFeedback({ message: 'Could not update quotation status.', type: 'error' });
    }
  };

  const handleConvertQuotationToInvoice = async (quote: Quotation) => {
    setSubmitting(true);
    try {
      const invoiceNumber = `SCS-INV-${new Date().getFullYear()}-${String(
        invoices.length + 101
      ).padStart(3, '0')}`;
      const issueDate = todayIsoDate();
      const dueDate = addDaysIso(14);

      const payload: Record<string, any> = {
        invoiceNumber,
        clientName: quote.clientName,
        billingType: 'advance',
        items: quote.items,
        subtotal: quote.subtotal,
        taxPercent: quote.taxPercent,
        taxAmount: quote.taxAmount,
        totalAmount: quote.totalAmount,
        verifiedPaidAmount: 0,
        outstandingAmount: quote.totalAmount,
        currency: quote.currency || 'INR',
        issueDate,
        dueDate,
        status: 'issued',
        createdBy: userProfile?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (quote.id) payload.quotationId = quote.id;
      if (quote.projectId) payload.projectId = quote.projectId;
      if (quote.clientId) payload.clientId = quote.clientId;
      if (quote.clientEmail) payload.clientEmail = quote.clientEmail;
      if (quote.notes) payload.notes = quote.notes;

      const ref = await addDoc(collection(db, 'invoices'), payload);
      trackFirestoreWrite(1);
      if (quote.id && quote.status !== 'approved') {
        await updateDoc(doc(db, 'quotations', quote.id), {
          status: 'approved',
          updatedAt: serverTimestamp(),
        });
        trackFirestoreWrite(1);
      }

      invalidateBusinessCaches(['invoices', 'quotations']);
      if (userProfile?.uid) {
        void logActivity(
          'INVOICE_GENERATED',
          userProfile.uid,
          ref.id,
          'invoice',
          `Converted quotation ${quote.quoteNumber} to invoice ${invoiceNumber}`
        );
      }

      setActiveTab('invoices');
      setFeedback({
        message: `Invoice ${invoiceNumber} issued from ${quote.quoteNumber}.`,
        type: 'success',
      });
    } catch (error) {
      console.error('Error converting quotation to invoice', error);
      setFeedback({ message: 'Failed to generate invoice from quotation.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Number(invoiceForm.quantity) || 1);
    const unitPrice = Number(invoiceForm.unitPrice) || 0;
    const taxPercent = Math.max(0, Math.min(100, Number(invoiceForm.taxPercent) || 0));

    if (!invoiceForm.clientName.trim() || unitPrice <= 0) {
      setFeedback({ message: 'Client name and amount are required.', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const items: QuotationLineItem[] = [
        {
          id: `inv-item-${Date.now()}`,
          description: invoiceForm.description.trim() || 'Engineering invoice item',
          quantity: qty,
          unitPrice,
          amount: Math.round(qty * unitPrice * 100) / 100,
        },
      ];
      const totals = computeQuotationTotals(items, taxPercent);
      const invoiceNumber = `SCS-INV-${new Date().getFullYear()}-${String(
        invoices.length + 101
      ).padStart(3, '0')}`;
      const selectedProject = projects.find(
        (p) => (p.id || p.projectId) === invoiceForm.projectId
      );

      const payload: Record<string, any> = {
        invoiceNumber,
        clientName: invoiceForm.clientName.trim(),
        billingType: invoiceForm.billingType,
        items,
        subtotal: totals.subtotal,
        taxPercent,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
        verifiedPaidAmount: 0,
        outstandingAmount: totals.totalAmount,
        currency: 'INR',
        issueDate: invoiceForm.issueDate || todayIsoDate(),
        dueDate: invoiceForm.dueDate || addDaysIso(14),
        status: 'issued',
        createdBy: userProfile?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (invoiceForm.clientId) payload.clientId = invoiceForm.clientId;
      if (invoiceForm.clientEmail.trim()) payload.clientEmail = invoiceForm.clientEmail.trim();
      if (selectedProject) {
        payload.projectId = selectedProject.id || selectedProject.projectId;
        payload.projectName = selectedProject.projectTitle || selectedProject.name;
      }
      if (invoiceForm.notes.trim()) payload.notes = invoiceForm.notes.trim();

      const ref = await addDoc(collection(db, 'invoices'), payload);
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['invoices']);

      if (userProfile?.uid) {
        void logActivity(
          'INVOICE_CREATED',
          userProfile.uid,
          ref.id,
          'invoice',
          `Issued invoice ${invoiceNumber} for ₹${totals.totalAmount.toLocaleString('en-IN')}`
        );
      }

      setShowInvoiceModal(false);
      setInvoiceForm({
        clientId: '',
        clientName: '',
        clientEmail: '',
        projectId: '',
        billingType: 'advance',
        description: 'Project milestone / advance billing',
        quantity: '1',
        unitPrice: '',
        taxPercent: '18',
        issueDate: todayIsoDate(),
        dueDate: addDaysIso(14),
        notes: 'Please upload UTR / transfer reference. Invoices are settled only after Admin verification.',
      });
      setFeedback({ message: `Invoice ${invoiceNumber} created.`, type: 'success' });
    } catch (error) {
      console.error('Error creating invoice', error);
      setFeedback({ message: 'Failed to create invoice.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expenseForm.amount);
    if (!expenseForm.title.trim() || !amount || amount <= 0) {
      setFeedback({ message: 'Expense title and positive amount are required.', type: 'error' });
      return;
    }

    const safeReceipt = expenseForm.receiptUrl.trim()
      ? sanitizeSafeHttpUrl(expenseForm.receiptUrl.trim())
      : '';
    if (expenseForm.receiptUrl.trim() && !safeReceipt) {
      setFeedback({ message: 'Receipt URL must be a valid http(s) link.', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const selectedProject = projects.find(
        (p) => (p.id || p.projectId) === expenseForm.projectId
      );
      const payload: Record<string, any> = {
        title: expenseForm.title.trim(),
        category: expenseForm.category,
        amount,
        currency: 'INR',
        expenseDate: expenseForm.expenseDate || todayIsoDate(),
        status: 'approved',
        recordedBy: userProfile?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (selectedProject) {
        payload.projectId = selectedProject.id || selectedProject.projectId;
        payload.projectName = selectedProject.projectTitle || selectedProject.name;
      }
      if (expenseForm.vendorName.trim()) payload.vendorName = expenseForm.vendorName.trim();
      if (expenseForm.paymentMethod.trim()) payload.paymentMethod = expenseForm.paymentMethod.trim();
      if (safeReceipt) payload.receiptUrl = safeReceipt;
      if (expenseForm.notes.trim()) payload.notes = expenseForm.notes.trim();

      const ref = await addDoc(collection(db, 'expenses'), payload);
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['expenses']);

      if (userProfile?.uid) {
        void logActivity(
          'EXPENSE_RECORDED',
          userProfile.uid,
          ref.id,
          'expense',
          `Recorded expense "${payload.title}" of ₹${amount.toLocaleString('en-IN')}`
        );
      }

      setShowExpenseModal(false);
      setExpenseForm({
        title: '',
        category: 'infrastructure',
        amount: '',
        expenseDate: todayIsoDate(),
        projectId: '',
        vendorName: '',
        paymentMethod: 'UPI / Bank Transfer',
        receiptUrl: '',
        notes: '',
      });
      setFeedback({ message: 'Business expense recorded.', type: 'success' });
    } catch (error) {
      console.error('Error recording expense', error);
      setFeedback({ message: 'Failed to record expense.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUser = workforceUsers.find((u) => (u.uid || u.id) === payrollForm.userId);
    const baseAmount = Math.max(0, Number(payrollForm.baseAmount) || 0);
    const bonusAmount = Math.max(0, Number(payrollForm.bonusAmount) || 0);
    const deductions = Math.max(0, Number(payrollForm.deductions) || 0);
    const netAmount = Math.max(0, Math.round((baseAmount + bonusAmount - deductions) * 100) / 100);

    if (!targetUser) {
      setFeedback({ message: 'Please select an employee, mentor, or intern.', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const canonicalRole = normalizeToCanonicalRole(targetUser.role) as
        | 'EMPLOYEE'
        | 'MENTOR'
        | 'INTERN_STUDENT';
      const payload: Record<string, any> = {
        userId: targetUser.uid || targetUser.id || '',
        userName:
          `${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim() || targetUser.email,
        roleType: canonicalRole,
        recordType: payrollForm.recordType,
        periodMonth: payrollForm.periodMonth || currentPeriodMonth(),
        baseAmount,
        bonusAmount,
        deductions,
        netAmount,
        currency: 'INR',
        // Always starts as pending_approval to enforce explicit human approval!
        status: 'pending_approval',
        createdBy: userProfile?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (targetUser.email) payload.userEmail = targetUser.email;
      if (payrollForm.notes.trim()) payload.notes = payrollForm.notes.trim();

      const ref = await addDoc(collection(db, 'payrollRecords'), payload);
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['payrollRecords']);

      if (userProfile?.uid) {
        void logActivity(
          'PAYROLL_DRAFTED',
          userProfile.uid,
          ref.id,
          'payroll',
          `Drafted ${payload.recordType} of ₹${netAmount.toLocaleString('en-IN')} for ${payload.userName} (${payload.periodMonth}) — pending human approval`
        );
      }

      setShowPayrollModal(false);
      setPayrollForm({
        userId: '',
        recordType: 'salary',
        periodMonth: currentPeriodMonth(),
        baseAmount: '',
        bonusAmount: '0',
        deductions: '0',
        notes: '',
      });
      setFeedback({
        message: 'Payroll/stipend drafted in Pending Approval status. Explicit Admin confirmation is required to approve or disburse.',
        type: 'success',
      });
    } catch (error) {
      console.error('Error creating payroll record', error);
      setFeedback({ message: 'Failed to create payroll record.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayrollStatus = async () => {
    if (!payrollConfirm?.record.id) return;
    setSubmitting(true);
    try {
      const { record, targetStatus } = payrollConfirm;
      const updates: Record<string, any> = {
        status: targetStatus,
        updatedAt: serverTimestamp(),
      };
      if (targetStatus === 'approved' || targetStatus === 'paid') {
        updates.approvedBy = userProfile?.uid || 'admin';
      }
      if (targetStatus === 'paid') {
        updates.paidDate = todayIsoDate();
      }

      await updateDoc(doc(db, 'payrollRecords', record.id), updates);
      trackFirestoreWrite(1);
      invalidateBusinessCaches(['payrollRecords']);

      if (userProfile?.uid) {
        void logActivity(
          'PAYROLL_STATUS_UPDATED',
          userProfile.uid,
          record.id,
          'payroll',
          `Human-approved ${record.recordType} for ${record.userName} (${record.periodMonth}) -> ${targetStatus.toUpperCase()}`
        );
      }

      setFeedback({
        message: `${record.userName}'s ${record.recordType} (${record.periodMonth}) marked as ${targetStatus.toUpperCase()}.`,
        type: 'success',
      });
      setPayrollConfirm(null);
    } catch (error) {
      console.error('Error updating payroll status', error);
      setFeedback({ message: 'Failed to update payroll status.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportProfitAndLossCsv = () => {
    downloadCsvFile(
      `sricore-pnl-${todayIsoDate()}.csv`,
      ['Month', 'Verified Revenue (INR)', 'Business Expenses + Disbursed Payroll (INR)', 'Net Profit (INR)'],
      monthlySeries.map((m) => [m.label, m.revenue, m.expenses, m.netProfit])
    );
  };

  const filteredPayments = payments.filter((p) => {
    const q = searchTerm.toLowerCase();
    return (
      !q ||
      p.paymentId?.toLowerCase().includes(q) ||
      p.transactionId?.toLowerCase().includes(q) ||
      p.orderId?.toLowerCase().includes(q) ||
      p.invoiceNumber?.toLowerCase().includes(q) ||
      p.projectName?.toLowerCase().includes(q) ||
      (p.status || '').toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ id: FinanceTab; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: 'payments',
      label: 'Payments & Proofs',
      icon: <ShieldCheck className="w-4 h-4" />,
      badge: stats.pending > 0 ? stats.pending : undefined,
    },
    {
      id: 'quotations',
      label: 'Quotations',
      icon: <FileText className="w-4 h-4" />,
      badge: quotations.length || undefined,
    },
    {
      id: 'invoices',
      label: 'Invoices & Receivables',
      icon: <Receipt className="w-4 h-4" />,
      badge: invoices.filter((i) => i.status === 'overdue').length || undefined,
    },
    {
      id: 'expenses_payroll',
      label: 'Expenses & Payroll',
      icon: <Wallet className="w-4 h-4" />,
      badge: payrollRecords.filter((r) => r.status === 'pending_approval').length || undefined,
    },
    {
      id: 'profitability',
      label: 'P&L & Profitability',
      icon: <BarChart3 className="w-4 h-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Financial Management & Payments
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Verified revenue accounting, quotations, invoices, expenses, payroll, and real-time P&amp;L.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowQuotationModal(true)}>
            <Plus className="w-4 h-4 mr-1.5" /> New Quotation
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowInvoiceModal(true)}>
            <Plus className="w-4 h-4 mr-1.5" /> New Invoice
          </Button>
          <Button size="sm" onClick={() => setShowPaymentModal(true)}>
            <Plus className="w-4 h-4 mr-1.5" /> Record Payment
          </Button>
        </div>
      </div>

      {/* Safeguard Banner */}
      <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/80 dark:bg-amber-950/25 flex items-start gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
        <ShieldCheck className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
        <div>
          <span className="font-semibold">Strict Revenue Safeguard:</span> Only payments explicitly
          verified by an authorized Administrator count toward received revenue or settle invoices.
          Customer-submitted screenshots remain <span className="font-semibold">PENDING</span> until
          bank/UPI credit is confirmed.
        </div>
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

      {/* Executive Financial Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Verified Revenue</p>
              <h3 className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                ₹{stats.totalCollected.toLocaleString('en-IN')}
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Projects ₹{stats.projectRevenue.toLocaleString('en-IN')} • Internships ₹
                {stats.internshipRevenue.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-600 rounded-lg">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Outstanding Invoices
              </p>
              <h3 className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                ₹{stats.outstandingReceivables.toLocaleString('en-IN')}
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                {stats.pending} payment proof(s) awaiting review
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-600 rounded-lg">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Expenses &amp; Paid Payroll
              </p>
              <h3 className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                ₹{stats.totalExpenses.toLocaleString('en-IN')}
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Ops ₹{stats.directExpenses.toLocaleString('en-IN')} • Payroll ₹
                {stats.paidPayroll.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div
              className={`p-3 rounded-lg ${
                stats.netProfit >= 0
                  ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600'
                  : 'bg-red-50 dark:bg-red-950/40 text-red-600'
              }`}
            >
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Net Profit</p>
              <h3
                className={`text-2xl font-bold tabular-nums ${
                  stats.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                ₹{stats.netProfit.toLocaleString('en-IN')}
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Verified Rev − Disbursed Costs
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-color)] pb-3">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950'
                  : 'bg-white dark:bg-slate-900 text-[var(--text-secondary)] border border-[var(--border-color)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-current'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PAYMENTS & PROOF VERIFICATION */}
      {activeTab === 'payments' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[var(--border-color)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="relative w-full max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search by UTR, Payment ID, Invoice #, or Status..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="text-xs text-[var(--text-secondary)] flex items-center gap-3">
              <span>
                Verified: <strong className="text-emerald-600">{stats.successful}</strong>
              </span>
              <span>
                Pending: <strong className="text-amber-600">{stats.pending}</strong>
              </span>
              <span>
                Failed/Refunds:{' '}
                <strong>
                  {stats.failed} / {stats.refunds}
                </strong>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-[var(--text-secondary)]">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
                <tr>
                  <th className="px-6 py-3.5">Transaction Details</th>
                  <th className="px-6 py-3.5">Amount</th>
                  <th className="px-6 py-3.5">Verification</th>
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loadingPayments ? (
                  <ShimmerTableRows rows={5} cols={5} />
                ) : filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-[var(--text-secondary)]">
                      No payment records found.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((payment) => {
                    const verified = isVerifiedRevenuePayment(payment);
                    return (
                      <tr
                        key={payment.id}
                        className="border-b border-[var(--border-color)] hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                      >
                        <td className="px-6 py-4">
                          <div className="font-medium text-[var(--text-primary)] capitalize">
                            {(payment.paymentType || 'other').replace('_', ' ')}
                            {payment.invoiceNumber ? (
                              <span className="ml-2 text-xs font-mono text-blue-600 dark:text-blue-400">
                                {payment.invoiceNumber}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-xs mt-1 font-mono">
                            UTR:{' '}
                            <span className="font-semibold text-[var(--text-primary)]">
                              {payment.transactionId || payment.paymentId || payment.orderId || 'N/A'}
                            </span>
                          </div>
                          {payment.projectName && (
                            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                              Project: {payment.projectName}
                            </div>
                          )}
                          {payment.method && (
                            <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-0.5">
                              Method: {payment.method}
                            </div>
                          )}
                          {payment.notes && (
                            <div className="text-xs italic mt-0.5">Note: {payment.notes}</div>
                          )}
                          {sanitizeSafeHttpUrl(payment.proofUrl) && (
                            <a
                              href={sanitizeSafeHttpUrl(payment.proofUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-blue-600 hover:underline mt-1 inline-block"
                            >
                              View uploaded payment proof
                              {payment.proofFileName ? ` (${payment.proofFileName})` : ''}
                            </a>
                          )}
                        </td>
                        <td className="px-6 py-4 font-semibold text-[var(--text-primary)] tabular-nums">
                          ₹{(Number(payment.amount) || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`uppercase text-[10px] font-bold tracking-wider px-2.5 py-1 rounded-md ${
                              verified
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : payment.status === 'PENDING' || payment.status === 'INITIATED'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                : payment.status === 'FAILED'
                                ? 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {verified ? 'ADMIN VERIFIED' : payment.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-xs">
                          {payment.createdAt?.toDate
                            ? new Date(payment.createdAt.toDate()).toLocaleString()
                            : 'N/A'}
                        </td>
                        <td className="px-6 py-4 text-right">
                          {(payment.status === 'PENDING' || payment.status === 'INITIATED') && (
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-2.5 py-1"
                                onClick={() => handleVerifyPayment(payment)}
                              >
                                Approve Proof
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-red-600 border-red-200 hover:bg-red-50 text-xs px-2.5 py-1"
                                onClick={() => handleRejectPayment(payment)}
                              >
                                Reject
                              </Button>
                            </div>
                          )}
                          {payment.status === 'SUCCESS' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleRefund(payment)}
                            >
                              Refund
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: QUOTATIONS */}
      {activeTab === 'quotations' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[var(--border-color)] flex justify-between items-center">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">Client Quotations</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Generate formal PDF quotes and convert approved quotes into invoices in one click.
              </p>
            </div>
            <Button size="sm" onClick={() => setShowQuotationModal(true)}>
              <Plus className="w-4 h-4 mr-1.5" /> Create Quotation
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-[var(--text-secondary)]">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
                <tr>
                  <th className="px-5 py-3">Quote #</th>
                  <th className="px-5 py-3">Client &amp; Category</th>
                  <th className="px-5 py-3">Total (incl. tax)</th>
                  <th className="px-5 py-3">Valid Until</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loadingQuotations ? (
                  <ShimmerTableRows rows={4} cols={6} />
                ) : quotations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center">
                      No quotations issued yet. Create one here or directly from any CRM lead.
                    </td>
                  </tr>
                ) : (
                  quotations.map((quote) => (
                    <tr
                      key={quote.id}
                      className="border-b border-[var(--border-color)] hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-[var(--text-primary)]">
                        {quote.quoteNumber}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-[var(--text-primary)]">
                          {quote.clientName}
                        </div>
                        <div className="text-xs">
                          {quote.companyName ? `${quote.companyName} • ` : ''}
                          {quote.serviceCategory}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)] tabular-nums">
                        ₹{Number(quote.totalAmount || 0).toLocaleString('en-IN')}
                        <div className="text-[11px] font-normal text-[var(--text-secondary)]">
                          Tax {quote.taxPercent}% • Adv {quote.advancePercent}%
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs tabular-nums">{quote.validUntil}</td>
                      <td className="px-5 py-3.5">
                        <select
                          aria-label={`Status for ${quote.quoteNumber}`}
                          value={quote.status}
                          onChange={(e) =>
                            handleUpdateQuotationStatus(
                              quote,
                              e.target.value as Quotation['status']
                            )
                          }
                          className="text-xs font-semibold rounded-md border border-[var(--border-color)] bg-white dark:bg-slate-950 px-2 py-1 text-[var(--text-primary)]"
                        >
                          <option value="draft">Draft</option>
                          <option value="sent">Sent</option>
                          <option value="approved">Approved</option>
                          <option value="revision_requested">Revision Requested</option>
                          <option value="rejected">Rejected</option>
                          <option value="expired">Expired</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              exportCommercialDocumentPdf({
                                kind: 'QUOTATION',
                                documentNumber: quote.quoteNumber,
                                clientName: quote.clientName,
                                clientEmail: quote.clientEmail,
                                companyName: quote.companyName,
                                issueDate: todayIsoDate(),
                                dueDate: quote.validUntil,
                                status: quote.status,
                                items: quote.items,
                                subtotal: quote.subtotal,
                                taxPercent: quote.taxPercent,
                                taxAmount: quote.taxAmount,
                                totalAmount: quote.totalAmount,
                                notes: quote.notes,
                              })
                            }
                          >
                            <Download className="w-3.5 h-3.5 mr-1" /> PDF
                          </Button>
                          <Button
                            size="sm"
                            disabled={submitting}
                            onClick={() => handleConvertQuotationToInvoice(quote)}
                          >
                            Invoice <ArrowRight className="w-3.5 h-3.5 ml-1" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: INVOICES & RECEIVABLES */}
      {activeTab === 'invoices' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[var(--border-color)] flex justify-between items-center">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Invoices &amp; Receivables Tracking
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Balances automatically update only when an Administrator verifies a linked payment.
              </p>
            </div>
            <Button size="sm" onClick={() => setShowInvoiceModal(true)}>
              <Plus className="w-4 h-4 mr-1.5" /> Issue Invoice
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-[var(--text-secondary)]">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
                <tr>
                  <th className="px-5 py-3">Invoice #</th>
                  <th className="px-5 py-3">Client &amp; Type</th>
                  <th className="px-5 py-3">Total</th>
                  <th className="px-5 py-3">Verified Paid</th>
                  <th className="px-5 py-3">Outstanding</th>
                  <th className="px-5 py-3">Due Date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody>
                {loadingInvoices ? (
                  <ShimmerTableRows rows={4} cols={8} />
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center">
                      No invoices issued yet.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const liveCalc = recalculateInvoiceFromPayments(inv, payments);
                    return (
                      <tr
                        key={inv.id}
                        className="border-b border-[var(--border-color)] hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                      >
                        <td className="px-5 py-3.5 font-mono font-semibold text-[var(--text-primary)]">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-[var(--text-primary)]">
                            {inv.clientName}
                          </div>
                          <div className="text-xs capitalize">
                            {inv.billingType.replace('_', ' ')}
                            {inv.projectName ? ` • ${inv.projectName}` : ''}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)] tabular-nums">
                          ₹{Number(inv.totalAmount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-emerald-600 tabular-nums">
                          ₹{liveCalc.verifiedPaidAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-amber-600 tabular-nums">
                          ₹{liveCalc.outstandingAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3.5 text-xs tabular-nums">{inv.dueDate}</td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`uppercase text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-md ${
                              liveCalc.status === 'paid'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : liveCalc.status === 'overdue'
                                ? 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                                : liveCalc.status === 'partially_paid'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            }`}
                          >
                            {liveCalc.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              exportCommercialDocumentPdf({
                                kind: 'INVOICE',
                                documentNumber: inv.invoiceNumber,
                                clientName: inv.clientName,
                                clientEmail: inv.clientEmail,
                                issueDate: inv.issueDate,
                                dueDate: inv.dueDate,
                                status: liveCalc.status,
                                items: inv.items,
                                subtotal: inv.subtotal,
                                taxPercent: inv.taxPercent,
                                taxAmount: inv.taxAmount,
                                totalAmount: inv.totalAmount,
                                verifiedPaidAmount: liveCalc.verifiedPaidAmount,
                                outstandingAmount: liveCalc.outstandingAmount,
                                notes: inv.notes,
                              })
                            }
                          >
                            <Download className="w-3.5 h-3.5 mr-1" /> PDF
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: EXPENSES & PAYROLL (SALARIES & STIPENDS) */}
      {activeTab === 'expenses_payroll' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Expenses Panel */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[var(--border-color)] flex justify-between items-center">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Business Expenses
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Hardware, components, tools, operations &amp; project costs.
                </p>
              </div>
              <Button size="sm" onClick={() => setShowExpenseModal(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add Expense
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-[var(--text-secondary)]">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
                  <tr>
                    <th className="px-4 py-3">Expense</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingExpenses ? (
                    <ShimmerTableRows rows={4} cols={3} />
                  ) : expenses.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center">
                        No business expenses recorded yet.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => (
                      <tr key={exp.id} className="border-b border-[var(--border-color)]">
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--text-primary)]">{exp.title}</div>
                          <div className="text-xs capitalize">
                            {exp.category.replace('_', ' ')}
                            {exp.projectName ? ` • ${exp.projectName}` : ''}
                            {exp.vendorName ? ` • ${exp.vendorName}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums">{exp.expenseDate}</td>
                        <td className="px-4 py-3 text-right font-semibold text-rose-600 tabular-nums">
                          ₹{Number(exp.amount || 0).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payroll & Stipends Panel */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[var(--border-color)] flex justify-between items-center">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" /> Salaries &amp; Intern Stipends
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Explicit human Admin sign-off is required before approval or payout.
                </p>
              </div>
              <Button size="sm" onClick={() => setShowPayrollModal(true)}>
                <Plus className="w-4 h-4 mr-1" /> Draft Record
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-[var(--text-secondary)]">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
                  <tr>
                    <th className="px-4 py-3">Recipient</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">Net Pay</th>
                    <th className="px-4 py-3 text-right">Approval</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingPayroll ? (
                    <ShimmerTableRows rows={4} cols={4} />
                  ) : payrollRecords.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center">
                        No salary or stipend records created yet.
                      </td>
                    </tr>
                  ) : (
                    payrollRecords.map((rec) => (
                      <tr key={rec.id} className="border-b border-[var(--border-color)]">
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--text-primary)]">
                            {rec.userName}
                          </div>
                          <div className="text-xs capitalize">
                            {rec.recordType} • {rec.roleType.replace('_', ' ')}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums">{rec.periodMonth}</td>
                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)] tabular-nums">
                          ₹{Number(rec.netAmount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {rec.status === 'pending_approval' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs"
                              onClick={() =>
                                setPayrollConfirm({ record: rec, targetStatus: 'approved' })
                              }
                            >
                              Approve
                            </Button>
                          ) : rec.status === 'approved' ? (
                            <Button
                              size="sm"
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                              onClick={() =>
                                setPayrollConfirm({ record: rec, targetStatus: 'paid' })
                              }
                            >
                              Mark Paid
                            </Button>
                          ) : (
                            <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                              {rec.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: P&L, CASH FLOW & PROJECT PROFITABILITY */}
      {activeTab === 'profitability' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  6-Month Profit &amp; Loss Cash Flow
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Verified cash inflow vs recorded business expenses and disbursed payroll.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={handleExportProfitAndLossCsv}>
                <FileSpreadsheet className="w-4 h-4 mr-1.5" /> Export P&amp;L CSV
              </Button>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(val: any) => `₹${Number(val || 0).toLocaleString('en-IN')}`}
                  />
                  <Legend />
                  <Bar dataKey="revenue" name="Verified Revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses & Payroll" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="netProfit" name="Net Profit" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[var(--border-color)]">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Project Profitability Analysis
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Per-project verified collections minus linked direct project expenses.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-[var(--text-secondary)]">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[var(--text-primary)] text-xs uppercase font-semibold">
                  <tr>
                    <th className="px-5 py-3">Project</th>
                    <th className="px-5 py-3">Budget</th>
                    <th className="px-5 py-3">Verified Revenue</th>
                    <th className="px-5 py-3">Direct Expenses</th>
                    <th className="px-5 py-3">Net Profit</th>
                    <th className="px-5 py-3 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {projectProfitability.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center">
                        Link budgets, verified payments, or project expenses to see project margins.
                      </td>
                    </tr>
                  ) : (
                    projectProfitability.map((row) => (
                      <tr key={row.projectId} className="border-b border-[var(--border-color)]">
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-[var(--text-primary)]">
                            {row.projectTitle}
                          </div>
                          <div className="text-xs uppercase">{row.projectType}</div>
                        </td>
                        <td className="px-5 py-3.5 tabular-nums">
                          ₹{row.budget.toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-emerald-600 tabular-nums">
                          ₹{row.verifiedRevenue.toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3.5 text-rose-600 tabular-nums">
                          ₹{row.linkedExpenses.toLocaleString('en-IN')}
                        </td>
                        <td
                          className={`px-5 py-3.5 font-semibold tabular-nums ${
                            row.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'
                          }`}
                        >
                          ₹{row.netProfit.toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums">
                          {row.marginPercent}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECORD PAYMENT */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--border-color)] w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">Record Payment</h3>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePaymentRecord} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Linked Invoice</label>
                  <select
                    value={paymentForm.invoiceId}
                    onChange={(e) => {
                      const inv = invoices.find((i) => i.id === e.target.value);
                      setPaymentForm((prev) => ({
                        ...prev,
                        invoiceId: e.target.value,
                        amount: inv ? String(inv.outstandingAmount || inv.totalAmount) : prev.amount,
                        projectId: inv?.projectId || prev.projectId,
                        clientId: inv?.clientId || prev.clientId,
                      }));
                    }}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">Optional — Select Invoice</option>
                    {invoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {inv.clientName} (Due ₹
                        {inv.outstandingAmount.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Payment Type</label>
                  <select
                    value={paymentForm.paymentType}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        paymentType: e.target.value as Payment['paymentType'],
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="advance">Advance</option>
                    <option value="milestone">Milestone</option>
                    <option value="final">Final</option>
                    <option value="subscription">Subscription</option>
                    <option value="software_product">Software Product / SaaS</option>
                    <option value="digital_product">Digital Product</option>
                    <option value="maintenance_plan">Maintenance Plan</option>
                    <option value="training_program">Paid Training Program</option>
                    <option value="consultation">Paid Consultation</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Amount (INR) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">UTR / Reference #</label>
                  <input
                    type="text"
                    value={paymentForm.transactionId}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, transactionId: e.target.value }))
                    }
                    placeholder="e.g. UTR402938192"
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Project (optional)</label>
                  <select
                    value={paymentForm.projectId}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, projectId: e.target.value }))}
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
                <div>
                  <label className="block text-xs font-semibold mb-1">Method</label>
                  <input
                    type="text"
                    value={paymentForm.method}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, method: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={paymentForm.markVerifiedNow}
                  onChange={(e) =>
                    setPaymentForm((p) => ({ ...p, markVerifiedNow: e.target.checked }))
                  }
                  className="mt-1"
                />
                <span className="text-xs text-emerald-900 dark:text-emerald-200">
                  <strong>Admin Bank/UPI Confirmation:</strong> I confirm funds have settled in the
                  company bank account and authorize marking this payment as verified revenue.
                </span>
              </label>

              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <input
                  type="text"
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPaymentModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" isLoading={submitting}>
                  Save Payment
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE QUOTATION */}
      {showQuotationModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--border-color)] w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Create Client Quotation
              </h3>
              <button
                type="button"
                onClick={() => setShowQuotationModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateQuotation} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Existing Client (optional)</label>
                <select
                  value={quoteForm.clientId}
                  onChange={(e) => {
                    const u = clientUsers.find((c) => (c.uid || c.id) === e.target.value);
                    setQuoteForm((prev) => ({
                      ...prev,
                      clientId: e.target.value,
                      clientName: u
                        ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email
                        : prev.clientName,
                      clientEmail: u?.email || prev.clientEmail,
                    }));
                  }}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="">Manual Client Entry</option>
                  {clientUsers.map((c) => (
                    <option key={c.uid || c.id} value={c.uid || c.id}>
                      {c.firstName} {c.lastName} ({c.email})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Client Name *</label>
                  <input
                    required
                    value={quoteForm.clientName}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, clientName: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Client Email</label>
                  <input
                    type="email"
                    value={quoteForm.clientEmail}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, clientEmail: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Service Category</label>
                  <input
                    value={quoteForm.serviceCategory}
                    onChange={(e) =>
                      setQuoteForm((p) => ({ ...p, serviceCategory: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Valid Until</label>
                  <input
                    type="date"
                    value={quoteForm.validUntil}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, validUntil: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Line Item Description</label>
                <input
                  value={quoteForm.description}
                  onChange={(e) => setQuoteForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Base Price (INR) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={quoteForm.unitPrice}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, unitPrice: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tax %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={quoteForm.taxPercent}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, taxPercent: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Advance %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={quoteForm.advancePercent}
                    onChange={(e) =>
                      setQuoteForm((p) => ({ ...p, advancePercent: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowQuotationModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" isLoading={submitting}>
                  Issue Quotation
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE INVOICE */}
      {showInvoiceModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--border-color)] w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">Issue Invoice</h3>
              <button
                type="button"
                onClick={() => setShowInvoiceModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Client Name *</label>
                  <input
                    required
                    value={invoiceForm.clientName}
                    onChange={(e) => setInvoiceForm((p) => ({ ...p, clientName: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Billing Type</label>
                  <select
                    value={invoiceForm.billingType}
                    onChange={(e) =>
                      setInvoiceForm((p) => ({
                        ...p,
                        billingType: e.target.value as Invoice['billingType'],
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="advance">Advance</option>
                    <option value="milestone">Milestone</option>
                    <option value="final">Final Delivery</option>
                    <option value="subscription">Subscription / Maintenance</option>
                    <option value="other">Other Commercial Service</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Linked Project</label>
                  <select
                    value={invoiceForm.projectId}
                    onChange={(e) => setInvoiceForm((p) => ({ ...p, projectId: e.target.value }))}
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
                <div>
                  <label className="block text-xs font-semibold mb-1">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={invoiceForm.dueDate}
                    onChange={(e) => setInvoiceForm((p) => ({ ...p, dueDate: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <input
                  value={invoiceForm.description}
                  onChange={(e) => setInvoiceForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Base Amount (INR) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={invoiceForm.unitPrice}
                    onChange={(e) => setInvoiceForm((p) => ({ ...p, unitPrice: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tax %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={invoiceForm.taxPercent}
                    onChange={(e) => setInvoiceForm((p) => ({ ...p, taxPercent: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowInvoiceModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={submitting}>
                  Create Invoice
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD EXPENSE */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--border-color)] w-full max-w-lg p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Record Business Expense
              </h3>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateExpense} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Expense Title *</label>
                <input
                  required
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. STM32 Dev Boards & Sensor Kit"
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) =>
                      setExpenseForm((p) => ({
                        ...p,
                        category: e.target.value as BusinessExpense['category'],
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="infrastructure">Infrastructure</option>
                    <option value="hardware_components">Hardware Components</option>
                    <option value="software_tools">Software Tools</option>
                    <option value="vendor_service">Vendor Service</option>
                    <option value="office_operations">Office Operations</option>
                    <option value="marketing">Marketing</option>
                    <option value="travel">Travel</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Amount (INR) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm((p) => ({ ...p, amount: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={expenseForm.expenseDate}
                    onChange={(e) =>
                      setExpenseForm((p) => ({ ...p, expenseDate: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Linked Project</label>
                  <select
                    value={expenseForm.projectId}
                    onChange={(e) => setExpenseForm((p) => ({ ...p, projectId: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">General Company Expense</option>
                    {projects.map((proj) => (
                      <option key={proj.id || proj.projectId} value={proj.id || proj.projectId}>
                        {proj.projectTitle || proj.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Vendor</label>
                  <input
                    value={expenseForm.vendorName}
                    onChange={(e) => setExpenseForm((p) => ({ ...p, vendorName: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Receipt URL (optional)</label>
                  <input
                    type="url"
                    value={expenseForm.receiptUrl}
                    onChange={(e) => setExpenseForm((p) => ({ ...p, receiptUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowExpenseModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={submitting}>
                  Save Expense
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DRAFT PAYROLL / STIPEND */}
      {showPayrollModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--border-color)] w-full max-w-lg p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Draft Salary or Stipend Record
              </h3>
              <button
                type="button"
                onClick={() => setShowPayrollModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePayroll} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Team Member *</label>
                <select
                  required
                  value={payrollForm.userId}
                  onChange={(e) => setPayrollForm((p) => ({ ...p, userId: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="">Select Employee, Mentor, or Intern</option>
                  {workforceUsers.map((u) => (
                    <option key={u.uid || u.id} value={u.uid || u.id}>
                      {u.firstName} {u.lastName} ({normalizeToCanonicalRole(u.role)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Record Type</label>
                  <select
                    value={payrollForm.recordType}
                    onChange={(e) =>
                      setPayrollForm((p) => ({
                        ...p,
                        recordType: e.target.value as PayrollRecord['recordType'],
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="salary">Salary</option>
                    <option value="stipend">Intern Stipend</option>
                    <option value="bonus">Bonus</option>
                    <option value="reimbursement">Reimbursement</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Period Month</label>
                  <input
                    type="month"
                    required
                    value={payrollForm.periodMonth}
                    onChange={(e) =>
                      setPayrollForm((p) => ({ ...p, periodMonth: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Base (INR) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={payrollForm.baseAmount}
                    onChange={(e) => setPayrollForm((p) => ({ ...p, baseAmount: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Bonus</label>
                  <input
                    type="number"
                    min="0"
                    value={payrollForm.bonusAmount}
                    onChange={(e) =>
                      setPayrollForm((p) => ({ ...p, bonusAmount: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Deductions</label>
                  <input
                    type="number"
                    min="0"
                    value={payrollForm.deductions}
                    onChange={(e) => setPayrollForm((p) => ({ ...p, deductions: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowPayrollModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={submitting}>
                  Save as Pending Approval
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* HUMAN APPROVAL CONFIRMATION MODAL FOR PAYROLL / STIPENDS */}
      <ConfirmModal
        isOpen={Boolean(payrollConfirm)}
        title={
          payrollConfirm?.targetStatus === 'paid'
            ? 'Confirm Payroll Disbursement'
            : 'Human HR/Admin Approval Required'
        }
        message={
          payrollConfirm
            ? `Are you sure you want to mark ${payrollConfirm.record.userName}'s ${payrollConfirm.record.recordType} of ₹${payrollConfirm.record.netAmount.toLocaleString('en-IN')} (${payrollConfirm.record.periodMonth}) as ${payrollConfirm.targetStatus.toUpperCase()}? This action is recorded in the audit log.`
            : ''
        }
        confirmLabel={
          payrollConfirm?.targetStatus === 'paid' ? 'Confirm Paid' : 'Approve Compensation'
        }
        variant="primary"
        isLoading={submitting}
        onConfirm={handleConfirmPayrollStatus}
        onCancel={() => setPayrollConfirm(null)}
      />
    </div>
  );
}
