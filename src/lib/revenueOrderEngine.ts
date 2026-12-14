import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { db } from './firebase';
import {
  ConsultationBooking,
  DigitalEntitlement,
  DigitalProductSecret,
  Payment,
  ProductOrder,
  ProductOrderType,
  ReferralPartner,
  ReferralTransaction,
  RevenueStreamType,
  ServiceSubscription,
  TrainingEnrolment,
} from '../types';
import { logActivity } from './activityLogger';
import { trackFirestoreWrite } from './resourceQuotaTracker';
import { computeMonthlyRecurringEquivalent, isVerifiedRevenuePayment } from './businessAutomationEngine';

const REFERRAL_SESSION_KEY = 'sricore_active_referral_code';

// ---------------------------------------------------------------------------
// Reference & Identifier Generators
// ---------------------------------------------------------------------------

function randomAlphaNum(len = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  return `SCS-ORD-${year}-${randomAlphaNum(6)}`;
}

export function generateEnquiryReference(): string {
  const year = new Date().getFullYear();
  return `SCS-ENQ-${year}-${randomAlphaNum(5)}`;
}

export function generateBookingNumber(): string {
  const year = new Date().getFullYear();
  return `SCS-CON-${year}-${randomAlphaNum(5)}`;
}

export function generateLicenseKey(productSlug: string): string {
  const prefix = productSlug.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'DIGI';
  return `SCS-LIC-${prefix}-${randomAlphaNum(4)}-${randomAlphaNum(4)}`;
}

export function generateTrainingCertificateCode(): string {
  const year = new Date().getFullYear();
  return `SCS-TRN-${year}-${randomAlphaNum(6)}`;
}

export function generateReferralCode(nameSeed: string): string {
  const clean = nameSeed.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'PARTNER';
  return `SCS-${clean}-${randomAlphaNum(4)}`;
}

export function orderTypeToPaymentType(orderType: ProductOrderType): Payment['paymentType'] {
  switch (orderType) {
    case 'software_product':
      return 'software_product';
    case 'digital_product':
      return 'digital_product';
    case 'maintenance_plan':
      return 'maintenance_plan';
    case 'training_program':
      return 'training_fee';
    case 'consultation':
      return 'consultation';
    case 'custom_project':
    default:
      return 'advance';
  }
}

export function paymentToRevenueStream(payment: Payment): RevenueStreamType {
  if (payment.revenueStream) return payment.revenueStream;
  switch (payment.paymentType) {
    case 'software_product':
      return 'software_product';
    case 'digital_product':
      return 'digital_product';
    case 'maintenance_plan':
    case 'subscription':
      return 'maintenance_plan';
    case 'training_fee':
      return 'training_program';
    case 'consultation':
      return 'consultation';
    case 'advance':
    case 'milestone':
    case 'final':
    default:
      return 'custom_project';
  }
}

// ---------------------------------------------------------------------------
// Referral Attribution & Anti-Fraud Pure Helpers
// ---------------------------------------------------------------------------

export function sanitizeReferralCode(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
}

export function captureReferralCodeFromUrl(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const ref = sanitizeReferralCode(params.get('ref'));
    if (ref && ref.length >= 4) {
      sessionStorage.setItem(REFERRAL_SESSION_KEY, ref);
      return ref;
    }
  } catch {
    // Ignore storage errors under strict privacy shields
  }
  return null;
}

export function getStoredReferralCode(): string {
  try {
    return sanitizeReferralCode(sessionStorage.getItem(REFERRAL_SESSION_KEY));
  } catch {
    return '';
  }
}

export function evaluateReferralEligibility(input: {
  orderStatus: ProductOrder['status'];
  orderAmount: number;
  buyerUserId: string;
  partner?: Pick<ReferralPartner, 'userId' | 'status' | 'commissionRatePercent'> | null;
  alreadyCreditedForOrder?: boolean;
}): { eligible: boolean; reason?: string; commissionAmount: number } {
  if (input.orderStatus !== 'verified') {
    return { eligible: false, reason: 'Order payment is not verified by ADMIN.', commissionAmount: 0 };
  }
  if (!input.partner) {
    return { eligible: false, reason: 'Referral partner not found.', commissionAmount: 0 };
  }
  if (input.partner.status !== 'approved') {
    return { eligible: false, reason: 'Referral partner is not approved.', commissionAmount: 0 };
  }
  if (input.partner.userId === input.buyerUserId) {
    return { eligible: false, reason: 'Self-referral is blocked.', commissionAmount: 0 };
  }
  if (input.alreadyCreditedForOrder) {
    return { eligible: false, reason: 'Duplicate commission already recorded for this order.', commissionAmount: 0 };
  }
  if (!Number.isFinite(input.orderAmount) || input.orderAmount <= 0) {
    return { eligible: false, reason: 'Invalid order amount.', commissionAmount: 0 };
  }
  const rate = Math.max(0, Math.min(50, Number(input.partner.commissionRatePercent || 10)));
  const commissionAmount = Math.round((input.orderAmount * rate) / 100);
  return { eligible: true, commissionAmount };
}

// ---------------------------------------------------------------------------
// Verified-Only Multi-Stream Revenue Analytics
// ---------------------------------------------------------------------------

export interface StreamRevenueSummary {
  stream: RevenueStreamType;
  label: string;
  verifiedRevenue: number;
  verifiedCount: number;
  pendingOrdersAmount: number;
  pendingOrdersCount: number;
}

export const REVENUE_STREAM_LABELS: Record<RevenueStreamType, string> = {
  custom_project: 'Custom Software Projects',
  software_product: 'Software Products & SaaS',
  digital_product: 'Digital Products & Code',
  maintenance_plan: 'Monthly Maintenance Plans',
  training_program: 'Paid Training Academy',
  consultation: 'Technical Consultations',
  referral: 'Referral Partner Channel',
};

export function computeRevenueByStream(
  payments: Payment[],
  orders: ProductOrder[] = []
): StreamRevenueSummary[] {
  const streams: RevenueStreamType[] = [
    'custom_project',
    'software_product',
    'digital_product',
    'maintenance_plan',
    'training_program',
    'consultation',
  ];

  const buckets = new Map<RevenueStreamType, StreamRevenueSummary>();
  streams.forEach((stream) => {
    buckets.set(stream, {
      stream,
      label: REVENUE_STREAM_LABELS[stream],
      verifiedRevenue: 0,
      verifiedCount: 0,
      pendingOrdersAmount: 0,
      pendingOrdersCount: 0,
    });
  });

  // Strictly count ONLY verified payments as revenue
  payments.forEach((p) => {
    if (!isVerifiedRevenuePayment(p)) return;
    const stream = paymentToRevenueStream(p);
    const bucket = buckets.get(stream);
    if (bucket) {
      bucket.verifiedRevenue += Number(p.amount || 0);
      bucket.verifiedCount += 1;
    }
  });

  // Track pending manual verification orders separately (NEVER added to verifiedRevenue)
  orders.forEach((o) => {
    if (o.status === 'pending_payment' || o.status === 'payment_submitted' || o.status === 'under_review') {
      const bucket = buckets.get(o.orderType);
      if (bucket) {
        bucket.pendingOrdersAmount += Number(o.amount || 0);
        bucket.pendingOrdersCount += 1;
      }
    }
  });

  return Array.from(buckets.values());
}

export function buildConsultationSlotKey(dateIso: string, slotLabel: string): string {
  const safeDate = dateIso.trim().replace(/[^0-9-]/g, '');
  const safeSlot = slotLabel
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${safeDate}__${safeSlot}`.slice(0, 80);
}

export interface DailyMonthlyCollectionsSummary {
  todayDateIso: string;
  currentMonthKey: string;
  dailyCollectionsInr: number;
  dailyCount: number;
  monthlyCollectionsInr: number;
  monthlyCount: number;
  totalVerifiedInr: number;
  monthlySeries: Array<{ month: string; verifiedInr: number; count: number }>;
}

function extractPaymentDate(payment: Payment): Date | null {
  const raw: any = payment.approvedAt || payment.date || payment.createdAt;
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  if (typeof raw?.toDate === 'function') {
    const d = raw.toDate();
    return Number.isNaN(d?.getTime?.()) ? null : d;
  }
  if (typeof raw?.seconds === 'number') return new Date(raw.seconds * 1000);
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function computeDailyAndMonthlyCollections(
  payments: Payment[],
  referenceDate: Date = new Date()
): DailyMonthlyCollectionsSummary {
  const todayDateIso = referenceDate.toISOString().slice(0, 10);
  const currentMonthKey = todayDateIso.slice(0, 7);

  let dailyCollectionsInr = 0;
  let dailyCount = 0;
  let monthlyCollectionsInr = 0;
  let monthlyCount = 0;
  let totalVerifiedInr = 0;

  const monthBuckets = new Map<string, { month: string; verifiedInr: number; count: number }>();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthBuckets.set(key, { month: key, verifiedInr: 0, count: 0 });
  }

  payments.forEach((p) => {
    if (!isVerifiedRevenuePayment(p)) return;
    const amt = Number(p.amount || 0);
    totalVerifiedInr += amt;
    const dt = extractPaymentDate(p);
    if (!dt) return;
    const iso = dt.toISOString().slice(0, 10);
    const monthKey = iso.slice(0, 7);

    if (iso === todayDateIso) {
      dailyCollectionsInr += amt;
      dailyCount += 1;
    }
    if (monthKey === currentMonthKey) {
      monthlyCollectionsInr += amt;
      monthlyCount += 1;
    }
    const bucket = monthBuckets.get(monthKey);
    if (bucket) {
      bucket.verifiedInr += amt;
      bucket.count += 1;
    }
  });

  return {
    todayDateIso,
    currentMonthKey,
    dailyCollectionsInr,
    dailyCount,
    monthlyCollectionsInr,
    monthlyCount,
    totalVerifiedInr,
    monthlySeries: Array.from(monthBuckets.values()),
  };
}

export function exportExecutiveRevenueReportPdf(params: {
  collections: DailyMonthlyCollectionsSummary;
  streamBreakdown: StreamRevenueSummary[];
  pendingOrdersCount: number;
  activeSubscriptionsCount?: number;
}): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const m = 44;

  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, 595, 84, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(17);
  pdf.text('SRI CORE SOLUTIONS — EXECUTIVE REVENUE REPORT', m, 36);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(245, 184, 0);
  pdf.text(
    `Generated: ${new Date().toLocaleDateString('en-IN')} · Strictly Admin-Verified Collections Only`,
    m,
    56
  );

  let y = 114;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('1. Collections Summary', m, y);
  y += 20;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  const summaryRows: Array<[string, string]> = [
    [`Today's Verified Collections (${params.collections.todayDateIso})`, `INR ${params.collections.dailyCollectionsInr.toLocaleString('en-IN')} (${params.collections.dailyCount} tx)`],
    [`This Month's Verified Collections (${params.collections.currentMonthKey})`, `INR ${params.collections.monthlyCollectionsInr.toLocaleString('en-IN')} (${params.collections.monthlyCount} tx)`],
    ['Total Verified Revenue (All Time)', `INR ${params.collections.totalVerifiedInr.toLocaleString('en-IN')}`],
    ['Orders Pending Manual Verification', String(params.pendingOrdersCount)],
  ];
  summaryRows.forEach(([label, val]) => {
    pdf.text(label, m, y);
    pdf.setFont('helvetica', 'bold');
    pdf.text(val, 350, y);
    pdf.setFont('helvetica', 'normal');
    y += 18;
  });

  y += 14;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('2. Verified Revenue by Stream', m, y);
  y += 18;

  pdf.setFillColor(241, 245, 249);
  pdf.rect(m, y, 507, 22, 'F');
  pdf.setFontSize(9.5);
  pdf.text('Revenue Stream', m + 8, y + 14);
  pdf.text('Verified (INR)', 310, y + 14);
  pdf.text('Verified Tx', 405, y + 14);
  pdf.text('Pending (INR)', 470, y + 14);
  y += 30;

  pdf.setFont('helvetica', 'normal');
  params.streamBreakdown.forEach((row) => {
    pdf.text(row.label, m + 8, y);
    pdf.text(row.verifiedRevenue.toLocaleString('en-IN'), 310, y);
    pdf.text(String(row.verifiedCount), 405, y);
    pdf.text(row.pendingOrdersAmount.toLocaleString('en-IN'), 470, y);
    y += 18;
  });

  y += 24;
  pdf.setFontSize(8.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    'Financial Integrity Policy: Pending, customer-submitted, rejected, and refunded transactions are strictly excluded from verified collections.',
    m,
    y,
    { maxWidth: 507 }
  );

  pdf.save(`SriCore-Revenue-Report-${params.collections.todayDateIso}.pdf`);
}

export async function checkDuplicateVerifiedTransactionRef(
  transactionRef?: string,
  excludeOrderId?: string
): Promise<{ isDuplicate: boolean; existingOrderNumber?: string }> {
  const cleanRef = (transactionRef || '').trim();
  if (cleanRef.length < 4) return { isDuplicate: false };
  try {
    const snap = await getDocs(
      query(
        collection(db, 'product_orders'),
        where('transactionRef', '==', cleanRef),
        where('status', '==', 'verified'),
        limit(5)
      )
    );
    const conflict = snap.docs.find((d) => d.id !== excludeOrderId);
    if (conflict) {
      return {
        isDuplicate: true,
        existingOrderNumber: (conflict.data() as ProductOrder).orderNumber || conflict.id,
      };
    }
  } catch {
    // Allow fallback if composite index is still building
  }
  return { isDuplicate: false };
}

// ---------------------------------------------------------------------------
// Zero-Leak Local UPI QR Generator (No external qrserver API calls)
// ---------------------------------------------------------------------------

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const cleanNote = params.note.replace(/[^a-zA-Z0-9 -]/g, ' ').trim().slice(0, 40);
  return `upi://pay?pa=${encodeURIComponent(params.upiId)}&pn=${encodeURIComponent(
    params.payeeName
  )}&am=${Number(params.amount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(cleanNote)}`;
}

export async function generateUpiQrDataUrl(upiUri: string): Promise<string> {
  return QRCode.toDataURL(upiUri, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

// ---------------------------------------------------------------------------
// PDF Commercial Receipt Generator (jsPDF)
// ---------------------------------------------------------------------------

export function exportOrderReceiptPdf(order: ProductOrder) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const marginX = 44;
  let y = 52;

  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, 595, 92, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text('SRI CORE SOLUTIONS', marginX, 42);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(
    order.status === 'verified' ? 'OFFICIAL VERIFIED PAYMENT RECEIPT' : 'ORDER SUMMARY (PENDING VERIFICATION)',
    marginX,
    62
  );
  pdf.text(`Order No: ${order.orderNumber}`, 400, 42);
  pdf.text(`Status: ${order.status.toUpperCase()}`, 400, 62);

  y = 126;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('Customer Details', marginX, y);
  y += 18;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(`Name: ${order.userName}`, marginX, y);
  y += 15;
  pdf.text(`Email: ${order.userEmail}`, marginX, y);
  y += 15;
  pdf.text(`Payment Method: ${order.paymentMethod === 'BANK_TRANSFER' ? 'Bank Transfer (NEFT/IMPS)' : 'UPI QR Transfer'}`, marginX, y);
  if (order.transactionRef) {
    y += 15;
    pdf.text(`Transaction / UTR Reference: ${order.transactionRef}`, marginX, y);
  }

  y += 28;
  pdf.setFillColor(241, 245, 249);
  pdf.rect(marginX, y - 14, 507, 24, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.text('Item Description', marginX + 8, y + 2);
  pdf.text('Category', marginX + 270, y + 2);
  pdf.text('Amount (INR)', marginX + 415, y + 2);

  y += 28;
  pdf.setFont('helvetica', 'normal');
  const wrappedTitle = pdf.splitTextToSize(order.itemName, 250);
  pdf.text(wrappedTitle, marginX + 8, y);
  pdf.text(REVENUE_STREAM_LABELS[order.orderType] || order.orderType, marginX + 270, y);
  pdf.setFont('helvetica', 'bold');
  pdf.text(`INR ${Number(order.amount || 0).toLocaleString('en-IN')}`, marginX + 415, y);

  y += Math.max(36, wrappedTitle.length * 16 + 16);
  pdf.setDrawColor(203, 213, 225);
  pdf.line(marginX, y, 551, y);
  y += 22;

  pdf.setFontSize(12);
  pdf.text(`Total ${order.status === 'verified' ? 'Verified Paid' : 'Payable'}: INR ${Number(order.amount || 0).toLocaleString('en-IN')}`, marginX + 280, y);

  y += 38;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(71, 85, 105);
  pdf.text(
    order.status === 'verified'
      ? 'This payment has been manually verified by Sri Core Solutions Finance. Corresponding product/service access has been unlocked in your customer dashboard.'
      : 'Note: Submitting a UTR or receipt link does not automatically activate access. Access is unlocked only after manual admin payment verification.',
    marginX,
    y,
    { maxWidth: 507 }
  );

  pdf.save(`${order.orderNumber}.pdf`);
}

// ---------------------------------------------------------------------------
// ADMIN-Only Atomic Order Verification & Entitlement Activation Engine
// ---------------------------------------------------------------------------

function addMonthsIso(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export async function verifyProductOrderAndActivate(params: {
  order: ProductOrder;
  adminUid: string;
  deliveryUrlOverride?: string;
  accessInstructionsOverride?: string;
  meetingLinkOverride?: string;
  allowDuplicateUtr?: boolean;
}): Promise<{
  paymentId: string;
  entitlementId?: string;
  subscriptionId?: string;
  enrolmentId?: string;
  bookingId?: string;
  referralCredited?: boolean;
}> {
  const { order, adminUid } = params;
  if (!order.id) throw new Error('Order ID is required for verification.');
  if (order.status === 'verified') {
    throw new Error('This order has already been verified.');
  }

  // Prevent accidental duplicate verification of the same UTR across two orders
  if (!params.allowDuplicateUtr && order.transactionRef) {
    const dup = await checkDuplicateVerifiedTransactionRef(order.transactionRef, order.id);
    if (dup.isDuplicate) {
      throw new Error(
        `Duplicate UTR detected: "${order.transactionRef}" was already verified on order ${dup.existingOrderNumber}. Reject this order or verify your bank statement before overriding.`
      );
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  // 1. Create strictly verified payment record in `payments` so Executive P&L & Revenue stay synchronized
  const paymentPayload: Omit<Payment, 'id'> = {
    orderId: order.orderNumber,
    productOrderId: order.id,
    revenueStream: order.orderType,
    clientId: order.userId,
    amount: Number(order.amount),
    currency: order.currency || 'INR',
    date: serverTimestamp(),
    status: 'SUCCESS',
    verificationStatus: 'verified',
    method: order.paymentMethod || 'UPI_QR',
    transactionId: order.transactionRef || order.orderNumber,
    paymentId: order.transactionRef || order.orderNumber,
    paymentType: orderTypeToPaymentType(order.orderType),
    proofUrl: order.proofUrl || undefined,
    approvedAt: serverTimestamp(),
    approvedBy: adminUid,
    notes: `Verified Order ${order.orderNumber}: ${order.itemName}`,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const paymentRef = await addDoc(collection(db, 'payments'), paymentPayload);
  trackFirestoreWrite(1);

  let entitlementId: string | undefined;
  let subscriptionId: string | undefined;
  let enrolmentId: string | undefined;
  let bookingId: string | undefined;

  // 2. Activate the exact entitlement for this revenue stream
  if (order.orderType === 'digital_product') {
    let deliveryUrl = params.deliveryUrlOverride?.trim() || '';
    let accessInstructions =
      params.accessInstructionsOverride?.trim() ||
      'Download or clone your licensed package from the verified link below. Keep your license key for updates and support.';
    let version = order.metadata?.version || 'v1.0.0';

    if (!deliveryUrl) {
      try {
        const secretSnap = await getDoc(doc(db, 'digital_product_secrets', order.itemId));
        if (secretSnap.exists()) {
          const secret = secretSnap.data() as DigitalProductSecret;
          deliveryUrl = secret.deliveryUrl || '';
          accessInstructions = secret.accessInstructions || accessInstructions;
          version = secret.version || version;
        }
      } catch {
        // Fallback handled below
      }
    }

    const safeDeliveryUrl =
      deliveryUrl ||
      `https://sricoresolution.vercel.app/dashboard?support_order=${encodeURIComponent(order.orderNumber)}`;

    const entitlementPayload: Omit<DigitalEntitlement, 'id'> = {
      userId: order.userId,
      userEmail: order.userEmail,
      userName: order.userName,
      productId: order.itemId,
      productSlug: order.itemSlug || order.itemId,
      productTitle: order.itemName,
      orderId: order.id,
      orderNumber: order.orderNumber,
      licenseKey: generateLicenseKey(order.itemSlug || order.itemId),
      licenseType: order.metadata?.licenseType || 'Single Project Commercial License',
      version,
      deliveryUrl: safeDeliveryUrl,
      accessInstructions,
      downloadCount: 0,
      status: 'active',
      grantedBy: adminUid,
      grantedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const entRef = await addDoc(collection(db, 'digital_entitlements'), entitlementPayload);
    entitlementId = entRef.id;
    trackFirestoreWrite(1);
  } else if (order.orderType === 'software_product' || order.orderType === 'maintenance_plan') {
    const cycle: ServiceSubscription['billingCycle'] =
      order.billingCycle === 'annual'
        ? 'annual'
        : order.billingCycle === 'quarterly'
          ? 'quarterly'
          : 'monthly';
    const months = cycle === 'annual' ? 12 : cycle === 'quarterly' ? 3 : 1;
    const subPayload: Omit<ServiceSubscription, 'id'> = {
      planName: order.itemName,
      serviceType: order.orderType === 'maintenance_plan' ? 'maintenance' : 'software_support',
      clientId: order.userId,
      clientName: order.userName,
      clientEmail: order.userEmail,
      billingCycle: cycle,
      amount: Number(order.amount),
      mrrEquivalent: computeMonthlyRecurringEquivalent(Number(order.amount), cycle),
      currency: order.currency || 'INR',
      startDate: todayIso,
      renewalDate: addMonthsIso(months),
      status: 'active',
      autoRemind: true,
      notes: `Activated from verified order ${order.orderNumber}`,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const subRef = await addDoc(collection(db, 'subscriptions'), subPayload);
    subscriptionId = subRef.id;
    trackFirestoreWrite(1);
  } else if (order.orderType === 'training_program') {
    const enrolmentPayload: Omit<TrainingEnrolment, 'id'> = {
      userId: order.userId,
      userName: order.userName,
      userEmail: order.userEmail,
      programId: order.itemId,
      programSlug: order.itemSlug || order.itemId,
      programTitle: order.itemName,
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: 'active',
      completedModules: [],
      progressPercent: 0,
      accessNotes:
        params.accessInstructionsOverride?.trim() ||
        'Welcome to Sri Core Training Academy. Track your weekly modules in your dashboard and submit capstone links via support when ready for certificate review.',
      grantedBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const enrRef = await addDoc(collection(db, 'training_enrolments'), enrolmentPayload);
    enrolmentId = enrRef.id;
    trackFirestoreWrite(1);
  } else if (order.orderType === 'consultation') {
    if (order.linkedBookingId) {
      bookingId = order.linkedBookingId;
      await updateDoc(doc(db, 'consultation_bookings', order.linkedBookingId), {
        status: 'confirmed',
        orderId: order.id,
        orderNumber: order.orderNumber,
        ...(params.meetingLinkOverride?.trim() ? { meetingLink: params.meetingLinkOverride.trim() } : {}),
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
    } else {
      const bookingPayload: Omit<ConsultationBooking, 'id'> = {
        bookingNumber: generateBookingNumber(),
        userId: order.userId,
        userName: order.userName,
        userEmail: order.userEmail,
        serviceId: order.itemId,
        serviceTitle: order.itemName,
        orderId: order.id,
        orderNumber: order.orderNumber,
        preferredDate: order.metadata?.preferredDate || todayIso,
        preferredSlot: order.metadata?.preferredSlot || '11:00 AM IST',
        topicSummary: order.metadata?.topicSummary || order.payerNotes || 'Technical consultation session',
        amountInr: Number(order.amount),
        status: 'confirmed',
        ...(params.meetingLinkOverride?.trim() ? { meetingLink: params.meetingLinkOverride.trim() } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const bkRef = await addDoc(collection(db, 'consultation_bookings'), bookingPayload);
      bookingId = bkRef.id;
      trackFirestoreWrite(1);
    }
  }

  // 3. Anti-fraud referral commission accrual (ONLY for approved partners, non-self-referral, non-duplicate)
  let referralCredited = false;
  const cleanRefCode = sanitizeReferralCode(order.referralCode);
  if (cleanRefCode) {
    try {
      const partnerSnap = await getDocs(
        query(collection(db, 'referral_partners'), where('referralCode', '==', cleanRefCode), limit(1))
      );
      if (!partnerSnap.empty) {
        const partnerDoc = partnerSnap.docs[0];
        const partner = { id: partnerDoc.id, ...partnerDoc.data() } as ReferralPartner;

        const deterministicTxRef = doc(db, 'referral_transactions', `ref_${order.id}`);
        const existingTxDoc = await getDoc(deterministicTxRef);

        const eligibility = evaluateReferralEligibility({
          orderStatus: 'verified',
          orderAmount: Number(order.amount),
          buyerUserId: order.userId,
          partner,
          alreadyCreditedForOrder: existingTxDoc.exists(),
        });

        if (eligibility.eligible && partner.id) {
          const txPayload: Omit<ReferralTransaction, 'id'> = {
            partnerId: partner.id,
            partnerUserId: partner.userId,
            referralCode: cleanRefCode,
            orderId: order.id,
            orderNumber: order.orderNumber,
            buyerUserId: order.userId,
            buyerName: order.userName,
            orderType: order.orderType,
            orderAmount: Number(order.amount),
            commissionRatePercent: Number(partner.commissionRatePercent || 10),
            commissionAmount: eligibility.commissionAmount,
            status: 'eligible',
            createdBy: adminUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(deterministicTxRef, txPayload);
          await updateDoc(doc(db, 'referral_partners', partner.id), {
            totalReferrals: Number(partner.totalReferrals || 0) + 1,
            verifiedSalesAmount: Number(partner.verifiedSalesAmount || 0) + Number(order.amount),
            totalCommissionEarned: Number(partner.totalCommissionEarned || 0) + eligibility.commissionAmount,
            updatedAt: serverTimestamp(),
          });
          referralCredited = true;
          trackFirestoreWrite(2);
        }
      }
    } catch (err) {
      console.error('Referral accrual check failed:', err);
    }
  }

  // 4. Mark order as verified and link created artifacts
  await updateDoc(doc(db, 'product_orders', order.id), {
    status: 'verified',
    verifiedBy: adminUid,
    verifiedAt: serverTimestamp(),
    linkedPaymentId: paymentRef.id,
    ...(entitlementId ? { linkedEntitlementId: entitlementId } : {}),
    ...(subscriptionId ? { linkedSubscriptionId: subscriptionId } : {}),
    ...(enrolmentId ? { linkedEnrolmentId: enrolmentId } : {}),
    ...(bookingId ? { linkedBookingId: bookingId } : {}),
    updatedAt: serverTimestamp(),
  });
  trackFirestoreWrite(1);

  // 5. Notify buyer & write immutable audit log
  await addDoc(collection(db, 'notifications'), {
    userId: order.userId,
    title: `Order ${order.orderNumber} Verified & Activated`,
    message: `Your payment of ₹${Number(order.amount).toLocaleString('en-IN')} for "${order.itemName}" has been verified. Access is now active in your dashboard.`,
    read: false,
    createdAt: serverTimestamp(),
  }).catch(() => {});

  await logActivity(
    'ORDER_PAYMENT_VERIFIED',
    adminUid,
    order.id,
    'order',
    `Verified order ${order.orderNumber} (${order.orderType}, ₹${order.amount}) and activated entitlement.`
  );

  return {
    paymentId: paymentRef.id,
    entitlementId,
    subscriptionId,
    enrolmentId,
    bookingId,
    referralCredited,
  };
}

export async function rejectProductOrder(params: {
  order: ProductOrder;
  adminUid: string;
  reason: string;
}): Promise<void> {
  const { order, adminUid, reason } = params;
  if (!order.id) throw new Error('Order ID is required.');
  await updateDoc(doc(db, 'product_orders', order.id), {
    status: 'rejected',
    rejectionReason: reason.trim() || 'Payment reference could not be verified.',
    updatedAt: serverTimestamp(),
  });
  trackFirestoreWrite(1);

  await addDoc(collection(db, 'notifications'), {
    userId: order.userId,
    title: `Payment Verification Action Needed (${order.orderNumber})`,
    message: `We could not verify payment for "${order.itemName}". Reason: ${reason.trim()}. You may resubmit a valid UTR from your Orders tab.`,
    read: false,
    createdAt: serverTimestamp(),
  }).catch(() => {});

  await logActivity(
    'ORDER_PAYMENT_REJECTED',
    adminUid,
    order.id,
    'order',
    `Rejected payment proof for ${order.orderNumber}: ${reason.trim()}`
  );
}

export async function refundProductOrder(params: {
  order: ProductOrder;
  adminUid: string;
  reason: string;
}): Promise<void> {
  const { order, adminUid, reason } = params;
  if (!order.id) throw new Error('Order ID is required.');

  await updateDoc(doc(db, 'product_orders', order.id), {
    status: 'refunded',
    refundReason: reason.trim() || 'Refund processed by administrator.',
    updatedAt: serverTimestamp(),
  });
  trackFirestoreWrite(1);

  // Sync linked payment & revoke entitlements if applicable
  if (order.linkedPaymentId) {
    await updateDoc(doc(db, 'payments', order.linkedPaymentId), {
      status: 'REFUNDED',
      refundStatus: 'processed',
      refundAmount: Number(order.amount),
      refundReason: reason.trim(),
      refundDate: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }
  if (order.linkedEntitlementId) {
    await updateDoc(doc(db, 'digital_entitlements', order.linkedEntitlementId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }
  if (order.linkedSubscriptionId) {
    await updateDoc(doc(db, 'subscriptions', order.linkedSubscriptionId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }
  if (order.linkedEnrolmentId) {
    await updateDoc(doc(db, 'training_enrolments', order.linkedEnrolmentId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }
  if (order.linkedBookingId) {
    await updateDoc(doc(db, 'consultation_bookings', order.linkedBookingId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  await logActivity(
    'ORDER_REFUNDED',
    adminUid,
    order.id,
    'order',
    `Refunded order ${order.orderNumber} and revoked linked entitlements. Reason: ${reason.trim()}`
  );
}

/**
 * Helper to publish/sync a zero-PII public referral code lookup when ADMIN approves a partner.
 */
export async function syncReferralCodeLookup(partner: ReferralPartner): Promise<void> {
  if (!partner.id || !partner.referralCode) return;
  const code = sanitizeReferralCode(partner.referralCode);
  await setDoc(doc(db, 'referral_codes', code), {
    code,
    partnerId: partner.id,
    partnerUserId: partner.userId,
    active: partner.status === 'approved',
    updatedAt: serverTimestamp(),
  });
  trackFirestoreWrite(1);
}
