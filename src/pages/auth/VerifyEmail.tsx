import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import {
  MailCheck,
  Clock,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  LogOut,
  ShieldCheck,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../../components/ui/Button';
import {
  deleteExpiredUnverifiedCurrentUser,
  formatRemainingVerificationTime,
  getVerificationExpiresAtMs,
  sendAccountVerificationLink,
  verifyAndActivateAccount,
} from '../../lib/verificationService';

export default function VerifyEmail() {
  const { currentUser, userProfile, isAccountActivated, isAdmin, loading, refreshProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [expiredNotice, setExpiredNotice] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const handledOobRef = useRef(false);

  const oobCode = searchParams.get('oobCode');
  const mode = searchParams.get('mode');
  const wasRedirectedExpired = searchParams.get('expired') === '1';

  const expiresAtMs = getVerificationExpiresAtMs(userProfile, currentUser);

  // Tick every second for the 12-hour verification deadline countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Decrease resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const handleCheckVerification = useCallback(
    async (codeToApply?: string | null) => {
      const user = auth.currentUser;
      if (!user) return;
      setChecking(true);
      try {
        const result = await verifyAndActivateAccount(user, codeToApply);
        if (result.expired) {
          await deleteExpiredUnverifiedCurrentUser(user);
          setExpiredNotice(true);
          setStatusMessage({
            type: 'error',
            text: 'Your 12-hour verification window expired. Your unverified account has been automatically removed from the database. Please create a new account.',
          });
          return;
        }

        if (result.verified && result.activated) {
          await refreshProfile();
          setStatusMessage({
            type: 'success',
            text: 'Email verified! Your account is now active and all workspace features are enabled.',
          });
          window.setTimeout(() => {
            navigate(isAdmin ? '/admin' : '/dashboard', { replace: true });
          }, 1200);
        } else {
          setStatusMessage({
            type: 'info',
            text: 'Verification link has not been confirmed yet. Open the verification email in your inbox, click the link, then click "Check Verification Status".',
          });
        }
      } catch (err: any) {
        console.error('Verification check error:', err);
        const code = String(err?.code || '');
        if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
          setStatusMessage({
            type: 'error',
            text: 'This verification link is invalid or has already been used. Click "Resend Verification Link" below for a fresh link.',
          });
        } else {
          setStatusMessage({
            type: 'error',
            text: err?.message || 'Could not confirm verification status. Please try again.',
          });
        }
      } finally {
        setChecking(false);
      }
    },
    [isAdmin, navigate, refreshProfile]
  );

  // If Firebase redirected here with ?mode=verifyEmail&oobCode=..., apply it automatically
  useEffect(() => {
    if (handledOobRef.current) return;
    if (mode === 'verifyEmail' && oobCode && currentUser) {
      handledOobRef.current = true;
      void handleCheckVerification(oobCode);
    }
  }, [mode, oobCode, currentUser, handleCheckVerification]);

  // If the 12-hour countdown hits 0 while viewing this screen, delete the expired unverified account immediately
  useEffect(() => {
    if (!currentUser || isAccountActivated || !expiresAtMs) return;
    if (nowMs >= expiresAtMs) {
      void (async () => {
        await deleteExpiredUnverifiedCurrentUser(currentUser);
        setExpiredNotice(true);
        setStatusMessage({
          type: 'error',
          text: 'The 12-hour verification deadline has passed. Your unverified account has been automatically deleted from the database.',
        });
      })();
    }
  }, [nowMs, expiresAtMs, currentUser, isAccountActivated]);

  // Automatically check verification when user switches back to this tab after clicking their email link
  useEffect(() => {
    if (!currentUser || isAccountActivated) return;
    const onFocus = () => {
      void handleCheckVerification();
    };
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => {
      void (async () => {
        const user = auth.currentUser;
        if (!user) return;
        await user.reload().catch(() => {});
        if (auth.currentUser?.emailVerified) {
          void handleCheckVerification();
        }
      })();
    }, 8000);

    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [currentUser, isAccountActivated, handleCheckVerification]);

  // Redirect already verified & active users straight into their enabled workspace
  useEffect(() => {
    if (!loading && currentUser && isAccountActivated) {
      navigate(isAdmin ? '/admin' : '/dashboard', { replace: true });
    }
  }, [loading, currentUser, isAccountActivated, isAdmin, navigate]);

  const handleResendLink = async () => {
    const user = auth.currentUser;
    if (!user || resendCooldown > 0) return;
    setResending(true);
    setStatusMessage(null);
    try {
      await sendAccountVerificationLink(user);
      setResendCooldown(60);
      setStatusMessage({
        type: 'success',
        text: `A fresh verification link was sent to ${user.email}. Check your inbox and spam folder.`,
      });
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code === 'auth/too-many-requests') {
        setResendCooldown(60);
        setStatusMessage({
          type: 'error',
          text: 'Too many requests in a short time. Please wait 60 seconds before requesting another verification link.',
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: err?.message || 'Unable to resend verification link right now.',
        });
      }
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/login', { replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center bg-[var(--bg-primary)]">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-[var(--accent-yellow)] border-t-transparent" />
      </div>
    );
  }

  if (expiredNotice || wasRedirectedExpired || !currentUser) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-[var(--bg-primary)] py-12 px-4 sm:px-6">
        <div className="max-w-lg w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-8 shadow-xl space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            {expiredNotice || wasRedirectedExpired ? (
              <Trash2 className="w-7 h-7" />
            ) : (
              <MailCheck className="w-7 h-7 text-[var(--accent-yellow)]" />
            )}
          </div>

          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
            {expiredNotice || wasRedirectedExpired
              ? 'Unverified Account Expired & Removed'
              : 'Verify Your Email Address'}
          </h1>

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {expiredNotice || wasRedirectedExpired
              ? 'New accounts must be verified within 12 hours of registration. Because verification was not completed within 12 hours, the unverified account was automatically deleted from our database.'
              : 'Sign in with your registered email or create a new account to receive your 12-hour verification link and activate your workspace.'}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <Link
              to="/register"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-bold text-sm bg-[var(--accent-yellow)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] transition-colors"
            >
              <span>Create New Account</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-primary)] transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[82vh] flex items-center justify-center bg-[var(--bg-primary)] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-8 sm:p-10 shadow-xl space-y-6">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[var(--accent-yellow)]/15 border border-[var(--accent-yellow)]/40 flex items-center justify-center mx-auto">
            <MailCheck className="w-7 h-7 text-[var(--text-primary)] dark:text-[var(--accent-yellow)]" />
          </div>
          <span className="inline-block px-3 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-[var(--accent-yellow)] text-[var(--accent-text)]">
            Account Inactive · Verification Required
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
            Verify Your Email to Activate Features
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            We sent a verification link to{' '}
            <strong className="text-[var(--text-primary)]">{currentUser.email}</strong>. Your
            account and workspace features remain disabled until verification is completed.
          </p>
        </div>

        {/* 12-Hour Auto-Deletion Warning & Live Countdown */}
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold text-[var(--text-primary)] flex flex-wrap items-center gap-2">
              <span>12-Hour Verification Window</span>
              <span className="font-mono px-2 py-0.5 rounded bg-[var(--accent-yellow)] text-[var(--accent-text)]">
                {formatRemainingVerificationTime(expiresAtMs, nowMs)} remaining
              </span>
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Unverified accounts are automatically deleted from the database after 12 hours. Click
              the link in your email to activate your account immediately.
            </p>
          </div>
        </div>

        {statusMessage && (
          <div
            className={`flex items-start gap-2.5 p-4 rounded-xl text-sm border ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : statusMessage.type === 'error'
                ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                : 'bg-[var(--bg-primary)] border-[var(--border-subtle)] text-[var(--text-primary)]'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <div className="space-y-3">
          <Button
            type="button"
            onClick={() => void handleCheckVerification()}
            isLoading={checking}
            className="w-full justify-center py-3 text-sm font-bold"
          >
            <ShieldCheck className="w-4 h-4 mr-2" />
            {checking ? 'Checking Verification...' : "I've Verified My Email — Activate Account"}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => void handleResendLink()}
            isLoading={resending}
            disabled={resendCooldown > 0}
            className="w-full justify-center py-2.5 text-sm font-semibold"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            {resendCooldown > 0
              ? `Resend Verification Link (${resendCooldown}s)`
              : 'Resend Verification Link'}
          </Button>
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>Wrong email address?</span>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)] hover:underline cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out and use another email
          </button>
        </div>
      </div>
    </div>
  );
}
