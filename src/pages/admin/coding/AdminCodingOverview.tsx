import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ClipboardCheck,
  BookOpen,
  Users,
  FileCheck2,
  Award,
  TrendingUp,
  CheckCircle2,
  Shield,
  Settings,
  ArrowRight,
  Save,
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
import { ExecutionStatusBanner } from '../../../components/coding/ExecutionStatusBanner';
import { useAuth } from '../../../contexts/AuthContext';
import {
  fetchCodingBackendStatus,
  getPlatformConfig,
  listAllCertificates,
  listAllResults,
  listAllSubmissions,
  listAssessments,
  listQuestions,
  savePlatformConfig,
  type BackendCodingStatus,
} from '../../../lib/coding/codingService';
import { isAdminRole } from '../../../lib/coding/constants';
import type {
  AssessmentCertificate,
  AssessmentResult,
  AssessmentSubmission,
  CodingAssessment,
  CodingPlatformConfig,
  CodingQuestion,
} from '../../../types/coding';

export default function AdminCodingOverview() {
  const { userProfile, currentUser } = useAuth();
  const location = useLocation();
  const basePath = location.pathname.startsWith('/evaluator')
    ? '/evaluator/coding-assessments'
    : '/admin/coding-assessments';
  const isAdmin = isAdminRole(userProfile?.role);

  const [questions, setQuestions] = useState<CodingQuestion[]>([]);
  const [assessments, setAssessments] = useState<CodingAssessment[]>([]);
  const [submissions, setSubmissions] = useState<AssessmentSubmission[]>([]);
  const [results, setResults] = useState<AssessmentResult[]>([]);
  const [certificates, setCertificates] = useState<AssessmentCertificate[]>([]);
  const [backendStatus, setBackendStatus] = useState<BackendCodingStatus | null>(null);
  const [config, setConfig] = useState<CodingPlatformConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCodingBackendStatus().then(setBackendStatus);
    Promise.allSettled([
      listQuestions(),
      listAssessments(false),
      listAllSubmissions(300),
      listAllResults(300),
      listAllCertificates(),
      getPlatformConfig(),
    ])
      .then(([qR, aR, sR, rR, cR, cfgR]) => {
        if (qR.status === 'fulfilled') setQuestions(qR.value);
        if (aR.status === 'fulfilled') setAssessments(aR.value);
        if (sR.status === 'fulfilled') setSubmissions(sR.value);
        if (rR.status === 'fulfilled') setResults(rR.value);
        if (cR.status === 'fulfilled') setCertificates(cR.value);
        if (cfgR.status === 'fulfilled') setConfig(cfgR.value);
      })
      .finally(() => setLoading(false));
  }, []);

  const stats = useMemo(() => {
    const activeExams = assessments.filter((a) => a.status === 'active').length;
    const completedExams = assessments.filter((a) => a.status === 'completed').length;
    const participants = new Set(submissions.map((s) => s.userId)).size;
    const passed = results.filter((r) => r.passed).length;
    const passRate = results.length > 0 ? (passed / results.length) * 100 : 0;
    const avgScore =
      results.length > 0
        ? results.reduce((sum, r) => sum + (r.percentage || 0), 0) / results.length
        : 0;

    // Score distribution chart
    const buckets = [
      { range: '0-20%', count: 0 },
      { range: '21-40%', count: 0 },
      { range: '41-60%', count: 0 },
      { range: '61-80%', count: 0 },
      { range: '81-100%', count: 0 },
    ];
    for (const r of results) {
      const p = r.percentage || 0;
      if (p <= 20) buckets[0].count++;
      else if (p <= 40) buckets[1].count++;
      else if (p <= 60) buckets[2].count++;
      else if (p <= 80) buckets[3].count++;
      else buckets[4].count++;
    }

    return {
      activeExams,
      completedExams,
      participants,
      passRate,
      avgScore,
      buckets,
    };
  }, [assessments, submissions, results]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSavingConfig(true);
    setConfigMsg('');
    try {
      await savePlatformConfig(config, userProfile?.uid || currentUser?.uid || '');
      setConfigMsg('Settings saved successfully.');
    } catch (err: any) {
      setConfigMsg(err?.message || 'Failed to save settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const kpis = [
    { label: 'Total Assessments', value: assessments.length, icon: ClipboardCheck, color: 'bg-slate-900 text-amber-400' },
    { label: 'Active Exams', value: stats.activeExams, icon: TrendingUp, color: 'bg-emerald-600 text-white' },
    { label: 'Completed Exams', value: stats.completedExams, icon: CheckCircle2, color: 'bg-amber-500 text-slate-950' },
    { label: 'Question Bank', value: questions.length, icon: BookOpen, color: 'bg-blue-600 text-white' },
    { label: 'Participants', value: stats.participants, icon: Users, color: 'bg-indigo-600 text-white' },
    { label: 'Submissions', value: submissions.length, icon: FileCheck2, color: 'bg-purple-600 text-white' },
    { label: 'Pass Rate', value: `${stats.passRate.toFixed(1)}%`, icon: CheckCircle2, color: 'bg-teal-600 text-white' },
    { label: 'Average Score', value: `${stats.avgScore.toFixed(1)}%`, icon: Award, color: 'bg-rose-600 text-white' },
  ];

  const navCards = [
    { title: 'Question Bank', desc: 'Create & manage MCQs, output prediction, debugging, and coding challenges with hidden tests.', to: `${basePath}/questions`, icon: BookOpen },
    { title: 'Assessments', desc: 'Configure exams, durations, marks, randomization, certificate criteria, and assign to cohorts.', to: `${basePath}/assessments`, icon: ClipboardCheck },
    { title: 'Submissions & Grading', desc: 'Inspect candidate code, test-case results, add evaluator feedback, and release results.', to: `${basePath}/submissions`, icon: FileCheck2 },
    { title: 'Groups & Certificates', desc: 'Manage intern batches, training groups, certificate revocation, and audit logs.', to: `${basePath}/groups`, icon: Shield },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Python Coding Assessment Management
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Analytics, question bank, exams, submissions, certificates, and security configuration.
          </p>
        </div>
        <Link
          to="/coding-assessment/editor"
          className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-bold transition-colors"
        >
          Open Python IDE
        </Link>
      </div>

      <ExecutionStatusBanner status={backendStatus} />

      {/* KPIs */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((k) => (
            <div
              key={k.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3.5 shadow-xs"
            >
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${k.color}`}>
                <k.icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{k.value}</p>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{k.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Quick Action Modules */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {navCards.map((c) => (
          <Link
            key={c.title}
            to={c.to}
            className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-amber-500 transition-colors flex items-start gap-4"
          >
            <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 flex items-center justify-center shrink-0">
              <c.icon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                {c.title}
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-500 group-hover:translate-x-1 transition-all" />
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{c.desc}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Analytics + Platform Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="font-bold text-slate-900 dark:text-white mb-1">Score Distribution</h2>
          <p className="text-xs text-slate-500 mb-4">
            Across {results.length} evaluated results &bull; {certificates.length} certificates issued
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.buckets}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {isAdmin && config && (
          <form
            onSubmit={handleSaveConfig}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-amber-500" /> Platform Configuration
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-600 dark:text-slate-400">Default Time Limit (s)</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={config.defaultTimeLimitSeconds}
                  onChange={(e) => setConfig({ ...config, defaultTimeLimitSeconds: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-600 dark:text-slate-400">Memory Limit (MB)</span>
                <input
                  type="number"
                  min={32}
                  max={512}
                  value={config.defaultMemoryLimitMb}
                  onChange={(e) => setConfig({ ...config, defaultMemoryLimitMb: Number(e.target.value) })}
                  className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Certificate Signer Name</span>
              <input
                type="text"
                value={config.defaultSignerName}
                onChange={(e) => setConfig({ ...config, defaultSignerName: e.target.value })}
                className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Certificate Signer Title</span>
              <input
                type="text"
                value={config.defaultSignerTitle}
                onChange={(e) => setConfig({ ...config, defaultSignerTitle: e.target.value })}
                className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-emerald-600">{configMsg}</span>
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingConfig ? 'Saving...' : 'Save Config'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
