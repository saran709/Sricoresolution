import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  Gauge,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Users,
  Zap,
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
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useAdminQuotas, useAdminUsers } from '../../hooks/useDashboardQueries';
import {
  invalidateBusinessCaches,
  useAdminResourceUsage,
} from '../../hooks/useBusinessAutomationQueries';
import {
  evaluateQuotaHealth,
  FREE_TIER_LIMITS,
  getLocalQuotaCounters,
  setLowReadMode,
  syncResourceUsageSnapshot,
} from '../../lib/resourceQuotaTracker';

export default function AdminResourceControl() {
  const { userProfile } = useAuth();
  const { data: users = [] } = useAdminUsers();
  const { data: quotas = [] } = useAdminQuotas();
  const { data: usageHistory = [] } = useAdminResourceUsage();

  const [counters, setCounters] = useState(() => getLocalQuotaCounters());
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(
    null
  );

  const estimatedStorageMB = useMemo(() => {
    const measured = (quotas as Array<{ storageUsedMB?: number }>).reduce(
      (sum, q) => sum + (Number(q.storageUsedMB) || 0),
      0
    );
    return Math.round(measured * 100) / 100;
  }, [quotas]);

  const authUsersCount = users.length;

  const meters = useMemo(() => {
    const readsHealth = evaluateQuotaHealth(counters.reads, FREE_TIER_LIMITS.firestoreDailyReads);
    const writesHealth = evaluateQuotaHealth(counters.writes, FREE_TIER_LIMITS.firestoreDailyWrites);
    const deletesHealth = evaluateQuotaHealth(
      counters.deletes,
      FREE_TIER_LIMITS.firestoreDailyDeletes
    );
    const storageHealth = evaluateQuotaHealth(
      estimatedStorageMB,
      FREE_TIER_LIMITS.firestoreStorageMB
    );
    const authHealth = evaluateQuotaHealth(
      authUsersCount,
      FREE_TIER_LIMITS.authMonthlyActiveUsers
    );
    return { readsHealth, writesHealth, deletesHealth, storageHealth, authHealth };
  }, [counters, estimatedStorageMB, authUsersCount]);

  const anyApproachingLimit =
    meters.readsHealth.level !== 'healthy' ||
    meters.writesHealth.level !== 'healthy' ||
    meters.storageHealth.level !== 'healthy';

  const handleToggleLowReadMode = () => {
    const updated = setLowReadMode(!counters.lowReadMode);
    setCounters(updated);
    setFeedback({
      message: updated.lowReadMode
        ? 'Low-Read Graceful Degradation Mode enabled (3× cache TTLs, minimal Firestore queries).'
        : 'Standard refresh intervals restored.',
      type: 'success',
    });
  };

  const handleSyncSnapshot = async () => {
    if (!userProfile?.uid) return;
    setSyncing(true);
    try {
      await syncResourceUsageSnapshot({
        adminUid: userProfile.uid,
        estimatedStorageMB,
        authUsersCount,
        force: true,
      });
      setCounters(getLocalQuotaCounters());
      invalidateBusinessCaches(['resourceUsage']);
      setFeedback({
        message: `Synced today's resource snapshot (${counters.dateKey}) to Firestore.`,
        type: 'success',
      });
    } catch (error) {
      console.error('Failed to sync resource snapshot:', error);
      setFeedback({ message: 'Failed to sync resource usage snapshot.', type: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const chartData = useMemo(() => {
    return [...usageHistory]
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .map((snap) => ({
        date: snap.dateKey.slice(5),
        reads: snap.firestoreReads,
        writes: snap.firestoreWrites,
      }));
  }, [usageHistory]);

  const renderProgressBar = (percent: number, level: string) => {
    const color =
      level === 'critical'
        ? 'bg-red-600'
        : level === 'warning'
        ? 'bg-amber-500'
        : level === 'caution'
        ? 'bg-yellow-500'
        : 'bg-emerald-500';
    return (
      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-2">
        <div
          className={`h-full rounded-full transition-all ${color}`}
          style={{ width: `${Math.min(100, Math.max(percent, percent > 0 ? 2 : 0))}%` }}
        />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Gauge className="w-6 h-6 text-emerald-600" /> Free-Tier Resource Control
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Live Firebase Spark, Authentication, GitHub Actions, and Vercel Hobby quota visibility
            with automatic graceful degradation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={counters.lowReadMode ? 'primary' : 'outline'}
            size="sm"
            onClick={handleToggleLowReadMode}
          >
            <Zap className="w-4 h-4 mr-1.5" />
            {counters.lowReadMode ? 'Low-Read Mode: ON' : 'Enable Low-Read Mode'}
          </Button>
          <Button size="sm" variant="outline" isLoading={syncing} onClick={handleSyncSnapshot}>
            <RefreshCw className="w-4 h-4 mr-1.5" /> Sync Daily Snapshot
          </Button>
        </div>
      </div>

      {/* Zero Paid Services Banner */}
      <div
        className={`p-4 rounded-xl border flex items-start gap-3 text-xs sm:text-sm ${
          anyApproachingLimit
            ? 'bg-amber-50 border-amber-300 text-amber-950 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200'
            : 'bg-emerald-50/80 border-emerald-200 text-emerald-950 dark:bg-emerald-950/30 dark:border-emerald-900 dark:text-emerald-200'
        }`}
      >
        {anyApproachingLimit ? (
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
        ) : (
          <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
        )}
        <div>
          <strong>
            {anyApproachingLimit
              ? 'Approaching Free-Tier Allowance — Graceful Degradation Recommended'
              : 'Zero-Cost Infrastructure Verified (Firebase Spark + Vercel Hobby + GitHub Free)'}
          </strong>
          <p className="mt-0.5 opacity-90">
            At 90% of daily Firestore reads or writes, Low-Read Mode activates automatically to
            triple TanStack Query cache TTLs and prevent unnecessary Spark quota burn.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 flex items-center justify-between text-sm">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Meter Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
              <Database className="w-4 h-4 text-blue-600" /> Firestore Daily Reads
            </span>
            <span className="text-xs font-bold tabular-nums">{meters.readsHealth.percent}%</span>
          </div>
          <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-2 tabular-nums">
            {counters.reads.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              / {FREE_TIER_LIMITS.firestoreDailyReads.toLocaleString('en-IN')}
            </span>
          </div>
          {renderProgressBar(meters.readsHealth.percent, meters.readsHealth.level)}
          <p className="text-[11px] text-[var(--text-secondary)] mt-2">
            Session-metered bounded queries ({counters.dateKey})
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-indigo-600" /> Firestore Daily Writes
            </span>
            <span className="text-xs font-bold tabular-nums">{meters.writesHealth.percent}%</span>
          </div>
          <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-2 tabular-nums">
            {counters.writes.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              / {FREE_TIER_LIMITS.firestoreDailyWrites.toLocaleString('en-IN')}
            </span>
          </div>
          {renderProgressBar(meters.writesHealth.percent, meters.writesHealth.level)}
          <p className="text-[11px] text-[var(--text-secondary)] mt-2">
            Deletes today: {counters.deletes} /{' '}
            {FREE_TIER_LIMITS.firestoreDailyDeletes.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-amber-600" /> Measurable Storage
            </span>
            <span className="text-xs font-bold tabular-nums">{meters.storageHealth.percent}%</span>
          </div>
          <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-2 tabular-nums">
            {estimatedStorageMB.toFixed(1)} MB{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              / {FREE_TIER_LIMITS.firestoreStorageMB} MB Spark DB
            </span>
          </div>
          {renderProgressBar(meters.storageHealth.percent, meters.storageHealth.level)}
          <p className="text-[11px] text-[var(--text-secondary)] mt-2">
            External Drive links keep binary storage near zero.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-600" /> Firebase Auth Accounts
            </span>
            <span className="text-xs font-bold tabular-nums">{meters.authHealth.percent}%</span>
          </div>
          <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-2 tabular-nums">
            {authUsersCount.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              / {FREE_TIER_LIMITS.authMonthlyActiveUsers.toLocaleString('en-IN')} MAU
            </span>
          </div>
          {renderProgressBar(meters.authHealth.percent, meters.authHealth.level)}
          <p className="text-[11px] text-[var(--text-secondary)] mt-2">
            Email/Password &amp; Google Sign-in included in Spark free tier.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-purple-600" /> Automation Executions
            </span>
            <span className="text-xs font-semibold text-emerald-600">₹0 / mo</span>
          </div>
          <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-2 tabular-nums">
            {counters.automationRuns}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">
              browser runs today
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] mt-3">
            GitHub Actions free allowance: {FREE_TIER_LIMITS.githubActionsMonthlyMinutes.toLocaleString()}{' '}
            minutes/month (~45 mins/month used by daily 90s audit workflow).
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-sky-600" /> Vercel Hobby Hosting Limits
            </span>
            <span className="text-xs font-semibold text-emerald-600">Free Plan</span>
          </div>
          <ul className="text-xs text-[var(--text-secondary)] mt-2.5 space-y-1.5 tabular-nums">
            <li>• Fast Data Transfer: {FREE_TIER_LIMITS.vercelHobbyBandwidthGB} GB / month</li>
            <li>
              • Serverless Invocations:{' '}
              {FREE_TIER_LIMITS.vercelHobbyFunctionInvocations.toLocaleString()} / month
            </li>
            <li>• Function Timeout: {FREE_TIER_LIMITS.vercelHobbyFunctionTimeoutSec}s max</li>
            <li>• Cloud Functions / Blaze Billing: Disabled (₹0)</li>
          </ul>
        </div>
      </div>

      {/* Historical Telemetry Chart */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 shadow-sm">
        <h2 className="text-base font-bold text-[var(--text-primary)] mb-1">
          30-Day Synced Firestore Quota History
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mb-4">
          Daily snapshots stored in <code className="font-mono">resourceUsage/&#123;YYYY-MM-DD&#125;</code>{' '}
          (max 1 write per 5 minutes).
        </p>
        {chartData.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-sm text-[var(--text-secondary)]">
            Click &ldquo;Sync Daily Snapshot&rdquo; to record your first daily usage point.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="reads" name="Firestore Reads" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="writes" name="Firestore Writes" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
