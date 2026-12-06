import React, { useMemo, useState } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Payment } from '../../types';
import { DollarSign, Search, CheckCircle, AlertCircle, RefreshCw, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { logActivity } from '../../lib/activityLogger';
import { useAuth } from '../../contexts/AuthContext';
import { ShimmerTableRows } from '../../components/ui/DashboardSuspense';
import { sanitizeSafeHttpUrl } from '../../components/ui/DriveLinkInput';
import { queryClient } from '../../lib/queryClient';
import { dashboardQueryKeys, invalidateAdminCaches, useAdminPayments } from '../../hooks/useDashboardQueries';

export default function AdminPayments() {
  const { userProfile } = useAuth();
  const { data: rawPayments = [], isLoading: loading } = useAdminPayments();
  const payments = rawPayments as Payment[];
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const stats = useMemo(() => {
    let totalCollected = 0;
    let pending = 0;
    let successful = 0;
    let failed = 0;
    let refunds = 0;
    let internshipRevenue = 0;
    let projectRevenue = 0;

    payments.forEach((data) => {
      if (data.status === 'SUCCESS') {
        totalCollected += data.amount || 0;
        successful++;
        if (data.paymentType === 'internship_fee') internshipRevenue += data.amount || 0;
        if (
          data.paymentType === 'advance' ||
          data.paymentType === 'milestone' ||
          data.paymentType === 'final'
        ) {
          projectRevenue += data.amount || 0;
        }
      } else if (data.status === 'PENDING' || data.status === 'INITIATED') {
        pending++;
      } else if (data.status === 'FAILED') {
        failed++;
      } else if (data.status === 'REFUNDED') {
        refunds++;
      }
    });

    return {
      totalCollected,
      pending,
      successful,
      failed,
      refunds,
      internshipRevenue,
      projectRevenue,
    };
  }, [payments]);

  const patchPaymentInCache = (paymentId: string, patch: Partial<Payment>) => {
    queryClient.setQueryData<Record<string, any>[]>(
      dashboardQueryKeys.adminPayments,
      (prev) =>
        (prev || []).map((item) =>
          item.id === paymentId ? { ...item, ...patch } : item
        )
    );
  };

  const handleVerifyPayment = async (payment: Payment) => {
    if (!payment.id) return;
    const previousSnapshot = queryClient.getQueryData<Record<string, any>[]>(
      dashboardQueryKeys.adminPayments
    );

    patchPaymentInCache(payment.id, {
      status: 'SUCCESS',
      verificationStatus: 'verified' as any,
      approvedBy: userProfile?.uid || undefined,
    });
    setFeedback({
      message: `Payment of ₹${payment.amount?.toLocaleString() || 0} approved and marked as SUCCESS.`,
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

      invalidateAdminCaches(['overview']);

      if (userProfile?.uid) {
        void logActivity(
          'PAYMENT_VERIFIED',
          userProfile.uid,
          payment.id,
          'payment',
          `Verified payment of ₹${payment.amount} (Ref: ${payment.transactionId || payment.paymentId})`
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
    const reason = 'Invalid UTR / Payment not received';
    const previousSnapshot = queryClient.getQueryData<Record<string, any>[]>(
      dashboardQueryKeys.adminPayments
    );

    patchPaymentInCache(payment.id, {
      status: 'FAILED',
      verificationStatus: 'failed' as any,
      notes: reason,
    });
    setFeedback({
      message: 'Payment proof rejected.',
      type: 'success',
    });

    try {
      await updateDoc(doc(db, 'payments', payment.id), {
        status: 'FAILED',
        verificationStatus: 'failed',
        notes: reason,
        updatedAt: serverTimestamp(),
      });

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
      setFeedback({ message: 'Can only refund successful payments.', type: 'error' });
      return;
    }

    const previousSnapshot = queryClient.getQueryData<Record<string, any>[]>(
      dashboardQueryKeys.adminPayments
    );

    patchPaymentInCache(payment.id, {
      status: 'REFUNDED',
    });
    setFeedback({
      message: `Refund recorded for payment ${payment.paymentId || payment.id}.`,
      type: 'success',
    });

    try {
      await updateDoc(doc(db, 'payments', payment.id), {
        status: 'REFUNDED',
        updatedAt: serverTimestamp(),
      });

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

  const filteredPayments = payments.filter(
    (p) =>
      p.paymentId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.orderId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.status || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Finance & Payments</h1>
          <p className="text-sm text-slate-500">Overview of all payment transactions and refunds</p>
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg">
              <DollarSign className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Total Collected</p>
              <h3 className="text-2xl font-bold text-slate-900">₹{stats.totalCollected.toLocaleString()}</h3>
            </div>
          </div>
        </div>
        
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
              <RefreshCw className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Internship Revenue</p>
              <h3 className="text-2xl font-bold text-slate-900">₹{stats.internshipRevenue.toLocaleString()}</h3>
            </div>
          </div>
        </div>
        
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg">
              <CheckCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Project Revenue</p>
              <h3 className="text-2xl font-bold text-slate-900">₹{stats.projectRevenue.toLocaleString()}</h3>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-orange-50 text-orange-600 rounded-lg">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="flex gap-4">
              <div>
                <p className="text-sm font-medium text-slate-500">Pending</p>
                <h3 className="text-xl font-bold text-slate-900">{stats.pending}</h3>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Failed/Refunds</p>
                <h3 className="text-xl font-bold text-slate-900">{stats.failed} / {stats.refunds}</h3>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <div className="relative w-full max-w-md">
            <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search by Payment ID, Order ID, or Purpose..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase font-semibold">
              <tr>
                <th className="px-6 py-4">Transaction Details</th>
                <th className="px-6 py-4">Amount</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <ShimmerTableRows rows={5} cols={5} />
              ) : filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">No payment records found.</td>
                </tr>
              ) : (
                filteredPayments.map((payment) => (
                  <tr key={payment.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900 capitalize">{payment.paymentType.replace('_', ' ')}</div>
                      <div className="text-slate-500 text-xs mt-1 font-mono">
                        UTR: <span className="font-semibold text-slate-800">{payment.transactionId || payment.paymentId || payment.orderId || 'N/A'}</span>
                      </div>
                      {payment.method && (
                        <div className="text-[11px] text-blue-600 mt-0.5">Method: {payment.method}</div>
                      )}
                      {payment.notes && (
                        <div className="text-xs text-slate-500 italic mt-0.5">Note: {payment.notes}</div>
                      )}
                      {sanitizeSafeHttpUrl(payment.proofUrl) && (
                        <a href={sanitizeSafeHttpUrl(payment.proofUrl)} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline mt-1 inline-block">
                          View uploaded payment proof{payment.proofFileName ? ` (${payment.proofFileName})` : ''}
                        </a>
                      )}
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-900">
                      ₹{payment.amount?.toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`uppercase text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-full
                        ${payment.status === 'SUCCESS' ? 'bg-emerald-100 text-emerald-700' :
                          payment.status === 'PENDING' || payment.status === 'INITIATED' ? 'bg-amber-100 text-amber-700' :
                          payment.status === 'FAILED' ? 'bg-red-100 text-red-700' :
                          'bg-slate-100 text-slate-700'}`}
                      >
                        {payment.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {payment.createdAt?.toDate ? new Date(payment.createdAt.toDate()).toLocaleString() : 'N/A'}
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
                        <Button variant="outline" size="sm" onClick={() => handleRefund(payment)}>
                          Refund
                        </Button>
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
  );
}
