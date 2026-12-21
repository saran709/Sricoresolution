import React, { useEffect, useMemo, useState } from 'react';
import { Search, Download, Eye, Award, X, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import {
  issueCertificateForResult,
  listAllResults,
  listAllSubmissions,
  reviewSubmission,
} from '../../../lib/coding/codingService';
import { formatTimestamp, getExecutionStatusBadge } from '../../../lib/coding/constants';
import type { AssessmentResult, AssessmentSubmission } from '../../../types/coding';

export default function SubmissionsManager() {
  const { userProfile, currentUser } = useAuth();
  const [submissions, setSubmissions] = useState<AssessmentSubmission[]>([]);
  const [results, setResults] = useState<AssessmentResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AssessmentSubmission | null>(null);
  const [feedback, setFeedback] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [overrideMarks, setOverrideMarks] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [s, r] = await Promise.all([listAllSubmissions(300), listAllResults(300)]);
      setSubmissions(s);
      setResults(r);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return submissions.filter((s) =>
      term ? `${s.userName} ${s.userEmail} ${s.assessmentTitle}`.toLowerCase().includes(term) : true
    );
  }, [submissions, search]);

  const openReview = (s: AssessmentSubmission) => {
    setSelected(s);
    setFeedback(s.evaluatorFeedback || '');
    setPrivateNotes(s.privateEvaluatorComments || '');
    setOverrideMarks(String(s.marksObtained));
  };

  const handleSaveReview = async (release: boolean) => {
    if (!selected?.id) return;
    setSaving(true);
    try {
      const parsedMarks = Number(overrideMarks);
      await reviewSubmission(
        selected.id,
        userProfile?.uid || currentUser?.uid || '',
        feedback,
        privateNotes,
        release,
        Number.isFinite(parsedMarks) ? parsedMarks : undefined
      );
      setSelected(null);
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleIssueCert = async (sub: AssessmentSubmission) => {
    const matched = results.find((r) => r.submissionId === sub.id);
    if (!matched || !matched.passed) {
      alert('Certificates can only be issued for passed assessment results.');
      return;
    }
    if (matched.certificateId) {
      alert(`Certificate already issued: ${matched.certificateId}`);
      return;
    }
    const cert = await issueCertificateForResult(
      matched,
      userProfile?.uid || currentUser?.uid || ''
    );
    alert(`Issued certificate ${cert.certificateId}`);
    await loadAll();
  };

  const exportCsv = () => {
    const header = ['Candidate', 'Email', 'Assessment', 'Attempt', 'Marks', 'Total', 'Percentage', 'Status', 'Passed', 'Submitted'];
    const rows = filtered.map((s) => [
      `"${(s.userName || '').replace(/"/g, '""')}"`,
      s.userEmail,
      `"${(s.assessmentTitle || '').replace(/"/g, '""')}"`,
      s.attemptNumber,
      s.marksObtained,
      s.totalMarks,
      s.percentage,
      s.overallStatus,
      s.passed ? 'YES' : 'NO',
      `"${formatTimestamp(s.submittedAt)}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sricore_coding_submissions_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Submissions &amp; Evaluation Review</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Inspect candidate code, hidden test outcomes, leave evaluator feedback, and release results.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-bold transition-colors"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search candidate, email, or assessment..."
          className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Candidate</th>
              <th className="px-4 py-3">Assessment</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Submitted</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading submissions...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">No submissions recorded yet.</td></tr>
            ) : (
              filtered.map((s) => {
                const matchedResult = results.find((r) => r.submissionId === s.id);
                return (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{s.userName}</p>
                      <p className="text-xs text-slate-500">{s.userEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">{s.assessmentTitle} (#{s.attemptNumber})</td>
                    <td className="px-4 py-3 font-mono font-bold">
                      {s.marksObtained}/{s.totalMarks} ({s.percentage.toFixed(1)}%)
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getExecutionStatusBadge(s.overallStatus)}`}>
                        {s.overallStatus}
                      </span>
                      {matchedResult?.released && (
                        <span className="ml-1.5 text-[10px] font-semibold text-emerald-600">Released</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatTimestamp(s.submittedAt)}</td>
                    <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                      <button type="button" onClick={() => openReview(s)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 text-white text-xs font-semibold hover:bg-amber-500 hover:text-slate-950">
                        <Eye className="w-3.5 h-3.5" /> Review
                      </button>
                      {s.passed && (
                        <button type="button" onClick={() => handleIssueCert(s)} title="Issue Certificate" className="p-1.5 rounded text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-950/60">
                          <Award className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Review Drawer / Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{selected.userName}</h2>
                <p className="text-xs text-slate-500">{selected.assessmentTitle} &bull; {selected.userEmail}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)}><X className="w-5 h-5" /></button>
            </div>

            <div className="space-y-4">
              {selected.evaluations.map((ev, idx) => (
                <div key={ev.questionId || idx} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-sm text-slate-900 dark:text-white">
                      {idx + 1}. {ev.questionTitle}
                    </p>
                    <div className="flex items-center gap-2 text-xs">
                      <span className={`px-2 py-0.5 rounded-full border font-semibold ${getExecutionStatusBadge(ev.status)}`}>{ev.status}</span>
                      <span className="font-mono font-bold">{ev.marksObtained}/{ev.maxMarks}</span>
                      {ev.hiddenTotal > 0 && (
                        <span className="text-amber-600 font-semibold">Hidden: {ev.hiddenPassed}/{ev.hiddenTotal}</span>
                      )}
                    </div>
                  </div>
                  {ev.submittedCode && (
                    <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto max-h-60">
                      {ev.submittedCode}
                    </pre>
                  )}
                  {ev.predictedOutput && (
                    <p className="text-xs font-mono">Predicted Output: <strong>{ev.predictedOutput}</strong></p>
                  )}
                  {ev.selectedOptionId && (
                    <p className="text-xs font-mono">Selected Option: <strong>{ev.selectedOptionId}</strong></p>
                  )}
                  {ev.errorMessage && (
                    <pre className="p-2 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-mono text-xs">
                      {ev.errorMessage}
                    </pre>
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-200 dark:border-slate-800 pt-4 text-sm">
              <label className="space-y-1">
                <span className="font-semibold">Student-Visible Feedback</span>
                <textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-amber-600">Private Evaluator Comments (Hidden from Student)</span>
                <textarea rows={3} value={privateNotes} onChange={(e) => setPrivateNotes(e.target.value)} className="w-full p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-800" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Final Marks (of {selected.totalMarks})</span>
                <input type="number" step="0.5" min={0} max={selected.totalMarks} value={overrideMarks} onChange={(e) => setOverrideMarks(e.target.value)} className="w-40 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setSelected(null)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">Close</button>
              <button type="button" disabled={saving} onClick={() => handleSaveReview(false)} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50">
                Save Notes
              </button>
              <button type="button" disabled={saving} onClick={() => handleSaveReview(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-50">
                <CheckCircle2 className="w-4 h-4" /> Save &amp; Release Result
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
