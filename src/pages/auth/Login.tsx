import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import {
  canUseRedirectFallback,
  signInWithGoogleRedirectFallback,
  signInWithGoogleResilient,
} from '../../lib/googleAuth';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteExpiredUnverifiedCurrentUser,
  isInactivityVerificationRequired,
  isProfilePendingVerification,
  isUnverifiedAccountExpired,
  verifyAndActivateAccount,
} from '../../lib/verificationService';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Eye, EyeOff, AlertCircle, ArrowRight, Info, ShieldCheck } from 'lucide-react';

export default function Login() {
  const { currentUser, isAdmin, isAccountActivated, loading: authLoading, profileLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || (isAdmin ? '/admin' : '/dashboard');

  // Avoid showing the sign-in form to users who are already signed in
  useEffect(() => {
    if (!authLoading && !profileLoading && currentUser) {
      if (!isAccountActivated) {
        navigate('/verify-email', { state: { from: location.state?.from }, replace: true });
        return;
      }
      const target = location.state?.from?.pathname || (isAdmin ? '/admin' : '/dashboard');
      navigate(target, { replace: true });
    }
  }, [authLoading, profileLoading, currentUser, isAccountActivated, isAdmin, navigate, location.state]);

  const formatAuthError = (err: any) => {
    const code = err?.code || '';
    switch (code) {
      case 'auth/popup-blocked':
        return 'Your browser or ad blocker blocked the Google sign-in popup window. Allow popups for this site, use full-page Google sign-in below, or sign in with your email and password.';
      case 'auth/internal-error':
        return 'A browser extension or ad blocker interrupted the Google sign-in popup. Try full-page Google sign-in below or sign in with your email and password.';
      case 'auth/web-storage-unsupported':
        return 'Your browser privacy settings are blocking sign-in storage. Enable cookies/site storage for this domain or try Email & Password sign-in.';
      case 'auth/cancelled-popup-request':
        return 'Another Google sign-in request is already open. Please complete or close that window.';
      case 'auth/unauthorized-domain':
        return 'Google sign-in is unavailable from this browser address. Please sign in using your email and password below, or contact support.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Incorrect email or password. Double-check your details, reset your password below, or create a new account if you are new.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address (for example, name@company.com).';
      case 'auth/user-disabled':
        return 'This account has been deactivated. Please contact your Sricore Solutions administrator.';
      case 'auth/too-many-requests':
        return 'Too many failed sign-in attempts. Please wait a few minutes or reset your password.';
      case 'auth/operation-not-allowed':
        return 'Email and password sign-in is currently unavailable. Try Google sign-in or contact support.';
      case 'auth/network-request-failed':
        return 'Unable to reach the sign-in service. Check your internet connection or verify that your ad blocker is not blocking Google authentication requests.';
      default:
        return err?.message || 'Unable to sign in right now. Please try again.';
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      // Initiate popup/redirect BEFORE setting React state so the browser user-gesture token is preserved
      const signInPromise = signInWithGoogleResilient();
      setError('');
      setShowRedirectFallback(false);
      setLoading(true);
      const { credential, redirecting } = await signInPromise;
      if (!redirecting) {
        if (credential?.user) {
          try {
            const snap = await getDoc(doc(db, 'users', credential.user.uid));
            const profileData = snap.exists() ? snap.data() : null;
            if (isInactivityVerificationRequired(profileData, credential.user)) {
              navigate('/verify-email', { state: { from: location.state?.from }, replace: true });
              return;
            }
          } catch {
            // Fall through and let AuthContext / PrivateRoute enforce verification
          }
        }
        navigate(from, { replace: true });
      }
    } catch (err: any) {
      console.error('Google sign-in error:', err);
      const code = String(err?.code || '');
      if (
        canUseRedirectFallback() &&
        ['auth/popup-blocked', 'auth/internal-error', 'auth/popup-closed-by-user'].includes(code)
      ) {
        setShowRedirectFallback(true);
      }
      if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in window was closed before completing. If an ad blocker closed it automatically, use full-page Google sign-in or sign in with email below.');
      } else {
        setError(formatAuthError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogleRedirectFallback();
    } catch (err: any) {
      console.error('Google redirect sign-in error:', err);
      setError(formatAuthError(err));
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setShowRedirectFallback(false);

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setLoading(true);
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const user = credential.user;

      // Guard reload and Firestore profile fetch so adblocker interference cannot break an already-verified sign-in
      try {
        await user.reload();
      } catch {
        // Proceed with the authenticated credential
      }

      let profileData: Record<string, any> | null = null;
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        profileData = snap.exists() ? snap.data() : null;
      } catch {
        profileData = null;
      }

      if (!user.emailVerified && isProfilePendingVerification(profileData, user)) {
        if (isUnverifiedAccountExpired(profileData, user)) {
          await deleteExpiredUnverifiedCurrentUser(user);
          setError(
            'Your 12-hour email verification window expired, and your unverified account was automatically removed from the database. Please register again.'
          );
          return;
        }
        navigate('/verify-email', { replace: true });
        return;
      }

      if (user.emailVerified && profileData?.status === 'pending_verification') {
        try {
          const result = await verifyAndActivateAccount(user);
          if (result.expired) {
            await deleteExpiredUnverifiedCurrentUser(user);
            setError(
              'Your 12-hour verification window expired before activation. Your unverified account was removed. Please register again.'
            );
            return;
          }
        } catch {
          // Allow AuthContext to retry activation in the background
        }
      }

      if (isInactivityVerificationRequired(profileData, user)) {
        navigate('/verify-email', { state: { from: location.state?.from }, replace: true });
        return;
      }

      navigate(from, { replace: true });
    } catch (err: any) {
      console.error('Login error:', err);
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center bg-[var(--bg-secondary)] py-12 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-md w-full space-y-6 bg-[var(--bg-card)] p-8 sm:p-10 rounded-2xl shadow-xl border border-[var(--border-color)]">
        <div className="text-center">
          <Link to="/" className="inline-block mb-3">
            <span className="text-2xl font-black tracking-tight text-[var(--text-primary)]">
              SRICORE<span className="text-[#F5B800]">SOLUTIONS</span>
            </span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
            Sign in to your workspace
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            New to Sricore?{' '}
            <Link
              to="/register"
              className="font-semibold text-amber-700 dark:text-[#F5B800] hover:underline transition-colors"
            >
              Create an account
            </Link>
          </p>
        </div>

        {/* Clear Single-Portal Guidance */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
          <Info className="w-4 h-4 text-[#F5B800] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-[var(--text-primary)]">One portal for every role:</strong>{' '}
            Clients, Employees, Mentors, Interns, and Admins sign in here and are directed to their
            authorized dashboard automatically.
          </p>
        </div>

        {error && (
          <div className="space-y-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg text-sm">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <div>
                <span>{error}</span>
                {email.toLowerCase().trim() === 'sricoresolution@gmail.com' && (
                  <div className="mt-2 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-100/80 dark:bg-amber-900/40 p-2 rounded">
                    Tip: sricoresolution@gmail.com is a Google-authenticated CEO account. Please use the &quot;Sign in with Google&quot; button above.
                  </div>
                )}
              </div>
            </div>
            {showRedirectFallback && (
              <button
                type="button"
                onClick={handleGoogleRedirectSignIn}
                disabled={loading}
                className="text-xs font-semibold underline text-amber-800 dark:text-[#F5B800] hover:opacity-80 cursor-pointer"
              >
                Continue with full-page Google sign-in instead
              </button>
            )}
          </div>
        )}

        {/* CEO Quick Notice Banner */}
        {email.toLowerCase().trim() === 'sricoresolution@gmail.com' && !error && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>CEO Account detected. Click Google Sign-In above for instant Super Admin access.</span>
            </div>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0 cursor-pointer"
            >
              Sign in with Google
            </button>
          </div>
        )}

        {/* 1-Click Google Sign In */}
        <div>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 border border-[var(--border-color)] rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-semibold text-sm shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            Sign in with Google
          </button>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--border-color)]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[var(--bg-card)] px-3 text-[var(--text-secondary)] font-medium">
                Or continue with email
              </span>
            </div>
          </div>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <Input
            label="Email address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                className="w-full px-3 py-2 pr-10 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-md shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center text-sm text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                defaultChecked
                className="h-4 w-4 text-amber-600 focus:ring-amber-500 border-slate-300 rounded"
              />
              <span className="ml-2">Keep me signed in</span>
            </label>

            <Link
              to="/forgot-password"
              className="text-sm font-medium text-amber-700 dark:text-amber-400 hover:underline transition-colors"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            className="w-full justify-center py-2.5 text-base font-semibold shadow-sm"
            isLoading={loading}
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        {/* Visitor quick actions when no account is needed */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
          <p className="font-semibold text-slate-700 dark:text-slate-300">
            Just exploring or need a quick estimate?
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              to="/enquiry"
              className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 hover:underline"
            >
              <span>Request quote without signing in</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
            <Link
              to="/internships/apply"
              className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300 hover:underline"
            >
              <span>Apply for internship</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
