import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Award,
  CheckCircle2,
  XCircle,
  MessageSquare,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { getResultById } from '../../lib/coding/codingService';
import { downloadResultReportPdf } from '../../lib/coding/pdfReport';
import { formatTimestamp, getExecutionStatusBadge } from '../../lib/coding/constants';
import type { AssessmentResult } from '../../types/coding';

export default function ResultDetailPage() {
  const { resultId } = useParams<{ resultId: string }>();
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!resultId) return;
    getResultById(resultId)
      .then((r) => {
        if (!r) setError('Result not found or you do not have permission to view it.');
        setResult(r);
      })
      .catch(() => setError('Access denied or result has not been released yet.'))
      .finally(() => setLoading(false));
  }, [resultId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <CodingSubNav />
        <div className="max-w-5xl mx-auto p-12 text-center text-slate-500">Loading result report...</div>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <CodingSubNav />
        <div className="max-w-3xl mx-auto p-12">
          <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-6 text-center text-rose-800 dark:text-rose-200">
            <p className="font-semibold">{error || 'Result not found.'}</p>
            <Link to="/coding-assessment/results" className="inline-block mt-4 text-sm underline">
              Back to Results
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <CodingSubNav />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/coding-assessment/results"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-amber-600"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Results
          </Link>
          <div className="flex gap-2">
            {result.certificateId && (
              <Link
                to={`/verify-certificate/${result.certificateId}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 text-xs font-bold border border-amber-300 dark:border-amber-800"
              >
                <Award className="w-4 h-4" /> View Certificate
              </Link>
            )}
            <button
              type="button"
              onClick={() => downloadResultReportPdf(result)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-bold transition-colors"
            >
              <Download className="w-4 h-4" /> Download PDF Report
            </button>
          </div>
        </div>

        {/* Summary Header */}
        <div className="rounded-2xl bg-slate-950 text-white p-6 border-b-4 border-amber-500 flex flex-col md:flex-row justify-between gap-6">
          <div className="space-y-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                result.passed ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
              }`}
            >
              {result.passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
              {result.passed ? 'PASSED' : 'NOT PASSED'}
            </span>
            <h1 className="text-2xl font-extrabold">{result.assessmentTitle}</h1>
            <p className="text-sm text-slate-300">
              {result.userName} ({result.userEmail}) &bull; Submitted {formatTimestamp(result.submittedAt)}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 shrink-0 text-center">
            <div className="rounded-xl bg-slate-900 border border-slate-800 px-5 py-3">
              <p className="text-xs text-slate-400">Marks</p>
              <p className="text-2xl font-extrabold text-white">
                {result.marksObtained}
                <span className="text-sm text-slate-400 font-normal">/{result.totalMarks}</span>
              </p>
            </div>
            <div className="rounded-xl bg-slate-900 border border-slate-800 px-5 py-3">
              <p className="text-xs text-slate-400">Score</p>
              <p className="text-2xl font-extrabold text-amber-400">{result.percentage.toFixed(1)}%</p>
            </div>
            <div className="rounded-xl bg-slate-900 border border-slate-800 px-5 py-3">
              <p className="text-xs text-slate-400">Accuracy</p>
              <p className="text-2xl font-extrabold text-emerald-400">
                {result.correctCount}/{result.correctCount + result.incorrectCount}
              </p>
            </div>
          </div>
        </div>

        {/* Evaluator Feedback */}
        {result.evaluatorFeedback && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-5 flex items-start gap-3">
            <MessageSquare className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-amber-900 dark:text-amber-300">Evaluator Feedback</h2>
              <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap mt-1">
                {result.evaluatorFeedback}
              </p>
            </div>
          </div>
        )}

        {/* Topic Performance Chart */}
        {result.topicPerformance && result.topicPerformance.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h2 className="font-bold text-slate-900 dark:text-white mb-4">Performance by Topic</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={result.topicPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="topic" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: any) => [`${val}%`, 'Score']} />
                  <Bar dataKey="percentage" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Question-by-Question Breakdown */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-bold text-slate-900 dark:text-white">Question-by-Question Breakdown</h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {result.questionResults.map((qr, idx) => (
              <div key={qr.questionId || idx} className="p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {qr.questionTitle}
                    </h3>
                    <p className="text-xs text-slate-500 capitalize">
                      {qr.questionType.replace(/_/g, ' ')} &bull; {qr.topic}
                      {qr.testCasesTotal > 0 ? ` • Test Cases: ${qr.testCasesPassed}/${qr.testCasesTotal} passed` : ''}
                      {qr.executionTimeMs !== undefined ? ` • ${qr.executionTimeMs}ms` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${getExecutionStatusBadge(qr.status)}`}>
                      {qr.status}
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {qr.marksObtained}/{qr.maxMarks}
                    </span>
                  </div>
                </div>
                {qr.errorMessage && (
                  <pre className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-mono whitespace-pre-wrap">
                    {qr.errorMessage}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
