import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardCheck,
  Award,
  TrendingUp,
  CheckCircle2,
  Clock,
  Target,
  BookOpen,
  ArrowRight,
  Terminal,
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
import { ExecutionStatusBanner } from '../../components/coding/ExecutionStatusBanner';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchCodingBackendStatus,
  listAssessments,
  listUserAttempts,
  listUserCertificates,
  listUserResults,
  listUserSubmissions,
  type BackendCodingStatus,
} from '../../lib/coding/codingService';
import {
  formatDateOnly,
  getDifficultyBadge,
  getExecutionStatusBadge,
  getStatusBadge,
} from '../../lib/coding/constants';
import type {
  AssessmentAttempt,
  AssessmentCertificate,
  AssessmentResult,
  AssessmentSubmission,
  CodingAssessment,
} from '../../types/coding';

export default function StudentCodingDashboard() {
  const { userProfile, currentUser } = useAuth();
  const [assessments, setAssessments] = useState<CodingAssessment[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [submissions, setSubmissions] = useState<AssessmentSubmission[]>([]);
  const [results, setResults] = useState<AssessmentResult[]>([]);
  const [certificates, setCertificates] = useState<AssessmentCertificate[]>([]);
  const [backendStatus, setBackendStatus] = useState<BackendCodingStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCodingBackendStatus().then(setBackendStatus);
  }, []);

  useEffect(() => {
    const uid = userProfile?.uid || currentUser?.uid;
    if (!uid) return;

    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [aRes, attRes, subRes, rRes, cRes] = await Promise.allSettled([
          listAssessments(true),
          listUserAttempts(uid),
          listUserSubmissions(uid),
          listUserResults(uid),
          listUserCertificates(uid),
        ]);
        if (!active) return;
        if (aRes.status === 'fulfilled') setAssessments(aRes.value);
        if (attRes.status === 'fulfilled') setAttempts(attRes.value);
        if (subRes.status === 'fulfilled') setSubmissions(subRes.value);
        if (rRes.status === 'fulfilled') setResults(rRes.value);
        if (cRes.status === 'fulfilled') setCertificates(cRes.value);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [userProfile?.uid, currentUser?.uid]);

  const metrics = useMemo(() => {
    const completedIds = new Set(results.map((r) => r.assessmentId));
    const activeExams = assessments.filter((a) => a.status === 'active');
    const upcomingExams = assessments.filter((a) => a.status === 'scheduled');
    const pendingExams = activeExams.filter((a) => a.id && !completedIds.has(a.id));

    const avgScore =
      results.length > 0
        ? results.reduce((sum, r) => sum + (r.percentage || 0), 0) / results.length
        : 0;
    const highestScore =
      results.length > 0 ? Math.max(...results.map((r) => r.percentage || 0)) : 0;
    const passedCount = results.filter((r) => r.passed).length;
    const successRate = results.length > 0 ? (passedCount / results.length) * 100 : 0;

    // Aggregate topic performance
    const topicAgg = new Map<string, { earned: number; max: number }>();
    for (const r of results) {
      for (const tp of r.topicPerformance || []) {
        const prev = topicAgg.get(tp.topic) || { earned: 0, max: 0 };
        prev.earned += tp.marksObtained;
        prev.max += tp.maxMarks;
        topicAgg.set(tp.topic, prev);
      }
    }
    const skillChartData = Array.from(topicAgg.entries())
      .map(([topic, vals]) => ({
        topic: topic.length > 18 ? topic.slice(0, 16) + '…' : topic,
        accuracy: vals.max > 0 ? Math.round((vals.earned / vals.max) * 100) : 0,
      }))
      .slice(0, 8);

    return {
      activeExams,
      upcomingExams,
      pendingExams,
      avgScore,
      highestScore,
      successRate,
      skillChartData,
    };
  }, [assessments, results]);

  const kpis = [
    { label: 'Average Score', value: `${metrics.avgScore.toFixed(1)}%`, icon: TrendingUp, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50' },
    { label: 'Highest Score', value: `${metrics.highestScore.toFixed(1)}%`, icon: Target, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50' },
    { label: 'Attempts', value: String(attempts.length), icon: ClipboardCheck, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50' },
    { label: 'Success Rate', value: `${metrics.successRate.toFixed(0)}%`, icon: CheckCircle2, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50' },
    { label: 'Pending Exams', value: String(metrics.pendingExams.length), icon: Clock, color: 'text-orange-600 bg-orange-50 dark:bg-orange-950/50' },
    { label: 'Certificates', value: String(certificates.length), icon: Award, color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/50' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <CodingSubNav />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Welcome Banner */}
        <div className="rounded-2xl bg-slate-900 text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 border-amber-500">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Coding Assessment Dashboard
            </p>
            <h1 className="text-2xl font-bold mt-1">
              Welcome back, {userProfile?.firstName || currentUser?.email?.split('@')[0] || 'Developer'}
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Track your Python assessments, practice progress, evaluation results, and earned certificates.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/coding-assessment/practice"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold transition-colors"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              Practice Python
            </Link>
            <Link
              to="/coding-assessment/editor"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold transition-colors"
            >
              <Terminal className="w-4 h-4" />
              Open IDE
            </Link>
          </div>
        </div>

        <ExecutionStatusBanner status={backendStatus} />

        {/* KPI Cards */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {kpis.map((k) => (
              <div
                key={k.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
              >
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${k.color}`}>
                  <k.icon className="w-4 h-4" />
                </div>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{k.value}</p>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">{k.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Active / Pending Assessments + Skill Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-bold text-slate-900 dark:text-white">Available &amp; Upcoming Assessments</h2>
              <Link to="/coding-assessment/exams" className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1">
                View All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {assessments.slice(0, 5).length > 0 ? (
                assessments.slice(0, 5).map((a) => (
                  <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-slate-900 dark:text-white">{a.title}</h3>
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getStatusBadge(a.status)}`}>
                          {a.status}
                        </span>
                        <span className={`text-[10px] font-semibold capitalize px-2 py-0.5 rounded-full ${getDifficultyBadge(a.difficulty)}`}>
                          {a.difficulty}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {a.durationMinutes} mins &bull; {a.totalMarks} marks &bull; {a.questions?.length || 0} questions
                      </p>
                    </div>
                    {a.status === 'active' && a.id && (
                      <Link
                        to={`/coding-assessment/exams/${a.id}`}
                        className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-bold transition-colors whitespace-nowrap"
                      >
                        Start Exam
                      </Link>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No published assessments available yet. Use the Practice section or Python IDE to sharpen your skills.
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
            <h2 className="font-bold text-slate-900 dark:text-white mb-1">Topic Skill Profile</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Accuracy across evaluated Python topics</p>
            {metrics.skillChartData.length > 0 ? (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.skillChartData} layout="vertical" margin={{ left: 10, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="topic" type="category" width={100} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: any) => [`${val}%`, 'Accuracy']} />
                    <Bar dataKey="accuracy" fill="#f59e0b" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 min-h-[200px]">
                Complete an evaluated assessment to unlock your Python topic skill chart.
              </div>
            )}
          </div>
        </div>

        {/* Recent Submissions & Certificates */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-bold text-slate-900 dark:text-white">Recent Submissions</h2>
              <Link to="/coding-assessment/results" className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline">
                Results History
              </Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {submissions.slice(0, 5).length > 0 ? (
                submissions.slice(0, 5).map((s) => (
                  <div key={s.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{s.assessmentTitle}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Attempt #{s.attemptNumber} &bull; {formatDateOnly(s.submittedAt)}
                      </p>
                    </div>
                    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${getExecutionStatusBadge(s.overallStatus)}`}>
                      {s.overallStatus}
                    </span>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No submissions recorded yet.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-bold text-slate-900 dark:text-white">My Certificates</h2>
              <Link to="/coding-assessment/certificates" className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline">
                View All
              </Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {certificates.slice(0, 4).length > 0 ? (
                certificates.slice(0, 4).map((c) => (
                  <div key={c.certificateId} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.assessmentTitle}</p>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{c.certificateId}</p>
                    </div>
                    <Link
                      to={`/verify-certificate/${c.certificateId}`}
                      className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Verify
                    </Link>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No certificates issued yet. Pass an eligible certification assessment to earn one.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
