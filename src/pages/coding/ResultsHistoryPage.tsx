import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Download, ArrowRight, CheckCircle2, XCircle } from 'lucide-react';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { useAuth } from '../../contexts/AuthContext';
import { listUserResults } from '../../lib/coding/codingService';
import { downloadResultReportPdf } from '../../lib/coding/pdfReport';
import { formatTimestamp } from '../../lib/coding/constants';
import type { AssessmentResult } from '../../types/coding';

export default function ResultsHistoryPage() {
  const { userProfile, currentUser } = useAuth();
  const [results, setResults] = useState<AssessmentResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = userProfile?.uid || currentUser?.uid;
    if (!uid) return;
    listUserResults(uid)
      .then(setResults)
      .catch((err) => console.error('Failed to load results:', err))
      .finally(() => setLoading(false));
  }, [userProfile?.uid, currentUser?.uid]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <CodingSubNav />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Assessment Results</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Review your released coding assessment scores, topic performance, and downloadable PDF reports.
          </p>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : results.length > 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3">Assessment</th>
                  <th className="px-5 py-3">Submitted</th>
                  <th className="px-5 py-3">Score</th>
                  <th className="px-5 py-3">Percentage</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-4 font-semibold text-slate-900 dark:text-white">
                      {r.assessmentTitle}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">{formatTimestamp(r.submittedAt)}</td>
                    <td className="px-5 py-4 font-mono text-slate-800 dark:text-slate-200">
                      {r.marksObtained} / {r.totalMarks}
                    </td>
                    <td className="px-5 py-4 font-bold text-amber-600 dark:text-amber-400">
                      {r.percentage.toFixed(1)}%
                    </td>
                    <td className="px-5 py-4">
                      {r.passed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Passed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                          <XCircle className="w-3.5 h-3.5" /> Not Passed
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => downloadResultReportPdf(r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" /> PDF
                      </button>
                      <Link
                        to={`/coding-assessment/results/${r.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-bold transition-colors"
                      >
                        Details <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
            <BarChart3 className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-slate-900 dark:text-white">No released results yet</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Completed assessment results appear here once released by your evaluator or automatically after evaluation.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
