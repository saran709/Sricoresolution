import React, { useEffect, useState } from 'react';
import { Users, Award, Shield, Plus, Trash2, Download } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import {
  deleteGroup,
  listAllCertificates,
  listAssessmentAuditLogs,
  listGroups,
  saveGroup,
  setCertificateStatus,
} from '../../../lib/coding/codingService';
import { downloadCertificatePdf } from '../../../lib/coding/pdfReport';
import { formatDateOnly, formatTimestamp } from '../../../lib/coding/constants';
import type {
  AssessmentAuditLog,
  AssessmentCertificate,
  AssessmentGroup,
} from '../../../types/coding';

export default function GroupsAndCertificatesManager() {
  const { userProfile, currentUser } = useAuth();
  const [tab, setTab] = useState<'groups' | 'certificates' | 'audit'>('groups');
  const [groups, setGroups] = useState<AssessmentGroup[]>([]);
  const [certs, setCerts] = useState<AssessmentCertificate[]>([]);
  const [logs, setLogs] = useState<AssessmentAuditLog[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [groupType, setGroupType] = useState<AssessmentGroup['type']>('intern_batch');
  const [memberIdsText, setMemberIdsText] = useState('');

  const loadAll = async () => {
    const [g, c, l] = await Promise.all([
      listGroups(),
      listAllCertificates(),
      listAssessmentAuditLogs(100),
    ]);
    setGroups(g);
    setCerts(c);
    setLogs(l);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    const memberIds = memberIdsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    await saveGroup(
      {
        name: groupName.trim(),
        description: groupDesc.trim(),
        type: groupType,
        memberIds,
        createdBy: userProfile?.uid || currentUser?.uid || '',
      },
      userProfile?.uid || currentUser?.uid || ''
    );
    setGroupName('');
    setGroupDesc('');
    setMemberIdsText('');
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Groups, Certificates &amp; Audit Logs</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Organize student/intern batches, manage issued credentials, and inspect immutable security logs.
        </p>
      </div>

      <div className="flex gap-1 bg-white dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-800 w-fit">
        <button type="button" onClick={() => setTab('groups')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-bold ${tab === 'groups' ? 'bg-slate-900 text-amber-400' : 'text-slate-600 dark:text-slate-400'}`}>
          <Users className="w-3.5 h-3.5" /> Groups ({groups.length})
        </button>
        <button type="button" onClick={() => setTab('certificates')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-bold ${tab === 'certificates' ? 'bg-slate-900 text-amber-400' : 'text-slate-600 dark:text-slate-400'}`}>
          <Award className="w-3.5 h-3.5" /> Certificates ({certs.length})
        </button>
        <button type="button" onClick={() => setTab('audit')} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-bold ${tab === 'audit' ? 'bg-slate-900 text-amber-400' : 'text-slate-600 dark:text-slate-400'}`}>
          <Shield className="w-3.5 h-3.5" /> Audit Logs ({logs.length})
        </button>
      </div>

      {tab === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateGroup} className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit text-sm">
            <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-amber-500" /> New Group / Batch
            </h2>
            <input required value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Group Name (e.g. Python Batch 2026)" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <select value={groupType} onChange={(e) => setGroupType(e.target.value as any)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="intern_batch">Intern Batch</option>
              <option value="training_group">Training Group</option>
              <option value="student_cohort">Student Cohort</option>
              <option value="employee_team">Employee Team</option>
              <option value="custom">Custom Group</option>
            </select>
            <textarea rows={2} value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} placeholder="Description" className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <textarea rows={3} value={memberIdsText} onChange={(e) => setMemberIdsText(e.target.value)} placeholder="Member Firebase UIDs (comma or newline separated)" className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-xs" />
            <button type="submit" className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs">
              Create Group
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {groups.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">No groups created yet.</div>
            ) : (
              groups.map((g) => (
                <div key={g.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{g.name}</p>
                    <p className="text-xs text-slate-500 capitalize">
                      {g.type.replace(/_/g, ' ')} &bull; {g.memberIds?.length || 0} members
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (g.id && window.confirm(`Delete group "${g.name}"?`)) {
                        await deleteGroup(g.id, g.name, userProfile?.uid || currentUser?.uid || '');
                        await loadAll();
                      }
                    }}
                    className="p-1.5 rounded text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'certificates' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Certificate ID</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Assessment</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {certs.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-slate-500">No certificates issued yet.</td></tr>
              ) : (
                certs.map((c) => (
                  <tr key={c.certificateId}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">{c.certificateId}</td>
                    <td className="px-4 py-3 font-semibold">{c.studentName}</td>
                    <td className="px-4 py-3 text-xs">{c.assessmentTitle} ({formatDateOnly(c.completionDate)})</td>
                    <td className="px-4 py-3 font-mono text-xs">{c.percentage.toFixed(1)}%</td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${c.status === 'valid' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                      <button type="button" onClick={() => downloadCertificatePdf(c)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800" title="Download PDF">
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await setCertificateStatus(
                            c.certificateId,
                            c.status === 'valid' ? 'revoked' : 'valid',
                            userProfile?.uid || currentUser?.uid || ''
                          );
                          await loadAll();
                        }}
                        className="px-2.5 py-1 rounded text-xs font-semibold border border-slate-300 dark:border-slate-700"
                      >
                        {c.status === 'valid' ? 'Revoke' : 'Restore'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-slate-500">No audit events recorded yet.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatTimestamp(l.timestamp)}</td>
                    <td className="px-4 py-3 font-mono font-bold text-amber-600 dark:text-amber-400">{l.action}</td>
                    <td className="px-4 py-3 uppercase">{l.resourceType}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{l.performedByEmail || l.performedBy}</td>
                    <td className="px-4 py-3">{l.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
