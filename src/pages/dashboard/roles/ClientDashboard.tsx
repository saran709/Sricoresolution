import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import { useRBAC } from '../../../contexts/RBACContext';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { Project } from '../../../types';
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  HelpCircle,
  Link2,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { CheckoutButton } from '../../../components/payments/CheckoutButton';
import {
  DriveLinkInput,
  sanitizeSafeHttpUrl,
  validateShareableLink,
} from '../../../components/ui/DriveLinkInput';
import { ConfirmModal } from '../../../components/ui/ConfirmModal';
import { dashboardQueryKeys, useClientDashboard } from '../../../hooks/useDashboardQueries';
import { queryClient } from '../../../lib/queryClient';
import { logActivity } from '../../../lib/activityLogger';
import { exportInvoicePdf } from '../../../lib/pdfExportService';
import { DashboardModuleSkeleton } from '../../../components/ui/DashboardSuspense';
import { CustomerCommerceHub } from '../../../components/dashboard/CustomerCommerceHub';

type ClientTab = 'overview' | 'projects' | 'enquiries' | 'payments' | 'documents' | 'support';
const VALID_CLIENT_TABS: ClientTab[] = [
  'overview',
  'projects',
  'enquiries',
  'payments',
  'documents',
  'support',
];

function formatDate(val: any): string {
  if (!val) return '—';
  if (typeof val?.toDate === 'function') return val.toDate().toLocaleDateString('en-IN');
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN');
}

export default function ClientDashboard() {
  const { userProfile } = useAuth();
  const { can, canAccessResource } = useRBAC();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, isLoading: loading } = useClientDashboard(userProfile?.uid);

  const enquiries = data?.enquiries || [];
  const projects = data?.projects || [];
  const projectTasks = data?.projectTasks || [];
  const projectComments = data?.projectComments || [];
  const payments = data?.payments || [];
  const documents = data?.documents || [];
  const notifications = data?.notifications || [];
  const supportRequests = data?.supportRequests || [];

  const queryTab = searchParams.get('tab') as ClientTab | null;
  const [activeTab, setActiveTabState] = useState<ClientTab>(
    queryTab && VALID_CLIENT_TABS.includes(queryTab) ? queryTab : 'overview'
  );

  // Filters & search
  const [projectSearch, setProjectSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'verified' | 'pending' | 'refunded'>('all');
  const [docSearch, setDocSearch] = useState('');

  // Deliverable approval / revision state
  const [revisionProjectId, setRevisionProjectId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [updatingProjectId, setUpdatingProjectId] = useState<string | null>(null);

  // Project communication state
  const [openChatProjectId, setOpenChatProjectId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  // Document link form state
  const [showDocLinkForm, setShowDocLinkForm] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<
    'requirement' | 'project_file' | 'quotation' | 'report' | 'other'
  >('requirement');
  const [docLink, setDocLink] = useState('');
  const [openAccessConfirmed, setOpenAccessConfirmed] = useState(false);
  const [isSavingDocLink, setIsSavingDocLink] = useState(false);
  const [deleteDocId, setDeleteDocId] = useState<string | null>(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  // Support ticket state
  const [supportSubject, setSupportSubject] = useState('');
  const [supportCategory, setSupportCategory] = useState<
    'technical' | 'billing' | 'deliverable' | 'account' | 'general'
  >('technical');
  const [supportPriority, setSupportPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [supportScope, setSupportScope] = useState<
    'maintenance_bug' | 'new_feature_quote' | 'general'
  >('general');
  const [supportProjectId, setSupportProjectId] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [submittingSupport, setSubmittingSupport] = useState(false);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const canCreateEnquiry = can('create') && canAccessResource('enquiries', 'create');
  const canSubmitDocs = can('upload') && canAccessResource('documents', 'upload');
  const canPayInvoices = can('update') || canAccessResource('payments', 'create');

  useEffect(() => {
    if (queryTab && VALID_CLIENT_TABS.includes(queryTab)) {
      setActiveTabState(queryTab);
    } else if (!queryTab) {
      setActiveTabState('overview');
    }
  }, [queryTab]);

  const setActiveTab = (tab: ClientTab) => {
    setActiveTabState(tab);
    setSearchParams({ tab });
  };

  const refreshDashboard = () => {
    if (userProfile?.uid) {
      queryClient.invalidateQueries({
        queryKey: dashboardQueryKeys.clientDashboard(userProfile.uid),
      });
    }
  };

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return projects.filter((p) => {
      const status = String(p.status || p.projectStatus || '').toLowerCase();
      const matchesFilter =
        projectFilter === 'all' ||
        (projectFilter === 'completed' && status === 'completed') ||
        (projectFilter === 'active' && status !== 'completed' && status !== 'cancelled');
      const matchesQuery =
        !q ||
        (p.name || p.projectTitle || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [projects, projectSearch, projectFilter]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p: any) => {
      const st = String(p.status || '').toUpperCase();
      if (paymentFilter === 'verified') return st === 'SUCCESS' || p.verificationStatus === 'verified';
      if (paymentFilter === 'pending') return st === 'PENDING' || st === 'INITIATED';
      if (paymentFilter === 'refunded')
        return st === 'REFUNDED' || (p.refundStatus && p.refundStatus !== 'none');
      return true;
    });
  }, [payments, paymentFilter]);

  const filteredDocuments = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return documents.filter((d) => !q || (d.title || '').toLowerCase().includes(q));
  }, [documents, docSearch]);

  const handleDeliverableDecision = async (
    project: Project,
    decision: 'approved' | 'revision_requested',
    note?: string
  ) => {
    if (!project.id || !userProfile?.uid) return;
    if (decision === 'revision_requested' && !note?.trim()) {
      setStatusBanner({
        type: 'error',
        message: 'Please describe the requested revision details before submitting.',
      });
      return;
    }

    setUpdatingProjectId(project.id);
    setStatusBanner(null);
    try {
      const feedbackText =
        decision === 'approved'
          ? 'Client approved current deliverable.'
          : note?.trim() || 'Revision requested by client.';

      await updateDoc(doc(db, 'projects', project.id), {
        approvalStatus: decision,
        clientFeedback: feedbackText,
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'projectComments'), {
        projectId: project.id,
        projectClientId: userProfile.uid,
        authorId: userProfile.uid,
        authorName:
          `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
          userProfile.email,
        authorRole: 'CLIENT',
        type: decision === 'approved' ? 'approval' : 'revision',
        message: feedbackText,
        createdAt: serverTimestamp(),
      });

      void logActivity(
        decision === 'approved' ? 'DELIVERABLE_APPROVED' : 'REVISION_REQUESTED',
        userProfile.uid,
        project.id,
        'project',
        `${project.name}: ${feedbackText}`
      );

      setRevisionProjectId(null);
      setRevisionNote('');
      refreshDashboard();
      setStatusBanner({
        type: 'success',
        message:
          decision === 'approved'
            ? `Deliverable approved for "${project.name}".`
            : `Revision request recorded for "${project.name}".`,
      });
    } catch (err) {
      console.error('Deliverable decision error:', err);
      setStatusBanner({
        type: 'error',
        message: 'Could not update deliverable status. Please try again.',
      });
    } finally {
      setUpdatingProjectId(null);
    }
  };

  const handlePostComment = async (projectId: string) => {
    if (!userProfile?.uid || !commentText.trim()) return;
    setPostingComment(true);
    try {
      await addDoc(collection(db, 'projectComments'), {
        projectId,
        projectClientId: userProfile.uid,
        authorId: userProfile.uid,
        authorName:
          `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
          userProfile.email,
        authorRole: 'CLIENT',
        type: 'update',
        message: commentText.trim(),
        createdAt: serverTimestamp(),
      });
      setCommentText('');
      refreshDashboard();
    } catch (err) {
      console.error('Failed to post comment:', err);
      setStatusBanner({ type: 'error', message: 'Failed to send project message.' });
    } finally {
      setPostingComment(false);
    }
  };

  const handleSubmitClientDocLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid) return;
    setStatusBanner(null);

    const trimmedTitle = docTitle.trim();
    if (!trimmedTitle) {
      setStatusBanner({ type: 'error', message: 'Please provide a document title.' });
      return;
    }

    const linkCheck = validateShareableLink(docLink);
    if (!linkCheck.isValid) {
      setStatusBanner({
        type: 'error',
        message: linkCheck.error || 'Please provide a valid Google Drive or cloud link.',
      });
      return;
    }

    if (!openAccessConfirmed) {
      setStatusBanner({
        type: 'error',
        message: 'Confirm that "Anyone with the link can view" is enabled before saving.',
      });
      return;
    }

    setIsSavingDocLink(true);
    try {
      const refDoc = await addDoc(collection(db, 'documents'), {
        ownerId: userProfile.uid,
        title: trimmedTitle,
        fileUrl: linkCheck.normalizedUrl,
        accessLevel: 'client',
        documentType: docType,
        createdAt: serverTimestamp(),
      });

      void logActivity(
        'CLIENT_DOCUMENT_LINK_SUBMITTED',
        userProfile.uid,
        refDoc.id,
        'project',
        `Client shared document link: ${trimmedTitle}`
      );

      refreshDashboard();
      setDocTitle('');
      setDocLink('');
      setOpenAccessConfirmed(false);
      setShowDocLinkForm(false);
      setStatusBanner({
        type: 'success',
        message: `"${trimmedTitle}" saved to your project documents.`,
      });
    } catch (err) {
      console.error('Failed to save client document link:', err);
      setStatusBanner({ type: 'error', message: 'Could not save document link.' });
    } finally {
      setIsSavingDocLink(false);
    }
  };

  const handleDeleteDocument = async () => {
    if (!deleteDocId) return;
    setDeletingDoc(true);
    try {
      await deleteDoc(doc(db, 'documents', deleteDocId));
      refreshDashboard();
      setStatusBanner({ type: 'success', message: 'Document link removed.' });
    } catch (err) {
      console.error('Delete doc failed:', err);
      setStatusBanner({ type: 'error', message: 'Failed to remove document link.' });
    } finally {
      setDeletingDoc(false);
      setDeleteDocId(null);
    }
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.uid || !supportSubject.trim() || !supportMessage.trim()) return;
    setSubmittingSupport(true);
    setStatusBanner(null);
    try {
      const matchedProject = projects.find((p) => p.id === supportProjectId);
      const refDoc = await addDoc(collection(db, 'supportRequests'), {
        userId: userProfile.uid,
        userName:
          `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
          userProfile.email,
        userRole: 'CLIENT',
        projectId: supportProjectId || '',
        projectName: matchedProject?.name || '',
        subject: supportSubject.trim(),
        category: supportCategory,
        priority: supportPriority,
        requestScope: supportScope,
        message: supportMessage.trim(),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      void logActivity(
        'SUPPORT_REQUEST_CREATED',
        userProfile.uid,
        refDoc.id,
        'ticket',
        `Client support ticket: ${supportSubject.trim()}`
      );

      setSupportSubject('');
      setSupportMessage('');
      setSupportProjectId('');
      refreshDashboard();
      setStatusBanner({
        type: 'success',
        message: 'Support request submitted. Our delivery team will respond shortly.',
      });
    } catch (err) {
      console.error('Support submit failed:', err);
      setStatusBanner({ type: 'error', message: 'Could not submit support request.' });
    } finally {
      setSubmittingSupport(false);
    }
  };

  const handleMarkNotificationRead = async (notifId?: string) => {
    if (!notifId) return;
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
      refreshDashboard();
    } catch (err) {
      console.error('Notification read error:', err);
    }
  };

  if (loading) {
    return <DashboardModuleSkeleton variant="page" label="Loading client workspace..." />;
  }

  const activeProjectsCount = projects.filter(
    (p) => !['completed', 'cancelled'].includes(String(p.status || '').toLowerCase())
  ).length;
  const completedProjectsCount = projects.filter(
    (p) => String(p.status || '').toLowerCase() === 'completed'
  ).length;
  const pendingPayments = payments.filter(
    (p: any) => String(p.status || '').toUpperCase() === 'PENDING'
  );
  const pendingAmountTotal = pendingPayments.reduce(
    (sum: number, p: any) => sum + Number(p.amount || 0),
    0
  );
  const unreadNotifsCount = notifications.filter((n) => !n.read).length;
  const clientFullName =
    `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim() ||
    userProfile?.email ||
    'Client';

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

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Company & Public Profile Strip */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#101828] text-[#F5B800] flex items-center justify-center shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 dark:text-white text-base">
                  {userProfile?.companyName || userProfile?.organization || clientFullName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {userProfile?.industry ? `${userProfile.industry} · ` : ''}Client Partner Workspace
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {userProfile?.publicProfileEnabled && userProfile?.publicProfileSlug && (
                <Link
                  to={`/profile/${userProfile.publicProfileSlug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Globe className="w-3.5 h-3.5 text-amber-600" />
                  Public Profile
                </Link>
              )}
              <Link to="/dashboard?tab=profile">
                <Button size="sm" variant="outline">
                  Manage Profile &amp; Privacy
                </Button>
              </Link>
              {canCreateEnquiry && (
                <Link to="/enquiry">
                  <Button
                    size="sm"
                    className="bg-[#F5B800] hover:bg-[#dca500] text-[#101828] font-semibold border-0"
                  >
                    New Project Enquiry
                  </Button>
                </Link>
              )}
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <button
              type="button"
              onClick={() => setActiveTab('projects')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Projects
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {activeProjectsCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {completedProjectsCount} completed
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Enquiries &amp; Quotes
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {enquiries.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {enquiries.filter((e) => e.status === 'PROPOSAL' || e.quotationAmount).length} quoted
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pending Invoices
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                ₹{pendingAmountTotal.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {pendingPayments.length} awaiting payment
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('support')}
              className="text-left bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Alerts &amp; Support
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {unreadNotifsCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {supportRequests.filter((s) => s.status !== 'closed' && s.status !== 'resolved').length}{' '}
                open tickets
              </p>
            </button>
          </div>

          {/* Active Engagements Snapshot */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                Project Milestone Progress
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('projects')}
                className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
              >
                View All Projects
              </button>
            </div>
            {projects.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {projects.slice(0, 4).map((proj) => {
                  const linkedTasks = projectTasks.filter((t) => t.projectId === proj.id);
                  const doneTasks = linkedTasks.filter((t) => t.status === 'COMPLETED').length;
                  const pct =
                    typeof proj.progressPercentage === 'number'
                      ? proj.progressPercentage
                      : linkedTasks.length > 0
                      ? Math.round((doneTasks / linkedTasks.length) * 100)
                      : 0;
                  return (
                    <div key={proj.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">
                          {proj.name || proj.projectTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Stage: {(proj.stage || proj.projectStage || 'Active').replace(/_/g, ' ')} ·{' '}
                          {doneTasks}/{linkedTasks.length} tasks completed
                        </p>
                      </div>
                      <div className="flex items-center gap-3 min-w-[180px]">
                        <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#F5B800] rounded-full"
                            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums w-10 text-right">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-slate-500">
                No active client projects assigned yet.
              </div>
            )}
          </div>

          {/* Multi-Revenue Self-Service Portal: Orders, Quotations, Digital Vault, Subscriptions, Training, Consultations & Partner Wallet */}
          <CustomerCommerceHub />
        </div>
      )}

      {/* PROJECTS & DELIVERABLES */}
      {activeTab === 'projects' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder="Search projects..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex gap-1.5">
              {(['all', 'active', 'completed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setProjectFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                    projectFilter === f
                      ? 'bg-[#101828] text-white dark:bg-[#F5B800] dark:text-[#101828]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filteredProjects.length > 0 ? (
            <div className="space-y-4">
              {filteredProjects.map((proj) => {
                const linkedTasks = projectTasks.filter((t) => t.projectId === proj.id);
                const completedTasks = linkedTasks.filter((t) => t.status === 'COMPLETED').length;
                const comments = projectComments.filter((c) => c.projectId === proj.id);
                const pct =
                  typeof proj.progressPercentage === 'number'
                    ? proj.progressPercentage
                    : linkedTasks.length > 0
                    ? Math.round((completedTasks / linkedTasks.length) * 100)
                    : 0;
                const safeDeliverable = sanitizeSafeHttpUrl(proj.deliverableUrl || proj.demoUrl);
                const safeRepo = sanitizeSafeHttpUrl(proj.repositoryUrl);

                return (
                  <div
                    key={proj.id}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className="font-bold text-lg text-slate-900 dark:text-white">
                            {proj.name || proj.projectTitle}
                          </h3>
                          <span className="text-xs font-semibold uppercase px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                            {String(proj.status || 'active').replace('_', ' ')}
                          </span>
                          {proj.approvalStatus && (
                            <span
                              className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                                proj.approvalStatus === 'approved'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                  : proj.approvalStatus === 'revision_requested'
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                              }`}
                            >
                              Deliverable: {proj.approvalStatus.replace('_', ' ')}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                          {proj.description || proj.projectDescription}
                        </p>
                      </div>

                      <div className="text-right text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                        <p>
                          Timeline: {formatDate(proj.startDate)} →{' '}
                          {formatDate(proj.expectedEndDate || proj.endDate)}
                        </p>
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          Stage: {(proj.stage || proj.projectStage || 'Delivery').replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>

                    {/* Progress & Milestones */}
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span>
                          Task Progress ({completedTasks}/{linkedTasks.length} completed)
                        </span>
                        <span className="tabular-nums">{pct}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#F5B800] rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>
                    </div>

                    {/* Tasks preview */}
                    {linkedTasks.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                        {linkedTasks.slice(0, 6).map((t) => (
                          <div
                            key={t.id}
                            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                              {t.title}
                            </span>
                            <span className="font-semibold uppercase text-slate-500 shrink-0">
                              {t.status.replace('_', ' ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Deliverable Actions & Links */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-2">
                        {safeDeliverable && (
                          <a
                            href={safeDeliverable}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            View Deliverable / Demo
                          </a>
                        )}
                        {safeRepo && (
                          <a
                            href={safeRepo}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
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
                          Messages ({comments.length})
                        </Button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          isLoading={updatingProjectId === proj.id}
                          onClick={() => handleDeliverableDecision(proj, 'approved')}
                          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border-0"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          Approve Deliverable
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setRevisionProjectId(revisionProjectId === proj.id ? null : proj.id!)
                          }
                          className="inline-flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Request Revision
                        </Button>
                      </div>
                    </div>

                    {/* Revision Request Panel */}
                    {revisionProjectId === proj.id && (
                      <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 space-y-3">
                        <Textarea
                          label="Revision Details *"
                          rows={2}
                          value={revisionNote}
                          onChange={(e) => setRevisionNote(e.target.value)}
                          placeholder="Specify changes required before final sign-off..."
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            isLoading={updatingProjectId === proj.id}
                            onClick={() =>
                              handleDeliverableDecision(proj, 'revision_requested', revisionNote)
                            }
                          >
                            Submit Revision Request
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRevisionProjectId(null);
                              setRevisionNote('');
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Project Communication Thread */}
                    {openChatProjectId === proj.id && (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Project Communication Thread
                        </h4>
                        <div className="space-y-2 max-h-56 overflow-y-auto">
                          {comments.length > 0 ? (
                            comments.map((c) => (
                              <div
                                key={c.id}
                                className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {c.authorName} ({c.authorRole})
                                  </span>
                                  <span className="text-slate-400">{formatDate(c.createdAt)}</span>
                                </div>
                                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                                  {c.message}
                                </p>
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-slate-500">
                              No messages yet. Post a note to communicate with your engineering team.
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            placeholder="Write an update or question..."
                            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          />
                          <Button
                            size="sm"
                            isLoading={postingComment}
                            onClick={() => handlePostComment(proj.id!)}
                            className="inline-flex items-center gap-1.5"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Send
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
              <FolderKanban className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-900 dark:text-white">No matching projects</p>
              {canCreateEnquiry && (
                <Link to="/enquiry">
                  <Button size="sm" variant="outline">
                    Submit a Project Enquiry
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* ENQUIRIES & QUOTATIONS */}
      {activeTab === 'enquiries' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="font-semibold text-slate-900 dark:text-white">
              Enquiries &amp; Quotations
            </h2>
            {canCreateEnquiry && (
              <Link to="/enquiry">
                <Button size="sm">New Enquiry</Button>
              </Link>
            )}
          </div>
          {enquiries.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {enquiries.map((enq) => (
                <li key={enq.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {enq.serviceInterest || enq.subject || 'Engineering Project Enquiry'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {enq.projectDetails || enq.message}
                    </p>
                    <p className="text-xs text-slate-400">Submitted {formatDate(enq.createdAt)}</p>
                  </div>
                  <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                      {enq.status}
                    </span>
                    {enq.quotationAmount && (
                      <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        Quote: ₹{Number(enq.quotationAmount).toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-12 text-center text-sm text-slate-500">
              No enquiries recorded for this account yet.
            </div>
          )}
        </div>
      )}

      {/* INVOICES, PAYMENTS & REFUNDS */}
      {activeTab === 'payments' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-slate-900 dark:text-white">
              Invoices, Payments &amp; Refund History
            </h2>
            <div className="flex gap-1.5">
              {(['all', 'verified', 'pending', 'refunded'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setPaymentFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                    paymentFilter === f
                      ? 'bg-[#101828] text-white dark:bg-[#F5B800] dark:text-[#101828]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filteredPayments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3 text-left font-semibold">Invoice / Ref</th>
                    <th className="px-5 py-3 text-left font-semibold">Date</th>
                    <th className="px-5 py-3 text-left font-semibold">Amount</th>
                    <th className="px-5 py-3 text-left font-semibold">Verification</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPayments.map((pay: any) => {
                    const matchedProj = projects.find((p) => p.id === pay.projectId);
                    const safeProof = sanitizeSafeHttpUrl(pay.proofUrl || pay.receiptUrl);
                    return (
                      <tr key={pay.id}>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {pay.invoiceNumber || `SCS-${String(pay.id).slice(0, 8).toUpperCase()}`}
                          </p>
                          <p className="text-xs text-slate-500">
                            {matchedProj?.name || pay.projectName || pay.paymentType || 'Milestone'}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-500 tabular-nums">
                          {formatDate(pay.createdAt || pay.date)}
                        </td>
                        <td className="px-5 py-4 font-bold text-slate-900 dark:text-white tabular-nums">
                          ₹{Number(pay.amount || 0).toLocaleString('en-IN')}
                          {pay.refundStatus && pay.refundStatus !== 'none' && (
                            <p className="text-[11px] font-medium text-amber-600">
                              Refund: {pay.refundStatus}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                              pay.status === 'SUCCESS' || pay.verificationStatus === 'verified'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : pay.status === 'REFUNDED'
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {String(pay.verificationStatus || pay.status || 'PENDING').toUpperCase()}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                exportInvoicePdf({
                                  payment: pay,
                                  clientName: clientFullName,
                                  companyName: userProfile?.companyName || userProfile?.organization,
                                  projectName: matchedProj?.name,
                                })
                              }
                              className="inline-flex items-center gap-1"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Invoice PDF
                            </Button>
                            {safeProof && (
                              <a
                                href={safeProof}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Proof
                              </a>
                            )}
                            {pay.status === 'PENDING' && canPayInvoices && (
                              <CheckoutButton
                                amount={Number(pay.amount || 0)}
                                purpose={matchedProj?.name ? `${matchedProj.name} (${pay.paymentType || 'milestone'})` : `Invoice #${pay.invoiceNumber || pay.id.slice(0, 6)}`}
                                referenceId={pay.projectId}
                                referenceType={pay.projectId ? 'project' : 'service'}
                                paymentType={pay.paymentType || 'milestone'}
                                label="Submit Receipt"
                                onSuccess={refreshDashboard}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-12 text-center text-sm text-slate-500">
              <CreditCard className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              No payment records matching this filter.
            </div>
          )}
        </div>
      )}

      {/* DOCUMENTS */}
      {activeTab === 'documents' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-[200px]">
              <h2 className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                Project Documents
              </h2>
              <input
                type="text"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Filter documents..."
                className="max-w-xs w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            {canSubmitDocs && (
              <Button
                size="sm"
                variant={showDocLinkForm ? 'outline' : 'primary'}
                onClick={() => setShowDocLinkForm((v) => !v)}
                className="inline-flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" />
                {showDocLinkForm ? 'Cancel' : 'Share Document Link'}
              </Button>
            )}
          </div>

          {showDocLinkForm && canSubmitDocs && (
            <form
              onSubmit={handleSubmitClientDocLink}
              className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Document Title *"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., Technical Specification v2"
                />
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Category
                  </label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as any)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="requirement">Project Requirements / Brief</option>
                    <option value="project_file">Reference Assets / Files</option>
                    <option value="quotation">Quotation / Signed Agreement</option>
                    <option value="report">Review Report</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <DriveLinkInput
                label="Google Drive / Cloud Share Link"
                value={docLink}
                onChange={setDocLink}
                accessConfirmed={openAccessConfirmed}
                onAccessConfirmedChange={setOpenAccessConfirmed}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setShowDocLinkForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" isLoading={isSavingDocLink}>
                  Save Document Link
                </Button>
              </div>
            </form>
          )}

          {filteredDocuments.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredDocuments.map((d) => {
                const safeUrl = sanitizeSafeHttpUrl(d.fileUrl);
                return (
                  <li key={d.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-5 h-5 text-amber-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-slate-900 dark:text-white truncate">
                          {d.title}
                        </p>
                        <p className="text-xs text-slate-500 uppercase">
                          {d.documentType?.replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open
                        </a>
                      )}
                      {d.ownerId === userProfile?.uid && d.id && (
                        <button
                          type="button"
                          onClick={() => setDeleteDocId(d.id!)}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                          aria-label="Delete document link"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="p-12 text-center text-sm text-slate-500">
              No shared documents found.
            </div>
          )}
        </div>
      )}

      {/* SUPPORT & NOTIFICATIONS */}
      {activeTab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Support Ticket Center */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#F5B800]" />
              <h2 className="font-semibold text-slate-900 dark:text-white text-sm">
                Support Requests
              </h2>
            </div>

            <form
              onSubmit={handleSubmitSupport}
              className="p-5 border-b border-slate-100 dark:border-slate-800 space-y-3"
            >
              <Input
                label="Subject *"
                required
                value={supportSubject}
                onChange={(e) => setSupportSubject(e.target.value)}
                placeholder="e.g., Staging deployment access or invoice clarification"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Category
                  </label>
                  <select
                    value={supportCategory}
                    onChange={(e) => setSupportCategory(e.target.value as any)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="technical">Technical</option>
                    <option value="deliverable">Deliverable</option>
                    <option value="billing">Billing / Invoice</option>
                    <option value="account">Account</option>
                    <option value="general">General</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Priority
                  </label>
                  <select
                    value={supportPriority}
                    onChange={(e) => setSupportPriority(e.target.value as any)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Project (Optional)
                  </label>
                  <select
                    value={supportProjectId}
                    onChange={(e) => setSupportProjectId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">General</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Request Scope (Maintenance Plan Clarity)
                </label>
                <select
                  value={supportScope}
                  onChange={(e) => setSupportScope(e.target.value as any)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="general">General Support / Clarification</option>
                  <option value="maintenance_bug">Covered Bug Fix / Maintenance Issue</option>
                  <option value="new_feature_quote">New Feature / Change Request (Requires Separate Quotation)</option>
                </select>
              </div>
              <Textarea
                label="Message *"
                rows={3}
                required
                value={supportMessage}
                onChange={(e) => setSupportMessage(e.target.value)}
                placeholder="Describe your request clearly..."
              />
              <Button type="submit" size="sm" isLoading={submittingSupport}>
                Submit Support Ticket
              </Button>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {supportRequests.length > 0 ? (
                supportRequests.map((req) => (
                  <div key={req.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">
                        {req.subject}
                      </p>
                      <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {req.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{req.message}</p>
                    {req.adminResponse && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-900 dark:text-emerald-200">
                        <strong>Team Response:</strong> {req.adminResponse}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="p-6 text-center text-xs text-slate-500">No support requests submitted.</p>
              )}
            </div>
          </div>

          {/* Notifications Center */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#F5B800]" />
              <h2 className="font-semibold text-slate-900 dark:text-white text-sm">
                Notifications ({unreadNotifsCount} unread)
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
              {notifications.length > 0 ? (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 flex items-start justify-between gap-3 ${
                      n.read ? '' : 'bg-amber-50/40 dark:bg-amber-950/20'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                      <p className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDate(n.createdAt)}
                      </p>
                    </div>
                    {!n.read && n.id && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleMarkNotificationRead(n.id)}
                        className="shrink-0 text-xs"
                      >
                        Mark Read
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-10 text-center text-xs text-slate-500">
                  No notifications right now.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteDocId)}
        title="Remove Document Link"
        message="Are you sure you want to remove this shared document link from your workspace?"
        confirmLabel="Remove"
        isLoading={deletingDoc}
        onConfirm={handleDeleteDocument}
        onCancel={() => setDeleteDocId(null)}
      />
    </div>
  );
}
