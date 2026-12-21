import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Code2,
  Terminal,
  ClipboardCheck,
  Award,
  BarChart3,
  BookOpen,
  ShieldCheck,
  ArrowRight,
  Cpu,
  Clock,
  Lock,
  Trophy,
} from 'lucide-react';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { ExecutionStatusBanner } from '../../components/coding/ExecutionStatusBanner';
import { fetchCodingBackendStatus, type BackendCodingStatus } from '../../lib/coding/codingService';
import { useAuth } from '../../contexts/AuthContext';
import { canManageCodingAssessments } from '../../lib/coding/constants';

export default function CodingHome() {
  const { currentUser, userProfile } = useAuth();
  const [backendStatus, setBackendStatus] = useState<BackendCodingStatus | null>(null);
  const isEvaluator = canManageCodingAssessments(userProfile?.role);

  useEffect(() => {
    fetchCodingBackendStatus().then(setBackendStatus);
  }, []);

  const features = [
    {
      title: 'Online Python 3 IDE',
      desc: 'Full Monaco editor with syntax highlighting, auto-indentation, themes, starter templates, stdin, and instant sandboxed execution.',
      icon: Terminal,
      to: '/coding-assessment/editor',
      cta: 'Open Editor',
    },
    {
      title: 'Timed Technical Exams',
      desc: 'Server-authoritative countdown timers, autosave, attempt limits, disconnect recovery, and secure hidden test evaluation.',
      icon: ClipboardCheck,
      to: '/coding-assessment/exams',
      cta: 'View Exams',
    },
    {
      title: 'Practice Question Bank',
      desc: 'Sharpen skills across 14 Python topics, from variables and loops to OOP, recursion, exception handling, and algorithms.',
      icon: BookOpen,
      to: '/coding-assessment/practice',
      cta: 'Start Practicing',
    },
    {
      title: 'Analytics & PDF Reports',
      desc: 'Detailed question-by-question breakdown, topic accuracy charts, evaluator feedback, and downloadable PDF scorecards.',
      icon: BarChart3,
      to: '/coding-assessment/results',
      cta: 'View Results',
    },
    {
      title: 'Verified Certificates',
      desc: 'Earn Sri Core Solutions Python certification upon passing eligible assessments, complete with QR code verification.',
      icon: Award,
      to: '/coding-assessment/certificates',
      cta: 'My Certificates',
    },
    {
      title: 'Candidate Leaderboard',
      desc: 'Compare performance across completed Python assessments and track your technical progression.',
      icon: Trophy,
      to: '/coding-assessment/leaderboard',
      cta: 'View Rankings',
    },
  ];

  const useCases = [
    'Internship Recruitment Assessments',
    'Student Technical Examinations',
    'Programming Skill Evaluations',
    'Internal Employee Assessments',
    'Technical Training Programs',
    'Python Certification Assessments',
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <CodingSubNav />

      {/* Hero Section */}
      <section className="bg-slate-950 text-white border-b-4 border-amber-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-400 text-xs font-bold uppercase tracking-wider">
                <Code2 className="w-3.5 h-3.5" />
                Sri Core Solutions &bull; Python Assessment Platform
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                Real-World <span className="text-amber-400">Python Coding</span> Examinations &amp; Evaluation
              </h1>
              <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
                Write, execute, test, and submit Python 3 programs in a secure, sandboxed assessment environment built for recruitment, internships, training cohorts, and certifications.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  to={currentUser ? '/coding-assessment/dashboard' : '/login'}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors shadow-lg shadow-amber-500/20"
                >
                  {currentUser ? 'Go to My Dashboard' : 'Sign In to Start'}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/coding-assessment/editor"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm border border-slate-700 transition-colors"
                >
                  <Terminal className="w-4 h-4 text-amber-400" />
                  Launch Python IDE
                </Link>
                {isEvaluator && (
                  <Link
                    to="/evaluator/coding-assessments"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/10 hover:bg-white/15 text-amber-300 font-semibold text-sm border border-amber-500/30 transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Evaluator Studio
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Platform Architecture</span>
                  <div className="flex gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  </div>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex items-start gap-3">
                    <Cpu className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white">Isolated Sandbox Execution</p>
                      <p className="text-xs text-slate-400">Pluggable Judge0 / Piston adapter with strict CPU, memory, and network restrictions.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white">Protected Hidden Test Cases</p>
                      <p className="text-xs text-slate-400">Private test suites &amp; answer keys live in evaluator-only Firestore collections.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white">Server-Authoritative Timing &amp; Scoring</p>
                      <p className="text-xs text-slate-400">Start/expiry timestamps, attempt limits, and final scores are validated server-side.</p>
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-800">
                  <ExecutionStatusBanner status={backendStatus} compact />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
        <ExecutionStatusBanner status={backendStatus} />

        {/* Modules Grid */}
        <div>
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Assessment Modules</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Everything candidates, interns, evaluators, and administrators need in one unified workspace.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => (
              <Link
                key={f.title}
                to={f.to}
                className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 hover:border-amber-500 dark:hover:border-amber-500 transition-all shadow-xs hover:shadow-md flex flex-col justify-between"
              >
                <div>
                  <div className="w-11 h-11 rounded-lg bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                    <f.icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{f.title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.desc}</p>
                </div>
                <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-600 dark:text-amber-400 group-hover:gap-2.5 transition-all">
                  {f.cta}
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Use Cases Strip */}
        <div className="rounded-2xl bg-slate-900 text-white p-8 border border-slate-800">
          <h2 className="text-xl font-bold mb-4">Built for Every Technical Evaluation Workflow</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {useCases.map((uc) => (
              <div
                key={uc}
                className="flex items-center gap-2.5 rounded-lg bg-slate-800/80 border border-slate-700 px-4 py-3 text-sm font-medium"
              >
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                {uc}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
