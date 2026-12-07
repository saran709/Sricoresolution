import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext';
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { ProjectTask, Attendance, LeaveRequest } from '../../../types';
import {
  AlertCircle,
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileBadge,
  FolderGit2,
  Github,
  Globe,
  GraduationCap,
  LogOut as CheckOutIcon,
  Megaphone,
  MessageSquare,
  Search,
  Target,
  Trash2,
  Video,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { ConfirmModal } from '../../../components/ui/ConfirmModal';
import {
  DriveLinkInput,
  sanitizeSafeHttpUrl,
  validateShareableLink,
} from '../../../components/ui/DriveLinkInput';
import { logActivity } from '../../../lib/activityLogger';
import { getLocalDateString } from '../../../lib/attendanceService';
import { exportInternshipCertificatePdf } from '../../../lib/pdfExportService';
import { OFFICIAL_JOB_OPENINGS } from '../../../data/careersData';
import { dashboardQueryKeys, useInternDashboard } from '../../../hooks/useDashboardQueries';
import { DashboardModuleSkeleton } from '../../../components/ui/DashboardSuspense';

type InternTab = 'overview' | 'assignments' | 'attendance' | 'feedback' | 'certificates';
const VALID_INTERN_TABS: InternTab[] = [
  'overview',
  'assignments',
  'attendance',
  'feedback',
  'certificates',
];

function formatDate(val: any): string {
  if (!val) return '—';
  if (typeof val?.toDate === 'function') return val.toDate().toLocaleDateString('en-IN');
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN');
}

export default function InternDashboard() {
  const { userProfile } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading: loading } = useInternDashboard(userProfile);

  const mentor = data?.mentor || null;
  const program = data?.program || null;
  const projects = data?.projects || [];
  const evaluations = data?.evaluations || [];
  const feedback = data?.feedback || [];
  const announcements = data?.announcements || [];
  const sessions = data?.sessions || [];
  const learningResources = data?.learningResources || [];

  const [localTasks, setLocalTasks] = useState<ProjectTask[] | null>(null);
  const [localAttendances, setLocalAttendances] = useState<Attendance[] | null>(null);
  const [localLeaves, setLocalLeaves] = useState<LeaveRequest[] | null>(null);

  const tasks = localTasks ?? (data?.tasks || []);
  const attendances = localAttendances ?? (data?.attendances || []);
  const leaveRequests = localLeaves ?? (data?.leaveRequests || []);

  const queryTab = searchParams.get('tab') as InternTab | null;
  const [activeTab, setActiveTabState] = useState<InternTab>(
    queryTab && VALID_INTERN_TABS.includes(queryTab) ? queryTab : 'overview'
  );

  // Filters
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('ALL');
  const [careerCategory, setCareerCategory] = useState('ALL');

  // Assignment submission state
  const [submittingTaskId, setSubmittingTaskId] = useState<string | null>(null);
  const [submittingWork, setSubmittingWork] = useState(false);
  const [submissionLink, setSubmissionLink] = useState('');
  const [openAccessConfirmed, setOpenAccessConfirmed] = useState(false);
  const [submissionNote, setSubmissionNote] = useState('');

  // Attendance & Leave state
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [cancelLeaveId, setCancelLeaveId] = useState<string | null>(null);
  const [cancellingLeave, setCancellingLeave] = useState(false);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (data?.tasks) setLocalTasks(data.tasks);
    if (data?.attendances) setLocalAttendances(data.attendances);
    if (data?.leaveRequests) setLocalLeaves(data.leaveRequests);
  }, [data?.tasks, data?.attendances, data?.leaveRequests]);

  useEffect(() => {
    if (queryTab && VALID_INTERN_TABS.includes(queryTab)) {
      setActiveTabState(queryTab);
    } else if (!queryTab) {
      setActiveTabState('overview');
    }
  }, [queryTab]);

  const setActiveTab = (tab: InternTab) => {
    setActiveTabState(tab);
    setSearchParams({ tab });
  };

  const refreshDashboard = () => {
    if (userProfile?.uid) {
      queryClient.invalidateQueries({
        queryKey: dashboardQueryKeys.internDashboard(
          userProfile.uid,
          userProfile.mentorId || userProfile.assignedMentorId,
          userProfile.programId
        ),
      });
    }
  };

  const todayStr = getLocalDateString();
  const todayRecord = attendances.find((a) => {
    const dStr = typeof a.date === 'string' ? a.date.slice(0, 10) : '';
    return dStr === todayStr;
  });

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      const matchesStatus = taskStatusFilter === 'ALL' || t.status === taskStatusFilter;
      const matchesQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q);
      return matchesStatus && matchesQ;
    });
  }, [tasks, taskSearch, taskStatusFilter]);

  const completedTasksCount = tasks.filter((t) => t.status === 'COMPLETED').length;
  const learningProgressPct =
    tasks.length > 0 ? Math.round((completedTasksCount / tasks.length) * 100) : 0;
  const avgScore = useMemo(() => {
    if (evaluations.length === 0) return null;
    const total = evaluations.reduce(
      (sum, ev) => sum + (ev.maxScore ? (ev.score / ev.maxScore) * 100 : ev.score),
      0
    );
    return Math.round(total / evaluations.length);
  }, [evaluations]);

  const certificateEligible =
    (tasks.length > 0 && completedTasksCount === tasks.length) ||
    userProfile?.internshipStatus === 'completed';

  const handleCheckInToday = async () => {
    if (!userProfile?.uid || todayRecord || checkingIn) return;
    setCheckingIn(true);
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const recordId = `${userProfile.uid}_${todayStr}`;
    const optimistic: Attendance = {
      id: recordId,
      userId: userProfile.uid,
      date: todayStr,
      status: 'present',
      checkIn: nowTime,
    };
    setLocalAttendances([optimistic, ...attendances]);

    try {
      await setDoc(
        doc(db, 'attendance', recordId),
        {
          userId: userProfile.uid,
          userName:
            `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
            userProfile.email,
          userEmail: userProfile.email,
          userRole: 'INTERN',
          date: todayStr,
          status: 'present',
          checkIn: nowTime,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setStatusBanner({ type: 'success', message: `Checked in for ${todayStr} at ${nowTime}.` });
      refreshDashboard();
    } catch (error) {
      console.error('Check-in failed:', error);
      setLocalAttendances(attendances);
      setStatusBanner({ type: 'error', message: 'Could not record check-in.' });
    } finally {
      setCheckingIn(false);
    }
  };

  const handleCheckOutToday = async () => {
    if (!userProfile?.uid || !todayRecord || todayRecord.checkOut || checkingOut) return;
    setCheckingOut(true);
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const recordId = todayRecord.id || `${userProfile.uid}_${todayStr}`;
    try {
      await setDoc(
        doc(db, 'attendance', recordId),
        {
          userId: userProfile.uid,
          date: todayStr,
          checkOut: nowTime,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setStatusBanner({ type: 'success', message: `Checked out at ${nowTime}.` });
      refreshDashboard();
    } catch (error) {
      console.error('Check-out failed:', error);
      setStatusBanner({ type: 'error', message: 'Could not record check-out.' });
    } finally {
      setCheckingOut(false);
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !leaveStart || !leaveEnd || !leaveReason.trim()) return;
    setSubmittingLeave(true);
    try {
      await addDoc(collection(db, 'leaveRequests'), {
        userId: userProfile.uid,
        userName:
          `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
          userProfile.email,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setLeaveStart('');
      setLeaveEnd('');
      setLeaveReason('');
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Leave request submitted for review.' });
    } catch (error) {
      console.error('Leave submit error:', error);
      setStatusBanner({ type: 'error', message: 'Failed to submit leave request.' });
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleCancelLeave = async () => {
    if (!cancelLeaveId) return;
    setCancellingLeave(true);
    try {
      await deleteDoc(doc(db, 'leaveRequests', cancelLeaveId));
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Pending leave request cancelled.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Could not cancel leave request.' });
    } finally {
      setCancellingLeave(false);
      setCancelLeaveId(null);
    }
  };

  const handleSubmitAssignment = async (taskId: string) => {
    setStatusBanner(null);

    const linkCheck = validateShareableLink(submissionLink);
    if (!linkCheck.isValid) {
      setStatusBanner({
        type: 'error',
        message: linkCheck.error || 'Please provide a valid Google Drive or GitHub link.',
      });
      return;
    }

    if (!openAccessConfirmed) {
      setStatusBanner({
        type: 'error',
        message: 'Confirm Open-to-View access before submitting.',
      });
      return;
    }

    const trimmedNote = submissionNote.trim();
    const combinedSubmission = trimmedNote
      ? `Deliverable Link: ${linkCheck.normalizedUrl}\n\nSummary: ${trimmedNote}`
      : `Deliverable Link: ${linkCheck.normalizedUrl}`;

    setSubmittingWork(true);
    try {
      await updateDoc(doc(db, 'projectTasks', taskId), {
        status: 'REVIEW',
        submissionUrl: linkCheck.normalizedUrl,
        submissionNote: combinedSubmission,
        submittedAt: serverTimestamp(),
      });

      if (userProfile?.uid) {
        void logActivity(
          'TASK_SUBMITTED',
          userProfile.uid,
          taskId,
          'task',
          `Intern submitted deliverable link for task ${taskId}`
        );
      }

      setSubmittingTaskId(null);
      setSubmissionLink('');
      setOpenAccessConfirmed(false);
      setSubmissionNote('');
      refreshDashboard();
      setStatusBanner({
        type: 'success',
        message: 'Assignment submitted for mentor evaluation.',
      });
    } catch (error) {
      console.error('Submit assignment failed:', error);
      setStatusBanner({ type: 'error', message: 'Failed to submit assignment.' });
    } finally {
      setSubmittingWork(false);
    }
  };

  if (loading) {
    return <DashboardModuleSkeleton variant="page" label="Loading student / intern workspace..." />;
  }

  const studentName =
    `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim() ||
    userProfile?.email ||
    'Student / Intern';

  const eligibleJobs = OFFICIAL_JOB_OPENINGS.filter(
    (job) => careerCategory === 'ALL' || job.category === careerCategory
  );

  return (
    <div className="space-y-6">
      {statusBanner && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs font-medium ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60 text-red-800 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
          <button type="button" onClick={() => setStatusBanner(null)} className="font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Student & Internship Header Strip */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#101828] text-[#F5B800] flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 dark:text-white text-base">
                  {program?.title || 'Internship & Technical Learning Track'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {program ? `${program.mode} · ${program.durationMonths} months` : 'Active Cohort'}
                  {mentor ? ` · Mentor: ${mentor.firstName} ${mentor.lastName}` : ' · Mentor Pending'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!todayRecord ? (
                <Button
                  size="sm"
                  isLoading={checkingIn}
                  onClick={handleCheckInToday}
                  className="bg-[#F5B800] hover:bg-[#dca500] text-[#101828] font-semibold border-0"
                >
                  Check In Today
                </Button>
              ) : !todayRecord.checkOut ? (
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={checkingOut}
                  onClick={handleCheckOutToday}
                  className="inline-flex items-center gap-1.5"
                >
                  <CheckOutIcon className="w-3.5 h-3.5" />
                  Check Out ({todayRecord.checkIn})
                </Button>
              ) : (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40">
                  Logged: {todayRecord.checkIn} – {todayRecord.checkOut}
                </span>
              )}

              {userProfile?.publicProfileEnabled && userProfile?.publicProfileSlug && (
                <Link
                  to={`/profile/${userProfile.publicProfileSlug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Globe className="w-3.5 h-3.5 text-amber-600" />
                  Public Profile
                </Link>
              )}
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase text-slate-500">Learning Progress</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {learningProgressPct}%
              </p>
              <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-[#F5B800] rounded-full"
                  style={{ width: `${learningProgressPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('assignments')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">Assignments</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {completedTasksCount}/{tasks.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">Completed milestones</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('feedback')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">Avg Evaluation</p>
              <p className="text-2xl font-bold text-emerald-600 tabular-nums mt-1.5">
                {avgScore !== null ? `${avgScore}%` : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1">{evaluations.length} graded</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('attendance')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">Attendance Logs</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {attendances.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {todayRecord ? 'Checked in today' : 'Pending today'}
              </p>
            </button>
          </div>

          {/* Upcoming Mentoring Sessions & Announcements */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <Video className="w-4 h-4 text-[#F5B800]" />
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Mentoring Sessions
                </h3>
              </div>
              {sessions.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sessions.slice(0, 4).map((s) => {
                    const safeMeet = sanitizeSafeHttpUrl(s.meetingUrl);
                    return (
                      <li key={s.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{s.title}</p>
                          <p className="text-slate-500">
                            {s.scheduledDate} · {s.scheduledTime}
                            {s.mentorName ? ` · ${s.mentorName}` : ''}
                          </p>
                        </div>
                        {safeMeet && (
                          <a
                            href={safeMeet}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F5B800] text-[#101828] font-semibold shrink-0"
                          >
                            Join
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="p-6 text-center text-xs text-slate-500">
                  No mentoring sessions scheduled yet.
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#F5B800]" />
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Cohort Announcements
                </h3>
              </div>
              {announcements.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {announcements.slice(0, 4).map((ann: any) => (
                    <li key={ann.id} className="p-4 space-y-1">
                      <div className="flex justify-between gap-2">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">
                          {ann.title}
                        </p>
                        <span className="text-xs text-slate-400">{formatDate(ann.createdAt)}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{ann.content}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-6 text-center text-xs text-slate-500">
                  No cohort announcements right now.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ASSIGNMENTS, LEARNING MODULES & TECHNICAL PROJECTS */}
      {activeTab === 'assignments' && (
        <div className="space-y-6">
          {/* Assignments */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Target className="w-4 h-4 text-[#F5B800]" />
                My Assignments ({tasks.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Search assignments..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <select
                  value={taskStatusFilter}
                  onChange={(e) => setTaskStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="REVIEW">In Review</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>
            </div>

            {filteredTasks.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTasks.map((task) => {
                  const safeRef = sanitizeSafeHttpUrl(task.referenceUrl);
                  const safeSub = sanitizeSafeHttpUrl(task.submissionUrl);
                  return (
                    <li key={task.id} className="p-6 space-y-3">
                      <div className="flex justify-between items-start gap-3">
                        <div>
                          <h3 className="font-semibold text-slate-900 dark:text-white">
                            {task.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {task.dueDate ? `Due ${formatDate(task.dueDate)} · ` : ''}
                            Priority: {task.priority || 'MEDIUM'}
                            {typeof task.score === 'number'
                              ? ` · Score: ${task.score}/${task.maxScore || 100}`
                              : ''}
                          </p>
                        </div>
                        <span className="text-xs font-semibold uppercase px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 shrink-0">
                          {task.status.replace('_', ' ')}
                        </span>
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                        {task.description}
                      </p>

                      {(safeRef || safeSub) && (
                        <div className="flex flex-wrap gap-4 text-xs font-semibold">
                          {safeRef && (
                            <a
                              href={safeRef}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Mentor Reference Material
                            </a>
                          )}
                          {safeSub && (
                            <a
                              href={safeSub}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              My Submitted Deliverable
                            </a>
                          )}
                        </div>
                      )}

                      {task.mentorFeedback && (
                        <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-900 dark:text-emerald-200">
                          <strong>Mentor Feedback:</strong> {task.mentorFeedback}
                        </div>
                      )}

                      {(task.status === 'TODO' || task.status === 'IN_PROGRESS') && (
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                          {submittingTaskId === task.id ? (
                            <div className="space-y-3">
                              <DriveLinkInput
                                label="GitHub Repo / Google Drive / Demo Link"
                                value={submissionLink}
                                onChange={setSubmissionLink}
                                accessConfirmed={openAccessConfirmed}
                                onAccessConfirmedChange={setOpenAccessConfirmed}
                                compact
                              />
                              <Textarea
                                label="Implementation Notes"
                                rows={2}
                                value={submissionNote}
                                onChange={(e) => setSubmissionNote(e.target.value)}
                                placeholder="Summarize what you built and include demo steps..."
                              />
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  isLoading={submittingWork}
                                  onClick={() => handleSubmitAssignment(task.id!)}
                                >
                                  Submit Deliverable
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setSubmittingTaskId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSubmittingTaskId(task.id!)}
                            >
                              Submit Assignment
                            </Button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="p-10 text-center text-sm text-slate-500">
                No assignments matching your filter.
              </div>
            )}
          </div>

          {/* Technical Projects & Learning Resources */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <FolderGit2 className="w-4 h-4 text-[#F5B800]" />
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Assigned Technical Projects ({projects.length})
                </h3>
              </div>
              {projects.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {projects.map((p) => {
                    const safeRepo = sanitizeSafeHttpUrl(p.repositoryUrl);
                    const safeDemo = sanitizeSafeHttpUrl(p.demoUrl);
                    return (
                      <li key={p.id} className="p-4 space-y-2">
                        <div className="flex justify-between gap-2">
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            {p.name || p.projectTitle}
                          </p>
                          <span className="text-xs uppercase text-slate-500">{p.status}</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{p.description}</p>
                        <div className="flex gap-3 text-xs font-semibold">
                          {safeRepo && (
                            <a
                              href={safeRepo}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:underline"
                            >
                              <Github className="w-3.5 h-3.5" /> GitHub Repo
                            </a>
                          )}
                          {safeDemo && (
                            <a
                              href={safeDemo}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> Live Demo
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="p-8 text-center text-xs text-slate-500">
                  No technical projects mapped yet. Add personal showcase projects in your Public Profile.
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#F5B800]" />
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Onboarding &amp; Learning Modules ({learningResources.length})
                </h3>
              </div>
              {learningResources.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                  {learningResources.map((docItem) => {
                    const safeUrl = sanitizeSafeHttpUrl(docItem.fileUrl);
                    return (
                      <li key={docItem.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {docItem.title}
                          </p>
                          <p className="text-slate-500 uppercase">{docItem.documentType}</p>
                        </div>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 hover:underline shrink-0"
                          >
                            Open <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="p-8 text-center text-xs text-slate-500">
                  Learning modules shared by your mentor will appear here.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ATTENDANCE & LEAVE */}
      {activeTab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Daily Attendance
                </h2>
                <p className="text-xs text-slate-500">{todayStr}</p>
              </div>
              <div className="flex gap-2">
                {!todayRecord ? (
                  <Button size="sm" isLoading={checkingIn} onClick={handleCheckInToday}>
                    Check In
                  </Button>
                ) : !todayRecord.checkOut ? (
                  <Button size="sm" variant="outline" isLoading={checkingOut} onClick={handleCheckOutToday}>
                    Check Out
                  </Button>
                ) : (
                  <span className="text-xs font-semibold text-emerald-600">Shift Complete</span>
                )}
              </div>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {attendances.length > 0 ? (
                attendances.slice(0, 20).map((att) => (
                  <div key={att.id} className="px-5 py-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {formatDate(att.date)}
                      </p>
                      <p className="text-slate-500">
                        In: {att.checkIn || '—'} · Out: {att.checkOut || 'Active'}
                      </p>
                    </div>
                    <span className="font-semibold uppercase px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                      {att.status}
                    </span>
                  </div>
                ))
              ) : (
                <p className="p-8 text-center text-xs text-slate-500">No attendance logged yet.</p>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
                Leave Requests
              </h2>
            </div>
            <form
              onSubmit={handleLeaveSubmit}
              className="p-5 space-y-3 border-b border-slate-100 dark:border-slate-800"
            >
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Start Date *"
                  type="date"
                  required
                  value={leaveStart}
                  onChange={(e) => setLeaveStart(e.target.value)}
                />
                <Input
                  label="End Date *"
                  type="date"
                  required
                  value={leaveEnd}
                  onChange={(e) => setLeaveEnd(e.target.value)}
                />
              </div>
              <Textarea
                label="Reason *"
                rows={2}
                required
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Academic exam, medical, or personal leave reason..."
              />
              <Button type="submit" size="sm" isLoading={submittingLeave}>
                Submit Leave Request
              </Button>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {leaveRequests.length > 0 ? (
                leaveRequests.map((lr) => (
                  <div key={lr.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {String(lr.startDate)} → {String(lr.endDate)}
                      </p>
                      <p className="text-slate-500">{lr.reason}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {lr.status}
                      </span>
                      {lr.status === 'pending' && lr.id && (
                        <button
                          type="button"
                          onClick={() => setCancelLeaveId(lr.id!)}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="p-6 text-center text-xs text-slate-500">No leave requests submitted.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FEEDBACK & EVALUATIONS */}
      {activeTab === 'feedback' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Award className="w-4 h-4 text-[#F5B800]" />
              <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
                Assignment Evaluations &amp; Marks ({evaluations.length})
              </h2>
            </div>
            {evaluations.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {evaluations.map((ev) => (
                  <li key={ev.id} className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">
                          {ev.taskTitle || ev.period || 'Mentor Evaluation'}
                        </p>
                        <p className="text-xs text-slate-500">
                          Evaluated by {ev.evaluatorName || 'Mentor'} · {formatDate(ev.createdAt)}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                        {ev.score}/{ev.maxScore}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {ev.feedback}
                    </p>
                  </li>
                ))}
              </ul>
            ) : feedback.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {feedback.map((fb) => (
                  <li key={fb.id} className="p-5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-amber-600" />
                        {fb.action.replace('_', ' ')}
                      </span>
                      <span className="text-xs text-slate-400">{formatDate(fb.timestamp)}</span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 pl-6">{fb.details}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-10 text-center text-sm text-slate-500">
                No mentor evaluations recorded yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* CERTIFICATES, ACHIEVEMENTS & ELIGIBLE CAREERS */}
      {activeTab === 'certificates' && (
        <div className="space-y-6">
          {/* Certificate Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="p-3.5 rounded-xl bg-[#101828] text-[#F5B800] shrink-0">
                <FileBadge className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="font-bold text-slate-900 dark:text-white text-base">
                  Internship Completion Certificate
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl">
                  {certificateEligible
                    ? 'All required internship milestones have been verified. Download your official Sri Core Solutions completion certificate below.'
                    : `Complete all assigned milestones (${completedTasksCount}/${tasks.length} approved) to unlock your verified completion certificate.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              {certificateEligible ? (
                <Button
                  size="sm"
                  onClick={() =>
                    exportInternshipCertificatePdf({
                      internName: studentName,
                      programTitle: program?.title || 'Sri Core Solutions Engineering Internship',
                      mentorName: mentor ? `${mentor.firstName} ${mentor.lastName}` : undefined,
                      completedTasksCount,
                      certificateId: `SCS-INT-${(userProfile?.uid || 'CERT').slice(0, 8).toUpperCase()}`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 bg-[#F5B800] hover:bg-[#dca500] text-[#101828] font-semibold border-0"
                >
                  <Download className="w-4 h-4" />
                  Download Certificate PDF
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setActiveTab('assignments')}>
                  View Remaining Tasks
                </Button>
              )}
              <Link to="/dashboard?tab=profile">
                <Button size="sm" variant="outline">
                  Update Skills &amp; Achievements
                </Button>
              </Link>
            </div>
          </div>

          {/* Career Development & Eligible Job Opportunities */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-[#F5B800]" />
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Career Development &amp; Eligible Job Opportunities
                </h3>
              </div>
              <select
                value={careerCategory}
                onChange={(e) => setCareerCategory(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="ALL">All Departments</option>
                <option value="Software & Engineering">Software &amp; Engineering</option>
                <option value="Hardware & IoT">Hardware &amp; IoT</option>
                <option value="AI & Machine Learning">AI &amp; Machine Learning</option>
                <option value="Design & Creative">Design &amp; Creative</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
              {eligibleJobs.map((job) => (
                <div
                  key={job.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                        {job.title}
                      </h4>
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                        {job.type}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {job.department} · {job.location} · {job.experience}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 line-clamp-2">
                      {job.overview}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {job.salary}
                    </span>
                    <Link
                      to="/careers"
                      className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
                    >
                      View &amp; Apply <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(cancelLeaveId)}
        title="Cancel Leave Request"
        message="Withdraw this pending leave request?"
        confirmLabel="Withdraw"
        isLoading={cancellingLeave}
        onConfirm={handleCancelLeave}
        onCancel={() => setCancelLeaveId(null)}
      />
    </div>
  );
}
