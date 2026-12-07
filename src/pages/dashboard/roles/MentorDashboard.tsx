import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext';
import {
  collection,
  doc,
  updateDoc,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { ProjectTask } from '../../../types';
import {
  AlertCircle,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Download,
  ExternalLink,
  Globe,
  GraduationCap,
  Link2,
  Megaphone,
  RotateCcw,
  Search,
  Send,
  Target,
  Users,
  Video,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import {
  DriveLinkInput,
  sanitizeSafeHttpUrl,
  validateShareableLink,
} from '../../../components/ui/DriveLinkInput';
import { logActivity } from '../../../lib/activityLogger';
import { exportStudentPerformanceReportPdf } from '../../../lib/pdfExportService';
import { dashboardQueryKeys, useMentorDashboard } from '../../../hooks/useDashboardQueries';
import {
  DashboardModuleSkeleton,
  DashboardSuspense,
} from '../../../components/ui/DashboardSuspense';

const UserActivity = React.lazy(() =>
  import('../../../components/UserActivity').then((m) => ({ default: m.UserActivity }))
);

type MentorTab = 'overview' | 'interns' | 'evaluations' | 'sessions';
const VALID_MENTOR_TABS: MentorTab[] = ['overview', 'interns', 'evaluations', 'sessions'];

function formatDate(val: any): string {
  if (!val) return '—';
  if (typeof val?.toDate === 'function') return val.toDate().toLocaleDateString('en-IN');
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN');
}

export default function MentorDashboard() {
  const { userProfile } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading: loading } = useMentorDashboard(userProfile?.uid);

  const interns = data?.interns || [];
  const attendances = data?.attendances || [];
  const evaluations = data?.evaluations || [];
  const sessions = data?.sessions || [];
  const announcements = data?.announcements || [];
  const resources = data?.resources || [];

  const [localTasks, setLocalTasks] = useState<ProjectTask[] | null>(null);
  const tasks = localTasks ?? (data?.tasks || []);

  const queryTab = searchParams.get('tab') as MentorTab | null;
  const [activeTab, setActiveTabState] = useState<MentorTab>(
    queryTab && VALID_MENTOR_TABS.includes(queryTab) ? queryTab : 'overview'
  );

  // Intern selection & search
  const [internSearch, setInternSearch] = useState('');
  const [selectedInternId, setSelectedInternId] = useState<string | null>(null);
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [assigningTask, setAssigningTask] = useState(false);

  // Direct message to intern
  const [messageText, setMessageText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  // Evaluation state
  const [evaluatingTaskId, setEvaluatingTaskId] = useState<string | null>(null);
  const [submittingEval, setSubmittingEval] = useState(false);
  const [evalScore, setEvalScore] = useState('85');
  const [evalFeedback, setEvalFeedback] = useState('');

  // Mentoring Session form
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionTopic, setSessionTopic] = useState('');
  const [sessionDate, setSessionDate] = useState('');
  const [sessionTime, setSessionTime] = useState('10:30');
  const [sessionMeetingUrl, setSessionMeetingUrl] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [savingSession, setSavingSession] = useState(false);

  // Cohort Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [postingAnn, setPostingAnn] = useState(false);

  // Learning Resource form
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resConfirmed, setResConfirmed] = useState(false);
  const [savingRes, setSavingRes] = useState(false);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (data?.tasks) setLocalTasks(data.tasks);
  }, [data?.tasks]);

  useEffect(() => {
    if (queryTab && VALID_MENTOR_TABS.includes(queryTab)) {
      setActiveTabState(queryTab);
    } else if (!queryTab) {
      setActiveTabState('overview');
    }
  }, [queryTab]);

  const setActiveTab = (tab: MentorTab) => {
    setActiveTabState(tab);
    setSearchParams({ tab });
  };

  const refreshDashboard = () => {
    if (userProfile?.uid) {
      queryClient.invalidateQueries({
        queryKey: dashboardQueryKeys.mentorDashboard(userProfile.uid),
      });
    }
  };

  const filteredInterns = useMemo(() => {
    const q = internSearch.trim().toLowerCase();
    return interns.filter(
      (i) =>
        !q ||
        `${i.firstName || ''} ${i.lastName || ''}`.toLowerCase().includes(q) ||
        (i.email || '').toLowerCase().includes(q)
    );
  }, [interns, internSearch]);

  const mentorName =
    `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim() ||
    userProfile?.email ||
    'Mentor';

  const handleAssignTask = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!userProfile?.uid || !selectedInternId) return;
    // Strict authorization check: ensure target intern is assigned to this mentor
    const targetIntern = interns.find((i) => i.id === selectedInternId);
    if (!targetIntern) {
      setStatusBanner({ type: 'error', message: 'You can only assign tasks to your assigned interns.' });
      return;
    }

    setAssigningTask(true);
    setStatusBanner(null);

    const fd = new FormData(e.currentTarget);
    const rawRefUrl = String(fd.get('referenceUrl') || '').trim();
    const safeRefUrl = rawRefUrl ? sanitizeSafeHttpUrl(rawRefUrl) : '';

    const taskPayload = {
      projectId: 'internship_program',
      title: String(fd.get('title') || '').trim(),
      description: String(fd.get('description') || '').trim(),
      priority: String(fd.get('priority') || 'MEDIUM') as ProjectTask['priority'],
      dueDate: String(fd.get('dueDate') || ''),
      referenceUrl: safeRefUrl || '',
      assignedTo: selectedInternId,
      assignedBy: userProfile.uid,
      status: 'TODO' as const,
      createdAt: serverTimestamp(),
    };

    try {
      const refDoc = await addDoc(collection(db, 'projectTasks'), taskPayload);
      await addDoc(collection(db, 'notifications'), {
        userId: selectedInternId,
        title: `New Assignment: ${taskPayload.title}`,
        message: `${mentorName} assigned a new task${
          taskPayload.dueDate ? ` due ${taskPayload.dueDate}` : ''
        }.`,
        read: false,
        createdAt: serverTimestamp(),
      });

      void logActivity(
        'TASK_ASSIGNED',
        userProfile.uid,
        refDoc.id,
        'task',
        `Mentor assigned "${taskPayload.title}" to Intern ${selectedInternId}`
      );

      setShowAssignForm(false);
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Assignment allocated and intern notified.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Failed to assign task.' });
    } finally {
      setAssigningTask(false);
    }
  };

  const handleSendDirectMessage = async (internId: string) => {
    if (!userProfile?.uid || !messageText.trim()) return;
    setSendingMessage(true);
    try {
      await addDoc(collection(db, 'notifications'), {
        userId: internId,
        title: `Message from Mentor ${mentorName}`,
        message: messageText.trim(),
        read: false,
        createdAt: serverTimestamp(),
      });
      setMessageText('');
      setStatusBanner({ type: 'success', message: 'Message sent to student notifications.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Could not send message.' });
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSubmitEvaluation = async (
    task: ProjectTask,
    outcome: 'COMPLETED' | 'IN_PROGRESS'
  ) => {
    if (!userProfile?.uid || !task.id) return;
    setStatusBanner(null);

    const trimmedFeedback = evalFeedback.trim();
    if (!trimmedFeedback) {
      setStatusBanner({
        type: 'error',
        message: 'Please provide constructive feedback before submitting your evaluation.',
      });
      return;
    }

    const numericScore = Math.min(100, Math.max(0, Number(evalScore) || 0));
    const intern = interns.find((i) => i.id === task.assignedTo);
    const internName = intern
      ? `${intern.firstName || ''} ${intern.lastName || ''}`.trim() || intern.email
      : 'Intern';

    setSubmittingEval(true);
    try {
      await updateDoc(doc(db, 'projectTasks', task.id), {
        status: outcome,
        mentorFeedback: trimmedFeedback,
        score: numericScore,
        maxScore: 100,
        evaluatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'evaluations'), {
        subjectUserId: task.assignedTo,
        subjectName: internName,
        evaluatorId: userProfile.uid,
        evaluatorName: mentorName,
        evaluatorRole: 'MENTOR',
        taskId: task.id,
        taskTitle: task.title,
        score: numericScore,
        maxScore: 100,
        rating:
          numericScore >= 85
            ? 'exceeds'
            : numericScore >= 70
            ? 'meets'
            : numericScore >= 50
            ? 'developing'
            : 'needs_improvement',
        feedback: trimmedFeedback,
        status: outcome === 'COMPLETED' ? 'approved' : 'revision_requested',
        createdAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'notifications'), {
        userId: task.assignedTo,
        title:
          outcome === 'COMPLETED'
            ? `Assignment Approved (${numericScore}/100): ${task.title}`
            : `Revision Requested: ${task.title}`,
        message: trimmedFeedback,
        read: false,
        createdAt: serverTimestamp(),
      });

      void logActivity('INTERN_EVALUATION', userProfile.uid, task.assignedTo, 'user', trimmedFeedback);

      setEvaluatingTaskId(null);
      setEvalFeedback('');
      setEvalScore('85');
      refreshDashboard();
      setStatusBanner({
        type: 'success',
        message:
          outcome === 'COMPLETED'
            ? `Evaluation recorded (${numericScore}/100) and task approved.`
            : 'Revision request sent to student.',
      });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Failed to submit evaluation.' });
    } finally {
      setSubmittingEval(false);
    }
  };

  const handleScheduleSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !sessionTitle.trim() || !sessionDate) return;
    setSavingSession(true);
    try {
      const assignedIds = interns.map((i) => i.id!).filter(Boolean);
      const safeMeet = sessionMeetingUrl.trim() ? sanitizeSafeHttpUrl(sessionMeetingUrl.trim()) : '';

      await addDoc(collection(db, 'mentoringSessions'), {
        mentorId: userProfile.uid,
        mentorName,
        internIds: assignedIds,
        title: sessionTitle.trim(),
        topic: sessionTopic.trim(),
        scheduledDate: sessionDate,
        scheduledTime: sessionTime,
        durationMinutes: 45,
        meetingUrl: safeMeet || '',
        notes: sessionNotes.trim(),
        status: 'scheduled',
        createdAt: serverTimestamp(),
      });

      setSessionTitle('');
      setSessionTopic('');
      setSessionDate('');
      setSessionMeetingUrl('');
      setSessionNotes('');
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Mentoring session scheduled for your cohort.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Could not schedule mentoring session.' });
    } finally {
      setSavingSession(false);
    }
  };

  const handleUpdateSessionStatus = async (sessionId: string, status: 'completed' | 'cancelled') => {
    try {
      await updateDoc(doc(db, 'mentoringSessions', sessionId), { status });
      refreshDashboard();
    } catch (err) {
      console.error(err);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !annTitle.trim() || !annContent.trim()) return;
    setPostingAnn(true);
    try {
      await addDoc(collection(db, 'announcements'), {
        title: annTitle.trim(),
        content: annContent.trim(),
        authorId: userProfile.uid,
        authorName: mentorName,
        targetRoles: ['INTERN_STUDENT', 'INTERN'],
        createdAt: serverTimestamp(),
      });
      setAnnTitle('');
      setAnnContent('');
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Cohort announcement published.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Could not publish announcement.' });
    } finally {
      setPostingAnn(false);
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !resTitle.trim()) return;
    const check = validateShareableLink(resUrl);
    if (!check.isValid || !resConfirmed) {
      setStatusBanner({
        type: 'error',
        message: check.error || 'Provide a valid resource link and confirm Open-to-View access.',
      });
      return;
    }
    setSavingRes(true);
    try {
      await addDoc(collection(db, 'documents'), {
        ownerId: userProfile.uid,
        title: resTitle.trim(),
        fileUrl: check.normalizedUrl,
        accessLevel: 'company',
        documentType: 'learning',
        createdAt: serverTimestamp(),
      });
      setResTitle('');
      setResUrl('');
      setResConfirmed(false);
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Learning resource shared with interns.' });
    } catch (err) {
      console.error(err);
      setStatusBanner({ type: 'error', message: 'Could not save learning resource.' });
    } finally {
      setSavingRes(false);
    }
  };

  if (loading) {
    return <DashboardModuleSkeleton variant="page" label="Loading mentor workspace..." />;
  }

  const pendingEvals = tasks.filter((t) => t.status === 'REVIEW');
  const selectedIntern = interns.find((i) => i.id === selectedInternId) || null;
  const selectedInternTasks = tasks.filter((t) => t.assignedTo === selectedInternId);
  const selectedInternAttendances = attendances.filter((a) => a.userId === selectedInternId);
  const selectedInternEvals = evaluations.filter((e) => e.subjectUserId === selectedInternId);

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
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#101828] text-[#F5B800] flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 dark:text-white text-base">
                  {userProfile?.designation || 'Technical Mentor'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Authorized Cohort Scope: {interns.length} assigned student(s)
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {userProfile?.publicProfileEnabled && userProfile?.publicProfileSlug && (
                <Link
                  to={`/profile/${userProfile.publicProfileSlug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Globe className="w-3.5 h-3.5 text-amber-600" />
                  Public Mentor Profile
                </Link>
              )}
              <Link to="/dashboard?tab=profile">
                <Button size="sm" variant="outline">
                  Mentor Settings
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <button
              type="button"
              onClick={() => setActiveTab('interns')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">Assigned Students</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {interns.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('evaluations')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">Pending Reviews</p>
              <p className="text-2xl font-bold text-amber-600 tabular-nums mt-1.5">
                {pendingEvals.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('interns')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">Approved Deliverables</p>
              <p className="text-2xl font-bold text-emerald-600 tabular-nums mt-1.5">
                {tasks.filter((t) => t.status === 'COMPLETED').length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sessions')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase text-slate-500">Mentoring Sessions</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {sessions.filter((s) => s.status === 'scheduled').length}
              </p>
            </button>
          </div>

          <DashboardSuspense variant="chart" moduleName="User Activity Analytics">
            <UserActivity compact />
          </DashboardSuspense>
        </div>
      )}

      {/* ASSIGNED STUDENTS & COHORTS */}
      {activeTab === 'interns' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Student List */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[680px]">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
              <h2 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#F5B800]" />
                Assigned Students ({interns.length})
              </h2>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={internSearch}
                  onChange={(e) => setInternSearch(e.target.value)}
                  placeholder="Search assigned students..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredInterns.length > 0 ? (
                filteredInterns.map((intern) => {
                  const isSelected = selectedInternId === intern.id;
                  const iTasks = tasks.filter((t) => t.assignedTo === intern.id);
                  const iDone = iTasks.filter((t) => t.status === 'COMPLETED').length;
                  const pct = iTasks.length > 0 ? Math.round((iDone / iTasks.length) * 100) : 0;
                  const attCount = attendances.filter((a) => a.userId === intern.id).length;

                  return (
                    <button
                      key={intern.id}
                      type="button"
                      onClick={() => {
                        setSelectedInternId(intern.id!);
                        setShowAssignForm(false);
                      }}
                      className={`w-full text-left p-3 rounded-lg transition-colors ${
                        isSelected
                          ? 'bg-amber-50 dark:bg-amber-950/40 ring-1 ring-amber-300 dark:ring-amber-800'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {intern.firstName} {intern.lastName}
                        </p>
                        <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate">{intern.email}</p>
                      <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {iDone}/{iTasks.length} tasks · {attCount} attendance logs
                      </p>
                    </button>
                  );
                })
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  No assigned interns found.
                </div>
              )}
            </div>
          </div>

          {/* Selected Intern Detail & Controls */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[680px]">
            {selectedIntern ? (
              <>
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white">
                      {selectedIntern.firstName} {selectedIntern.lastName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Attendance: {selectedInternAttendances.length} days · Evaluations:{' '}
                      {selectedInternEvals.length}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        exportStudentPerformanceReportPdf({
                          intern: selectedIntern,
                          mentorName,
                          tasks: selectedInternTasks,
                          evaluations: selectedInternEvals,
                          attendanceCount: selectedInternAttendances.length,
                        })
                      }
                      className="inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Performance PDF
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setShowAssignForm((v) => !v)}
                      className="bg-[#F5B800] hover:bg-[#dca500] text-[#101828] font-semibold border-0"
                    >
                      {showAssignForm ? 'Cancel' : 'Allocate Assignment'}
                    </Button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  {showAssignForm && (
                    <form
                      onSubmit={handleAssignTask}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3"
                    >
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                        New Assignment Allocation
                      </h4>
                      <Input name="title" label="Assignment Title *" required />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input name="dueDate" label="Deadline" type="date" />
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Priority
                          </label>
                          <select
                            name="priority"
                            defaultValue="MEDIUM"
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                          >
                            <option value="LOW">Low</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HIGH">High</option>
                            <option value="URGENT">Urgent</option>
                          </select>
                        </div>
                      </div>
                      <Input
                        name="referenceUrl"
                        label="Reference Material URL (Optional)"
                        placeholder="https://drive.google.com/... or https://github.com/..."
                      />
                      <Textarea
                        name="description"
                        label="Instructions & Deliverables *"
                        rows={3}
                        required
                      />
                      <Button type="submit" size="sm" isLoading={assigningTask}>
                        Allocate Assignment
                      </Button>
                    </form>
                  )}

                  {/* Quick Student Message */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Send direct guidance or reminder notification to this student..."
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      isLoading={sendingMessage}
                      onClick={() => handleSendDirectMessage(selectedIntern.id!)}
                      className="inline-flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Notify
                    </Button>
                  </div>

                  {/* Assigned Tasks List */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Assignments ({selectedInternTasks.length})
                    </h4>
                    {selectedInternTasks.length > 0 ? (
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl">
                        {selectedInternTasks.map((task) => (
                          <li key={task.id} className="p-4 space-y-1.5">
                            <div className="flex justify-between items-start gap-2">
                              <div>
                                <p className="font-semibold text-sm text-slate-900 dark:text-white">
                                  {task.title}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {task.dueDate ? `Due ${formatDate(task.dueDate)} · ` : ''}
                                  Priority: {task.priority || 'MEDIUM'}
                                  {typeof task.score === 'number'
                                    ? ` · Score: ${task.score}/${task.maxScore || 100}`
                                    : ''}
                                </p>
                              </div>
                              <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                {task.status.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {task.description}
                            </p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        No assignments allocated yet.
                      </p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-500">
                <Users className="w-10 h-10 text-slate-300 mb-3" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Select an assigned student
                </p>
                <p className="text-xs mt-1">
                  Review attendance, allocate assignments, or export performance reports.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBMISSIONS & EVALUATIONS */}
      {activeTab === 'evaluations' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#F5B800]" />
              <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
                Pending Submissions ({pendingEvals.length})
              </h2>
            </div>

            {pendingEvals.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingEvals.map((task) => {
                  const intern = interns.find((i) => i.id === task.assignedTo);
                  const safeSubUrl = sanitizeSafeHttpUrl(task.submissionUrl);
                  return (
                    <li key={task.id} className="p-6 space-y-3">
                      <div className="flex justify-between items-start gap-3">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{task.title}</p>
                          <p className="text-xs text-slate-500">
                            Submitted by: {intern?.firstName} {intern?.lastName}
                          </p>
                        </div>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                          Awaiting Review
                        </span>
                      </div>

                      <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 space-y-2">
                        <p className="whitespace-pre-wrap">
                          {task.submissionNote || 'No summary note provided.'}
                        </p>
                        {safeSubUrl && (
                          <a
                            href={safeSubUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open Submitted Deliverable
                          </a>
                        )}
                      </div>

                      {evaluatingTaskId === task.id ? (
                        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <div className="max-w-xs">
                            <Input
                              label="Marks / Score (0 – 100) *"
                              type="number"
                              min={0}
                              max={100}
                              value={evalScore}
                              onChange={(e) => setEvalScore(e.target.value)}
                              required
                            />
                          </div>
                          <Textarea
                            label="Evaluation & Feedback *"
                            rows={3}
                            value={evalFeedback}
                            onChange={(e) => setEvalFeedback(e.target.value)}
                            placeholder="Evaluate technical quality, strengths, and required improvements..."
                            required
                          />
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              isLoading={submittingEval}
                              onClick={() => handleSubmitEvaluation(task, 'COMPLETED')}
                            >
                              Approve &amp; Record Marks
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              isLoading={submittingEval}
                              onClick={() => handleSubmitEvaluation(task, 'IN_PROGRESS')}
                              className="inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Request Revision
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEvaluatingTaskId(null);
                                setEvalFeedback('');
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <Button size="sm" onClick={() => setEvaluatingTaskId(task.id!)}>
                          Evaluate &amp; Grade
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="p-10 text-center text-sm text-slate-500">
                <CheckSquare className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                No submissions pending review.
              </div>
            )}
          </div>

          {/* Past Evaluation Records */}
          {evaluations.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Recent Evaluation History ({evaluations.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {evaluations.slice(0, 15).map((ev) => (
                  <div key={ev.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {ev.subjectName} — {ev.taskTitle || 'Evaluation'}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">{ev.feedback}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {ev.score}/{ev.maxScore}
                      </p>
                      <p className="text-slate-400 uppercase">{ev.status?.replace('_', ' ')}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SESSIONS, COHORT ANNOUNCEMENTS & LEARNING RESOURCES */}
      {activeTab === 'sessions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Schedule & Track Mentoring Sessions */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Video className="w-4 h-4 text-[#F5B800]" />
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                Mentoring Sessions
              </h3>
            </div>
            <form
              onSubmit={handleScheduleSession}
              className="p-5 border-b border-slate-100 dark:border-slate-800 space-y-3"
            >
              <Input
                label="Session Title *"
                required
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder="e.g., Weekly Architecture & Code Review"
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Date *"
                  type="date"
                  required
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                />
                <Input
                  label="Time *"
                  type="time"
                  required
                  value={sessionTime}
                  onChange={(e) => setSessionTime(e.target.value)}
                />
              </div>
              <Input
                label="Meeting Link (Google Meet / Zoom)"
                value={sessionMeetingUrl}
                onChange={(e) => setSessionMeetingUrl(e.target.value)}
                placeholder="https://meet.google.com/..."
              />
              <Input
                label="Topic / Agenda"
                value={sessionTopic}
                onChange={(e) => setSessionTopic(e.target.value)}
              />
              <Textarea
                label="Session Notes (Optional)"
                rows={2}
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
              />
              <Button type="submit" size="sm" isLoading={savingSession}>
                Schedule Session
              </Button>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {sessions.length > 0 ? (
                sessions.map((s) => {
                  const safeMeet = sanitizeSafeHttpUrl(s.meetingUrl);
                  return (
                    <div key={s.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{s.title}</p>
                        <p className="text-slate-500">
                          {s.scheduledDate} · {s.scheduledTime} ({s.status})
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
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
                        {s.status === 'scheduled' && s.id && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleUpdateSessionStatus(s.id!, 'completed')}
                          >
                            Mark Done
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="p-6 text-center text-xs text-slate-500">No sessions scheduled yet.</p>
              )}
            </div>
          </div>

          {/* Cohort Announcements & Learning Resources */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#F5B800]" />
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Cohort Announcements ({announcements.length})
                </h3>
              </div>
              <form onSubmit={handlePostAnnouncement} className="p-5 space-y-3">
                <Input
                  label="Announcement Title *"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                />
                <Textarea
                  label="Message *"
                  rows={2}
                  required
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                />
                <Button type="submit" size="sm" isLoading={postingAnn}>
                  Publish to Cohort
                </Button>
              </form>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#F5B800]" />
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Learning Resources ({resources.length})
                </h3>
              </div>
              <form
                onSubmit={handleAddResource}
                className="p-5 border-b border-slate-100 dark:border-slate-800 space-y-3"
              >
                <Input
                  label="Resource Title *"
                  required
                  value={resTitle}
                  onChange={(e) => setResTitle(e.target.value)}
                  placeholder="e.g., Git Workflow & Code Review Handbook"
                />
                <DriveLinkInput
                  label="Resource Link"
                  value={resUrl}
                  onChange={setResUrl}
                  accessConfirmed={resConfirmed}
                  onAccessConfirmedChange={setResConfirmed}
                  compact
                />
                <Button type="submit" size="sm" isLoading={savingRes}>
                  <Link2 className="w-3.5 h-3.5 mr-1" /> Share Learning Resource
                </Button>
              </form>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                {resources.map((r) => {
                  const safeUrl = sanitizeSafeHttpUrl(r.fileUrl);
                  return (
                    <div key={r.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900 dark:text-white truncate">
                        {r.title}
                      </span>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-amber-700 dark:text-amber-400 hover:underline shrink-0"
                        >
                          Open
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
