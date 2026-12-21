import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
  Shield,
  ArrowLeft,
} from 'lucide-react';
import { cn } from '../../utils/cn';

export default function EvaluatorLayout() {
  const location = useLocation();
  const base = '/evaluator/coding-assessments';

  const tabs = [
    { name: 'Overview', to: base, icon: LayoutDashboard, exact: true },
    { name: 'Question Bank', to: `${base}/questions`, icon: BookOpen },
    { name: 'Assessments', to: `${base}/assessments`, icon: ClipboardCheck },
    { name: 'Submissions', to: `${base}/submissions`, icon: FileCheck2 },
    { name: 'Groups & Certs', to: `${base}/groups`, icon: Shield },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <div className="bg-slate-950 text-white border-b-2 border-amber-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/dashboard" className="text-slate-400 hover:text-amber-400 inline-flex items-center gap-1 text-xs font-semibold">
              <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
            </Link>
            <span className="text-slate-700">|</span>
            <span className="text-sm font-bold text-amber-400 uppercase tracking-wider">Evaluator Studio</span>
          </div>
          <nav className="flex items-center gap-1 overflow-x-auto">
            {tabs.map((t) => {
              const active = t.exact ? location.pathname === t.to : location.pathname.startsWith(t.to);
              return (
                <Link
                  key={t.to}
                  to={t.to}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap',
                    active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                  )}
                >
                  <t.icon className="w-3.5 h-3.5" />
                  {t.name}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Outlet />
      </main>
    </div>
  );
}
