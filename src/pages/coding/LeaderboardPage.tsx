import React, { useEffect, useState } from 'react';
import { Trophy, Medal } from 'lucide-react';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { useAuth } from '../../contexts/AuthContext';
import { listAllResults, listUserResults } from '../../lib/coding/codingService';
import { canManageCodingAssessments } from '../../lib/coding/constants';
import type { AssessmentResult } from '../../types/coding';

interface LeaderRow {
  userId: string;
  name: string;
  avgPercentage: number;
  bestPercentage: number;
  assessmentsCount: number;
  totalMarksEarned: number;
}

export default function LeaderboardPage() {
  const { userProfile, currentUser } = useAuth();
  const [rows, setRows] = useState<LeaderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [scopeNote, setScopeNote] = useState('');

  useEffect(() => {
    const uid = userProfile?.uid || currentUser?.uid;
    const isEval = canManageCodingAssessments(userProfile?.role);

    const load = async () => {
      try {
        let data: AssessmentResult[] = [];
        if (isEval) {
          data = (await listAllResults(300)).filter((r) => r.released);
          setScopeNote('Showing all released candidate results (Evaluator/Admin view).');
        } else if (uid) {
          data = await listUserResults(uid);
          setScopeNote('For student privacy, Firestore rules restrict direct reads to your own released results.');
        }

        const map = new Map<string, { name: string; pcts: number[]; marks: number }>();
        for (const r of data) {
          const prev = map.get(r.userId) || { name: r.userName || 'Candidate', pcts: [], marks: 0 };
          prev.pcts.push(r.percentage || 0);
          prev.marks += r.marksObtained || 0;
          map.set(r.userId, prev);
        }

        const computed: LeaderRow[] = Array.from(map.entries())
          .map(([userId, info]) => ({
            userId,
            name: info.name,
            avgPercentage: info.pcts.reduce((a, b) => a + b, 0) / info.pcts.length,
            bestPercentage: Math.max(...info.pcts),
            assessmentsCount: info.pcts.length,
            totalMarksEarned: Math.round(info.marks * 100) / 100,
          }))
          .sort((a, b) => b.avgPercentage - a.avgPercentage || b.totalMarksEarned - a.totalMarksEarned);

        setRows(computed);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [userProfile?.uid, userProfile?.role, currentUser?.uid]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <CodingSubNav />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Assessment Leaderboard</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{scopeNote}</p>
          </div>
        </div>

        {loading ? (
          <div className="h-48 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        ) : rows.length > 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-900 text-amber-400 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3">Rank</th>
                  <th className="px-5 py-3">Candidate</th>
                  <th className="px-5 py-3">Assessments</th>
                  <th className="px-5 py-3">Best Score</th>
                  <th className="px-5 py-3">Avg Score</th>
                  <th className="px-5 py-3 text-right">Total Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((row, idx) => (
                  <tr key={row.userId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-extrabold text-slate-900 dark:text-white">
                      {idx < 3 ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Medal className="w-4 h-4" /> #{idx + 1}
                        </span>
                      ) : (
                        `#${idx + 1}`
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">{row.name}</td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">{row.assessmentsCount}</td>
                    <td className="px-5 py-3.5 font-semibold text-emerald-600">{row.bestPercentage.toFixed(1)}%</td>
                    <td className="px-5 py-3.5 font-bold text-amber-600 dark:text-amber-400">{row.avgPercentage.toFixed(1)}%</td>
                    <td className="px-5 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {row.totalMarksEarned}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500">
            No released leaderboard entries yet.
          </div>
        )}
      </div>
    </div>
  );
}
