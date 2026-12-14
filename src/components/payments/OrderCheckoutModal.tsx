import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { CompanySettings, ProductOrder, ProductOrderType } from '../../types';
import { Button } from '../ui/Button';
import { DriveLinkInput, validateShareableLink } from '../ui/DriveLinkInput';
import {
  buildUpiPaymentUri,
  exportOrderReceiptPdf,
  generateOrderNumber,
  generateUpiQrDataUrl,
  getStoredReferralCode,
  sanitizeReferralCode,
} from '../../lib/revenueOrderEngine';
import { trackFirestoreWrite } from '../../lib/resourceQuotaTracker';

export interface OrderCheckoutItem {
  orderType: ProductOrderType;
  itemId: string;
  itemSlug?: string;
  itemName: string;
  amount: number;
  billingCycle?: ProductOrder['billingCycle'];
  subtitle?: string;
  metadata?: Record<string, string>;
  linkedBookingId?: string;
}

interface OrderCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: OrderCheckoutItem | null;
  onOrderCreated?: (order: ProductOrder) => void;
}

export function OrderCheckoutModal({
  isOpen,
  onClose,
  item,
  onOrderCreated,
}: OrderCheckoutModalProps) {
  const { currentUser, userProfile } = useAuth();
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loadingQr, setLoadingQr] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<'UPI_QR' | 'BANK_TRANSFER'>('UPI_QR');
  const [transactionRef, setTransactionRef] = useState('');
  const [proofLink, setProofLink] = useState('');
  const [openAccessConfirmed, setOpenAccessConfirmed] = useState(false);
  const [payerNotes, setPayerNotes] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<ProductOrder | null>(null);

  useEffect(() => {
    if (!isOpen || !item) return;
    setOrderNumber(generateOrderNumber());
    setReferralCode(getStoredReferralCode());
    setCreatedOrder(null);
    setTransactionRef('');
    setProofLink('');
    setOpenAccessConfirmed(false);
    setPayerNotes('');
    setError(null);

    if (!currentUser) {
      setQrDataUrl('');
      setLoadingQr(false);
      return;
    }

    let active = true;
    const loadBilling = async () => {
      setLoadingQr(true);
      let loaded: CompanySettings | null = null;
      try {
        const snap = await getDoc(doc(db, 'settings', 'company_billing'));
        loaded = snap.exists() ? (snap.data() as CompanySettings) : null;
        if (active) setSettings(loaded);
      } catch {
        // Fall back to default UPI details if company_billing is not configured yet
        if (active) setSettings(null);
      }

      try {
        const upiId = loaded?.upiId || 'sricoresolutions@upi';
        const payeeName = loaded?.upiName || loaded?.companyName || 'Sri Core Solutions';
        const uri = buildUpiPaymentUri({
          upiId,
          payeeName,
          amount: item.amount,
          note: item.itemName,
        });
        const generated = loaded?.qrCodeUrl || (await generateUpiQrDataUrl(uri));
        if (active) setQrDataUrl(generated);
      } catch (err) {
        console.warn('Unable to render local UPI QR preview:', err);
      } finally {
        if (active) setLoadingQr(false);
      }
    };
    void loadBilling();
    return () => {
      active = false;
    };
  }, [isOpen, item, currentUser]);

  if (!isOpen || !item) return null;

  const upiId = settings?.upiId || 'sricoresolutions@upi';
  const payeeName = settings?.upiName || settings?.companyName || 'Sri Core Solutions';

  const handleCopyUpi = () => {
    navigator.clipboard.writeText(upiId).catch(() => {});
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !userProfile) {
      setError('Please sign in to place an order.');
      return;
    }

    const cleanUtr = transactionRef.trim();
    const hasProof = proofLink.trim().length > 0;

    if (cleanUtr && cleanUtr.length < 4) {
      setError('Please enter a valid UPI UTR / Bank reference number (at least 4 characters).');
      return;
    }

    let normalizedProofUrl: string | undefined;
    if (hasProof) {
      const check = validateShareableLink(proofLink);
      if (!check.isValid) {
        setError(check.error || 'Please provide a valid Google Drive or cloud link for your receipt.');
        return;
      }
      if (!openAccessConfirmed) {
        setError('Please confirm that your receipt link is set to "Anyone with the link can view".');
        return;
      }
      normalizedProofUrl = check.normalizedUrl;
    }

    setSubmitting(true);
    setError(null);

    try {
      const fullName =
        `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
        userProfile.email ||
        'Customer';
      const cleanRef = sanitizeReferralCode(referralCode);
      const status: ProductOrder['status'] = cleanUtr ? 'payment_submitted' : 'pending_payment';

      const orderPayload: Omit<ProductOrder, 'id'> = {
        orderNumber,
        userId: currentUser.uid,
        userName: fullName,
        userEmail: userProfile.email || currentUser.email || '',
        orderType: item.orderType,
        itemId: item.itemId,
        ...(item.itemSlug ? { itemSlug: item.itemSlug } : {}),
        itemName: item.itemName,
        ...(item.billingCycle ? { billingCycle: item.billingCycle } : {}),
        amount: Number(item.amount),
        currency: 'INR',
        status,
        paymentMethod,
        ...(cleanUtr ? { transactionRef: cleanUtr, submittedAt: serverTimestamp() } : {}),
        ...(normalizedProofUrl ? { proofUrl: normalizedProofUrl } : {}),
        ...(payerNotes.trim() ? { payerNotes: payerNotes.trim() } : {}),
        ...(cleanRef ? { referralCode: cleanRef } : {}),
        ...(item.linkedBookingId ? { linkedBookingId: item.linkedBookingId } : {}),
        ...(item.metadata ? { metadata: item.metadata } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const refDoc = await addDoc(collection(db, 'product_orders'), orderPayload);
      trackFirestoreWrite(1);

      const savedOrder: ProductOrder = { id: refDoc.id, ...orderPayload };
      setCreatedOrder(savedOrder);
      onOrderCreated?.(savedOrder);
    } catch (err: any) {
      console.error('Order creation failed:', err);
      setError(err?.message || 'Unable to create order. Please ensure your account is verified and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-6">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div>
            <p className="text-xs text-blue-300 font-medium">Manual Payment Verification Checkout</p>
            <h3 className="text-base font-bold leading-snug">{item.itemName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close checkout"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!currentUser ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h4 className="text-lg font-bold text-slate-900 dark:text-white">Sign in to complete your order</h4>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Your orders, invoices, subscriptions, training enrolments, and licensed downloads are securely tied to your Sri Core account.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link to="/login" onClick={onClose}>
                <Button>Sign In</Button>
              </Link>
              <Link to="/signup" onClick={onClose}>
                <Button variant="outline">Create Free Account</Button>
              </Link>
            </div>
          </div>
        ) : createdOrder ? (
          <div className="p-7 space-y-5">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white">
                {createdOrder.status === 'payment_submitted'
                  ? 'Order & Payment Proof Submitted'
                  : 'Order Reserved — Awaiting Payment Proof'}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Reference <span className="font-mono font-semibold text-slate-900 dark:text-white">{createdOrder.orderNumber}</span> has been recorded. Access unlocks immediately after manual admin verification.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Number</span>
                <span className="font-mono font-semibold">{createdOrder.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount</span>
                <span className="font-mono font-semibold">₹{createdOrder.amount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Verification Status</span>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  {createdOrder.status === 'payment_submitted' ? 'Submitted for Manual Review' : 'Pending Payment'}
                </span>
              </div>
              {createdOrder.transactionRef && (
                <div className="flex justify-between">
                  <span className="text-slate-500">UTR / Ref</span>
                  <span className="font-mono">{createdOrder.transactionRef}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => exportOrderReceiptPdf(createdOrder)}
                className="flex-1 flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download Order PDF
              </Button>
              <Link to="/dashboard" onClick={onClose} className="flex-1">
                <Button fullWidth>View in Dashboard</Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
            {/* Order Summary Bar */}
            <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Order Ref <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{orderNumber}</span>
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{item.itemName}</p>
                {item.subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Payable Total</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  ₹{Number(item.amount).toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {/* Method Toggle */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setPaymentMethod('UPI_QR')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
                  paymentMethod === 'UPI_QR'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <QrCode className="w-4 h-4" />
                UPI QR / VPA Transfer
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('BANK_TRANSFER')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
                  paymentMethod === 'BANK_TRANSFER'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Building2 className="w-4 h-4" />
                Bank Transfer (NEFT / IMPS)
              </button>
            </div>

            {paymentMethod === 'UPI_QR' ? (
              <div className="grid sm:grid-cols-[180px_1fr] gap-4 items-center p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="flex flex-col items-center">
                  <div className="p-2 bg-white rounded-xl border border-slate-200">
                    {loadingQr || !qrDataUrl ? (
                      <div className="w-36 h-36 flex items-center justify-center text-xs text-slate-400">
                        Generating QR...
                      </div>
                    ) : (
                      <img src={qrDataUrl} alt="Local UPI Payment QR Code" className="w-36 h-36 object-contain" />
                    )}
                  </div>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Payee Name</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{payeeName}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">UPI ID</p>
                      <p className="font-mono font-bold text-slate-900 dark:text-white select-all">{upiId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1"
                    >
                      {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUpi ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    Scan using GPay, PhonePe, Paytm, or BHIM and enter your 12-digit UTR below.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-2 text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-slate-900 dark:text-white">Direct Bank Transfer Instructions</p>
                {settings?.bankDetails ? (
                  <p className="whitespace-pre-line font-mono text-[11px]">{settings.bankDetails}</p>
                ) : (
                  <div className="space-y-1 font-mono text-[11px]">
                    <p>Account Name: {settings?.accountHolderName || payeeName}</p>
                    <p>Bank: {settings?.bankName || 'Configured in Admin Billing Settings'}</p>
                    {settings?.accountNumber && <p>Account No: {settings.accountNumber}</p>}
                    {settings?.ifscCode && <p>IFSC: {settings.ifscCode}</p>}
                    <p>UPI Fallback: {upiId}</p>
                  </div>
                )}
                <p className="text-slate-500 dark:text-slate-400">
                  Include <span className="font-mono font-semibold">{orderNumber}</span> in your transfer remark.
                </p>
              </div>
            )}

            {/* UTR & Receipt Proof */}
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    UPI UTR / Bank Reference Number
                  </label>
                  <span className="text-[11px] text-slate-400">Leave blank to reserve order &amp; pay later</span>
                </div>
                <input
                  type="text"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="e.g. 431982741052"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <DriveLinkInput
                label="Optional Payment Receipt Link (Google Drive — Open to View)"
                value={proofLink}
                onChange={setProofLink}
                accessConfirmed={openAccessConfirmed}
                onAccessConfirmedChange={setOpenAccessConfirmed}
                placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                compact
              />

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1">
                    Payer / Project Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={payerNotes}
                    onChange={(e) => setPayerNotes(e.target.value)}
                    placeholder="e.g. Company name or domain"
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1">
                    Partner Referral Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="SCS-XXXX"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 flex items-center gap-2 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Security guarantee: All payments are manually verified against our bank/UPI statement before software subscriptions, licensed downloads, courses, or bookings are activated.
              </span>
            </div>

            <div className="flex gap-3 pt-1">
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting} className="flex-1">
                Cancel
              </Button>
              <Button type="submit" isLoading={submitting} className="flex-1 flex items-center justify-center gap-1.5">
                <span>{transactionRef.trim() ? 'Submit Payment for Review' : 'Reserve Order Now'}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
