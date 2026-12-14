import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Handshake,
  KeyRound,
  RefreshCw,
  ShoppingBag,
  Wrench,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../ui/Button';
import { DriveLinkInput, sanitizeSafeHttpUrl, validateShareableLink } from '../ui/DriveLinkInput';
import { invalidateRevenueCaches, useCustomerRevenueWorkspace } from '../../hooks/useRevenueQueries';
import {
  exportOrderReceiptPdf,
  REVENUE_STREAM_LABELS,
} from '../../lib/revenueOrderEngine';
import { exportCommercialDocumentPdf } from '../../lib/businessAutomationEngine';
import { DigitalEntitlement, ProductOrder, Quotation, TrainingEnrolment } from '../../types';
import { trackFirestoreWrite } from '../../lib/resourceQuotaTracker';

type CommerceTab =
  | 'orders'
  | 'quotations'
  | 'downloads'
  | 'subscriptions'
  | 'training'
  | 'consultations'
  | 'partner';

export function CustomerCommerceHub() {
  const { currentUser } = useAuth();
  const { data, isLoading, refetch } = useCustomerRevenueWorkspace(currentUser?.uid);
  const [activeTab, setActiveTab] = useState<CommerceTab>('orders');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Proof submission inline form for pending/rejected orders
  const [submittingOrder, setSubmittingOrder] = useState<ProductOrder | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [proofLink, setProofLink] = useState('');
  const [openAccessConfirmed, setOpenAccessConfirmed] = useState(false);

  // Quotation decision note
  const [quoteNotes, setQuoteNotes] = useState<Record<string, string>>({});
  const [copiedRef, setCopiedRef] = useState(false);

  if (!currentUser) return null;

  const orders = data?.orders || [];
  const quotations = data?.quotations || [];
  const entitlements = data?.entitlements || [];
  const subscriptions = data?.subscriptions || [];
  const enrolments = data?.enrolments || [];
  const bookings = data?.bookings || [];
  const partner = data?.partnerProfile || null;
  const referralTxs = data?.referralTransactions || [];
  const payouts = data?.commissionRecords || [];

  const handleSubmitOrderProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingOrder?.id) return;
    if (utrInput.trim().length < 4) {
      setBanner({ type: 'error', message: 'Enter a valid UTR / transaction reference (at least 4 characters).' });
      return;
    }

    let normalizedProof = '';
    if (proofLink.trim()) {
      const check = validateShareableLink(proofLink);
      if (!check.isValid) {
        setBanner({ type: 'error', message: check.error || 'Provide a valid receipt URL.' });
        return;
      }
      if (!openAccessConfirmed) {
        setBanner({ type: 'error', message: 'Confirm your receipt link is set to Open to View.' });
        return;
      }
      normalizedProof = check.normalizedUrl;
    }

    setBusyId(submittingOrder.id);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'product_orders', submittingOrder.id), {
        transactionRef: utrInput.trim(),
        proofUrl: normalizedProof,
        payerNotes: submittingOrder.payerNotes || '',
        status: 'payment_submitted',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      setSubmittingOrder(null);
      setUtrInput('');
      setProofLink('');
      setOpenAccessConfirmed(false);
      invalidateRevenueCaches(currentUser.uid);
      void refetch();
      setBanner({
        type: 'success',
        message: `Payment proof submitted for ${submittingOrder.orderNumber}. Access activates after manual admin verification.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Failed to submit payment proof.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleQuotationDecision = async (
    quote: Quotation,
    decision: 'approved' | 'revision_requested' | 'rejected'
  ) => {
    if (!quote.id) return;
    setBusyId(quote.id);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'quotations', quote.id), {
        status: decision,
        clientDecisionNote: (quoteNotes[quote.id] || '').trim(),
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateRevenueCaches(currentUser.uid);
      void refetch();
      setBanner({
        type: 'success',
        message: `Quotation ${quote.quoteNumber} marked as ${decision.replace('_', ' ')}.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Could not record quotation decision.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenDigitalDownload = async (ent: DigitalEntitlement) => {
    const safeUrl = sanitizeSafeHttpUrl(ent.deliveryUrl);
    if (!safeUrl || !ent.id) return;
    try {
      await updateDoc(doc(db, 'digital_entitlements', ent.id), {
        downloadCount: Number(ent.downloadCount || 0) + 1,
        lastDownloadedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateRevenueCaches(currentUser.uid);
    } catch {
      // Allow access even if counter increment fails transiently
    }
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.click();
  };

  const handleToggleModuleProgress = async (enrolment: TrainingEnrolment, moduleLabel: string) => {
    if (!enrolment.id || enrolment.status !== 'active') return;
    const current = Array.isArray(enrolment.completedModules) ? enrolment.completedModules : [];
    const next = current.includes(moduleLabel)
      ? current.filter((m) => m !== moduleLabel)
      : [...current, moduleLabel];
    const progressPercent = Math.min(100, Math.round((next.length / 6) * 100));
    setBusyId(enrolment.id);
    try {
      await updateDoc(doc(db, 'training_enrolments', enrolment.id), {
        completedModules: next,
        progressPercent,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateRevenueCaches(currentUser.uid);
      void refetch();
    } catch (err: any) {
      setBanner({ type: 'error', message: err?.message || 'Could not update course progress.' });
    } finally {
      setBusyId(null);
    }
  };

  const siteOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://sricoresolution.vercel.app';

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 md:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Orders, Quotations, Downloads &amp; Services Hub
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Self-service access to your commercial orders, project quotations, licensed source-code downloads, subscriptions, training, consultations, and partner referrals.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void refetch()} disabled={isLoading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
          Sync
        </Button>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
          }`}
        >
          <span>{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-xl">
        {(
          [
            { id: 'orders', label: `Orders (${orders.length})`, icon: ShoppingBag },
            { id: 'quotations', label: `Quotations (${quotations.length})`, icon: FileText },
            { id: 'downloads', label: `Digital Vault (${entitlements.length})`, icon: KeyRound },
            { id: 'subscriptions', label: `Plans (${subscriptions.length})`, icon: Wrench },
            { id: 'training', label: `Training (${enrolments.length})`, icon: BookOpen },
            { id: 'consultations', label: `Consultations (${bookings.length})`, icon: Calendar },
            { id: 'partner', label: 'Partner Wallet', icon: Handshake },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. ORDERS TAB */}
      {activeTab === 'orders' && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                You haven’t placed any software, digital product, maintenance, training, or consultation orders yet.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/products"><Button size="sm">Browse Software</Button></Link>
                <Link to="/digital-store"><Button size="sm" variant="outline">Digital Store</Button></Link>
                <Link to="/maintenance"><Button size="sm" variant="outline">Maintenance Plans</Button></Link>
              </div>
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1 text-xs">
                  <div className="font-mono font-bold text-slate-900 dark:text-white">
                    {order.orderNumber} · ₹{Number(order.amount).toLocaleString('en-IN')}
                  </div>
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {order.itemName}
                  </div>
                  <div className="text-slate-500">
                    {REVENUE_STREAM_LABELS[order.orderType]} · Status:{' '}
                    <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                      {order.status.replace('_', ' ')}
                    </span>
                    {order.transactionRef ? ` · UTR: ${order.transactionRef}` : ''}
                  </div>
                  {order.rejectionReason && (
                    <p className="text-red-600 dark:text-red-400">
                      Review Note: {order.rejectionReason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(order.status === 'pending_payment' || order.status === 'rejected') && (
                    <Button
                      size="sm"
                      onClick={() => {
                        setSubmittingOrder(order);
                        setUtrInput(order.transactionRef || '');
                        setProofLink(order.proofUrl || '');
                      }}
                    >
                      Submit UTR Proof
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => exportOrderReceiptPdf(order)}>
                    <Download className="w-3.5 h-3.5 mr-1" />
                    Receipt PDF
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 2. QUOTATIONS TAB */}
      {activeTab === 'quotations' && (
        <div className="space-y-4">
          {quotations.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No project quotations issued to your account yet.
              </p>
              <Link to="/enquiry">
                <Button size="sm">Request Project Quotation</Button>
              </Link>
            </div>
          ) : (
            quotations.map((q) => (
              <div
                key={q.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {q.quoteNumber} · Valid until {q.validUntil} · Status: <strong className="capitalize">{q.status.replace('_', ' ')}</strong>
                    </p>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {q.serviceCategory}
                    </h3>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      ₹{Number(q.totalAmount).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Advance: {q.advancePercent}%
                    </p>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                  {q.items.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>{item.description} (x{item.quantity})</span>
                      <span className="font-mono">₹{Number(item.amount).toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      exportCommercialDocumentPdf({
                        kind: 'QUOTATION',
                        documentNumber: q.quoteNumber,
                        clientName: q.clientName,
                        clientEmail: q.clientEmail,
                        issueDate: new Date().toISOString().slice(0, 10),
                        dueDate: q.validUntil,
                        status: q.status,
                        items: q.items,
                        subtotal: q.subtotal,
                        taxPercent: q.taxPercent,
                        taxAmount: q.taxAmount,
                        totalAmount: q.totalAmount,
                        notes: q.notes,
                      })
                    }
                  >
                    <Download className="w-3.5 h-3.5 mr-1" />
                    Download PDF
                  </Button>

                  {q.status === 'sent' && q.id && (
                    <>
                      <input
                        type="text"
                        value={quoteNotes[q.id] || ''}
                        onChange={(e) =>
                          setQuoteNotes((prev) => ({ ...prev, [q.id!]: e.target.value }))
                        }
                        placeholder="Optional approval or revision note..."
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                      <Button
                        size="sm"
                        isLoading={busyId === q.id}
                        onClick={() => handleQuotationDecision(q, 'approved')}
                      >
                        Approve Quote
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === q.id}
                        onClick={() => handleQuotationDecision(q, 'revision_requested')}
                      >
                        Request Revision
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === q.id}
                        onClick={() => handleQuotationDecision(q, 'rejected')}
                      >
                        Decline
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 3. DIGITAL DOWNLOADS VAULT */}
      {activeTab === 'downloads' && (
        <div className="space-y-3">
          {entitlements.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No verified digital licenses yet. Licensed templates and code kits unlock here after payment verification.
              </p>
              <Link to="/digital-store">
                <Button size="sm">Explore Digital Store</Button>
              </Link>
            </div>
          ) : (
            entitlements.map((ent) => (
              <div
                key={ent.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {ent.version} · {ent.licenseType} · Downloads: {ent.downloadCount}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {ent.productTitle}
                    </h3>
                    <p className="text-xs font-mono text-blue-600 dark:text-blue-400 mt-0.5">
                      License Key: {ent.licenseKey}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => handleOpenDigitalDownload(ent)}>
                    Access Package
                    <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg">
                  {ent.accessInstructions}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* 4. SUBSCRIPTIONS & MAINTENANCE */}
      {activeTab === 'subscriptions' && (
        <div className="space-y-3">
          {subscriptions.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No active software or maintenance subscriptions yet.
              </p>
              <div className="flex justify-center gap-2">
                <Link to="/maintenance"><Button size="sm">View Maintenance Plans</Button></Link>
                <Link to="/products"><Button size="sm" variant="outline">Browse SaaS Products</Button></Link>
              </div>
            </div>
          ) : (
            subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5 text-xs">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{sub.planName}</p>
                  <p className="text-slate-500">
                    ₹{Number(sub.amount).toLocaleString('en-IN')} / {sub.billingCycle} · Renewal Date: <strong>{sub.renewalDate}</strong>
                  </p>
                  <p className="text-emerald-600 dark:text-emerald-400 font-semibold capitalize">
                    Status: {sub.status.replace('_', ' ')}
                  </p>
                </div>
                <Link to="/enquiry">
                  <Button size="sm" variant="outline">Request New Feature Quote</Button>
                </Link>
              </div>
            ))
          )}
        </div>
      )}

      {/* 5. TRAINING COURSES */}
      {activeTab === 'training' && (
        <div className="space-y-4">
          {enrolments.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                You are not enrolled in any paid technical training courses yet.
              </p>
              <Link to="/training">
                <Button size="sm">Explore Training Academy</Button>
              </Link>
            </div>
          ) : (
            enrolments.map((enr) => {
              const modules = ['Module 1', 'Module 2', 'Module 3', 'Module 4', 'Module 5', 'Capstone'];
              const done = Array.isArray(enr.completedModules) ? enr.completedModules : [];
              return (
                <div
                  key={enr.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{enr.programTitle}</h3>
                      <p className="text-xs text-slate-500">
                        Order {enr.orderNumber} · Progress: <strong>{enr.progressPercent}%</strong>
                        {enr.certificateCode ? ` · Certificate: ${enr.certificateCode}` : ''}
                      </p>
                    </div>
                  </div>
                  {enr.accessNotes && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">{enr.accessNotes}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {modules.map((mod) => {
                      const isDone = done.includes(mod);
                      return (
                        <button
                          key={mod}
                          type="button"
                          disabled={busyId === enr.id || enr.status !== 'active'}
                          onClick={() => handleToggleModuleProgress(enr, mod)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors ${
                            isDone
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {mod}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 6. CONSULTATIONS */}
      {activeTab === 'consultations' && (
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No technical consultations booked yet.
              </p>
              <Link to="/consultations">
                <Button size="sm">Book Technical Consultation</Button>
              </Link>
            </div>
          ) : (
            bookings.map((bk) => {
              const safeMeet = bk.meetingLink ? sanitizeSafeHttpUrl(bk.meetingLink) : '';
              return (
                <div
                  key={bk.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-slate-500">
                        {bk.bookingNumber} · {bk.preferredDate} · {bk.preferredSlot}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{bk.serviceTitle}</h3>
                    </div>
                    <span className="font-semibold capitalize text-blue-600 dark:text-blue-400">
                      {bk.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">
                    <strong>Topic:</strong> {bk.topicSummary}
                  </p>
                  {safeMeet && (
                    <a
                      href={safeMeet}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                    >
                      Join Consultation Session <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {bk.writtenSummary && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 whitespace-pre-line">
                      <strong className="block mb-1 text-slate-900 dark:text-white">Written Technical Summary:</strong>
                      {bk.writtenSummary}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 7. PARTNER WALLET */}
      {activeTab === 'partner' && (
        <div className="space-y-4">
          {!partner ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Earn 10% verified commission referring clients to Sri Core Solutions products and services.
              </p>
              <Link to="/partners">
                <Button size="sm">Join Referral Partner Program</Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-slate-500">Partner Code ({partner.status})</p>
                  <p className="text-base font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                    {partner.referralCode}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-slate-500">Verified Commission Earned</p>
                  <p className="text-base font-mono font-bold text-emerald-600 mt-0.5">
                    ₹{Number(partner.totalCommissionEarned || 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <p className="text-slate-500">Commission Paid Out</p>
                  <p className="text-base font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                    ₹{Number(partner.totalCommissionPaid || 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {partner.status === 'approved' && (
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                  <span className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                    {`${siteOrigin}/products?ref=${encodeURIComponent(partner.referralCode)}`}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard
                        .writeText(`${siteOrigin}/products?ref=${encodeURIComponent(partner.referralCode)}`)
                        .catch(() => {});
                      setCopiedRef(true);
                      setTimeout(() => setCopiedRef(false), 2000);
                    }}
                  >
                    {copiedRef ? <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                    {copiedRef ? 'Copied' : 'Copy Link'}
                  </Button>
                </div>
              )}

              {referralTxs.length > 0 && (
                <div className="space-y-2 text-xs">
                  <h3 className="font-bold text-slate-900 dark:text-white">Verified Referral Sales</h3>
                  {referralTxs.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span>{tx.orderNumber} · {REVENUE_STREAM_LABELS[tx.orderType]}</span>
                      <span className="font-mono font-semibold text-emerald-600">
                        +₹{Number(tx.commissionAmount).toLocaleString('en-IN')} ({tx.status})
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {payouts.length > 0 && (
                <div className="space-y-2 text-xs">
                  <h3 className="font-bold text-slate-900 dark:text-white">Commission Payout History</h3>
                  {payouts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span>Ref: {p.payoutReference || 'Manual Transfer'}</span>
                      <span className="font-mono font-semibold">
                        ₹{Number(p.amount).toLocaleString('en-IN')} ({p.status})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Inline UTR Submission Modal */}
      {submittingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitOrderProof}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Submit Payment Proof for {submittingOrder.orderNumber}
            </h3>
            <p className="text-xs text-slate-500">
              Amount: ₹{Number(submittingOrder.amount).toLocaleString('en-IN')} · {submittingOrder.itemName}
            </p>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                UPI UTR / Bank Transaction Reference <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                placeholder="e.g. 431982741052"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <DriveLinkInput
              label="Optional Receipt Link (Google Drive — Open to View)"
              value={proofLink}
              onChange={setProofLink}
              accessConfirmed={openAccessConfirmed}
              onAccessConfirmedChange={setOpenAccessConfirmed}
              required={false}
              compact
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSubmittingOrder(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={busyId === submittingOrder.id}>
                Submit Proof
              </Button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
