import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, UserPlus, X, Save } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import {
  createAssignment,
  deleteAssessment,
  listAssessments,
  listGroups,
  listQuestions,
  saveAssessment,
} from '../../../lib/coding/codingService';
import {
  ASSESSMENT_CATEGORIES,
  ASSESSMENT_STATUSES,
  DIFFICULTY_LEVELS,
  getDifficultyBadge,
  getStatusBadge,
} from '../../../lib/coding/constants';
import type {
  AssessmentCategory,
  AssessmentGroup,
  AssessmentQuestionRef,
  AssessmentStatus,
  AssessmentVisibility,
  CodingAssessment,
  CodingQuestion,
  DifficultyLevel,
} from '../../../types/coding';

export default function AssessmentManager() {
  const { userProfile, currentUser } = useAuth();
  const [assessments, setAssessments] = useState<CodingAssessment[]>([]);
  const [questions, setQuestions] = useState<CodingQuestion[]>([]);
  const [groups, setGroups] = useState<AssessmentGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [assignModal, setAssignModal] = useState<CodingAssessment | null>(null);
  const [assignTargetType, setAssignTargetType] = useState<'all' | 'group' | 'user'>('all');
  const [assignGroupId, setAssignGroupId] = useState('');
  const [assignUserId, setAssignUserId] = useState('');
  const [assignMsg, setAssignMsg] = useState('');

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<AssessmentCategory>('internship_recruitment');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [passingMarks, setPassingMarks] = useState(10);
  const [status, setStatus] = useState<AssessmentStatus>('draft');
  const [visibility, setVisibility] = useState<AssessmentVisibility>('public');
  const [randomizeOrder, setRandomizeOrder] = useState(false);
  const [allowNegativeMarking, setAllowNegativeMarking] = useState(false);
  const [autoReleaseResults, setAutoReleaseResults] = useState(true);
  const [enableCertificate, setEnableCertificate] = useState(true);
  const [certificateMinPercentage, setCertificateMinPercentage] = useState(60);
  const [certificateSignerName, setCertificateSignerName] = useState('Authorized Signatory');
  const [certificateSignerTitle, setCertificateSignerTitle] = useState('Director, Sri Core Solutions');
  const [instructions, setInstructions] = useState('');
  const [selectedRefs, setSelectedRefs] = useState<AssessmentQuestionRef[]>([]);
  const [eligibleGroupIds, setEligibleGroupIds] = useState<string[]>([]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [a, q, g] = await Promise.all([
        listAssessments(false),
        listQuestions(),
        listGroups(),
      ]);
      setAssessments(a);
      setQuestions(q);
      setGroups(g);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openCreate = () => {
    setEditingId(undefined);
    setTitle('');
    setDescription('');
    setCategory('internship_recruitment');
    setDifficulty('beginner');
    setDurationMinutes(45);
    setMaxAttempts(1);
    setPassingMarks(10);
    setStatus('draft');
    setVisibility('public');
    setRandomizeOrder(false);
    setAllowNegativeMarking(false);
    setAutoReleaseResults(true);
    setEnableCertificate(true);
    setCertificateMinPercentage(60);
    setCertificateSignerName('Authorized Signatory');
    setCertificateSignerTitle('Director, Sri Core Solutions');
    setInstructions('');
    setSelectedRefs([]);
    setEligibleGroupIds([]);
    setShowEditor(true);
  };

  const openEdit = (a: CodingAssessment) => {
    setEditingId(a.id);
    setTitle(a.title);
    setDescription(a.description);
    setCategory(a.category);
    setDifficulty(a.difficulty);
    setDurationMinutes(a.durationMinutes);
    setMaxAttempts(a.maxAttempts || 1);
    setPassingMarks(a.passingMarks);
    setStatus(a.status);
    setVisibility(a.visibility);
    setRandomizeOrder(Boolean(a.randomizeOrder));
    setAllowNegativeMarking(Boolean(a.allowNegativeMarking));
    setAutoReleaseResults(Boolean(a.autoReleaseResults));
    setEnableCertificate(Boolean(a.enableCertificate));
    setCertificateMinPercentage(a.certificateMinPercentage ?? 60);
    setCertificateSignerName(a.certificateSignerName || 'Authorized Signatory');
    setCertificateSignerTitle(a.certificateSignerTitle || 'Director, Sri Core Solutions');
    setInstructions(a.instructions || '');
    setSelectedRefs(a.questions || []);
    setEligibleGroupIds(a.eligibleGroupIds || []);
    setShowEditor(true);
  };

  const toggleQuestion = (q: CodingQuestion) => {
    if (!q.id) return;
    const exists = selectedRefs.find((r) => r.questionId === q.id);
    if (exists) {
      setSelectedRefs(selectedRefs.filter((r) => r.questionId !== q.id));
    } else {
      setSelectedRefs([
        ...selectedRefs,
        { questionId: q.id, order: selectedRefs.length + 1, marks: q.marks || 10, negativeMarks: 0 },
      ]);
    }
  };

  const totalMarks = selectedRefs.reduce((sum, r) => sum + (Number(r.marks) || 0), 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const uid = userProfile?.uid || currentUser?.uid || '';
      await saveAssessment(
        {
          title: title.trim(),
          description: description.trim(),
          category,
          difficulty,
          durationMinutes: Number(durationMinutes) || 30,
          maxAttempts: Number(maxAttempts) || 1,
          totalMarks,
          passingMarks: Math.min(Number(passingMarks) || 0, totalMarks),
          questions: selectedRefs.map((r, i) => ({ ...r, order: i + 1 })),
          randomizeOrder,
          allowNegativeMarking,
          visibility,
          eligibleGroupIds,
          instructions,
          status,
          autoReleaseResults,
          enableCertificate,
          certificateMinPercentage: Number(certificateMinPercentage) || 60,
          certificateSignerName,
          certificateSignerTitle,
          createdBy: uid,
        },
        uid,
        editingId,
        userProfile?.email,
        userProfile?.role
      );
      setShowEditor(false);
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal?.id) return;
    try {
      await createAssignment(
        {
          assessmentId: assignModal.id,
          assessmentTitle: assignModal.title,
          targetType: assignTargetType,
          ...(assignTargetType === 'group' ? { groupId: assignGroupId } : {}),
          ...(assignTargetType === 'user' ? { userId: assignUserId.trim() } : {}),
          assignedBy: userProfile?.uid || currentUser?.uid || '',
          status: 'assigned',
        },
        userProfile?.uid || currentUser?.uid || ''
      );
      setAssignMsg('Assignment created successfully.');
      setTimeout(() => {
        setAssignModal(null);
        setAssignMsg('');
      }, 1000);
    } catch (err: any) {
      setAssignMsg(err?.message || 'Failed to assign assessment.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Assessment Management</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Configure timed Python examinations, certificate eligibility, and group/candidate assignments.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
        >
          <Plus className="w-4 h-4" /> Create Assessment
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Assessment</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Difficulty</th>
              <th className="px-4 py-3">Duration</th>
              <th className="px-4 py-3">Questions / Marks</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading assessments...</td></tr>
            ) : assessments.length === 0 ? (
              <tr><td colSpan={6} className="p-8 text-center text-slate-500">No assessments created yet.</td></tr>
            ) : (
              assessments.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900 dark:text-white">{a.title}</p>
                    <p className="text-xs text-slate-500 capitalize">{a.category.replace(/_/g, ' ')}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getStatusBadge(a.status)}`}>
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${getDifficultyBadge(a.difficulty)}`}>
                      {a.difficulty}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">{a.durationMinutes} min</td>
                  <td className="px-4 py-3 font-mono text-xs">{a.questions?.length || 0} Q / {a.totalMarks} M</td>
                  <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setAssignModal(a)}
                      title="Assign"
                      className="p-1.5 rounded hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-600"
                    >
                      <UserPlus className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => openEdit(a)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (a.id && window.confirm(`Delete assessment "${a.title}"?`)) {
                          await deleteAssessment(a.id, a.title, userProfile?.uid || currentUser?.uid || '');
                          await loadAll();
                        }
                      }}
                      className="p-1.5 rounded hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {showEditor && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Assessment' : 'Create Assessment'}
              </h2>
              <button type="button" onClick={() => setShowEditor(false)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold">Title *</span>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </label>
              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold">Description</span>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Category</span>
                <select value={category} onChange={(e) => setCategory(e.target.value as AssessmentCategory)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                  {ASSESSMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Difficulty</span>
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                  {DIFFICULTY_LEVELS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Status</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as AssessmentStatus)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                  {ASSESSMENT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Visibility</span>
                <select value={visibility} onChange={(e) => setVisibility(e.target.value as AssessmentVisibility)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                  <option value="public">Public (All Signed-In Candidates)</option>
                  <option value="group">Assigned Groups Only</option>
                  <option value="private">Private (Explicit Assignment)</option>
                </select>
              </label>
              <div className="grid grid-cols-3 gap-2 md:col-span-2">
                <label className="space-y-1">
                  <span className="font-semibold text-xs">Duration (min)</span>
                  <input type="number" min={5} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-xs">Max Attempts</span>
                  <input type="number" min={1} max={10} value={maxAttempts} onChange={(e) => setMaxAttempts(Number(e.target.value))} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-xs">Passing Marks (of {totalMarks})</span>
                  <input type="number" min={0} value={passingMarks} onChange={(e) => setPassingMarks(Number(e.target.value))} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </label>
              </div>

              <div className="md:col-span-2 flex flex-wrap gap-5 pt-1 text-xs">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={randomizeOrder} onChange={(e) => setRandomizeOrder(e.target.checked)} /> Randomize Question Order</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={allowNegativeMarking} onChange={(e) => setAllowNegativeMarking(e.target.checked)} /> Negative Marking</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={autoReleaseResults} onChange={(e) => setAutoReleaseResults(e.target.checked)} /> Auto-Release Results</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={enableCertificate} onChange={(e) => setEnableCertificate(e.target.checked)} /> Issue Certificate on Pass</label>
              </div>

              {enableCertificate && (
                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold">Min % for Certificate</span>
                    <input type="number" min={1} max={100} value={certificateMinPercentage} onChange={(e) => setCertificateMinPercentage(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Signer Name</span>
                    <input value={certificateSignerName} onChange={(e) => setCertificateSignerName(e.target.value)} className="w-full h-9 px-2 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Signer Title</span>
                    <input value={certificateSignerTitle} onChange={(e) => setCertificateSignerTitle(e.target.value)} className="w-full h-9 px-2 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900" />
                  </label>
                </div>
              )}

              <label className="md:col-span-2 space-y-1">
                <span className="font-semibold">Candidate Instructions</span>
                <textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </label>

              {/* Question Picker */}
              <div className="md:col-span-2 space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold">Select Questions ({selectedRefs.length} selected &bull; Total {totalMarks} Marks)</span>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  {questions.map((q) => {
                    const sel = selectedRefs.find((r) => r.questionId === q.id);
                    return (
                      <div key={q.id} className="p-2.5 flex items-center justify-between gap-3 text-xs">
                        <label className="flex items-center gap-2.5 flex-1 cursor-pointer">
                          <input type="checkbox" checked={Boolean(sel)} onChange={() => toggleQuestion(q)} />
                          <span className="font-semibold text-slate-900 dark:text-white">{q.title}</span>
                          <span className="text-slate-500 capitalize">({q.type.replace(/_/g, ' ')})</span>
                        </label>
                        {sel && (
                          <input
                            type="number"
                            min={1}
                            value={sel.marks}
                            onChange={(e) => setSelectedRefs(selectedRefs.map((r) => (r.questionId === q.id ? { ...r, marks: Number(e.target.value) } : r)))}
                            className="w-16 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                            title="Marks"
                          />
                        )}
                      </div>
                    );
                  })}
                  {questions.length === 0 && (
                    <div className="p-4 text-center text-slate-500">Create questions in the Question Bank first.</div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setShowEditor(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm disabled:opacity-50">
                <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Assessment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Modal */}
      {assignModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={handleAssignSubmit} className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg text-slate-900 dark:text-white">Assign Assessment</h2>
              <button type="button" onClick={() => setAssignModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-slate-500">{assignModal.title}</p>
            <select value={assignTargetType} onChange={(e) => setAssignTargetType(e.target.value as any)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option value="all">All Eligible Candidates</option>
              <option value="group">Specific Group / Intern Batch</option>
              <option value="user">Specific User UID</option>
            </select>
            {assignTargetType === 'group' && (
              <select required value={assignGroupId} onChange={(e) => setAssignGroupId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="">Select group...</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.memberIds?.length || 0})</option>)}
              </select>
            )}
            {assignTargetType === 'user' && (
              <input required value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)} placeholder="Firebase User UID" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
            )}
            {assignMsg && <p className="text-xs font-semibold text-emerald-600">{assignMsg}</p>}
            <button type="submit" className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm">
              Confirm Assignment
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
