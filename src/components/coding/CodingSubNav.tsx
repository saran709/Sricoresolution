import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Code2,
  BookOpen,
  ClipboardCheck,
  Award,
  BarChart3,
  Trophy,
  Terminal,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useAuth } from '../../contexts/AuthContext';
import { canManageCodingAssessments, isAdminRole } from '../../lib/coding/constants';

export function CodingSubNav() {
  const location = useLocation();
  const { userProfile } = useAuth();
  const isEvaluator = canManageCodingAssessments(userProfile?.role);
  const isAdmin = isAdminRole(userProfile?.role);

  const links = [
    { name: 'Overview', to: '/coding-assessment', icon: Code2, exact: true },
    { name: 'My Dashboard', to: '/coding-assessment/dashboard', icon: LayoutDashboard },
    { name: 'My Exams', to: '/coding-assessment/exams', icon: ClipboardCheck },
    { name: 'Practice', to: '/coding-assessment/practice', icon: BookOpen },
    { name: 'Python Editor', to: '/coding-assessment/editor', icon: Terminal },
    { name: 'Results', to: '/coding-assessment/results', icon: BarChart3 },
    { name: 'Certificates', to: '/coding-assessment/certificates', icon: Award },
    { name: 'Leaderboard', to: '/coding-assessment/leaderboard', icon: Trophy },
  ];

  return (
    <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 py-2 overflow-x-auto no-scrollbar">
          <nav className="flex items-center gap-1 min-w-max">
            {links.map((item) => {
              const isActive = item.exact
                ? location.pathname === item.to
                : location.pathname === item.to || location.pathname.startsWith(item.to + '/');
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap',
                    isActive
                      ? 'bg-slate-900 text-amber-400 dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  )}
                >
                  <item.icon className="w-3.5 h-3.5" />
                  {item.name}
                </Link>
              );
            })}
          </nav>

          {(isEvaluator || isAdmin) && (
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={isAdmin ? '/admin/coding-assessments' : '/evaluator/coding-assessments'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800 whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {isAdmin ? 'Admin Console' : 'Evaluator Studio'}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
