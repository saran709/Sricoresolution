import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Firebase Spark (Free Tier) & Vercel Hobby Free-Tier Limits.
 * These are hard operational guardrails so the platform never silently
 * exceeds free-tier allowances and degrades gracefully when approaching limits.
 */
export const FREE_TIER_LIMITS = {
  firestoreDailyReads: 50_000,
  firestoreDailyWrites: 20_000,
  firestoreDailyDeletes: 20_000,
  firestoreStorageMB: 1_024, // 1 GiB Spark Firestore storage
  firebaseStorageGB: 5, // Spark Cloud Storage (or 0 if Drive links only)
  authMonthlyActiveUsers: 50_000,
  githubActionsMonthlyMinutes: 2_000,
  vercelHobbyBandwidthGB: 100,
  vercelHobbyFunctionInvocations: 100_000,
  vercelHobbyFunctionTimeoutSec: 10,
} as const;

export interface LocalQuotaCounters {
  dateKey: string;
  reads: number;
  writes: number;
  deletes: number;
  automationRuns: number;
  lastSyncedAt: number;
  lowReadMode: boolean;
}

const STORAGE_KEY = 'sricore_free_tier_quota_v1';
const SYNC_INTERVAL_MS = 5 * 60 * 1000; // Max 1 Firestore snapshot write every 5 minutes

export function getTodayDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function createEmptyCounters(dateKey = getTodayDateKey()): LocalQuotaCounters {
  return {
    dateKey,
    reads: 0,
    writes: 0,
    deletes: 0,
    automationRuns: 0,
    lastSyncedAt: 0,
    lowReadMode: false,
  };
}

export function getLocalQuotaCounters(): LocalQuotaCounters {
  const today = getTodayDateKey();
  if (typeof window === 'undefined') {
    return createEmptyCounters(today);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyCounters(today);
    const parsed = JSON.parse(raw) as Partial<LocalQuotaCounters>;
    if (parsed.dateKey !== today) {
      const fresh = createEmptyCounters(today);
      fresh.lowReadMode = Boolean(parsed.lowReadMode);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return {
      dateKey: today,
      reads: Math.max(0, Number(parsed.reads) || 0),
      writes: Math.max(0, Number(parsed.writes) || 0),
      deletes: Math.max(0, Number(parsed.deletes) || 0),
      automationRuns: Math.max(0, Number(parsed.automationRuns) || 0),
      lastSyncedAt: Number(parsed.lastSyncedAt) || 0,
      lowReadMode: Boolean(parsed.lowReadMode),
    };
  } catch {
    return createEmptyCounters(today);
  }
}

function persistLocalQuotaCounters(counters: LocalQuotaCounters): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(counters));
  } catch {
    // Ignore storage quota exceptions
  }
}

export function trackFirestoreRead(docCount = 1): LocalQuotaCounters {
  const current = getLocalQuotaCounters();
  const next: LocalQuotaCounters = {
    ...current,
    reads: current.reads + Math.max(1, Math.round(docCount)),
  };
  if (next.reads / FREE_TIER_LIMITS.firestoreDailyReads >= 0.9) {
    next.lowReadMode = true;
  }
  persistLocalQuotaCounters(next);
  return next;
}

export function trackFirestoreWrite(opCount = 1): LocalQuotaCounters {
  const current = getLocalQuotaCounters();
  const next: LocalQuotaCounters = {
    ...current,
    writes: current.writes + Math.max(1, Math.round(opCount)),
  };
  if (next.writes / FREE_TIER_LIMITS.firestoreDailyWrites >= 0.9) {
    next.lowReadMode = true;
  }
  persistLocalQuotaCounters(next);
  return next;
}

export function trackFirestoreDelete(opCount = 1): LocalQuotaCounters {
  const current = getLocalQuotaCounters();
  const next: LocalQuotaCounters = {
    ...current,
    deletes: current.deletes + Math.max(1, Math.round(opCount)),
  };
  persistLocalQuotaCounters(next);
  return next;
}

export function trackAutomationRun(count = 1): LocalQuotaCounters {
  const current = getLocalQuotaCounters();
  const next: LocalQuotaCounters = {
    ...current,
    automationRuns: current.automationRuns + Math.max(1, Math.round(count)),
  };
  persistLocalQuotaCounters(next);
  return next;
}

export function setLowReadMode(enabled: boolean): LocalQuotaCounters {
  const current = getLocalQuotaCounters();
  const next: LocalQuotaCounters = { ...current, lowReadMode: enabled };
  persistLocalQuotaCounters(next);
  return next;
}

export function isLowReadModeActive(): boolean {
  return getLocalQuotaCounters().lowReadMode;
}

export type QuotaHealthLevel = 'healthy' | 'caution' | 'warning' | 'critical';

export function evaluateQuotaHealth(used: number, limit: number): {
  percent: number;
  level: QuotaHealthLevel;
} {
  if (limit <= 0) return { percent: 0, level: 'healthy' };
  const percent = Math.min(100, Math.round((used / limit) * 1000) / 10);
  if (percent >= 90) return { percent, level: 'critical' };
  if (percent >= 80) return { percent, level: 'warning' };
  if (percent >= 65) return { percent, level: 'caution' };
  return { percent, level: 'healthy' };
}

/**
 * Persists a compact daily resource telemetry snapshot to `resourceUsage/{YYYY-MM-DD}`.
 * Throttled to at most once every 5 minutes unless forced by admin action, ensuring
 * resource monitoring itself stays negligible against the Spark free tier.
 */
export async function syncResourceUsageSnapshot(params: {
  adminUid: string;
  estimatedStorageMB: number;
  authUsersCount: number;
  force?: boolean;
}): Promise<boolean> {
  const current = getLocalQuotaCounters();
  const now = Date.now();
  if (!params.force && now - current.lastSyncedAt < SYNC_INTERVAL_MS) {
    return false;
  }

  const payload = {
    dateKey: current.dateKey,
    firestoreReads: current.reads,
    firestoreWrites: current.writes + 1,
    firestoreDeletes: current.deletes,
    automationRuns: current.automationRuns,
    estimatedStorageMB: Math.max(0, Math.round(params.estimatedStorageMB * 100) / 100),
    authUsersCount: Math.max(0, Math.round(params.authUsersCount)),
    lowReadModeActive: current.lowReadMode,
    updatedBy: params.adminUid,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'resourceUsage', current.dateKey), payload, { merge: true });
  persistLocalQuotaCounters({
    ...current,
    writes: current.writes + 1,
    lastSyncedAt: now,
  });
  return true;
}
