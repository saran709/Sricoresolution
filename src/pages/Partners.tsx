import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { ArrowRight, Check, CheckCircle2, Copy, Handshake, ShieldCheck, Wallet } from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';
import { invalidateRevenueCaches, useCustomerRevenueWorkspace } from '../hooks/useRevenueQueries';
import { generateReferralCode } from '../lib/revenueOrderEngine';
import { trackFirestoreWrite } from '../lib/resourceQuotaTracker';

export default function Partners() {
  const { currentUser, userProfile } = useAuth();
  const { data: workspace } = useCustomerRevenueWorkspace(currentUser?.uid);
  const partner = workspace?.partnerProfile || null;

  const [organization, setOrganization] = useState('');
  const [upiOrPayoutDetails, setUpiOrPayoutDetails] = useState('');
  const [promotionChannels, setPromotionChannels] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const siteOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://sricoresolution.vercel.app';
  const partnerShareLink = partner
    ? `${siteOrigin}/products?ref=${encodeURIComponent(partner.referralCode)}`
    : '';

  const handleCopyLink = () => {
    if (!partnerShareLink) return;
    navigator.clipboard.writeText(partnerShareLink).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleApplyPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !userProfile) {
      setError('Please sign in to apply for the Partner Program.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const fullName =
        `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
        userProfile.email ||
        'Partner';
      const referralCode = generateReferralCode(fullName);

      await addDoc(collection(db, 'referral_partners'), {
        userId: currentUser.uid,
        partnerName: fullName,
        partnerEmail: userProfile.email || currentUser.email || '',
        organization: organization.trim(),
        referralCode,
        commissionRatePercent: 10,
        upiOrPayoutDetails: upiOrPayoutDetails.trim(),
        promotionChannels: promotionChannels.trim(),
        status: 'pending',
        totalReferrals: 0,
        verifiedSalesAmount: 0,
        totalCommissionEarned: 0,
        totalCommissionPaid: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateRevenueCaches(currentUser.uid);
      setSuccessMsg(
        `Application submitted with reserved code ${referralCode}. Once approved by Sri Core Admin, your referral link becomes active.`
      );
    } catch (err: any) {
      console.error('Partner application failed:', err);
      setError(err?.message || 'Unable to submit partner application. Ensure your email is verified.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen pb-16">
      <PageMeta
        title="Referral & Partner Program | Sri Core Solutions"
        description="Earn 10% verified referral commissions introducing businesses, startups, and learners to Sri Core Solutions software products, custom projects, and technical courses."
        canonicalPath="/partners"
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              Referral &amp; Partner Commission Program
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
              Partner with Sri Core Solutions &amp; Earn 10% Verified Commission
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              Refer businesses needing custom software, SaaS tools, maintenance plans, digital kits, consultations, or technical training. Track every verified referral transparently in your Partner Dashboard.
            </p>
          </div>
        </Container>
      </div>

      <Container className="py-10 space-y-10">
        {/* Program Highlights */}
        <div className="grid md:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <Handshake className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              10% Standard Commission Rate
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Approved partners receive a unique referral code &amp; link (`?ref=CODE`) eligible across all paid commercial products, digital kits, maintenance plans, courses, and consultations.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Verified-Sale Integrity
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Commissions accrue strictly after customer payments are manually verified by our finance desk. Self-referrals and duplicate order credits are automatically prevented.
            </p>
          </div>
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <Wallet className="w-5 h-5 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Direct UPI / Bank Payouts
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Monitor earned commissions, pending balances, and verified payout reference numbers directly from your authenticated dashboard.
            </p>
          </div>
        </div>

        {/* Partner Status or Registration Panel */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 md:p-8 max-w-2xl">
          {!currentUser ? (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Register as a Referral Partner
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Sign in or create a free Sri Core Solutions account to apply for your unique referral code and access partner commission tracking.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link to="/login">
                  <Button>Sign In to Apply</Button>
                </Link>
                <Link to="/signup">
                  <Button variant="outline">Create Free Account</Button>
                </Link>
              </div>
            </div>
          ) : partner ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500">Your Partner Status</p>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white capitalize">
                    {partner.status} · {partner.commissionRatePercent}% Commission
                  </h2>
                </div>
                <span className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400">
                  {partner.referralCode}
                </span>
              </div>

              {partner.status === 'approved' ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500">Your Shareable Referral Link</p>
                      <p className="text-xs font-mono text-slate-900 dark:text-white truncate">
                        {partnerShareLink}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={handleCopyLink}>
                      {copiedLink ? <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                      {copiedLink ? 'Copied' : 'Copy'}
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                      <p className="text-slate-500">Verified Referrals</p>
                      <p className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                        {partner.totalReferrals}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                      <p className="text-slate-500">Commission Earned</p>
                      <p className="text-lg font-bold font-mono text-emerald-600 mt-0.5">
                        ₹{Number(partner.totalCommissionEarned || 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                      <p className="text-slate-500">Paid Out</p>
                      <p className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                        ₹{Number(partner.totalCommissionPaid || 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-3.5 rounded-lg border border-amber-200 dark:border-amber-900">
                  Your partner application is currently <strong>{partner.status}</strong>. Once approved by Admin, your referral link will begin tracking verified orders automatically.
                </p>
              )}

              <Link to="/dashboard">
                <Button variant="outline" size="sm">
                  Open Partner Dashboard
                  <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleApplyPartner} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Apply for a Referral Partner Account
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Free to join. Applications are reviewed manually to maintain partner quality.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              {successMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Company / Community / Network Name (Optional)
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="e.g. Independent Consultant, Tech Community, Agency"
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  How do you plan to refer clients? <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={promotionChannels}
                  onChange={(e) => setPromotionChannels(e.target.value)}
                  placeholder="e.g. B2B business introductions, LinkedIn network, YouTube/blog tutorials..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Preferred Payout UPI ID (Optional — editable later)
                </label>
                <input
                  type="text"
                  value={upiOrPayoutDetails}
                  onChange={(e) => setUpiOrPayoutDetails(e.target.value)}
                  placeholder="yourname@upi"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <Button type="submit" isLoading={submitting}>
                Submit Partner Application
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </form>
          )}
        </div>
      </Container>
    </div>
  );
}
