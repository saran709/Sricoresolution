import React, { useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  KeyRound,
  Layers,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
  XCircle,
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
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../../components/ui/Button';
import { CatalogManagerPanel } from '../../components/admin/CatalogManagerPanel';
import {
  ConsultationBooking,
  Payment,
  ProductOrder,
  ReferralPartner,
  TrainingEnrolment,
} from '../../types';
import {
  invalidateRevenueCaches,
  useAdminCommissionRecords,
  useAdminConsultationBookings,
  useAdminProductOrders,
  useAdminReferralPartners,
  useAdminReferralTransactions,
  useAdminTrainingEnrolments,
  useDigitalProductsCatalog,
} from '../../hooks/useRevenueQueries';
import { useAdminPayments, invalidateAdminCaches } from '../../hooks/useDashboardQueries';
import { invalidateBusinessCaches } from '../../hooks/useBusinessAutomationQueries';
import {
  computeDailyAndMonthlyCollections,
  computeRevenueByStream,
  exportExecutiveRevenueReportPdf,
  exportOrderReceiptPdf,
  generateTrainingCertificateCode,
  REVENUE_STREAM_LABELS,
  refundProductOrder,
  rejectProductOrder,
  syncReferralCodeLookup,
  verifyProductOrderAndActivate,
} from '../../lib/revenueOrderEngine';
import { downloadCsvFile } from '../../lib/businessAutomationEngine';
import { sanitizeSafeHttpUrl } from '../../components/ui/DriveLinkInput';
import { logActivity } from '../../lib/activityLogger';
import { trackFirestoreWrite } from '../../lib/resourceQuotaTracker';

type HubTab =
  | 'orders'
  | 'streams'
  | 'digital_vault'
  | 'consultations'
  | 'training'
  | 'partners'
  | 'catalog';

export default function AdminRevenueHub() {
  const { userProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<HubTab>('orders');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderPage, setOrderPage] = useState(1);
  const ORDERS_PER_PAGE = 10;
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Order Verification Modal state
  const [verifyOrder, setVerifyOrder] = useState<ProductOrder | null>(null);
  const [deliveryUrlOverride, setDeliveryUrlOverride] = useState('');
  const [accessNotesOverride, setAccessNotesOverride] = useState('');
  const [meetingLinkOverride, setMeetingLinkOverride] = useState('');

  // Reject / Refund inline modal state
  const [actionOrder, setActionOrder] = useState<{
    order: ProductOrder;
    mode: 'reject' | 'refund';
  } | null>(null);
  const [actionReason, setActionReason] = useState('');

  // Digital Product Secret Editor state
  const [secretProductId, setSecretProductId] = useState('');
  const [secretDeliveryUrl, setSecretDeliveryUrl] = useState('');
  const [secretInstructions, setSecretInstructions] = useState('');
  const [secretVersion, setSecretVersion] = useState('v1.0.0');

  // Consultation update state
  const [editingBooking, setEditingBooking] = useState<ConsultationBooking | null>(null);
  const [bookingMeetingLink, setBookingMeetingLink] = useState('');
  const [bookingWrittenSummary, setBookingWrittenSummary] = useState('');
  const [bookingStatus, setBookingStatus] = useState<ConsultationBooking['status']>('confirmed');

  // Partner Payout state
  const [payoutPartner, setPayoutPartner] = useState<ReferralPartner | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutRef, setPayoutRef] = useState('');

  // Training enrolment & certificate modal state
  const [editingEnrolment, setEditingEnrolment] = useState<TrainingEnrolment | null>(null);
  const [enrolmentAccessNotes, setEnrolmentAccessNotes] = useState('');
  const [enrolmentStatus, setEnrolmentStatus] = useState<TrainingEnrolment['status']>('active');
  const [issueCertNow, setIssueCertNow] = useState(false);

  const { data: orders = [], isLoading: loadingOrders, refetch: refetchOrders } = useAdminProductOrders(true);
  const { data: payments = [] } = useAdminPayments();
  const { data: digitalProducts = [] } = useDigitalProductsCatalog();
  const { data: bookings = [] } = useAdminConsultationBookings(true);
  const { data: enrolments = [] } = useAdminTrainingEnrolments(true);
  const { data: partners = [] } = useAdminReferralPartners(true);
  const { data: referralTxs = [] } = useAdminReferralTransactions(true);
  const { data: commissions = [] } = useAdminCommissionRecords(true);

  const streamBreakdown = useMemo(
    () => computeRevenueByStream(payments as Payment[], orders),
    [payments, orders]
  );

  const collectionsSummary = useMemo(
    () => computeDailyAndMonthlyCollections(payments as Payment[]),
    [payments]
  );

  const totalVerifiedRevenue = useMemo(
    () => streamBreakdown.reduce((sum, s) => sum + s.verifiedRevenue, 0),
    [streamBreakdown]
  );

  const pendingOrdersCount = useMemo(
    () =>
      orders.filter((o) =>
        ['pending_payment', 'payment_submitted', 'under_review'].includes(o.status)
      ).length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const statusOk =
        statusFilter === 'all'
          ? true
          : statusFilter === 'queue'
            ? ['pending_payment', 'payment_submitted', 'under_review'].includes(o.status)
            : o.status === statusFilter;
      if (!statusOk) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.userName.toLowerCase().includes(q) ||
        o.userEmail.toLowerCase().includes(q) ||
        o.itemName.toLowerCase().includes(q) ||
        (o.transactionRef || '').toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, orderSearch]);

  const totalOrderPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const pagedOrders = useMemo(() => {
    const safePage = Math.min(orderPage, totalOrderPages);
    const start = (safePage - 1) * ORDERS_PER_PAGE;
    return filteredOrders.slice(start, start + ORDERS_PER_PAGE);
  }, [filteredOrders, orderPage, totalOrderPages]);

  const refreshAll = () => {
    invalidateRevenueCaches();
    invalidateAdminCaches(['overview', 'payments', 'auditLogs']);
    invalidateBusinessCaches();
    void refetchOrders();
  };

  const handleConfirmVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyOrder || !userProfile?.uid) return;
    setBusyId(verifyOrder.id || 'verify');
    setBanner(null);
    try {
      const result = await verifyProductOrderAndActivate({
        order: verifyOrder,
        adminUid: userProfile.uid,
        deliveryUrlOverride,
        accessInstructionsOverride: accessNotesOverride,
        meetingLinkOverride,
      });
      setVerifyOrder(null);
      setDeliveryUrlOverride('');
      setAccessNotesOverride('');
      setMeetingLinkOverride('');
      refreshAll();
      setBanner({
        type: 'success',
        message: `Order ${verifyOrder.orderNumber} verified and activated${
          result.referralCredited ? ' (partner referral commission accrued).' : '.'
        }`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Verification failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectOrRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionOrder || !userProfile?.uid) return;
    setBusyId(actionOrder.order.id || 'action');
    setBanner(null);
    try {
      if (actionOrder.mode === 'reject') {
        await rejectProductOrder({
          order: actionOrder.order,
          adminUid: userProfile.uid,
          reason: actionReason || 'UTR could not be matched in bank/UPI statement.',
        });
        setBanner({
          type: 'success',
          message: `Order ${actionOrder.order.orderNumber} marked rejected.`,
        });
      } else {
        await refundProductOrder({
          order: actionOrder.order,
          adminUid: userProfile.uid,
          reason: actionReason || 'Refund processed by administrator.',
        });
        setBanner({
          type: 'success',
          message: `Order ${actionOrder.order.orderNumber} refunded and linked access revoked.`,
        });
      }
      setActionOrder(null);
      setActionReason('');
      refreshAll();
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Operation failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveDigitalSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !secretProductId || !secretDeliveryUrl.trim()) return;
    setBusyId('secret');
    setBanner(null);
    try {
      const safeUrl = sanitizeSafeHttpUrl(secretDeliveryUrl.trim());
      if (!safeUrl) {
        setBanner({ type: 'error', message: 'Provide a valid https:// delivery URL.' });
        return;
      }
      await setDoc(
        doc(db, 'digital_product_secrets', secretProductId),
        {
          productId: secretProductId,
          deliveryUrl: safeUrl,
          accessInstructions:
            secretInstructions.trim() ||
            'Download your licensed package using the protected link above and keep your license key safe.',
          version: secretVersion.trim() || 'v1.0.0',
          updatedBy: userProfile.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      trackFirestoreWrite(1);
      setBanner({
        type: 'success',
        message: 'Private delivery source saved to ADMIN-only vault. Public catalog remains clean.',
      });
      setSecretDeliveryUrl('');
      setSecretInstructions('');
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Could not save private delivery config.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking?.id || !userProfile?.uid) return;
    setBusyId(editingBooking.id);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'consultation_bookings', editingBooking.id), {
        status: bookingStatus,
        ...(bookingMeetingLink.trim() ? { meetingLink: bookingMeetingLink.trim() } : {}),
        ...(bookingWrittenSummary.trim() ? { writtenSummary: bookingWrittenSummary.trim() } : {}),
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      await addDoc(collection(db, 'notifications'), {
        userId: editingBooking.userId,
        title: `Consultation ${editingBooking.bookingNumber} Updated`,
        message: `Status: ${bookingStatus.toUpperCase()}. Check your Consultations tab for meeting links or written summary notes.`,
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
      setEditingBooking(null);
      refreshAll();
      setBanner({ type: 'success', message: `Updated consultation ${editingBooking.bookingNumber}.` });
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Failed to update consultation.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdatePartnerStatus = async (
    partner: ReferralPartner,
    newStatus: ReferralPartner['status']
  ) => {
    if (!partner.id || !userProfile?.uid) return;
    setBusyId(partner.id);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'referral_partners', partner.id), {
        status: newStatus,
        ...(newStatus === 'approved' ? { approvedBy: userProfile.uid, approvedAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      await syncReferralCodeLookup({ ...partner, status: newStatus });
      await logActivity(
        'PARTNER_STATUS_UPDATED',
        userProfile.uid,
        partner.id,
        'partner',
        `Partner ${partner.partnerName} (${partner.referralCode}) status changed to ${newStatus}`
      );
      refreshAll();
      setBanner({
        type: 'success',
        message: `Partner ${partner.partnerName} is now ${newStatus}.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Failed to update partner.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRecordPartnerPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutPartner?.id || !userProfile?.uid) return;
    const amt = Number(payoutAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setBanner({ type: 'error', message: 'Enter a valid payout amount.' });
      return;
    }
    setBusyId(payoutPartner.id);
    setBanner(null);
    try {
      const eligibleTxs = referralTxs.filter(
        (t) => t.partnerId === payoutPartner.id && (t.status === 'eligible' || t.status === 'approved')
      );
      await addDoc(collection(db, 'commission_records'), {
        partnerId: payoutPartner.id,
        partnerUserId: payoutPartner.userId,
        partnerName: payoutPartner.partnerName,
        amount: amt,
        currency: 'INR',
        transactionIds: eligibleTxs.map((t) => t.id || '').filter(Boolean),
        payoutMethod: 'UPI',
        payoutReference: payoutRef.trim() || 'MANUAL-PAYOUT',
        status: 'paid',
        processedBy: userProfile.uid,
        paidAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'referral_partners', payoutPartner.id), {
        totalCommissionPaid: Number(payoutPartner.totalCommissionPaid || 0) + amt,
        updatedAt: serverTimestamp(),
      });
      for (const tx of eligibleTxs) {
        if (tx.id) {
          await updateDoc(doc(db, 'referral_transactions', tx.id), {
            status: 'paid',
            updatedAt: serverTimestamp(),
          });
        }
      }
      trackFirestoreWrite(2 + eligibleTxs.length);
      setPayoutPartner(null);
      setPayoutAmount('');
      setPayoutRef('');
      refreshAll();
      setBanner({
        type: 'success',
        message: `Recorded ₹${amt.toLocaleString('en-IN')} commission payout to ${payoutPartner.partnerName}.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Failed to record payout.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEnrolmentUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEnrolment?.id || !userProfile?.uid) return;
    setBusyId(editingEnrolment.id);
    setBanner(null);
    try {
      const nextCertCode =
        issueCertNow && !editingEnrolment.certificateCode
          ? generateTrainingCertificateCode()
          : editingEnrolment.certificateCode;
      const nextStatus: TrainingEnrolment['status'] = issueCertNow ? 'completed' : enrolmentStatus;
      await updateDoc(doc(db, 'training_enrolments', editingEnrolment.id), {
        status: nextStatus,
        ...(enrolmentAccessNotes.trim() ? { accessNotes: enrolmentAccessNotes.trim() } : {}),
        ...(nextStatus === 'completed' ? { progressPercent: 100 } : {}),
        ...(nextCertCode && !editingEnrolment.certificateCode
          ? { certificateCode: nextCertCode, certificateIssuedAt: serverTimestamp() }
          : {}),
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      await addDoc(collection(db, 'notifications'), {
        userId: editingEnrolment.userId,
        title: nextCertCode && !editingEnrolment.certificateCode
          ? `Training Certificate Issued (${nextCertCode})`
          : `Training Enrolment Updated: ${editingEnrolment.programTitle}`,
        message: nextCertCode && !editingEnrolment.certificateCode
          ? `Congratulations! Your verified certificate (${nextCertCode}) for "${editingEnrolment.programTitle}" is ready in your dashboard.`
          : `Your instructor updated access notes or status for "${editingEnrolment.programTitle}".`,
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
      await logActivity(
        'TRAINING_ENROLMENT_UPDATED',
        userProfile.uid,
        editingEnrolment.id,
        'training',
        `Updated training enrolment ${editingEnrolment.programTitle} for ${editingEnrolment.userName} (status: ${nextStatus}${nextCertCode ? `, cert: ${nextCertCode}` : ''})`
      );
      setEditingEnrolment(null);
      setIssueCertNow(false);
      refreshAll();
      setBanner({
        type: 'success',
        message: nextCertCode && !editingEnrolment.certificateCode
          ? `Issued certificate ${nextCertCode} to ${editingEnrolment.userName}.`
          : `Updated enrolment for ${editingEnrolment.userName}.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Failed to update training enrolment.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Multi-Revenue Operations &amp; Order Verification
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manually verify UPI/bank orders, unlock protected digital entitlements, manage consultations, training certificates, catalog items, and partner commissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportExecutiveRevenueReportPdf({
                collections: collectionsSummary,
                streamBreakdown,
                pendingOrdersCount,
              })
            }
          >
            <FileText className="w-4 h-4 mr-1.5" />
            Executive PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              downloadCsvFile(
                `sricore-revenue-streams-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Revenue Stream', 'Verified Revenue (INR)', 'Verified Payments', 'Pending Orders (INR)', 'Pending Count'],
                streamBreakdown.map((s) => [
                  s.label,
                  s.verifiedRevenue,
                  s.verifiedCount,
                  s.pendingOrdersAmount,
                  s.pendingOrdersCount,
                ])
              )
            }
          >
            <Download className="w-4 h-4 mr-1.5" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={refreshAll}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{banner.message}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="text-current opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s Verified Collections</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            ₹{collectionsSummary.dailyCollectionsInr.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {collectionsSummary.dailyCount} verified tx today ({collectionsSummary.todayDateIso})
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">This Month&apos;s Verified Collections</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            ₹{collectionsSummary.monthlyCollectionsInr.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {collectionsSummary.monthlyCount} verified tx in {collectionsSummary.currentMonthKey}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">All-Time Verified Multi-Stream</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            ₹{totalVerifiedRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {partners.filter((p) => p.status === 'approved').length} active partners · {enrolments.length} training seats
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pending Verification Queue</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {pendingOrdersCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {bookings.filter((b) => b.status === 'confirmed').length} confirmed consultations
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-xl w-fit">
        {(
          [
            { id: 'orders', label: `Orders (${pendingOrdersCount})`, icon: ShieldCheck },
            { id: 'streams', label: 'Analytics & Streams', icon: Layers },
            { id: 'digital_vault', label: 'Digital Vault', icon: KeyRound },
            { id: 'consultations', label: `Consultations (${bookings.length})`, icon: Calendar },
            { id: 'training', label: `Training (${enrolments.length})`, icon: GraduationCap },
            { id: 'partners', label: `Partners (${partners.length})`, icon: Users },
            { id: 'catalog', label: 'Catalog Manager', icon: Package },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: ORDER VERIFICATION QUEUE */}
      {activeTab === 'orders' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Manual Payment Orders</h2>
              <p className="text-xs text-slate-500">
                Verify bank/UPI credit first. Duplicate verified UTRs are automatically blocked before activation.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setOrderPage(1);
                  }}
                  placeholder="Search order #, UTR, buyer..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white w-52"
                />
              </div>
              <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                {['all', 'queue', 'verified', 'rejected', 'refunded'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setStatusFilter(f);
                      setOrderPage(1);
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize ${
                      statusFilter === f
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {f === 'queue' ? 'Pending Review' : f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Order / Customer</th>
                  <th className="py-3 px-4 font-semibold">Stream &amp; Item</th>
                  <th className="py-3 px-4 font-semibold">Amount</th>
                  <th className="py-3 px-4 font-semibold">UTR / Proof</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loadingOrders ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">Loading orders...</td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No orders found for this filter.
                    </td>
                  </tr>
                ) : (
                  pagedOrders.map((order) => {
                    const safeProof = order.proofUrl ? sanitizeSafeHttpUrl(order.proofUrl) : '';
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">
                            {order.orderNumber}
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">{order.userName}</div>
                          <div className="text-slate-400 text-[11px]">{order.userEmail}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">{order.itemName}</div>
                          <div className="text-slate-500 text-[11px]">
                            {REVENUE_STREAM_LABELS[order.orderType]}
                            {order.billingCycle ? ` · ${order.billingCycle}` : ''}
                            {order.referralCode ? ` · Ref: ${order.referralCode}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          ₹{Number(order.amount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-slate-800 dark:text-slate-200">
                            {order.transactionRef || 'Not submitted yet'}
                          </div>
                          {safeProof && (
                            <a
                              href={safeProof}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline mt-0.5"
                            >
                              View Receipt <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold capitalize ${
                              order.status === 'verified'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : order.status === 'rejected' || order.status === 'refunded'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {order.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {order.status !== 'verified' && order.status !== 'refunded' && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => setVerifyOrder(order)}
                                  disabled={busyId === order.id}
                                >
                                  Verify &amp; Activate
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setActionOrder({ order, mode: 'reject' })}
                                  disabled={busyId === order.id}
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            )}
                            {order.status === 'verified' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => exportOrderReceiptPdf(order)}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setActionOrder({ order, mode: 'refund' })}
                                  disabled={busyId === order.id}
                                >
                                  <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                  Refund
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {filteredOrders.length > ORDERS_PER_PAGE && (
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing {(Math.min(orderPage, totalOrderPages) - 1) * ORDERS_PER_PAGE + 1}–
                {Math.min(Math.min(orderPage, totalOrderPages) * ORDERS_PER_PAGE, filteredOrders.length)} of{' '}
                {filteredOrders.length} orders
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={orderPage <= 1}
                  onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="font-mono">
                  {Math.min(orderPage, totalOrderPages)} / {totalOrderPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={orderPage >= totalOrderPages}
                  onClick={() => setOrderPage((p) => Math.min(totalOrderPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 7-STREAM BREAKDOWN & CHARTS */}
      {activeTab === 'streams' && (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Verified vs Pending Revenue by Stream (INR)
                </h2>
                <p className="text-xs text-slate-500">
                  Real Firestore verified payments compared against unverified pending orders.
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={streamBreakdown.map((s) => ({
                      name: s.label.split(' ')[0],
                      Verified: s.verifiedRevenue,
                      Pending: s.pendingOrdersAmount,
                    }))}
                    margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: any) => `₹${Number(val || 0).toLocaleString('en-IN')}`} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Verified" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Pending" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  6-Month Verified Collections Trend (INR)
                </h2>
                <p className="text-xs text-slate-500">
                  Monthly cash collections strictly from Admin-verified payments.
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={collectionsSummary.monthlySeries.map((m) => ({
                      month: m.month,
                      Collections: m.verifiedInr,
                    }))}
                    margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: any) => `₹${Number(val || 0).toLocaleString('en-IN')}`} />
                    <Bar dataKey="Collections" fill="#f5b800" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Verified Revenue by Business Stream
              </h2>
              <p className="text-xs text-slate-500">
                Pending or unverified orders are tracked separately and never inflate verified revenue.
              </p>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {streamBreakdown.map((item) => (
                <div
                  key={item.stream}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.label}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    ₹{item.verifiedRevenue.toLocaleString('en-IN')}
                  </p>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-700">
                    <span>{item.verifiedCount} verified payments</span>
                    <span className="text-amber-600 dark:text-amber-400">
                      ₹{item.pendingOrdersAmount.toLocaleString('en-IN')} pending ({item.pendingOrdersCount})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DIGITAL DELIVERY VAULT */}
      {activeTab === 'digital_vault' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-w-2xl space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Protected Digital Product Delivery Vault (ADMIN-Only)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Store private download links or repository invitation instructions in <code>digital_product_secrets</code>. This collection is strictly locked to ADMIN and copied into buyer entitlements only after verified payment.
            </p>
          </div>
          <form onSubmit={handleSaveDigitalSecret} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Select Digital Product
              </label>
              <select
                required
                value={secretProductId}
                onChange={(e) => setSecretProductId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="">Choose a product...</option>
                {digitalProducts.map((p) => (
                  <option key={p.id || p.slug} value={p.id || p.slug}>
                    {p.title} ({p.version})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Private Package / Release URL (https://)
                </label>
                <input
                  type="url"
                  required
                  value={secretDeliveryUrl}
                  onChange={(e) => setSecretDeliveryUrl(e.target.value)}
                  placeholder="https://drive.google.com/... or private release portal link"
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Version Tag
                </label>
                <input
                  type="text"
                  value={secretVersion}
                  onChange={(e) => setSecretVersion(e.target.value)}
                  placeholder="v2.4.0"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Buyer Access &amp; Setup Instructions
              </label>
              <textarea
                rows={3}
                value={secretInstructions}
                onChange={(e) => setSecretInstructions(e.target.value)}
                placeholder="Include unzip instructions, env setup notes, or license terms..."
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <Button type="submit" isLoading={busyId === 'secret'}>
              Save Protected Delivery Config
            </Button>
          </form>
        </div>
      )}

      {/* TAB 4: CONSULTATIONS MANAGER */}
      {activeTab === 'consultations' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Technical Consultation Bookings</h2>
            <p className="text-xs text-slate-500">
              Confirm slots after payment verification, attach meeting URLs, and publish written post-session summaries.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Booking / Client</th>
                  <th className="py-3 px-4 font-semibold">Service &amp; Slot</th>
                  <th className="py-3 px-4 font-semibold">Topic</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">No consultation bookings yet.</td>
                  </tr>
                ) : (
                  bookings.map((bk) => (
                    <tr key={bk.id}>
                      <td className="py-3 px-4">
                        <div className="font-mono font-semibold text-slate-900 dark:text-white">{bk.bookingNumber}</div>
                        <div className="text-slate-600 dark:text-slate-400">{bk.userName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{bk.serviceTitle}</div>
                        <div className="text-slate-500">{bk.preferredDate} · {bk.preferredSlot}</div>
                      </td>
                      <td className="py-3 px-4 max-w-xs text-slate-600 dark:text-slate-300 truncate">
                        {bk.topicSummary}
                      </td>
                      <td className="py-3 px-4 font-semibold capitalize text-slate-800 dark:text-slate-200">
                        {bk.status.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingBooking(bk);
                            setBookingMeetingLink(bk.meetingLink || '');
                            setBookingWrittenSummary(bk.writtenSummary || '');
                            setBookingStatus(bk.status);
                          }}
                        >
                          Manage
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: REFERRAL PARTNERS & PAYOUTS */}
      {activeTab === 'partners' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Referral &amp; Affiliate Partners
              </h2>
              <p className="text-xs text-slate-500">
                Approve partners to activate their referral code. Commissions accrue only on verified, non-self-referred orders.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Partner</th>
                    <th className="py-3 px-4 font-semibold">Code / Rate</th>
                    <th className="py-3 px-4 font-semibold">Verified Sales</th>
                    <th className="py-3 px-4 font-semibold">Earned / Paid</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {partners.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">No partner applications yet.</td>
                    </tr>
                  ) : (
                    partners.map((partner) => {
                      const payable = Math.max(
                        0,
                        Number(partner.totalCommissionEarned || 0) - Number(partner.totalCommissionPaid || 0)
                      );
                      return (
                        <tr key={partner.id}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{partner.partnerName}</div>
                            <div className="text-slate-500">{partner.partnerEmail}</div>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div className="font-bold text-slate-900 dark:text-white">{partner.referralCode}</div>
                            <div className="text-slate-500">{partner.commissionRatePercent}% rate</div>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            ₹{Number(partner.verifiedSalesAmount || 0).toLocaleString('en-IN')} ({partner.totalReferrals})
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div>Earned: ₹{Number(partner.totalCommissionEarned || 0).toLocaleString('en-IN')}</div>
                            <div className="text-emerald-600">Paid: ₹{Number(partner.totalCommissionPaid || 0).toLocaleString('en-IN')}</div>
                          </td>
                          <td className="py-3 px-4 font-semibold capitalize">{partner.status}</td>
                          <td className="py-3 px-4 text-right space-x-1.5">
                            {partner.status !== 'approved' && (
                              <Button
                                size="sm"
                                onClick={() => handleUpdatePartnerStatus(partner, 'approved')}
                                disabled={busyId === partner.id}
                              >
                                Approve
                              </Button>
                            )}
                            {partner.status === 'approved' && payable > 0 && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setPayoutPartner(partner);
                                  setPayoutAmount(String(payable));
                                }}
                              >
                                Record Payout
                              </Button>
                            )}
                            {partner.status === 'approved' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleUpdatePartnerStatus(partner, 'suspended')}
                                disabled={busyId === partner.id}
                              >
                                Suspend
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

          {commissions.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">Recent Commission Payouts</h3>
              <div className="space-y-2 text-xs">
                {commissions.slice(0, 8).map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{c.partnerName}</span>
                      <span className="text-slate-500"> · Ref: {c.payoutReference || 'Manual'}</span>
                    </div>
                    <span className="font-mono font-bold text-emerald-600">
                      ₹{Number(c.amount || 0).toLocaleString('en-IN')} ({c.status})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: TRAINING ENROLMENTS & CERTIFICATES */}
      {activeTab === 'training' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Paid Training Enrolments &amp; Certificate Issuance
            </h2>
            <p className="text-xs text-slate-500">
              Share cohort LMS/session instructions, monitor learner progress, and issue verifiable training completion certificates (strictly separate from 100% free internships).
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Learner</th>
                  <th className="py-3 px-4 font-semibold">Program / Order</th>
                  <th className="py-3 px-4 font-semibold">Progress</th>
                  <th className="py-3 px-4 font-semibold">Certificate</th>
                  <th className="py-3 px-4 font-semibold text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {enrolments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No paid training enrolments yet. Enrolments activate automatically upon payment verification.
                    </td>
                  </tr>
                ) : (
                  enrolments.map((enr) => (
                    <tr key={enr.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{enr.userName}</div>
                        <div className="text-slate-500">{enr.userEmail}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{enr.programTitle}</div>
                        <div className="font-mono text-[11px] text-slate-500">{enr.orderNumber}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {enr.progressPercent}% ({enr.status})
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {enr.certificateCode ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <Award className="w-3.5 h-3.5" />
                            {enr.certificateCode}
                          </span>
                        ) : (
                          <span className="text-slate-400">Not issued</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingEnrolment(enr);
                            setEnrolmentAccessNotes(enr.accessNotes || '');
                            setEnrolmentStatus(enr.status);
                            setIssueCertNow(false);
                          }}
                        >
                          Manage / Certify
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: CATALOG MANAGER CRUD */}
      {activeTab === 'catalog' && userProfile?.uid && (
        <CatalogManagerPanel adminUid={userProfile.uid} onNotify={setBanner} />
      )}

      {/* Verify Order Modal */}
      {verifyOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmVerification}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Verify Payment &amp; Activate {verifyOrder.orderNumber}
            </h3>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1 text-slate-700 dark:text-slate-300">
              <p><strong>Customer:</strong> {verifyOrder.userName} ({verifyOrder.userEmail})</p>
              <p><strong>Item:</strong> {verifyOrder.itemName}</p>
              <p><strong>Amount:</strong> ₹{Number(verifyOrder.amount).toLocaleString('en-IN')}</p>
              <p><strong>UTR Submitted:</strong> <span className="font-mono">{verifyOrder.transactionRef || 'None'}</span></p>
            </div>

            {verifyOrder.orderType === 'digital_product' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Protected Delivery Link Override (Optional — uses Vault link if blank)
                  </label>
                  <input
                    type="url"
                    value={deliveryUrlOverride}
                    onChange={(e) => setDeliveryUrlOverride(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Access Instructions (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={accessNotesOverride}
                    onChange={(e) => setAccessNotesOverride(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            {verifyOrder.orderType === 'consultation' && (
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Meeting / Written Session Link (Optional)
                </label>
                <input
                  type="url"
                  value={meetingLinkOverride}
                  onChange={(e) => setMeetingLinkOverride(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setVerifyOrder(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={busyId === verifyOrder.id}>
                Confirm Bank Receipt &amp; Activate
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Reject / Refund Modal */}
      {actionOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <form
            onSubmit={handleRejectOrRefund}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {actionOrder.mode === 'reject' ? 'Reject Payment Proof' : 'Refund Order & Revoke Access'}
            </h3>
            <p className="text-xs text-slate-500">
              Order {actionOrder.order.orderNumber} · ₹{Number(actionOrder.order.amount).toLocaleString('en-IN')}
            </p>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Reason (shown to customer &amp; logged in audit trail)
              </label>
              <textarea
                required
                rows={3}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Enter verification note..."
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setActionOrder(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={busyId === actionOrder.order.id}>
                {actionOrder.mode === 'reject' ? 'Reject Proof' : 'Confirm Refund'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Consultation Modal */}
      {editingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <form
            onSubmit={handleUpdateBooking}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Manage Consultation {editingBooking.bookingNumber}
            </h3>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Status</label>
              <select
                value={bookingStatus}
                onChange={(e) => setBookingStatus(e.target.value as ConsultationBooking['status'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="pending_payment">Pending Payment</option>
                <option value="confirmed">Confirmed</option>
                <option value="rescheduled">Rescheduled</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Meeting URL (Optional)
              </label>
              <input
                type="url"
                value={bookingMeetingLink}
                onChange={(e) => setBookingMeetingLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Written Technical Summary &amp; Action Plan
              </label>
              <textarea
                rows={4}
                value={bookingWrittenSummary}
                onChange={(e) => setBookingWrittenSummary(e.target.value)}
                placeholder="Deliver written architecture recommendations and next steps directly to the customer dashboard..."
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingBooking(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={busyId === editingBooking.id}>
                Save Updates
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Partner Payout Modal */}
      {payoutPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <form
            onSubmit={handleRecordPartnerPayout}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Record Payout to {payoutPartner.partnerName}
            </h3>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Payout Amount (INR)
              </label>
              <input
                type="number"
                required
                min={1}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                UTR / Bank Transfer Reference
              </label>
              <input
                type="text"
                required
                value={payoutRef}
                onChange={(e) => setPayoutRef(e.target.value)}
                placeholder="e.g. UPI-REF-882910"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPayoutPartner(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={busyId === payoutPartner.id}>
                Mark Commission Paid
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Training Enrolment & Certificate Modal */}
      {editingEnrolment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEnrolmentUpdate}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Manage Training Enrolment · {editingEnrolment.userName}
            </h3>
            <p className="text-xs text-slate-500">
              {editingEnrolment.programTitle} ({editingEnrolment.orderNumber})
            </p>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Enrolment Status
              </label>
              <select
                value={enrolmentStatus}
                onChange={(e) => setEnrolmentStatus(e.target.value as TrainingEnrolment['status'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="revoked">Revoked</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Cohort Access Notes / LMS &amp; Starter Repo Instructions
              </label>
              <textarea
                rows={3}
                value={enrolmentAccessNotes}
                onChange={(e) => setEnrolmentAccessNotes(e.target.value)}
                placeholder="Share Google Classroom, live session timings, or GitHub starter repo instructions..."
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            {!editingEnrolment.certificateCode && (
              <label className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={issueCertNow}
                  onChange={(e) => setIssueCertNow(e.target.checked)}
                />
                Mark completed (100%) and issue verifiable Training Certificate Code now
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingEnrolment(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={busyId === editingEnrolment.id}>
                Save Enrolment
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
