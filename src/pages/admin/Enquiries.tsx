import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Enquiry, LeadCommunicationNote, Project } from '../../types';
import {
  ArrowRightCircle,
  BarChart2,
  Calendar,
  CheckCircle2,
  FileText,
  Kanban,
  MessageSquarePlus,
  Search,
  ShieldAlert,
  Table2,
  UserCheck,
  X,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { logActivity } from '../../lib/activityLogger';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShimmerTableRows } from '../../components/ui/DashboardSuspense';
import { queryClient } from '../../lib/queryClient';
import {
  dashboardQueryKeys,
  invalidateAdminCaches,
  useAdminUsers,
} from '../../hooks/useDashboardQueries';
import { invalidateBusinessCaches } from '../../hooks/useBusinessAutomationQueries';
import {
  computeLostLeadBreakdown,
  computeQuotationTotals,
  computeSalesFunnelMetrics,
  normalizePipelineStage,
} from '../../lib/businessAutomationEngine';
import { normalizeToCanonicalRole } from '../../lib/rbac';
import { trackFirestoreRead, trackFirestoreWrite } from '../../lib/resourceQuotaTracker';

const PIPELINE_STAGES: Array<{ value: Enquiry['status']; label: string; tone: string }> = [
  { value: 'NEW', label: 'New', tone: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200' },
  { value: 'CONTACTED', label: 'Contacted', tone: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' },
  { value: 'QUALIFIED', label: 'Qualified', tone: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
  { value: 'QUOTATION_SENT', label: 'Quotation Sent', tone: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' },
  { value: 'NEGOTIATION', label: 'Negotiation', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  { value: 'WON', label: 'Won / Converted', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { value: 'LOST', label: 'Lost', tone: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
];

const PRIORITY_STYLES: Record<string, string> = {
  urgent: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900',
  high: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900',
  medium: 'text-blue-700 bg-blue-50 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900',
  low: 'text-slate-600 bg-slate-100 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const LOST_REASONS = [
  'Budget Mismatch',
  'Timeline Unavailable',
  'Selected Another Vendor',
  'No Response / Stale',
  'Project Cancelled by Client',
  'Out of Technical Scope',
];

export default function Enquiries() {
  const { userProfile, currentUser } = useAuth();
  const { data: allUsers = [] } = useAdminUsers();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [enquiries, setEnquiries] = useState<Enquiry[]>(
    () => queryClient.getQueryData<Enquiry[]>(dashboardQueryKeys.adminEnquiries) || []
  );
  const [loading, setLoading] = useState(
    () => !queryClient.getQueryData<Enquiry[]>(dashboardQueryKeys.adminEnquiries)
  );
  const [viewMode, setViewMode] = useState<'table' | 'pipeline' | 'lost_analysis'>('table');
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('search') || '');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const [selectedLead, setSelectedLead] = useState<Enquiry | null>(null);
  const [convertingLead, setConvertingLead] = useState<Enquiry | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Lead drawer editable fields
  const [leadForm, setLeadForm] = useState({
    status: 'NEW' as Enquiry['status'],
    priority: 'medium' as NonNullable<Enquiry['priority']>,
    enquiryType: 'commercial' as Enquiry['enquiryType'],
    assignedTo: '',
    nextFollowUpDate: '',
    estimatedValue: '',
    lostReason: '',
  });
  const [noteChannel, setNoteChannel] = useState<LeadCommunicationNote['channel']>('call');
  const [noteText, setNoteText] = useState('');
  const [savingLead, setSavingLead] = useState(false);
  const [creatingQuote, setCreatingQuote] = useState(false);

  const staffOptions = useMemo(
    () =>
      allUsers.filter((u) => {
        const role = normalizeToCanonicalRole(u.role);
        return role === 'ADMIN' || role === 'EMPLOYEE' || role === 'MENTOR';
      }),
    [allUsers]
  );

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearchTerm(q);
  }, [searchParams]);

  useEffect(() => {
    let fallbackUnsub: (() => void) | null = null;
    const q = query(collection(db, 'enquiries'), orderBy('createdAt', 'desc'), limit(250));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: Enquiry[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        })) as Enquiry[];
        trackFirestoreRead(Math.max(1, items.length));
        setEnquiries(items);
        queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, items);
        setLoading(false);
      },
      () => {
        fallbackUnsub = onSnapshot(query(collection(db, 'enquiries'), limit(250)), (snap) => {
          const items: Enquiry[] = snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
          })) as Enquiry[];
          trackFirestoreRead(Math.max(1, items.length));
          setEnquiries(items);
          queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, items);
          setLoading(false);
        });
      }
    );

    return () => {
      unsubscribe();
      if (fallbackUnsub) fallbackUnsub();
    };
  }, []);

  const funnelStats = useMemo(() => computeSalesFunnelMetrics(enquiries), [enquiries]);
  const lostBreakdown = useMemo(() => computeLostLeadBreakdown(enquiries), [enquiries]);

  const conversionRate = useMemo(() => {
    const won = enquiries.filter((e) => normalizePipelineStage(e.status) === 'WON').length;
    return enquiries.length > 0 ? Math.round((won / enquiries.length) * 1000) / 10 : 0;
  }, [enquiries]);

  const openLeadDrawer = (lead: Enquiry) => {
    setSelectedLead(lead);
    setLeadForm({
      status: normalizePipelineStage(lead.status) as Enquiry['status'],
      priority: lead.priority || 'medium',
      enquiryType: lead.enquiryType || 'commercial',
      assignedTo: lead.assignedTo || '',
      nextFollowUpDate: lead.nextFollowUpDate || '',
      estimatedValue: String(lead.quotationAmount || lead.estimatedValue || ''),
      lostReason: lead.lostReason || '',
    });
    setNoteText('');
  };

  const handleStatusChange = async (id: string, newStatus: string) => {
    const previousList = enquiries;
    const nextList = enquiries.map((e) =>
      e.id === id ? ({ ...e, status: newStatus as Enquiry['status'] } as Enquiry) : e
    );
    setEnquiries(nextList);
    queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, nextList);

    try {
      await updateDoc(doc(db, 'enquiries', id), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateAdminCaches(['overview']);
      if (currentUser?.uid) {
        void logActivity(
          'CRM_STAGE_UPDATED',
          currentUser.uid,
          id,
          'enquiry',
          `Lead pipeline stage updated to ${newStatus}`
        );
      }
    } catch (error) {
      console.error('Failed to update status', error);
      setEnquiries(previousList);
      queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, previousList);
      setFeedback({ message: 'Failed to update lead stage.', type: 'error' });
    }
  };

  const handleSaveLeadDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead?.id) return;
    setSavingLead(true);
    try {
      const assignee = staffOptions.find((u) => (u.uid || u.id) === leadForm.assignedTo);
      const assignedToName = assignee
        ? `${assignee.firstName || ''} ${assignee.lastName || ''}`.trim() || assignee.email
        : '';
      const estNum = leadForm.estimatedValue ? Number(leadForm.estimatedValue) : 0;

      const patch: Record<string, any> = {
        status: leadForm.status,
        priority: leadForm.priority,
        enquiryType: leadForm.enquiryType,
        assignedTo: leadForm.assignedTo || '',
        assignedToName,
        nextFollowUpDate: leadForm.nextFollowUpDate || '',
        estimatedValue: Number.isFinite(estNum) && estNum >= 0 ? estNum : 0,
        lostReason: leadForm.status === 'LOST' ? leadForm.lostReason || 'Unspecified' : '',
        updatedAt: serverTimestamp(),
      };

      await updateDoc(doc(db, 'enquiries', selectedLead.id), patch);
      trackFirestoreWrite(1);
      setSelectedLead((prev) => (prev ? { ...prev, ...patch } : null));
      invalidateAdminCaches(['overview']);
      setFeedback({ message: 'Lead pipeline details saved.', type: 'success' });
      if (currentUser?.uid) {
        void logActivity(
          'CRM_LEAD_UPDATED',
          currentUser.uid,
          selectedLead.id,
          'enquiry',
          `Updated lead ${selectedLead.company || selectedLead.email} (${leadForm.status}, ${leadForm.priority})`
        );
      }
    } catch (err: any) {
      setFeedback({ message: err?.message || 'Failed to save lead details.', type: 'error' });
    } finally {
      setSavingLead(false);
    }
  };

  const handleAddCommunicationNote = async () => {
    if (!selectedLead?.id || !noteText.trim() || !currentUser?.uid) return;
    setSavingLead(true);
    try {
      const newNote: LeadCommunicationNote = {
        id: `comm_${Date.now()}`,
        channel: noteChannel,
        summary: noteText.trim().slice(0, 600),
        authorId: currentUser.uid,
        authorName:
          `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim() ||
          currentUser.email ||
          'Admin',
        createdAt: new Date().toISOString(),
      };
      const existingNotes = Array.isArray(selectedLead.communications)
        ? selectedLead.communications
        : [];
      const updatedNotes = [newNote, ...existingNotes].slice(0, 50);

      await updateDoc(doc(db, 'enquiries', selectedLead.id), {
        communications: updatedNotes,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      setSelectedLead((prev) => (prev ? { ...prev, communications: updatedNotes } : null));
      setNoteText('');
      setFeedback({ message: 'Communication entry recorded.', type: 'success' });
    } catch (err: any) {
      setFeedback({ message: err?.message || 'Failed to record communication.', type: 'error' });
    } finally {
      setSavingLead(false);
    }
  };

  const handleCreateQuotationFromLead = async () => {
    if (!selectedLead?.id || !currentUser?.uid) return;
    setCreatingQuote(true);
    try {
      const amount = Math.max(
        1000,
        Number(leadForm.estimatedValue) || Number(selectedLead.quotationAmount) || 25000
      );
      const items = [
        {
          id: 'item_1',
          description: `${selectedLead.serviceInterest || 'Engineering Solution'} — Scope & Delivery`,
          quantity: 1,
          unitPrice: amount,
          amount,
        },
      ];
      const totals = computeQuotationTotals(items, 18);
      const quoteNumber = `QT-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
      const validUntil = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const quoteRef = await addDoc(collection(db, 'quotations'), {
        quoteNumber,
        enquiryId: selectedLead.id,
        clientId: selectedLead.clientId || '',
        clientName:
          `${selectedLead.firstName || ''} ${selectedLead.lastName || ''}`.trim() ||
          selectedLead.name ||
          selectedLead.email,
        clientEmail: selectedLead.email || '',
        companyName: selectedLead.company || '',
        serviceCategory: selectedLead.serviceInterest || 'Software Engineering',
        items,
        subtotal: totals.subtotal,
        taxPercent: 18,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
        advancePercent: 40,
        currency: 'INR',
        validUntil,
        status: 'sent',
        notes: '40% advance upon approval; balance aligned with verified delivery milestones.',
        createdBy: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'enquiries', selectedLead.id), {
        quotationId: quoteRef.id,
        quotationAmount: totals.totalAmount,
        quotationStatus: 'sent',
        status: 'QUOTATION_SENT',
        updatedAt: serverTimestamp(),
      });

      trackFirestoreWrite(2);
      invalidateBusinessCaches(['quotations']);
      invalidateAdminCaches(['overview']);
      void logActivity(
        'QUOTATION_CREATED',
        currentUser.uid,
        quoteRef.id,
        'quotation',
        `Generated quotation ${quoteNumber} (₹${totals.totalAmount.toLocaleString('en-IN')}) for enquiry ${selectedLead.id}`
      );
      setFeedback({
        message: `Quotation ${quoteNumber} created & lead moved to Quotation Sent.`,
        type: 'success',
      });
      setSelectedLead(null);
    } catch (err: any) {
      setFeedback({ message: err?.message || 'Failed to generate quotation.', type: 'error' });
    } finally {
      setCreatingQuote(false);
    }
  };

  const executeConvertToProject = async () => {
    const enquiry = convertingLead;
    if (!enquiry?.id || enquiry.status === 'CONVERTED' || convertingId === enquiry.id) return;
    setConvertingId(enquiry.id);
    const previousList = enquiries;
    try {
      const effectiveClientId = enquiry.clientId || enquiry.id || 'guest_client';
      const pType =
        enquiry.enquiryType === 'student'
          ? 'student'
          : enquiry.enquiryType === 'research'
          ? 'research'
          : 'commercial';

      let startingStage = 'enquiry';
      if (pType === 'student') startingStage = 'student_enquiry';
      if (pType === 'research') startingStage = 'topic_discussion';

      const deterministicProjectId = `proj_from_enq_${enquiry.id}`;
      const newProjectRef = doc(db, 'projects', deterministicProjectId);
      const clientLabel =
        enquiry.company ||
        `${enquiry.firstName || ''} ${enquiry.lastName || ''}`.trim() ||
        enquiry.name ||
        'Client';
      const projectName = `${enquiry.serviceInterest || 'Project'} for ${clientLabel}`;

      const newProjectData: Omit<Project, 'id'> = {
        clientId: effectiveClientId,
        clientNameSnapshot: clientLabel,
        name: projectName,
        projectTitle: projectName,
        description: enquiry.projectDetails || enquiry.message || '',
        projectType: pType,
        ownershipType: 'client',
        budget: enquiry.quotationAmount || enquiry.estimatedValue || null,
        currency: 'INR',
        status: 'active',
        projectStatus: 'in_progress',
        stage: startingStage as any,
        progressPercentage: 5,
        startDate: new Date().toISOString().slice(0, 10),
        assignedEmployees: enquiry.assignedTo ? [enquiry.assignedTo] : [],
        createdBy: currentUser?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const nextEnquiries = enquiries.map((e) =>
        e.id === enquiry.id ? { ...e, status: 'CONVERTED' as Enquiry['status'] } : e
      );
      setEnquiries(nextEnquiries);
      queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, nextEnquiries);

      const batch = writeBatch(db);
      batch.set(newProjectRef, newProjectData, { merge: true });
      batch.update(doc(db, 'enquiries', enquiry.id), {
        status: 'CONVERTED',
        convertedProjectId: deterministicProjectId,
        convertedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (enquiry.clientId) {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          userId: enquiry.clientId,
          title: 'Enquiry Converted to Active Project',
          message: `Your enquiry for "${projectName}" has been approved and converted into an active project.`,
          type: 'project_update',
          read: false,
          link: '/dashboard?tab=projects',
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      trackFirestoreWrite(enquiry.clientId ? 3 : 2);
      invalidateAdminCaches(['projects', 'overview']);

      if (userProfile?.uid) {
        void logActivity(
          'PROJECT_CREATED',
          userProfile.uid,
          newProjectRef.id,
          'project',
          `Authorized project conversion from CRM lead ${enquiry.id}`
        );
      }

      setConvertingLead(null);
      setSelectedLead(null);
      navigate('/admin/projects');
    } catch (error) {
      console.error('Failed to convert to project', error);
      setEnquiries(previousList);
      queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, previousList);
      setFeedback({ message: 'Failed to convert lead into project.', type: 'error' });
    } finally {
      setConvertingId(null);
    }
  };

  const filteredEnquiries = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return enquiries.filter((e) => {
      const matchesSearch =
        !term ||
        `${e.name || ''} ${e.firstName || ''} ${e.lastName || ''} ${e.company || ''} ${e.email || ''} ${e.subject || ''} ${e.serviceInterest || ''} ${e.message || ''}`
          .toLowerCase()
          .includes(term);
      const normStage = normalizePipelineStage(e.status);
      const matchesStage = stageFilter === 'ALL' || normStage === stageFilter;
      const matchesPriority =
        priorityFilter === 'ALL' || (e.priority || 'medium') === priorityFilter;
      const matchesCategory =
        categoryFilter === 'ALL' || (e.enquiryType || 'commercial') === categoryFilter;
      return matchesSearch && matchesStage && matchesPriority && matchesCategory;
    });
  }, [enquiries, searchTerm, stageFilter, priorityFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-[#F5B800]">
            CRM & Sales Automation Pipeline
          </p>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Enquiries, Leads & Deal Pipeline
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Track leads from initial capture through quotation, follow-up, authorized conversion, and lost-lead analysis.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl border border-[var(--border-color)] bg-white dark:bg-slate-900">
          {[
            { id: 'table', label: 'Lead Ledger', icon: Table2 },
            { id: 'pipeline', label: 'Sales Pipeline', icon: Kanban },
            { id: 'lost_analysis', label: 'Lost Analysis', icon: BarChart2 },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id as any)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                viewMode === tab.id
                  ? 'bg-[#101828] text-[#F5B800]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pipeline Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {funnelStats.map((item) => (
          <button
            key={item.stage}
            type="button"
            onClick={() =>
              setStageFilter((prev) => (prev === item.stage ? 'ALL' : item.stage))
            }
            className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
              stageFilter === item.stage
                ? 'border-[#F5B800] bg-amber-50/50 dark:bg-amber-950/20'
                : 'border-[var(--border-color)] bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">
              {item.label}
            </div>
            <div className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
              {item.count}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              ₹{item.estimatedValue.toLocaleString('en-IN')}
            </div>
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search client, company, email, service..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-2.5 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
          >
            <option value="ALL">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
          >
            <option value="ALL">All Categories</option>
            <option value="commercial">Commercial</option>
            <option value="research">Research</option>
            <option value="student">Student</option>
            <option value="internship">Internship</option>
            <option value="general">General</option>
          </select>
          <span className="text-xs font-semibold text-[var(--text-secondary)] px-2 tabular-nums">
            Conversion: <strong className="text-emerald-600 dark:text-emerald-400">{conversionRate}%</strong>
          </span>
        </div>
      </div>

      {/* VIEW 1: TABLE LEDGER */}
      {viewMode === 'table' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 uppercase text-xs font-semibold border-b border-[var(--border-color)]">
                <tr>
                  <th className="px-5 py-3.5">Lead & Contact</th>
                  <th className="px-4 py-3.5">Category & Value</th>
                  <th className="px-4 py-3.5">Priority & Owner</th>
                  <th className="px-4 py-3.5">Next Follow-Up</th>
                  <th className="px-5 py-3.5 text-right">Pipeline Stage & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {loading ? (
                  <ShimmerTableRows rows={5} cols={5} />
                ) : filteredEnquiries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-[var(--text-secondary)]">
                      No matching enquiries found.
                    </td>
                  </tr>
                ) : (
                  filteredEnquiries.map((enq) => {
                    const normStage = normalizePipelineStage(enq.status);
                    const prio = enq.priority || 'medium';
                    const valueNum = Number(enq.quotationAmount || enq.estimatedValue || 0);
                    return (
                      <tr
                        key={enq.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-5 py-4">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {enq.firstName || enq.lastName
                              ? `${enq.firstName || ''} ${enq.lastName || ''}`.trim()
                              : enq.name || 'Prospect'}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                            {enq.company || 'Individual'} · {enq.email}
                          </div>
                          {(enq.communications?.length || 0) > 0 && (
                            <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-1">
                              {enq.communications?.length} logged note(s)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <div className="font-medium text-[var(--text-primary)] capitalize">
                            {enq.serviceInterest || enq.subject || 'Custom Solution'}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] uppercase mt-0.5">
                            {enq.enquiryType || 'commercial'}
                            {valueNum > 0 && (
                              <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                ₹{valueNum.toLocaleString('en-IN')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-block text-[11px] font-semibold uppercase px-2 py-0.5 rounded border ${
                              PRIORITY_STYLES[prio] || PRIORITY_STYLES.medium
                            }`}
                          >
                            {prio}
                          </span>
                          <div className="text-xs text-[var(--text-secondary)] mt-1 flex items-center gap-1">
                            <UserCheck className="w-3 h-3" />
                            <span>{enq.assignedToName || 'Unassigned'}</span>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-xs tabular-nums">
                          {enq.nextFollowUpDate ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                              <Calendar className="w-3.5 h-3.5 text-amber-500" />
                              {enq.nextFollowUpDate}
                            </span>
                          ) : (
                            <span className="text-slate-400">Not scheduled</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <select
                              value={normStage}
                              onChange={(e) => handleStatusChange(enq.id!, e.target.value)}
                              disabled={enq.status === 'CONVERTED'}
                              className="text-xs border border-[var(--border-color)] rounded-lg px-2 py-1.5 bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                            >
                              {PIPELINE_STAGES.map((st) => (
                                <option key={st.value} value={st.value}>
                                  {st.label}
                                </option>
                              ))}
                            </select>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openLeadDrawer(enq)}
                              className="text-xs px-2.5 py-1"
                            >
                              Manage
                            </Button>
                            {normStage !== 'WON' &&
                              normStage !== 'LOST' &&
                              enq.enquiryType !== 'internship' && (
                                <Button
                                  onClick={() => setConvertingLead(enq)}
                                  size="sm"
                                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 bg-[#101828] text-[#F5B800] hover:opacity-90"
                                >
                                  Convert <ArrowRightCircle className="w-3.5 h-3.5" />
                                </Button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: SALES PIPELINE BOARD */}
      {viewMode === 'pipeline' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {PIPELINE_STAGES.filter((s) => s.value !== 'LOST').map((stage) => {
            const items = filteredEnquiries.filter(
              (e) => normalizePipelineStage(e.status) === stage.value
            );
            return (
              <div
                key={stage.value}
                className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] flex flex-col min-h-[280px]"
              >
                <div className="p-3.5 border-b border-[var(--border-color)] flex items-center justify-between">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded ${stage.tone}`}>
                    {stage.label}
                  </span>
                  <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                    {items.length}
                  </span>
                </div>
                <div className="p-3 space-y-2.5 flex-1">
                  {items.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">No leads in stage</p>
                  ) : (
                    items.map((lead) => (
                      <div
                        key={lead.id}
                        onClick={() => openLeadDrawer(lead)}
                        className="p-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] hover:border-[#F5B800] transition-colors cursor-pointer space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {lead.company ||
                              `${lead.firstName || ''} ${lead.lastName || ''}`.trim() ||
                              lead.email}
                          </p>
                          <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-[#F5B800]">
                            {lead.priority || 'medium'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate">
                          {lead.serviceInterest || lead.subject || 'Project Enquiry'}
                        </p>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                          <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            ₹
                            {Number(lead.quotationAmount || lead.estimatedValue || 0).toLocaleString(
                              'en-IN'
                            )}
                          </span>
                          <span>{lead.nextFollowUpDate || 'No follow-up'}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 3: LOST LEAD ANALYSIS */}
      {viewMode === 'lost_analysis' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Lost Lead Root-Cause Breakdown
            </h2>
            {lostBreakdown.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No lost or rejected leads recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {lostBreakdown.map((item) => {
                  const totalLost = lostBreakdown.reduce((s, x) => s + x.count, 0);
                  const pct = totalLost > 0 ? Math.round((item.count / totalLost) * 100) : 0;
                  return (
                    <div key={item.reason} className="space-y-1">
                      <div className="flex justify-between text-xs font-medium text-[var(--text-primary)]">
                        <span>{item.reason}</span>
                        <span className="tabular-nums">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-rose-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-[var(--border-color)] p-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Pipeline Conversion Health
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                <p className="text-xs text-[var(--text-secondary)] uppercase font-semibold">
                  Win Rate
                </p>
                <p className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                  {conversionRate}%
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                <p className="text-xs text-[var(--text-secondary)] uppercase font-semibold">
                  Total Pipeline Leads
                </p>
                <p className="text-3xl font-extrabold text-[var(--text-primary)] tabular-nums mt-1">
                  {enquiries.length}
                </p>
              </div>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Mark any non-converting lead as <strong>Lost</strong> inside the Lead Workspace Drawer and assign a structured loss reason to improve pricing, follow-up cadence, and proposal win rates.
            </p>
          </div>
        </div>
      )}

      {/* LEAD WORKSPACE MODAL (CRM Details, Follow-Up, Communications, Quotation & Conversion) */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-[var(--border-color)] shadow-2xl">
            <div className="p-5 border-b border-[var(--border-color)] flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  {selectedLead.company ||
                    `${selectedLead.firstName || ''} ${selectedLead.lastName || ''}`.trim() ||
                    selectedLead.email}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {selectedLead.email} · {selectedLead.serviceInterest || 'General Enquiry'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-6">
              {(selectedLead.projectDetails || selectedLead.message) && (
                <div className="p-3.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs text-[var(--text-primary)]">
                  <span className="font-bold uppercase text-[10px] text-[var(--text-secondary)] block mb-1">
                    Client Requirement Summary
                  </span>
                  {selectedLead.projectDetails || selectedLead.message}
                </div>
              )}

              <form onSubmit={handleSaveLeadDetails} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Pipeline Stage
                    </label>
                    <select
                      value={leadForm.status}
                      onChange={(e) =>
                        setLeadForm({ ...leadForm, status: e.target.value as Enquiry['status'] })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                    >
                      {PIPELINE_STAGES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Lead Priority
                    </label>
                    <select
                      value={leadForm.priority}
                      onChange={(e) =>
                        setLeadForm({
                          ...leadForm,
                          priority: e.target.value as NonNullable<Enquiry['priority']>,
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Category
                    </label>
                    <select
                      value={leadForm.enquiryType}
                      onChange={(e) =>
                        setLeadForm({
                          ...leadForm,
                          enquiryType: e.target.value as Enquiry['enquiryType'],
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                    >
                      <option value="commercial">Commercial</option>
                      <option value="research">Research</option>
                      <option value="student">Student</option>
                      <option value="internship">Internship</option>
                      <option value="general">General</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Assigned Owner
                    </label>
                    <select
                      value={leadForm.assignedTo}
                      onChange={(e) => setLeadForm({ ...leadForm, assignedTo: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                    >
                      <option value="">Unassigned</option>
                      {staffOptions.map((u) => (
                        <option key={u.uid || u.id} value={u.uid || u.id}>
                          {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Next Follow-Up Date
                    </label>
                    <input
                      type="date"
                      value={leadForm.nextFollowUpDate}
                      onChange={(e) =>
                        setLeadForm({ ...leadForm, nextFollowUpDate: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Estimated Value (INR)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={leadForm.estimatedValue}
                      onChange={(e) =>
                        setLeadForm({ ...leadForm, estimatedValue: e.target.value })
                      }
                      placeholder="e.g. 75000"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                    />
                  </div>
                </div>

                {leadForm.status === 'LOST' && (
                  <div>
                    <label className="block text-xs font-semibold text-rose-600 mb-1">
                      Lost Lead Reason (Required for Analysis)
                    </label>
                    <select
                      value={leadForm.lostReason}
                      onChange={(e) => setLeadForm({ ...leadForm, lostReason: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-rose-300 bg-rose-50/40 dark:bg-rose-950/20 text-[var(--text-primary)]"
                    >
                      <option value="">-- Select Loss Reason --</option>
                      {LOST_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={creatingQuote}
                      onClick={handleCreateQuotationFromLead}
                      className="text-xs inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Generate Quotation
                    </Button>
                    {selectedLead.status !== 'CONVERTED' &&
                      selectedLead.enquiryType !== 'internship' && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setConvertingLead(selectedLead)}
                          className="text-xs inline-flex items-center gap-1.5 bg-[#101828] text-[#F5B800]"
                        >
                          <ArrowRightCircle className="w-3.5 h-3.5" />
                          Convert to Project
                        </Button>
                      )}
                  </div>
                  <Button type="submit" size="sm" isLoading={savingLead}>
                    Save Lead Details
                  </Button>
                </div>
              </form>

              {/* Customer Communication History */}
              <div className="pt-4 border-t border-[var(--border-color)] space-y-3">
                <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <MessageSquarePlus className="w-4 h-4 text-amber-500" />
                  Customer Communication History
                </h3>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={noteChannel}
                    onChange={(e) =>
                      setNoteChannel(e.target.value as LeadCommunicationNote['channel'])
                    }
                    className="px-2.5 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                  >
                    <option value="call">Phone Call</option>
                    <option value="email">Email</option>
                    <option value="meeting">Meeting</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="note">Internal Note</option>
                  </select>
                  <input
                    type="text"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Log call outcome, quotation discussion, or follow-up note..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddCommunicationNote}
                    disabled={!noteText.trim() || savingLead}
                  >
                    Add Log
                  </Button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {(selectedLead.communications || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No communication entries logged yet.</p>
                  ) : (
                    (selectedLead.communications || []).map((c) => (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-xs"
                      >
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span className="font-bold uppercase text-amber-600 dark:text-[#F5B800]">
                            {c.channel} · {c.authorName || 'Staff'}
                          </span>
                          <span className="tabular-nums">
                            {new Date(c.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[var(--text-primary)] mt-1">{c.summary}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Authorized Conversion Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(convertingLead)}
        title="Authorize Lead Conversion to Project"
        message={`Convert "${convertingLead?.company || convertingLead?.firstName || convertingLead?.email}" into an active commercial/engineering project in Firestore? This action creates the project record atomically and logs an audit entry.`}
        confirmLabel="Approve & Create Project"
        variant="primary"
        isLoading={Boolean(convertingId)}
        onConfirm={executeConvertToProject}
        onCancel={() => setConvertingLead(null)}
      />
    </div>
  );
}
