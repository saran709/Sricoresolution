import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext';
import { collection, addDoc, doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { ProjectTask, Attendance, LeaveRequest } from '../../../types';
import {
  BookOpen,
  Target,
  Calendar,
  FileBadge,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  Clock,
  Megaphone,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { DriveLinkInput, validateShareableLink } from '../../../components/ui/DriveLinkInput';
import { logActivity } from '../../../lib/activityLogger';
import { useInternDashboard } from '../../../hooks/useDashboardQueries';
import { DashboardModuleSkeleton } from '../../../components/ui/DashboardSuspense';

type InternTab = 'overview' | 'assignments' | 'attendance' | 'feedback' | 'certificates';
const VALID_INTERN_TABS: InternTab[] = [
  'overview',
  'assignments',
  'attendance',
  'feedback',
  'certificates',
];

export default function InternDashboard() {
  const { userProfile } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading: loading } = useInternDashboard(userProfile);
  const mentor = data?.mentor || null;
  const program = data?.program || null;
  const feedback = data?.feedback || [];
  const announcements = data?.announcements || [];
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

  const [submittingTaskId, setSubmittingTaskId] = useState<string | null>(null);
  const [submittingWork, setSubmittingWork] = useState(false);
  const [submissionLink, setSubmissionLink] = useState('');
  const [openAccessConfirmed, setOpenAccessConfirmed] = useState(false);
  const [submissionNote, setSubmissionNote] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);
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

  const todayStr = new Date().toISOString().slice(0, 10);
  const checkedInToday = attendances.some((a) => {
    const dStr = typeof a.date === 'string' ? a.date.slice(0, 10) : '';
    return dStr === todayStr;
  });

  const handleCheckInToday = async () => {
    if (!userProfile?.uid || checkedInToday || checkingIn) return;
    setCheckingIn(true);
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    const recordId = `${userProfile.uid}_${todayStr}`;
    const optimisticRecord: Attendance = {
      id: recordId,
      userId: userProfile.uid,
      date: todayStr,
      status: 'present',
      checkIn: nowTime,
    };
    setLocalAttendances([optimisticRecord, ...attendances]);

    try {
      await setDoc(
        doc(db, 'attendance', recordId),
        {
          userId: userProfile.uid,
          userName: `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() || userProfile.email,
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
      setStatusBanner({
        type: 'success',
        message: `Checked in as Present for ${todayStr} at ${nowTime}.`,
      });
    } catch (error) {
      console.error('Failed to check in:', error);
      setLocalAttendances(attendances);
      setStatusBanner({
        type: 'error',
        message: 'Could not record attendance check-in. Please try again.',
      });
    } finally {
      setCheckingIn(false);
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !leaveStart || !leaveEnd || !leaveReason.trim()) return;
    setSubmittingLeave(true);
    const optimisticLeave: LeaveRequest = {
      id: `temp_${Date.now()}`,
      userId: userProfile.uid,
      startDate: leaveStart,
      endDate: leaveEnd,
      reason: leaveReason.trim(),
      status: 'pending',
    };
    setLocalLeaves([optimisticLeave, ...leaveRequests]);

    try {
      const ref = await addDoc(collection(db, 'leaveRequests'), {
        userId: userProfile.uid,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setLocalLeaves((prev) =>
        (prev || []).map((l) => (l.id === optimisticLeave.id ? { ...l, id: ref.id } : l))
      );
      setLeaveStart('');
      setLeaveEnd('');
      setLeaveReason('');
      setStatusBanner({
        type: 'success',
        message: 'Leave request submitted for mentor and HR review.',
      });
    } catch (error) {
      console.error('Failed to submit leave request:', error);
      setLocalLeaves(leaveRequests);
      setStatusBanner({
        type: 'error',
        message: 'Failed to submit leave request. Please try again.',
      });
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleSubmitAssignment = async (taskId: string) => {
    setStatusBanner(null);

    const linkCheck = validateShareableLink(submissionLink);
    if (!linkCheck.isValid) {
      setStatusBanner({
        type: 'error',
        message: linkCheck.error || 'Please provide a valid Google Drive or GitHub link for your assignment deliverable.',
      });
      return;
    }

    if (!openAccessConfirmed) {
      setStatusBanner({
        type: 'error',
        message: 'Please enable "Anyone with the link can view" (Open to View) on your Google Drive / deliverable link and check the confirmation box.',
      });
      return;
    }

    const trimmedNote = submissionNote.trim();
    const combinedSubmission = trimmedNote
      ? `Deliverable Link (Open to View): ${linkCheck.normalizedUrl}\n\nSummary: ${trimmedNote}`
      : `Deliverable Link (Open to View): ${linkCheck.normalizedUrl}`;

    const previousTasks = tasks;
    setSubmittingWork(true);
    // Optimistically update task status immediately
    setLocalTasks(
      tasks.map((t) =>
        t.id === taskId ? { ...t, status: 'REVIEW', submissionNote: combinedSubmission } : t
      )
    );
    setSubmittingTaskId(null);
    setSubmissionLink('');
    setOpenAccessConfirmed(false);
    setSubmissionNote('');
    setStatusBanner({
      type: 'success',
      message: 'Assignment link submitted (Open to View). Your mentor can now review it and leave feedback.',
    });

    try {
      await updateDoc(doc(db, 'projectTasks', taskId), {
        status: 'REVIEW',
        submissionNote: combinedSubmission,
        submittedAt: serverTimestamp(),
      });

      if (userProfile?.uid) {
        void logActivity(
          'TASK_SUBMITTED',
          userProfile.uid,
          taskId,
          'task',
          `Intern submitted open-to-view deliverable link for task: ${taskId}`
        );
        queryClient.invalidateQueries({ queryKey: ['intern-dashboard', userProfile.uid] });
      }
    } catch (error) {
      console.error('Failed to submit task', error);
      setLocalTasks(previousTasks);
      setStatusBanner({
        type: 'error',
        message: 'Failed to submit assignment link. Please try again.',
      });
    } finally {
      setSubmittingWork(false);
    }
  };

  if (loading) {
    return (
      <DashboardModuleSkeleton
        variant="page"
        label="Loading intern workspace..."
      />
    );
  }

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
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <BookOpen className="w-5 h-5 text-blue-500" />
                <h3 className="font-semibold text-slate-800 dark:text-white">My Mentor</h3>
              </div>
              {mentor ? (
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {mentor.firstName} {mentor.lastName}
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{mentor.email}</p>
                </div>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Not assigned yet — new interns are matched after application approval.
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <Calendar className="w-5 h-5 text-indigo-500" />
                <h3 className="font-semibold text-slate-800 dark:text-white">Program</h3>
              </div>
              {program ? (
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{program.title}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {program.mode} · {program.durationMonths} months
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">
                    Not enrolled in a cohort yet.
                  </p>
                  <Link
                    to="/internships/apply"
                    className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                  >
                    Apply for an Internship
                  </Link>
                </div>
              )}
            </div>

            <div
              className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4 cursor-pointer hover:border-emerald-400 transition-colors"
              onClick={() => setActiveTab('assignments')}
            >
              <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                <Target className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Assignments</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {tasks.length}
                </p>
              </div>
            </div>

            <div
              className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4 cursor-pointer hover:border-blue-400 transition-colors"
              onClick={() => setActiveTab('attendance')}
            >
              <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Attendance &amp; Leave</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {checkedInToday ? 'Checked In Today' : 'Mark Attendance'}
                </p>
              </div>
            </div>
          </div>

          {announcements.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-blue-600" />
                <h2 className="font-semibold text-slate-800 dark:text-white text-sm">
                  Cohort &amp; Company Announcements
                </h2>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {announcements.slice(0, 4).map((ann: any) => (
                  <li key={ann.id} className="p-5">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h4 className="font-semibold text-slate-900 dark:text-white text-sm">
                        {ann.title}
                      </h4>
                      <span className="text-xs text-slate-400">
                        {ann.createdAt?.toDate
                          ? new Date(ann.createdAt.toDate()).toLocaleDateString()
                          : 'Recent'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                      {ann.content}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {activeTab === 'assignments' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
            <h2 className="font-semibold text-slate-800 dark:text-white">My Assignments</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click <strong>Submit Assignment</strong> on any active task to share links or notes
              for mentor evaluation.
            </p>
          </div>
          <div className="p-0">
            {tasks.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {tasks.map((task: any) => (
                  <li
                    key={task.id}
                    className="p-6 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex justify-between items-start mb-2 gap-3">
                      <p className="font-medium text-slate-900 dark:text-white text-lg">
                        {task.title}
                      </p>
                      <span
                        className={`text-xs px-2.5 py-1 rounded-md font-semibold shrink-0 ${
                          task.status === 'TODO'
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                            : task.status === 'IN_PROGRESS'
                            ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                            : task.status === 'REVIEW'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {task.status?.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                      {task.description}
                    </p>

                    {task.mentorFeedback && (
                      <div className="mt-3 p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200">
                        <strong className="block mb-0.5">Mentor Feedback:</strong>
                        <span className="whitespace-pre-wrap">{task.mentorFeedback}</span>
                      </div>
                    )}

                    {(task.status === 'TODO' || task.status === 'IN_PROGRESS') && (
                      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                        {submittingTaskId === task.id ? (
                          <div className="space-y-3">
                            <DriveLinkInput
                              label="Deliverable / Google Drive / GitHub Link"
                              value={submissionLink}
                              onChange={setSubmissionLink}
                              accessConfirmed={openAccessConfirmed}
                              onAccessConfirmedChange={setOpenAccessConfirmed}
                              placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                              compact
                            />
                            <Textarea
                              label="Optional Implementation Summary"
                              placeholder="Briefly describe what you built or key highlights for your mentor..."
                              value={submissionNote}
                              onChange={(e) => setSubmissionNote(e.target.value)}
                            />
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                isLoading={submittingWork}
                                onClick={() => handleSubmitAssignment(task.id!)}
                              >
                                Submit Deliverable Link
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSubmittingTaskId(null);
                                  setSubmissionLink('');
                                  setOpenAccessConfirmed(false);
                                  setSubmissionNote('');
                                }}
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
                            Submit Assignment Link
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-12 text-center text-slate-500 dark:text-slate-400 text-sm">
                <Target className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
                <p className="font-medium text-slate-800 dark:text-white mb-1">
                  No assignments given yet
                </p>
                <p className="mb-4">
                  When your mentor assigns tasks, they will appear here ready for submission.
                </p>
                <Link to="/internships/apply">
                  <Button variant="outline" size="sm">
                    Check Internship Application
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-800 dark:text-white">Daily Attendance</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Date: {todayStr}
                </p>
              </div>
              <Button
                size="sm"
                disabled={checkedInToday}
                isLoading={checkingIn}
                onClick={handleCheckInToday}
              >
                {checkedInToday ? 'Checked In Today' : 'Check In Present'}
              </Button>
            </div>
            <div className="p-6">
              {attendances.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {attendances.slice(0, 10).map((att) => (
                    <li key={att.id} className="py-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {typeof att.date === 'string'
                            ? att.date
                            : att.date?.toDate
                            ? new Date(att.date.toDate()).toLocaleDateString()
                            : 'Attendance'}
                        </p>
                        {att.checkIn && (
                          <p className="text-xs text-slate-500">Check-in: {att.checkIn}</p>
                        )}
                      </div>
                      <span className="text-xs font-semibold uppercase px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {att.status}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500 text-center py-6">
                  No attendance records yet. Click &ldquo;Check In Present&rdquo; above to log today&apos;s session.
                </p>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              <h2 className="font-semibold text-slate-800 dark:text-white">Leave Requests</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Request academic exam or medical leave during your internship cohort
              </p>
            </div>
            <form onSubmit={handleLeaveSubmit} className="p-6 space-y-4 border-b border-slate-100 dark:border-slate-800">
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
                label="Reason for Leave *"
                required
                placeholder="e.g. University semester examination or medical appointment..."
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
              />
              <Button type="submit" size="sm" isLoading={submittingLeave}>
                Submit Leave Request
              </Button>
            </form>
            <div className="p-6">
              {leaveRequests.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {leaveRequests.map((lr) => (
                    <li key={lr.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {String(lr.startDate)} → {String(lr.endDate)}
                        </p>
                        <p className="text-xs text-slate-500">{lr.reason}</p>
                      </div>
                      <span
                        className={`text-xs font-semibold uppercase px-2.5 py-1 rounded-full ${
                          lr.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : lr.status === 'rejected'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {lr.status}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500 text-center">No leave requests submitted.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'feedback' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
            <h2 className="font-semibold text-slate-800 dark:text-white">
              Feedback & Evaluations
            </h2>
          </div>
          <div className="p-0">
            {feedback.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {feedback.map((fb) => (
                  <li key={fb.id} className="p-6">
                    <div className="flex items-center gap-2 mb-2">
                      <MessageSquare className="w-4 h-4 text-blue-500" />
                      <span className="font-semibold text-slate-900 dark:text-white text-sm">
                        {fb.action.replace('_', ' ')}
                      </span>
                      <span className="text-xs text-slate-400 ml-auto">
                        {fb.timestamp?.toDate
                          ? new Date(fb.timestamp.toDate()).toLocaleDateString()
                          : ''}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 text-sm whitespace-pre-wrap pl-6">
                      {fb.details}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-12 text-center text-slate-500 dark:text-slate-400 text-sm space-y-3">
                <MessageSquare className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p>No mentor evaluations yet. Submit an assignment to receive feedback.</p>
                <Button variant="outline" size="sm" onClick={() => setActiveTab('assignments')}>
                  View My Assignments
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'certificates' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden p-12 text-center space-y-4">
          <FileBadge className="w-16 h-16 text-slate-300 dark:text-slate-600 mx-auto" />
          <div>
            <h3 className="text-lg font-medium text-slate-900 dark:text-white mb-2">
              No Certificates Available Yet
            </h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm max-w-md mx-auto">
              Your verified internship completion certificate unlocks here once all assigned tasks
              are approved by your mentor.
            </p>
          </div>
          <div className="flex justify-center gap-3">
            <Button variant="outline" onClick={() => setActiveTab('assignments')}>
              Go to Assignments
            </Button>
            <Button variant="outline" onClick={() => setActiveTab('feedback')}>
              View Mentor Feedback
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
