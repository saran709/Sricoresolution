import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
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
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../../components/ui/Button';
import { canUseRedirectFallback } from '../../lib/googleAuth';
import {
  INACTIVITY_VERIFICATION_DAYS,
  deleteExpiredUnverifiedCurrentUser,
  formatRemainingVerificationTime,
  getLinkedAuthProviders,
  getVerificationExpiresAtMs,
  reauthenticateUserWithGoogle,
  reauthenticateUserWithGoogleRedirect,
  reauthenticateUserWithPassword,
  sendAccountVerificationLink,
  verifyAndActivateAccount,
} from '../../lib/verificationService';

export default function VerifyEmail() {
  const {
    currentUser,
    userProfile,
    isAccountActivated,
    requiresInactivityVerification,
    inactivityDaysElapsed,
    lastLoginAtMs,
    isAdmin,
    loading,
    profileLoading,
    refreshProfile,
  } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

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

  // 5-day inactivity re-authentication state
  const [reauthPassword, setReauthPassword] = useState('');
  const [showReauthPassword, setShowReauthPassword] = useState(false);
  const [reauthLoading, setReauthLoading] = useState(false);
  const [showGoogleRedirectFallback, setShowGoogleRedirectFallback] = useState(false);

  const oobCode = searchParams.get('oobCode');
  const mode = searchParams.get('mode');
  const wasRedirectedExpired = searchParams.get('expired') === '1';

  const expiresAtMs = getVerificationExpiresAtMs(userProfile, currentUser);
  const { hasGoogle, hasPassword } = getLinkedAuthProviders(currentUser);
  const fallbackTarget =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
    (isAdmin ? '/admin' : '/dashboard');

  // Tick every second only for the 12-hour initial email verification countdown
  useEffect(() => {
    if (requiresInactivityVerification) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [requiresInactivityVerification]);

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
            navigate(fallbackTarget, { replace: true });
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
    [fallbackTarget, navigate, refreshProfile]
  );

  // If Firebase redirected here with ?mode=verifyEmail&oobCode=..., apply it automatically
  useEffect(() => {
    if (handledOobRef.current || requiresInactivityVerification) return;
    if (mode === 'verifyEmail' && oobCode && currentUser) {
      handledOobRef.current = true;
      void handleCheckVerification(oobCode);
    }
  }, [mode, oobCode, currentUser, requiresInactivityVerification, handleCheckVerification]);

  // If the 12-hour countdown hits 0 while viewing initial email verification, delete the expired unverified account
  useEffect(() => {
    if (!currentUser || isAccountActivated || requiresInactivityVerification || !expiresAtMs) return;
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
  }, [nowMs, expiresAtMs, currentUser, isAccountActivated, requiresInactivityVerification]);

  // Automatically check initial email verification when user switches back to this tab
  useEffect(() => {
    if (!currentUser || isAccountActivated || requiresInactivityVerification) return;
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
  }, [currentUser, isAccountActivated, requiresInactivityVerification, handleCheckVerification]);

  // Redirect already verified & active users straight into their enabled workspace
  useEffect(() => {
    if (!loading && !profileLoading && currentUser && isAccountActivated) {
      navigate(fallbackTarget, { replace: true });
    }
  }, [loading, profileLoading, currentUser, isAccountActivated, fallbackTarget, navigate]);

  const formatReauthError = (err: any) => {
    const code = String(err?.code || '');
    switch (code) {
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return `Incorrect password for ${currentUser?.email || 'your account'}. Please try again or reset your password below.`;
      case 'auth/user-mismatch':
        return `The Google account you selected does not match ${currentUser?.email || 'your signed-in account'}. Please select your signed-in account.`;
      case 'auth/popup-blocked':
        return 'Your browser or ad blocker blocked the Google verification popup. Allow popups or use full-page Google verification below.';
      case 'auth/internal-error':
        return 'A browser extension interrupted the Google verification popup. Try full-page Google verification below.';
      case 'auth/popup-closed-by-user':
        return 'Google verification window was closed before completing. Please try again or use full-page Google verification below.';
      case 'auth/too-many-requests':
        return 'Too many verification attempts. Please wait a few minutes before trying again.';
      case 'auth/network-request-failed':
        return 'Network error while verifying your account. Check your connection and try again.';
      default:
        return err?.message || 'Unable to verify your identity right now. Please try again.';
    }
  };

  const handleGoogleInactivityVerify = async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      // Initiate popup synchronously on user gesture before React state updates
      const reauthPromise = reauthenticateUserWithGoogle(user, inactivityDaysElapsed);
      setStatusMessage(null);
      setShowGoogleRedirectFallback(false);
      setReauthLoading(true);
      const { redirecting } = await reauthPromise;
      if (!redirecting) {
        await refreshProfile();
        setStatusMessage({
          type: 'success',
          text: 'Identity verified via Google! Unlocking your workspace...',
        });
      }
    } catch (err: any) {
      console.error('Google inactivity verification error:', err);
      const code = String(err?.code || '');
      if (
        canUseRedirectFallback() &&
        ['auth/popup-blocked', 'auth/internal-error', 'auth/popup-closed-by-user'].includes(code)
      ) {
        setShowGoogleRedirectFallback(true);
      }
      setStatusMessage({
        type: 'error',
        text: formatReauthError(err),
      });
    } finally {
      setReauthLoading(false);
    }
  };

  const handleGoogleInactivityRedirect = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setStatusMessage(null);
    setReauthLoading(true);
    try {
      await reauthenticateUserWithGoogleRedirect(user);
    } catch (err: any) {
      console.error('Google redirect verification error:', err);
      setStatusMessage({
        type: 'error',
        text: formatReauthError(err),
      });
      setReauthLoading(false);
    }
  };

  const handlePasswordInactivityVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;
    if (!reauthPassword) {
      setStatusMessage({
        type: 'error',
        text: 'Please enter your account password to verify your identity.',
      });
      return;
    }

    setStatusMessage(null);
    setReauthLoading(true);
    try {
      await reauthenticateUserWithPassword(user, reauthPassword, inactivityDaysElapsed);
      setReauthPassword('');
      await refreshProfile();
      setStatusMessage({
        type: 'success',
        text: 'Identity verified! Unlocking your workspace...',
      });
    } catch (err: any) {
      console.error('Password inactivity verification error:', err);
      setStatusMessage({
        type: 'error',
        text: formatReauthError(err),
      });
    } finally {
      setReauthLoading(false);
    }
  };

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

  if (loading || (currentUser && profileLoading)) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center bg-[var(--bg-primary)]">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-[var(--accent-yellow)] border-t-transparent" />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 5-Day Inactivity Security Re-Verification Screen (Google & Email/Password)
  // ---------------------------------------------------------------------------
  if (currentUser && requiresInactivityVerification) {
    const lastLoginFormatted = lastLoginAtMs
      ? new Date(lastLoginAtMs).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : null;

    const showGoogleOption = hasGoogle || !hasPassword;
    const showPasswordOption = hasPassword;

    return (
      <div className="min-h-[82vh] flex items-center justify-center bg-[var(--bg-primary)] py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-xl w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-8 sm:p-10 shadow-xl space-y-6">
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[var(--accent-yellow)]/15 border border-[var(--accent-yellow)]/40 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-7 h-7 text-[var(--text-primary)] dark:text-[var(--accent-yellow)]" />
            </div>
            <span className="inline-block px-3 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-[var(--accent-yellow)] text-[var(--accent-text)]">
              Security Check · Inactive {inactivityDaysElapsed > INACTIVITY_VERIFICATION_DAYS ? `${inactivityDaysElapsed} Days` : `>${INACTIVITY_VERIFICATION_DAYS} Days`}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
              Verify Your Identity to Continue
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              You haven&apos;t logged in to{' '}
              <strong className="text-[var(--text-primary)]">{currentUser.email}</strong> for more
              than {INACTIVITY_VERIFICATION_DAYS} days. Confirm your{' '}
              {showGoogleOption && showPasswordOption
                ? 'Google account or password'
                : showGoogleOption
                ? 'Google account'
                : 'email password'}{' '}
              to unlock your workspace.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex items-start gap-3">
            <Clock className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-bold text-[var(--text-primary)] flex flex-wrap items-center gap-2">
                <span>{INACTIVITY_VERIFICATION_DAYS}-Day Inactivity Protection</span>
                {lastLoginFormatted && (
                  <span className="font-mono px-2 py-0.5 rounded bg-[var(--accent-yellow)] text-[var(--accent-text)]">
                    Last login: {lastLoginFormatted}
                  </span>
                )}
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                For account safety, all Google and Email/Password users who have not logged in for
                more than {INACTIVITY_VERIFICATION_DAYS} days must re-verify before accessing their
                dashboard.
              </p>
            </div>
          </div>

          {statusMessage && (
            <div
              className={`space-y-2 p-4 rounded-xl text-sm border ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : statusMessage.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                  : 'bg-[var(--bg-primary)] border-[var(--border-subtle)] text-[var(--text-primary)]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <span>{statusMessage.text}</span>
              </div>
              {showGoogleRedirectFallback && (
                <button
                  type="button"
                  onClick={() => void handleGoogleInactivityRedirect()}
                  disabled={reauthLoading}
                  className="text-xs font-semibold underline text-amber-800 dark:text-[#F5B800] hover:opacity-80 cursor-pointer"
                >
                  Continue with full-page Google verification instead
                </button>
              )}
            </div>
          )}

          {showGoogleOption && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => void handleGoogleInactivityVerify()}
                disabled={reauthLoading}
                className="w-full flex items-center justify-center gap-3 py-3 px-4 border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-primary)] hover:opacity-95 text-[var(--text-primary)] font-semibold text-sm shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                {reauthLoading ? 'Verifying with Google...' : 'Verify with Google Account'}
              </button>
            </div>
          )}

          {showGoogleOption && showPasswordOption && (
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[var(--border-subtle)]" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[var(--bg-surface)] px-3 text-[var(--text-secondary)] font-medium">
                  Or confirm your password
                </span>
              </div>
            </div>
          )}

          {showPasswordOption && (
            <form onSubmit={handlePasswordInactivityVerify} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--text-primary)] mb-1">
                  Account Password
                </label>
                <div className="relative">
                  <input
                    type={showReauthPassword ? 'text' : 'password'}
                    required
                    value={reauthPassword}
                    onChange={(e) => setReauthPassword(e.target.value)}
                    placeholder="Re-enter your password to verify"
                    autoComplete="current-password"
                    className="w-full px-3.5 py-2.5 pr-10 border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-primary)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowReauthPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    aria-label={showReauthPassword ? 'Hide password' : 'Show password'}
                  >
                    {showReauthPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                isLoading={reauthLoading}
                className="w-full justify-center py-3 text-sm font-bold"
              >
                <Lock className="w-4 h-4 mr-2" />
                {reauthLoading ? 'Verifying Identity...' : 'Verify Password & Unlock Workspace'}
              </Button>

              <div className="text-right">
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-amber-700 dark:text-[#F5B800] hover:underline"
                >
                  Forgot password? Reset via email
                </Link>
              </div>
            </form>
          )}

          <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Not {currentUser.email}?</span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)] hover:underline cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out and switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Initial Email Verification Flow (12-hour new signup verification)
  // ---------------------------------------------------------------------------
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
