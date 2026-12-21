import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Clock, Award, ArrowRight, PlayCircle } from 'lucide-react';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { useAuth } from '../../contexts/AuthContext';
import { listAssessments, listUserAttempts } from '../../lib/coding/codingService';
import {
  formatTimestamp,
  getDifficultyBadge,
  getStatusBadge,
} from '../../lib/coding/constants';
import type { AssessmentAttempt, CodingAssessment } from '../../types/coding';

export default function ExamsListPage() {
  const { userProfile, currentUser } = useAuth();
  const [assessments, setAssessments] = useState<CodingAssessment[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'scheduled' | 'completed'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = userProfile?.uid || currentUser?.uid;
    Promise.all([
      listAssessments(true),
      uid ? listUserAttempts(uid) : Promise.resolve([]),
    ])
      .then(([aList, attList]) => {
        setAssessments(aList);
        setAttempts(attList);
      })
      .finally(() => setLoading(false));
  }, [userProfile?.uid, currentUser?.uid]);

  const filtered = assessments.filter((a) => (filter === 'all' ? true : a.status === filter));

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <CodingSubNav />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Python Coding Assessments</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              View active, scheduled, and completed examinations assigned to you.
            </p>
          </div>
          <div className="flex gap-1 bg-white dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-800 w-fit">
            {(['all', 'active', 'scheduled', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                  filter === tab
                    ? 'bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-44 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filtered.map((a) => {
              const myAttempts = attempts.filter((t) => t.assessmentId === a.id);
              const inProgress = myAttempts.find((t) => t.status === 'in_progress');
              const remainingAttempts = Math.max(0, (a.maxAttempts || 1) - myAttempts.length);

              return (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4 shadow-xs hover:border-amber-500 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${getStatusBadge(a.status)}`}>
                        {a.status}
                      </span>
                      <span className={`text-[10px] font-semibold capitalize px-2.5 py-0.5 rounded-full ${getDifficultyBadge(a.difficulty)}`}>
                        {a.difficulty}
                      </span>
                      {a.enableCertificate && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          <Award className="w-3 h-3" /> Certificate Eligible
                        </span>
                      )}
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">{a.title}</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{a.description}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                        <p className="text-slate-500">Duration</p>
                        <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1 mt-0.5">
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          {a.durationMinutes} min
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                        <p className="text-slate-500">Marks</p>
                        <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                          {a.totalMarks} (Pass: {a.passingMarks})
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5">
                        <p className="text-slate-500">Attempts</p>
                        <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                          {myAttempts.length} / {a.maxAttempts || 1}
                        </p>
                      </div>
                    </div>
                    {(a.startAt || a.endAt) && (
                      <p className="text-[11px] text-slate-500">
                        Window: {a.startAt ? formatTimestamp(a.startAt) : 'Anytime'} &rarr; {a.endAt ? formatTimestamp(a.endAt) : 'Open'}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-500">{a.questions?.length || 0} questions</span>
                    {a.status === 'active' && a.id && (inProgress || remainingAttempts > 0) ? (
                      <Link
                        to={`/coding-assessment/exams/${a.id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
                      >
                        <PlayCircle className="w-4 h-4" />
                        {inProgress ? 'Continue Exam' : 'Start Exam'}
                      </Link>
                    ) : (
                      <Link
                        to={`/coding-assessment/exams/${a.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-amber-600"
                      >
                        View Details <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
            <ClipboardCheck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-slate-900 dark:text-white">No assessments available</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Check back later or contact your mentor/administrator to be assigned to an assessment.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
