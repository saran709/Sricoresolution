import React, { useMemo, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Flag,
  Plus,
  Repeat,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { Project, ProjectTask, User } from '../../types';
import { Button } from '../ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { logActivity } from '../../lib/activityLogger';
import {
  invalidateAdminCaches,
  useAdminTasks,
  useAdminUsers,
} from '../../hooks/useDashboardQueries';
import { normalizeToCanonicalRole } from '../../lib/rbac';
import { normalizeTimestampToDate } from '../../lib/businessAutomationEngine';
import { trackFirestoreWrite } from '../../lib/resourceQuotaTracker';

interface ProjectDeliveryModalProps {
  project: Project;
  onClose: () => void;
  onUpdated?: (message: string) => void;
}

export const ProjectDeliveryModal: React.FC<ProjectDeliveryModalProps> = ({
  project,
  onClose,
  onUpdated,
}) => {
  const { userProfile } = useAuth();
  const { data: rawUsers = [] } = useAdminUsers();
  const { data: rawTasks = [] } = useAdminTasks(400);
  const users = rawUsers as User[];
  const allTasks = rawTasks as ProjectTask[];

  const projectId = project.id || project.projectId || '';

  const [activeSection, setActiveSection] = useState<'team' | 'milestones' | 'tasks' | 'delivery'>(
    'milestones'
  );
  const [saving, setSaving] = useState(false);

  // Team allocation
  const [projectManagerId, setProjectManagerId] = useState(project.projectManagerId || '');
  const [assignedEmployees, setAssignedEmployees] = useState<string[]>(
    project.assignedEmployees || []
  );
  const [assignedInterns, setAssignedInterns] = useState<string[]>(project.assignedInterns || []);

  // Milestones
  const [milestones, setMilestones] = useState(project.milestones || []);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDue, setNewMilestoneDue] = useState('');

  // Quick Task creation
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDue, setTaskDue] = useState('');

  // Approval & Delivery
  const [approvalStatus, setApprovalStatus] = useState<
    'pending' | 'approved' | 'revision_requested'
  >(project.approvalStatus || 'pending');
  const [deliveryConfirmed, setDeliveryConfirmed] = useState(Boolean(project.deliveryConfirmed));
  const [maintenancePlanName, setMaintenancePlanName] = useState(project.maintenancePlanName || '');

  const staffUsers = useMemo(
    () =>
      users.filter((u) => {
        const role = normalizeToCanonicalRole(u.role);
        return role === 'EMPLOYEE' || role === 'MENTOR' || role === 'ADMIN';
      }),
    [users]
  );

  const internUsers = useMemo(
    () => users.filter((u) => normalizeToCanonicalRole(u.role) === 'INTERN_STUDENT'),
    [users]
  );

  const linkedTasks = useMemo(
    () => allTasks.filter((t) => t.projectId === projectId),
    [allTasks, projectId]
  );

  const toggleId = (list: string[], id: string, setter: (v: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSaveTeam = async () => {
    if (!projectId) return;
    setSaving(true);
    try {
      const teamMemberIds = Array.from(
        new Set([...(projectManagerId ? [projectManagerId] : []), ...assignedEmployees, ...assignedInterns])
      );
      await updateDoc(doc(db, 'projects', projectId), {
        projectManagerId: projectManagerId || '',
        assignedEmployees,
        assignedInterns,
        teamMemberIds,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateAdminCaches(['projects']);
      if (userProfile?.uid) {
        void logActivity(
          'PROJECT_TEAM_ALLOCATED',
          userProfile.uid,
          projectId,
          'project',
          `Allocated ${teamMemberIds.length} team member(s) to ${project.projectTitle || project.name}`
        );
      }
      onUpdated?.('Project team allocation updated.');
    } finally {
      setSaving(false);
    }
  };

  const persistMilestones = async (
    nextMilestones: NonNullable<Project['milestones']>
  ) => {
    if (!projectId) return;
    setSaving(true);
    try {
      const completed = nextMilestones.filter((m) => m.status === 'completed').length;
      const progressPercentage =
        nextMilestones.length > 0
          ? Math.round((completed / nextMilestones.length) * 100)
          : project.progressPercentage || 0;

      await updateDoc(doc(db, 'projects', projectId), {
        milestones: nextMilestones,
        progressPercentage,
        updatedAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateAdminCaches(['projects']);
      setMilestones(nextMilestones);
      onUpdated?.(`Milestones saved (${progressPercentage}% complete).`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim()) return;
    const next = [
      ...milestones,
      {
        id: `ms-${Date.now()}`,
        title: newMilestoneTitle.trim(),
        dueDate: newMilestoneDue || undefined,
        status: 'pending' as const,
      },
    ];
    setNewMilestoneTitle('');
    setNewMilestoneDue('');
    await persistMilestones(next);
  };

  const handleCycleMilestoneStatus = async (id: string) => {
    const order: Array<'pending' | 'in_progress' | 'completed'> = [
      'pending',
      'in_progress',
      'completed',
    ];
    const next = milestones.map((m) => {
      if (m.id !== id) return m;
      const nextStatus = order[(order.indexOf(m.status) + 1) % order.length];
      return { ...m, status: nextStatus };
    });
    await persistMilestones(next);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !projectId) return;
    setSaving(true);
    try {
      const ref = await addDoc(collection(db, 'projectTasks'), {
        projectId,
        title: taskTitle.trim(),
        description: `Deliverable task for ${project.projectTitle || project.name}`,
        assignedTo: taskAssignee || userProfile?.uid || '',
        assignedBy: userProfile?.uid || '',
        status: 'TODO',
        priority: 'MEDIUM',
        dueDate: taskDue || null,
        createdAt: serverTimestamp(),
      });
      trackFirestoreWrite(1);
      invalidateAdminCaches(['tasks']);
      if (userProfile?.uid) {
        void logActivity(
          'PROJECT_TASK_CREATED',
          userProfile.uid,
          ref.id,
          'task',
          `Created task "${taskTitle.trim()}" on ${project.projectTitle || project.name}`
        );
      }
      setTaskTitle('');
      setTaskDue('');
      onUpdated?.('Project task added.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTaskDone = async (task: ProjectTask) => {
    if (!task.id) return;
    const nextStatus = task.status === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED';
    await updateDoc(doc(db, 'projectTasks', task.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    trackFirestoreWrite(1);
    invalidateAdminCaches(['tasks']);
  };

  const handleSaveDeliveryConfirmation = async () => {
    if (!projectId) return;
    setSaving(true);
    try {
      const updates: Record<string, any> = {
        approvalStatus,
        deliveryConfirmed,
        maintenancePlanName: maintenancePlanName.trim(),
        updatedAt: serverTimestamp(),
      };
      if (deliveryConfirmed) {
        updates.deliveryConfirmedAt = serverTimestamp();
        updates.deliveryConfirmedBy = userProfile?.uid || 'admin';
        updates.projectStatus = 'completed';
        updates.status = 'completed';
        updates.progressPercentage = 100;
      }
      await updateDoc(doc(db, 'projects', projectId), updates);
      trackFirestoreWrite(1);
      invalidateAdminCaches(['projects']);
      if (userProfile?.uid) {
        void logActivity(
          'PROJECT_DELIVERY_UPDATED',
          userProfile.uid,
          projectId,
          'project',
          `Updated approval (${approvalStatus}) & delivery confirmation (${deliveryConfirmed}) for ${project.projectTitle || project.name}`
        );
      }
      onUpdated?.(
        deliveryConfirmed
          ? 'Project delivery confirmed and marked Completed.'
          : 'Client approval & delivery status saved.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[var(--border-color)] w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between border-b border-[var(--border-color)] pb-4">
          <div>
            <span className="text-[11px] font-mono font-bold text-blue-600 uppercase">
              {project.projectCode || 'PROJECT DELIVERY HUB'}
            </span>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              {project.projectTitle || project.name}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Team allocation, milestone tracking, task deadlines, client approval &amp; handover.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'milestones', label: `Milestones (${milestones.length})`, icon: Flag },
            { id: 'team', label: `Team (${assignedEmployees.length + assignedInterns.length})`, icon: Users },
            { id: 'tasks', label: `Tasks & Deadlines (${linkedTasks.length})`, icon: Calendar },
            { id: 'delivery', label: 'Approval & Handover', icon: ClipboardCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* MILESTONES */}
        {activeSection === 'milestones' && (
          <div className="space-y-4">
            <form onSubmit={handleAddMilestone} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                placeholder="Add milestone (e.g. Firmware v1.0 Sign-off)"
                className="sm:col-span-2 rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="date"
                  value={newMilestoneDue}
                  onChange={(e) => setNewMilestoneDue(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                />
                <Button type="submit" size="sm" isLoading={saving}>
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </form>

            {milestones.length === 0 ? (
              <div className="p-6 text-center text-sm text-[var(--text-secondary)] border border-dashed border-[var(--border-color)] rounded-xl">
                No milestones yet. Add milestones to automatically compute project progress.
              </div>
            ) : (
              <div className="space-y-2">
                {milestones.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-color)] bg-slate-50/60 dark:bg-slate-800/40"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[var(--text-primary)]">
                        {m.title}
                      </div>
                      {m.dueDate && (
                        <div className="text-xs text-[var(--text-secondary)]">Due: {m.dueDate}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCycleMilestoneStatus(m.id)}
                      className={`uppercase text-[10px] font-bold px-2.5 py-1 rounded-md ${
                        m.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : m.status === 'in_progress'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                      title="Click to cycle status"
                    >
                      {m.status.replace('_', ' ')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TEAM ALLOCATION */}
        {activeSection === 'team' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Project Manager / Lead</label>
              <select
                value={projectManagerId}
                onChange={(e) => setProjectManagerId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="">Select Lead</option>
                {staffUsers.map((u) => (
                  <option key={u.uid || u.id} value={u.uid || u.id}>
                    {u.firstName} {u.lastName} ({normalizeToCanonicalRole(u.role)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl border border-[var(--border-color)]">
                <div className="text-xs font-bold uppercase text-[var(--text-secondary)] mb-2">
                  Assigned Employees &amp; Mentors
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {staffUsers.map((u) => {
                    const id = u.uid || u.id || '';
                    return (
                      <label key={id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={assignedEmployees.includes(id)}
                          onChange={() =>
                            toggleId(assignedEmployees, id, setAssignedEmployees)
                          }
                        />
                        <span>
                          {u.firstName} {u.lastName}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-[var(--border-color)]">
                <div className="text-xs font-bold uppercase text-[var(--text-secondary)] mb-2">
                  Assigned Interns
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {internUsers.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)]">No interns available.</p>
                  ) : (
                    internUsers.map((u) => {
                      const id = u.uid || u.id || '';
                      return (
                        <label key={id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={assignedInterns.includes(id)}
                            onChange={() => toggleId(assignedInterns, id, setAssignedInterns)}
                          />
                          <span>
                            {u.firstName} {u.lastName}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={handleSaveTeam} isLoading={saving}>
                Save Team Allocation
              </Button>
            </div>
          </div>
        )}

        {/* TASKS & DEADLINES */}
        {activeSection === 'tasks' && (
          <div className="space-y-4">
            <form onSubmit={handleCreateTask} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="New task title..."
                className="sm:col-span-2 rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <select
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
                className="rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">Assign To</option>
                {[...staffUsers, ...internUsers].map((u) => (
                  <option key={u.uid || u.id} value={u.uid || u.id}>
                    {u.firstName} {u.lastName}
                  </option>
                ))}
              </select>
              <div className="flex gap-1.5">
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-2 py-2 text-xs"
                />
                <Button type="submit" size="sm" isLoading={saving}>
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </form>

            {linkedTasks.length === 0 ? (
              <div className="p-6 text-center text-sm text-[var(--text-secondary)] border border-dashed border-[var(--border-color)] rounded-xl">
                No tasks linked to this project yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {linkedTasks.map((task) => {
                  const due = normalizeTimestampToDate(task.dueDate);
                  const isOverdue =
                    task.status !== 'COMPLETED' && due && due.getTime() < Date.now();
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-color)]"
                    >
                      <div>
                        <div className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
                          <span>{task.title}</span>
                          {isOverdue && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded">
                              <AlertTriangle className="w-3 h-3" /> Overdue
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          Due: {due ? due.toISOString().slice(0, 10) : 'No deadline'}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={task.status === 'COMPLETED' ? 'outline' : 'primary'}
                        onClick={() => handleToggleTaskDone(task)}
                      >
                        {task.status === 'COMPLETED' ? 'Reopen' : 'Mark Done'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CLIENT APPROVAL, DELIVERY CONFIRMATION & MAINTENANCE */}
        {activeSection === 'delivery' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Client Approval Status</label>
                <select
                  value={approvalStatus}
                  onChange={(e) => setApprovalStatus(e.target.value as any)}
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="pending">Pending Client Sign-off</option>
                  <option value="approved">Approved by Client</option>
                  <option value="revision_requested">Revision Requested</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Maintenance / AMC Plan Note
                </label>
                <input
                  value={maintenancePlanName}
                  onChange={(e) => setMaintenancePlanName(e.target.value)}
                  placeholder="e.g. 12-Month SLA & Cloud Support"
                  className="w-full rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 cursor-pointer">
              <input
                type="checkbox"
                checked={deliveryConfirmed}
                onChange={(e) => setDeliveryConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <div className="text-xs text-emerald-900 dark:text-emerald-200">
                <strong className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Final Delivery &amp; Handover
                </strong>
                <span>
                  Marks project as 100% Completed and records delivery confirmation timestamp in
                  Firestore.
                </span>
              </div>
            </label>

            <div className="p-3.5 rounded-xl border border-[var(--border-color)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <Repeat className="w-4 h-4 text-blue-600" />
                <span>
                  Attach a recurring monthly/annual maintenance plan for this project in Recurring
                  Revenue.
                </span>
              </div>
              <Link
                to="/admin/subscriptions"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline shrink-0"
              >
                Open Subscriptions <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button onClick={handleSaveDeliveryConfirmation} isLoading={saving}>
                Save Handover Status
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
