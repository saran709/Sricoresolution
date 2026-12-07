import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext';
import { useRBAC } from '../../../contexts/RBACContext';
import {
  collection,
  doc,
  updateDoc,
  addDoc,
  deleteDoc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { ProjectTask, LeaveRequest, Attendance } from '../../../types';
import {
  AlertCircle,
  Award,
  BadgeCheck,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  Link2,
  LogOut as CheckOutIcon,
  Megaphone,
  MessageSquare,
  Search,
  Send,
  Trash2,
  Upload,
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
import { dashboardQueryKeys, useEmployeeDashboard } from '../../../hooks/useDashboardQueries';
import { DashboardModuleSkeleton } from '../../../components/ui/DashboardSuspense';

type EmployeeTab = 'overview' | 'tasks' | 'projects' | 'attendance' | 'growth' | 'updates';
const VALID_EMPLOYEE_TABS: EmployeeTab[] = [
  'overview',
  'tasks',
  'projects',
  'attendance',
  'growth',
  'updates',
];

const LEAVE_ALLOWANCES = { annual: 15, sick: 10, casual: 7 };

function formatDate(val: any): string {
  if (!val) return '—';
  if (typeof val?.toDate === 'function') return val.toDate().toLocaleDateString('en-IN');
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN');
}

function diffDaysInclusive(start: string, end: string): number {
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

export default function EmployeeDashboard() {
  const { userProfile } = useAuth();
  const { can, canAccessResource } = useRBAC();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading: loading } = useEmployeeDashboard(userProfile?.uid);

  const projects = data?.projects || [];
  const projectComments = data?.projectComments || [];
  const attendanceCorrections = data?.attendanceCorrections || [];
  const evaluations = data?.evaluations || [];
  const announcements = data?.announcements || [];
  const notifications = data?.notifications || [];
  const documents = data?.documents || [];
  const sessions = data?.sessions || [];

  const [localTasks, setLocalTasks] = useState<ProjectTask[] | null>(null);
  const [localLeaves, setLocalLeaves] = useState<LeaveRequest[] | null>(null);
  const [localAttendances, setLocalAttendances] = useState<Attendance[] | null>(null);

  const tasks = localTasks ?? (data?.tasks || []);
  const leaveRequests = localLeaves ?? (data?.leaveRequests || []);
  const attendances = localAttendances ?? (data?.attendances || []);

  const queryTab = searchParams.get('tab') as EmployeeTab | null;
  const [activeTab, setActiveTabState] = useState<EmployeeTab>(
    queryTab && VALID_EMPLOYEE_TABS.includes(queryTab) ? queryTab : 'overview'
  );

  // Filters
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>('ALL');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<string>('ALL');

  // Task submission state
  const [submittingTaskId, setSubmittingTaskId] = useState<string | null>(null);
  const [workLink, setWorkLink] = useState('');
  const [workLinkConfirmed, setWorkLinkConfirmed] = useState(false);
  const [workNote, setWorkNote] = useState('');
  const [savingSubmission, setSavingSubmission] = useState(false);

  // Project collaboration chat
  const [openChatProjectId, setOpenChatProjectId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  // Attendance & Correction state
  const [markingAttendance, setMarkingAttendance] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [corrDate, setCorrDate] = useState('');
  const [corrStatus, setCorrStatus] = useState<'present' | 'late' | 'half_day' | 'remote'>('present');
  const [corrCheckIn, setCorrCheckIn] = useState('09:30 AM');
  const [corrCheckOut, setCorrCheckOut] = useState('06:00 PM');
  const [corrReason, setCorrReason] = useState('');
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  // Leave request state
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [cancelLeaveId, setCancelLeaveId] = useState<string | null>(null);
  const [cancellingLeave, setCancellingLeave] = useState(false);

  // Employee Document link state
  const [showDocForm, setShowDocForm] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<'certificate' | 'report' | 'technical' | 'other'>('certificate');
  const [docUrl, setDocUrl] = useState('');
  const [docConfirmed, setDocConfirmed] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const canUpdateTasks = can('update') && canAccessResource('tasks', 'update');

  useEffect(() => {
    if (data?.tasks) setLocalTasks(data.tasks);
    if (data?.leaveRequests) setLocalLeaves(data.leaveRequests);
    if (data?.attendances) setLocalAttendances(data.attendances);
  }, [data?.tasks, data?.leaveRequests, data?.attendances]);

  useEffect(() => {
    if (queryTab && VALID_EMPLOYEE_TABS.includes(queryTab)) {
      setActiveTabState(queryTab);
    } else if (!queryTab) {
      setActiveTabState('overview');
    }
  }, [queryTab]);

  const setActiveTab = (tab: EmployeeTab) => {
    setActiveTabState(tab);
    setSearchParams({ tab });
  };

  const refreshDashboard = () => {
    if (userProfile?.uid) {
      queryClient.invalidateQueries({
        queryKey: dashboardQueryKeys.employeeDashboard(userProfile.uid),
      });
    }
  };

  const todayStr = getLocalDateString();
  const todayRecord = attendances.find((a) => {
    const dStr = typeof a.date === 'string' ? a.date.slice(0, 10) : '';
    return dStr === todayStr;
  });

  const currentMonthPrefix = todayStr.slice(0, 7);
  const monthlyStats = useMemo(() => {
    const monthRecords = attendances.filter((a) =>
      String(a.date || '').startsWith(currentMonthPrefix)
    );
    return {
      total: monthRecords.length,
      present: monthRecords.filter((a) => a.status === 'present').length,
      remote: monthRecords.filter((a) => a.status === 'remote').length,
      late: monthRecords.filter((a) => a.status === 'late').length,
      halfDay: monthRecords.filter((a) => a.status === 'half_day').length,
    };
  }, [attendances, currentMonthPrefix]);

  const leaveBalance = useMemo(() => {
    const used = { annual: 0, sick: 0, casual: 0 };
    leaveRequests
      .filter((l) => l.status === 'approved')
      .forEach((l) => {
        const days = diffDaysInclusive(String(l.startDate), String(l.endDate));
        const key = (String(l.type || 'casual').toLowerCase() as keyof typeof used);
        if (key in used) used[key] += days;
        else used.casual += days;
      });
    return {
      annual: Math.max(0, LEAVE_ALLOWANCES.annual - used.annual),
      sick: Math.max(0, LEAVE_ALLOWANCES.sick - used.sick),
      casual: Math.max(0, LEAVE_ALLOWANCES.casual - used.casual),
    };
  }, [leaveRequests]);

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      const matchesStatus = taskStatusFilter === 'ALL' || t.status === taskStatusFilter;
      const matchesPriority =
        taskPriorityFilter === 'ALL' || (t.priority || 'MEDIUM') === taskPriorityFilter;
      const matchesQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q);
      return matchesStatus && matchesPriority && matchesQ;
    });
  }, [tasks, taskSearch, taskStatusFilter, taskPriorityFilter]);

  const handleCheckIn = async () => {
    if (!userProfile?.uid || todayRecord || markingAttendance) return;
    setMarkingAttendance(true);
    setStatusBanner(null);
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
      checkIn: nowTime,
      status: 'present',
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
          userRole: 'EMPLOYEE',
          date: todayStr,
          checkIn: nowTime,
          status: 'present',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setStatusBanner({ type: 'success', message: `Checked in at ${nowTime} (${todayStr}).` });
      refreshDashboard();
    } catch (err) {
      console.error(err);
      setLocalAttendances(attendances);
      setStatusBanner({ type: 'error', message: 'Failed to record check-in.' });
    } finally {
      setMarkingAttendance(false);
    }
  };

  const handleCheckOut = async () => {
    if (!userProfile?.uid || !todayRecord || todayRecord.checkOut || checkingOut) return;
    setCheckingOut(true);
    setStatusBanner(null);
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const recordId = todayRecord.id || `${userProfile.uid}_${todayStr}`;
    const prev = attendances;
    setLocalAttendances(
      attendances.map((a) => (a.id === recordId ? { ...a, checkOut: nowTime } : a))
    );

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
    } catch (err) {
      console.error(err);
      setLocalAttendances(prev);
      setStatusBanner({ type: 'error', message: 'Failed to record check-out.' });
    } finally {
      setCheckingOut(false);
    }
  };

  const handleUpdateTaskStatus = async (taskId: string, newStatus: ProjectTask['status']) => {
    if (!canUpdateTasks || !userProfile?.uid) return;
    const prev = tasks;
    setLocalTasks(tasks.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)));
    try {
      await updateDoc(doc(db, 'projectTasks', taskId), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      void logActivity('TASK_STATUS_UPDATED', userProfile.uid, taskId, 'task', `Set status to ${newStatus}`);
      refreshDashboard();
    } catch (err) {
      console.error(err);
      setLocalTasks(prev);
      setStatusBanner({ type: 'error', message: 'Could not update task status.' });
    }
  };

  const handleSubmitWork = async (taskId: string) => {
    if (!userProfile?.uid) return;
    setStatusBanner(null);

    let normalizedUrl = '';
    if (workLink.trim()) {
      const check = validateShareableLink(workLink);
      if (!check.isValid) {
        setStatusBanner({ type: 'error', message: check.error || 'Enter a valid HTTPS link.' });
        return;
      }
      if (!workLinkConfirmed) {
        setStatusBanner({
          type: 'error',
          message: 'Confirm Open-to-View access on your attachment link.',
        });
        return;
      }
      normalizedUrl = check.normalizedUrl;
    }

    if (!normalizedUrl && !workNote.trim()) {
      setStatusBanner({
        type: 'error',
        message: 'Provide a deliverable link or work summary note.',
      });
      return;
    }

    setSavingSubmission(true);
    try {
      await updateDoc(doc(db, 'projectTasks', taskId), {
        status: 'REVIEW',
        submissionUrl: normalizedUrl,
        submissionNote: workNote.trim(),
        submittedAt: serverTimestamp(),
      });
      void logActivity(
        'EMPLOYEE_WORK_SUBMITTED',
        userProfile.uid,
        taskId,
        'task',
        `Submitted work for review`
      );
      setSubmittingTaskId(null);
      setWorkLink('');
      setWorkLinkConfirmed(false);
      setWorkNote('');
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Work submitted and moved to Review.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Failed to submit task deliverable.' });
    } finally {
      setSavingSubmission(false);
    }
  };

  const handlePostProjectComment = async (projectId: string) => {
    if (!userProfile?.uid || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const targetProj = projects.find((p) => p.id === projectId);
      await addDoc(collection(db, 'projectComments'), {
        projectId,
        projectClientId: targetProj?.clientId || targetProj?.employerId || '',
        authorId: userProfile.uid,
        authorName:
          `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
          userProfile.email,
        authorRole: 'EMPLOYEE',
        type: 'update',
        message: commentText.trim(),
        createdAt: serverTimestamp(),
      });
      setCommentText('');
      refreshDashboard();
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Could not send collaboration message.' });
    } finally {
      setPostingComment(false);
    }
  };

  const handleApplyLeave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!userProfile?.uid) return;
    setSubmittingLeave(true);
    setStatusBanner(null);

    const fd = new FormData(e.currentTarget);
    const payload = {
      userId: userProfile.uid,
      userName: `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() || userProfile.email,
      type: String(fd.get('type') || 'casual'),
      startDate: String(fd.get('startDate') || ''),
      endDate: String(fd.get('endDate') || ''),
      reason: String(fd.get('reason') || '').trim(),
      status: 'pending' as const,
      createdAt: serverTimestamp(),
    };

    try {
      await addDoc(collection(db, 'leaveRequests'), payload);
      setShowLeaveForm(false);
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Leave request submitted for HR review.' });
    } catch (err) {
      console.error(err);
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
      setStatusBanner({ type: 'error', message: 'Failed to cancel leave request.' });
    } finally {
      setCancellingLeave(false);
      setCancelLeaveId(null);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !corrDate || !corrReason.trim()) return;
    setSubmittingCorrection(true);
    try {
      await addDoc(collection(db, 'attendanceCorrections'), {
        userId: userProfile.uid,
        userName:
          `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
          userProfile.email,
        date: corrDate,
        requestedStatus: corrStatus,
        requestedCheckIn: corrCheckIn,
        requestedCheckOut: corrCheckOut,
        reason: corrReason.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setCorrDate('');
      setCorrReason('');
      setShowCorrectionForm(false);
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Attendance correction request submitted.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Failed to submit attendance correction.' });
    } finally {
      setSubmittingCorrection(false);
    }
  };

  const handleSaveEmployeeDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !docTitle.trim()) return;
    const check = validateShareableLink(docUrl);
    if (!check.isValid || !docConfirmed) {
      setStatusBanner({
        type: 'error',
        message: check.error || 'Provide a valid link and confirm Open-to-View access.',
      });
      return;
    }
    setSavingDoc(true);
    try {
      await addDoc(collection(db, 'documents'), {
        ownerId: userProfile.uid,
        title: docTitle.trim(),
        fileUrl: check.normalizedUrl,
        accessLevel: 'own',
        documentType: docType,
        createdAt: serverTimestamp(),
      });
      setDocTitle('');
      setDocUrl('');
      setDocConfirmed(false);
      setShowDocForm(false);
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Document saved to your vault.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Could not save document.' });
    } finally {
      setSavingDoc(false);
    }
  };

  const handleMarkNotifRead = async (id?: string) => {
    if (!id) return;
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
      refreshDashboard();
    } catch {}
  };

  if (loading) {
    return <DashboardModuleSkeleton variant="page" label="Loading employee workspace..." />;
  }

  const empId = userProfile?.employeeId || `SCS-EMP-${(userProfile?.uid || '').slice(0, 6).toUpperCase()}`;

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
          {/* Employee Identity & Quick Attendance Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#101828] text-[#F5B800] flex items-center justify-center shrink-0">
                <BadgeCheck className="w-6 h-6" />
              </div>
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-bold text-slate-900 dark:text-white text-base">
                    {userProfile?.designation || userProfile?.position || 'Engineering Team Member'}
                  </h2>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {empId}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dept: {userProfile?.department || 'Engineering'} · Manager:{' '}
                  {userProfile?.reportingManagerName || 'Operations Lead'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!todayRecord ? (
                <Button
                  size="sm"
                  isLoading={markingAttendance}
                  onClick={handleCheckIn}
                  className="bg-[#F5B800] hover:bg-[#dca500] text-[#101828] font-semibold border-0"
                >
                  Check In ({todayStr})
                </Button>
              ) : !todayRecord.checkOut ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    In: {todayRecord.checkIn}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={checkingOut}
                    onClick={handleCheckOut}
                    className="inline-flex items-center gap-1.5"
                  >
                    <CheckOutIcon className="w-3.5 h-3.5" />
                    Check Out
                  </Button>
                </div>
              ) : (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40">
                  Shift Logged: {todayRecord.checkIn} – {todayRecord.checkOut}
                </span>
              )}

              {userProfile?.publicProfileEnabled && userProfile?.publicProfileSlug && (
                <Link
                  to={`/profile/${userProfile.publicProfileSlug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Globe className="w-3.5 h-3.5 text-amber-600" />
                  Public Profile
                </Link>
              )}
            </div>
          </div>

          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <button
              type="button"
              onClick={() => setActiveTab('tasks')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Tasks
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {tasks.filter((t) => t.status !== 'COMPLETED').length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {tasks.filter((t) => t.status === 'COMPLETED').length} completed
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('projects')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Assigned Projects
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {projects.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">Active engagements</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('attendance')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Monthly Attendance
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {monthlyStats.total} days
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {monthlyStats.present} present · {monthlyStats.remote} remote
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('growth')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Performance Reviews
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {evaluations.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {leaveBalance.annual + leaveBalance.sick + leaveBalance.casual} leave days left
              </p>
            </button>
          </div>

          {/* Company Announcements */}
          {announcements.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#F5B800]" />
                  Company Announcements
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('updates')}
                  className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                >
                  View All
                </button>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {announcements.slice(0, 3).map((ann: any) => (
                  <li key={ann.id} className="p-4">
                    <div className="flex justify-between gap-2">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">
                        {ann.title}
                      </p>
                      <span className="text-xs text-slate-400">{formatDate(ann.createdAt)}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 whitespace-pre-line">
                      {ann.content}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TASKS & WORK SUBMISSIONS */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Search tasks..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={taskStatusFilter}
              onChange={(e) => setTaskStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="REVIEW">In Review</option>
              <option value="BLOCKED">Blocked</option>
              <option value="COMPLETED">Completed</option>
            </select>
            <select
              value={taskPriorityFilter}
              onChange={(e) => setTaskPriorityFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTasks.length > 0 ? (
              filteredTasks.map((task) => {
                const safeRef = sanitizeSafeHttpUrl(task.referenceUrl);
                const safeSub = sanitizeSafeHttpUrl(task.submissionUrl);
                return (
                  <div key={task.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-slate-900 dark:text-white">
                            {task.title}
                          </h3>
                          <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {task.priority || 'MEDIUM'}
                          </span>
                          {task.dueDate && (
                            <span className="text-xs text-slate-500">
                              Due: {formatDate(task.dueDate)}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          {task.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {canUpdateTasks && (
                          <select
                            value={task.status}
                            onChange={(e) =>
                              handleUpdateTaskStatus(
                                task.id!,
                                e.target.value as ProjectTask['status']
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                          >
                            <option value="TODO">To Do</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="REVIEW">In Review</option>
                            <option value="BLOCKED">Blocked</option>
                            <option value="COMPLETED">Completed</option>
                          </select>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setSubmittingTaskId(submittingTaskId === task.id ? null : task.id!)
                          }
                          className="inline-flex items-center gap-1"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Submit Work
                        </Button>
                      </div>
                    </div>

                    {(safeRef || safeSub) && (
                      <div className="flex flex-wrap gap-3 text-xs font-semibold">
                        {safeRef && (
                          <a
                            href={safeRef}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Reference File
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
                            Submitted Deliverable
                          </a>
                        )}
                      </div>
                    )}

                    {task.mentorFeedback && (
                      <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-900 dark:text-emerald-200">
                        <strong>Review Feedback:</strong> {task.mentorFeedback}
                      </div>
                    )}

                    {submittingTaskId === task.id && (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
                        <DriveLinkInput
                          label="Attachment / Deliverable Link (Optional)"
                          value={workLink}
                          onChange={setWorkLink}
                          accessConfirmed={workLinkConfirmed}
                          onAccessConfirmedChange={setWorkLinkConfirmed}
                          compact
                        />
                        <Textarea
                          label="Work Submission Notes *"
                          rows={2}
                          value={workNote}
                          onChange={(e) => setWorkNote(e.target.value)}
                          placeholder="Summary of changes, PR link, or verification notes..."
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            isLoading={savingSubmission}
                            onClick={() => handleSubmitWork(task.id!)}
                          >
                            Submit for Review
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
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-12 text-center text-sm text-slate-500">
                No tasks matching your current filters.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ASSIGNED PROJECTS & COLLABORATION */}
      {activeTab === 'projects' && (
        <div className="space-y-4">
          {projects.length > 0 ? (
            projects.map((proj) => {
              const comments = projectComments.filter((c) => c.projectId === proj.id);
              const safeRepo = sanitizeSafeHttpUrl(proj.repositoryUrl);
              return (
                <div
                  key={proj.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
                >
                  <div className="flex flex-wrap justify-between items-start gap-3">
                    <div>
                      <h3 className="font-bold text-lg text-slate-900 dark:text-white">
                        {proj.name || proj.projectTitle}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                        {proj.description}
                      </p>
                    </div>
                    <span className="text-xs font-semibold uppercase px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      {(proj.stage || proj.status || 'Active').replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {safeRepo && (
                      <a
                        href={safeRepo}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Repository
                      </a>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setOpenChatProjectId(openChatProjectId === proj.id ? null : proj.id!)
                      }
                      className="inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Collaboration Thread ({comments.length})
                    </Button>
                  </div>

                  {openChatProjectId === proj.id && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
                      <div className="space-y-2 max-h-52 overflow-y-auto">
                        {comments.length > 0 ? (
                          comments.map((c) => (
                            <div
                              key={c.id}
                              className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                            >
                              <div className="flex justify-between mb-1">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {c.authorName} ({c.authorRole})
                                </span>
                                <span className="text-slate-400">{formatDate(c.createdAt)}</span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300">{c.message}</p>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-slate-500">No collaboration notes yet.</p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Post progress update for the project team..."
                          className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                        <Button
                          size="sm"
                          isLoading={postingComment}
                          onClick={() => handlePostProjectComment(proj.id!)}
                        >
                          <Send className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500">
              <FolderKanban className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              No projects currently assigned.
            </div>
          )}
        </div>
      )}

      {/* ATTENDANCE & LEAVE */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          {/* Monthly Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 uppercase font-semibold">Present ({currentMonthPrefix})</p>
              <p className="text-xl font-bold text-emerald-600 tabular-nums mt-1">{monthlyStats.present}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 uppercase font-semibold">Remote</p>
              <p className="text-xl font-bold text-blue-600 tabular-nums mt-1">{monthlyStats.remote}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 uppercase font-semibold">Late / Half-Day</p>
              <p className="text-xl font-bold text-amber-600 tabular-nums mt-1">
                {monthlyStats.late + monthlyStats.halfDay}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 uppercase font-semibold">Leave Balance</p>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1.5 tabular-nums">
                Annual {leaveBalance.annual} · Sick {leaveBalance.sick} · Casual {leaveBalance.casual}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Daily Attendance + Corrections */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#F5B800]" />
                  Attendance Log
                </h3>
                <div className="flex gap-2">
                  {!todayRecord ? (
                    <Button size="sm" isLoading={markingAttendance} onClick={handleCheckIn}>
                      Check In
                    </Button>
                  ) : !todayRecord.checkOut ? (
                    <Button size="sm" variant="outline" isLoading={checkingOut} onClick={handleCheckOut}>
                      Check Out
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowCorrectionForm((v) => !v)}
                  >
                    {showCorrectionForm ? 'Close' : 'Request Correction'}
                  </Button>
                </div>
              </div>

              {showCorrectionForm && (
                <form
                  onSubmit={handleSubmitCorrection}
                  className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Date *"
                      type="date"
                      required
                      value={corrDate}
                      onChange={(e) => setCorrDate(e.target.value)}
                    />
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Requested Status
                      </label>
                      <select
                        value={corrStatus}
                        onChange={(e) => setCorrStatus(e.target.value as any)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        <option value="present">Present</option>
                        <option value="remote">Remote</option>
                        <option value="half_day">Half Day</option>
                        <option value="late">Late</option>
                      </select>
                    </div>
                    <Input
                      label="Check-In Time"
                      value={corrCheckIn}
                      onChange={(e) => setCorrCheckIn(e.target.value)}
                    />
                    <Input
                      label="Check-Out Time"
                      value={corrCheckOut}
                      onChange={(e) => setCorrCheckOut(e.target.value)}
                    />
                  </div>
                  <Textarea
                    label="Reason *"
                    rows={2}
                    required
                    value={corrReason}
                    onChange={(e) => setCorrReason(e.target.value)}
                    placeholder="Explain why this attendance log requires correction..."
                  />
                  <Button type="submit" size="sm" isLoading={submittingCorrection}>
                    Submit Correction Request
                  </Button>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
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
                  <p className="p-6 text-center text-xs text-slate-500">No attendance logs yet.</p>
                )}
              </div>

              {attendanceCorrections.length > 0 && (
                <div className="border-t border-slate-100 dark:border-slate-800 p-4 space-y-2">
                  <p className="text-xs font-bold uppercase text-slate-500">Correction Requests</p>
                  {attendanceCorrections.map((c) => (
                    <div key={c.id} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300">
                        {c.date} ({c.requestedStatus}) — {c.reason}
                      </span>
                      <span className="font-semibold uppercase text-amber-600">{c.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Leave Requests */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#F5B800]" />
                  Leave Applications
                </h3>
                <Button size="sm" onClick={() => setShowLeaveForm((v) => !v)}>
                  {showLeaveForm ? 'Cancel' : 'Apply Leave'}
                </Button>
              </div>

              {showLeaveForm && (
                <form
                  onSubmit={handleApplyLeave}
                  className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Leave Type
                    </label>
                    <select
                      name="type"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="casual">Casual Leave ({leaveBalance.casual} left)</option>
                      <option value="sick">Sick Leave ({leaveBalance.sick} left)</option>
                      <option value="annual">Annual Leave ({leaveBalance.annual} left)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input name="startDate" label="Start Date *" type="date" required />
                    <Input name="endDate" label="End Date *" type="date" required />
                  </div>
                  <Textarea name="reason" label="Reason *" rows={2} required />
                  <Button type="submit" size="sm" isLoading={submittingLeave}>
                    Submit Request
                  </Button>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {leaveRequests.length > 0 ? (
                  leaveRequests.map((lr) => (
                    <div key={lr.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {String(lr.startDate)} → {String(lr.endDate)}{' '}
                          <span className="uppercase text-slate-500">({lr.type || 'casual'})</span>
                        </p>
                        <p className="text-slate-500 mt-0.5">{lr.reason}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-semibold uppercase px-2 py-0.5 rounded ${
                            lr.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : lr.status === 'rejected'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {lr.status}
                        </span>
                        {lr.status === 'pending' && lr.id && (
                          <button
                            type="button"
                            onClick={() => setCancelLeaveId(lr.id!)}
                            className="p-1 text-slate-400 hover:text-red-600"
                            aria-label="Cancel pending leave"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="p-6 text-center text-xs text-slate-500">No leave requests yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REVIEWS, GROWTH & DOCUMENTS */}
      {activeTab === 'growth' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Performance Reviews & Manager Feedback */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-[#F5B800]" />
                Performance Reviews &amp; Feedback
              </h3>
              <Link to="/dashboard?tab=profile" className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline">
                Manage Skills &amp; Certs
              </Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {evaluations.length > 0 ? (
                evaluations.map((ev) => (
                  <div key={ev.id} className="p-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">
                        {ev.period || ev.taskTitle || 'Performance Review'}
                      </p>
                      <span className="text-xs font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                        {ev.score}/{ev.maxScore}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{ev.feedback}</p>
                    {ev.strengths && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-300">
                        <strong>Strengths:</strong> {ev.strengths}
                      </p>
                    )}
                    {ev.improvements && (
                      <p className="text-xs text-slate-500">
                        <strong>Development Focus:</strong> {ev.improvements}
                      </p>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-10 text-center text-xs text-slate-500">
                  No formal performance reviews published yet.
                </div>
              )}
            </div>
          </div>

          {/* Employee Documents & Certificates Vault */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#F5B800]" />
                My Documents &amp; Training Certificates
              </h3>
              <Button size="sm" variant="outline" onClick={() => setShowDocForm((v) => !v)}>
                <Link2 className="w-3.5 h-3.5 mr-1" />
                {showDocForm ? 'Cancel' : 'Add Link'}
              </Button>
            </div>

            {showDocForm && (
              <form
                onSubmit={handleSaveEmployeeDoc}
                className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Title *"
                    required
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="e.g., AWS Solutions Architect Cert"
                  />
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Type
                    </label>
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value as any)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="certificate">Certificate</option>
                      <option value="technical">Technical Doc</option>
                      <option value="report">Report</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>
                <DriveLinkInput
                  label="Shareable Document Link"
                  value={docUrl}
                  onChange={setDocUrl}
                  accessConfirmed={docConfirmed}
                  onAccessConfirmedChange={setDocConfirmed}
                  compact
                />
                <Button type="submit" size="sm" isLoading={savingDoc}>
                  Save Document
                </Button>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {documents.length > 0 ? (
                documents.map((d) => {
                  const safeUrl = sanitizeSafeHttpUrl(d.fileUrl);
                  return (
                    <div key={d.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{d.title}</p>
                        <p className="text-slate-500 uppercase">{d.documentType}</p>
                      </div>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                        >
                          Open <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="p-8 text-center text-xs text-slate-500">No documents uploaded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CALENDAR, ANNOUNCEMENTS & NOTIFICATIONS */}
      {activeTab === 'updates' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#F5B800]" />
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                Meetings &amp; Announcements
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sessions.map((s) => {
                const safeMeet = sanitizeSafeHttpUrl(s.meetingUrl);
                return (
                  <div key={s.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{s.title}</p>
                      <p className="text-slate-500">
                        {s.scheduledDate} · {s.scheduledTime}
                      </p>
                    </div>
                    {safeMeet && (
                      <a
                        href={safeMeet}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                      >
                        Join
                      </a>
                    )}
                  </div>
                );
              })}
              {announcements.map((a: any) => (
                <div key={a.id} className="p-4 space-y-1">
                  <div className="flex justify-between gap-2">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">{a.title}</p>
                    <span className="text-xs text-slate-400">{formatDate(a.createdAt)}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{a.content}</p>
                </div>
              ))}
              {sessions.length === 0 && announcements.length === 0 && (
                <p className="p-8 text-center text-xs text-slate-500">
                  No scheduled meetings or announcements.
                </p>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#F5B800]" />
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                Notifications
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.length > 0 ? (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 flex items-start justify-between gap-3 ${
                      n.read ? '' : 'bg-amber-50/40 dark:bg-amber-950/20'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {n.message}
                      </p>
                    </div>
                    {!n.read && n.id && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleMarkNotifRead(n.id)}
                      >
                        Mark Read
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <p className="p-8 text-center text-xs text-slate-500">All notifications caught up.</p>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(cancelLeaveId)}
        title="Cancel Leave Request"
        message="Withdraw this pending leave application?"
        confirmLabel="Withdraw"
        isLoading={cancellingLeave}
        onConfirm={handleCancelLeave}
        onCancel={() => setCancelLeaveId(null)}
      />
    </div>
  );
}
