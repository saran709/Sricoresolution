import React from 'react';
import { AlertTriangle, CheckCircle2, Server } from 'lucide-react';
import type { BackendCodingStatus } from '../../lib/coding/codingService';

interface ExecutionStatusBannerProps {
  status: BackendCodingStatus | null;
  compact?: boolean;
}

export function ExecutionStatusBanner({ status, compact = false }: ExecutionStatusBannerProps) {
  if (!status) return null;

  const execOk = status.execution.configured;
  const evalOk = status.serverEvaluation.configured;

  if (execOk && evalOk && compact) {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Sandbox Ready ({status.execution.provider.toUpperCase()})
      </div>
    );
  }

  if (execOk && evalOk) return null;

  return (
    <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-100">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold flex items-center gap-2">
            Backend Configuration Status
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-amber-200/70 dark:bg-amber-900/60">
              <Server className="w-3 h-3" /> Security-First Mode
            </span>
          </p>
          {!execOk && (
            <p className="text-xs leading-relaxed">
              <strong>Code Execution Engine:</strong> Not yet configured. Set{' '}
              <code className="px-1 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900">JUDGE0_API_URL</code> (and optional{' '}
              <code className="px-1 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900">JUDGE0_API_KEY</code>) or{' '}
              <code className="px-1 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900">PISTON_API_URL</code> in your Vercel / server environment variables. No fake execution output is ever returned.
            </p>
          )}
          {!evalOk && (
            <p className="text-xs leading-relaxed">
              <strong>Server-Authoritative Evaluation:</strong> Set{' '}
              <code className="px-1 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900">FIREBASE_SERVICE_ACCOUNT_JSON</code> in Vercel / server environment variables to enable trusted backend token verification, hidden test case grading, and server-authoritative exam timers.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
