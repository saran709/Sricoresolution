import React, { useEffect, useMemo, useState } from 'react';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, writeBatch, serverTimestamp, limit } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { InternshipApplication, User } from '../../types';
import { Search, X, ExternalLink, UserCheck, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { logActivity } from '../../lib/activityLogger';
import { useAuth } from '../../contexts/AuthContext';
import { ShimmerTableRows } from '../../components/ui/DashboardSuspense';
import { invalidateAdminCaches, useAdminUsers } from '../../hooks/useDashboardQueries';
import { sanitizeSafeHttpUrl } from '../../components/ui/DriveLinkInput';

const STATUSES: { value: InternshipApplication['status']; label: string }[] = [
  { value: 'internship_enquiry', label: 'Enquiry' },
  { value: 'program_selection', label: 'Program Selection' },
  { value: 'registration', label: 'Registration' },
  { value: 'payment', label: 'Payment' },
  { value: 'application_verification', label: 'Verification' },
  { value: 'approved', label: 'Approved' },
  { value: 'onboarding', label: 'Onboarding' },
  { value: 'mentor_assignment', label: 'Mentor Assignment' },
  { value: 'training', label: 'Training' },
  { value: 'assignments', label: 'Assignments' },
  { value: 'practical_work', label: 'Practical Work' },
  { value: 'project', label: 'Project' },
  { value: 'evaluation', label: 'Evaluation' },
  { value: 'completed', label: 'Completed' },
  { value: 'certificate', label: 'Certificate' },
  { value: 'rejected', label: 'Rejected' }
];

export default function AdminInternships() {
  const { userProfile } = useAuth();
  const { data: cachedUsers = [] } = useAdminUsers();
  const [rawApplications, setRawApplications] = useState<InternshipApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [promotingAppId, setPromotingAppId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const usersById = useMemo(() => {
    const map = new Map<string, User>();
    cachedUsers.forEach((u) => {
      if (u.id) map.set(u.id, u);
      if (u.uid) map.set(u.uid, u);
    });
    return map;
  }, [cachedUsers]);

  useEffect(() => {
    setLoading(true);
    let fallbackUnsub: (() => void) | null = null;
    const q = query(
      collection(db, 'internship_applications'),
      orderBy('createdAt', 'desc'),
      limit(250)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map(
          (d) => ({ id: d.id, ...d.data() } as InternshipApplication)
        );
        setRawApplications(items);
        setLoading(false);
      },
      (error) => {
        console.warn('Realtime internship listener error, falling back:', error);
        fallbackUnsub = onSnapshot(
          query(collection(db, 'internship_applications'), limit(250)),
          (snap) => {
            const items = snap.docs.map(
              (d) => ({ id: d.id, ...d.data() } as InternshipApplication)
            );
            setRawApplications(items);
            setLoading(false);
          }
        );
      }
    );

    return () => {
      unsubscribe();
      if (fallbackUnsub) fallbackUnsub();
    };
  }, []);

  const applications = useMemo(
    () =>
      rawApplications.map((app) => ({
        ...app,
        candidate: app.candidateId ? usersById.get(app.candidateId) : undefined,
      })),
    [rawApplications, usersById]
  );

  const selectedApp = useMemo(
    () => applications.find((a) => a.id === selectedAppId) || null,
    [applications, selectedAppId]
  );

  const handleStatusChange = async (
    app: InternshipApplication,
    newStatus: InternshipApplication['status']
  ) => {
    if (!app.id) return;
    const previousStatus = app.status;

    // Optimistic UI update before awaiting Firestore roundtrip
    setRawApplications((prev) =>
      prev.map((p) => (p.id === app.id ? { ...p, status: newStatus } : p))
    );

    try {
      await updateDoc(doc(db, 'internship_applications', app.id), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });

      invalidateAdminCaches(['overview']);

      if (userProfile?.uid) {
        void logActivity(
          'INTERNSHIP_STATUS_UPDATED',
          userProfile.uid,
          app.id,
          'user',
          `Internship workflow updated from ${previousStatus} to ${newStatus}`
        );
      }
    } catch (error) {
      console.error('Failed to update internship status', error);
      setRawApplications((prev) =>
        prev.map((p) => (p.id === app.id ? { ...p, status: previousStatus } : p))
      );
    }
  };

  const handleConvertApplicantToIntern = async (app: InternshipApplication & { candidate?: User }) => {
    if (!app.id || !app.candidateId || promotingAppId === app.id) return;
    setPromotingAppId(app.id);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'internship_applications', app.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', app.candidateId), {
        role: 'INTERN',
        canonicalRole: 'INTERN_STUDENT',
        programId: app.programId || '',
        convertedToInternAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const notifRef = doc(collection(db, 'notifications'));
      batch.set(notifRef, {
        userId: app.candidateId,
        title: 'Internship Application Approved',
        message: `Your application for ${app.programTitle || app.programId || 'the Internship Program'} has been approved and your account is now an active Intern.`,
        type: 'internship_update',
        read: false,
        link: '/dashboard?tab=overview',
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      invalidateAdminCaches(['users', 'overview']);
      if (userProfile?.uid) {
        void logActivity(
          'CONVERT_CANDIDATE',
          userProfile.uid,
          app.candidateId,
          'user',
          `Approved internship application ${app.id} and promoted candidate to Intern`
        );
      }
      setFeedback(
        `Application approved and ${
          app.candidate ? `${app.candidate.firstName} ${app.candidate.lastName}` : app.candidateName || 'applicant'
        } promoted to active Intern.`
      );
      setTimeout(() => setFeedback(null), 5000);
    } catch (error) {
      console.error('Failed to convert applicant to intern:', error);
    } finally {
      setPromotingAppId(null);
    }
  };

  const filteredApplications = applications.filter((a) =>
    `${a.candidate?.firstName || ''} ${a.candidate?.lastName || ''} ${a.candidateName || ''} ${a.candidate?.email || ''} ${a.candidateEmail || ''} ${a.programId || ''}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Internship Workflow</h1>
          <p className="text-sm text-slate-500">Manage operational stages for internships and training</p>
        </div>
      </div>

      {feedback && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-4 bg-slate-50">
          <div className="relative w-full max-w-md">
            <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search by candidate name or email..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase font-semibold">
              <tr>
                <th className="px-6 py-4">Candidate</th>
                <th className="px-6 py-4">Program & Education</th>
                <th className="px-6 py-4">Applied On</th>
                <th className="px-6 py-4 text-right">Current Stage</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <ShimmerTableRows rows={5} cols={4} />
              ) : filteredApplications.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                    No internship applications found.
                  </td>
                </tr>
              ) : (
                filteredApplications.map((app) => (
                  <tr key={app.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900">
                        {app.candidate
                          ? `${app.candidate.firstName} ${app.candidate.lastName}`
                          : app.candidateName || 'Unknown Candidate'}
                      </div>
                      <div className="text-slate-500 text-xs mt-1">
                        {app.candidate?.email || app.candidateEmail}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-800 text-xs uppercase tracking-wider">
                        {app.programTitle || app.programId}
                      </div>
                      <div className="text-slate-500 text-xs mt-1">{app.education || 'N/A'}</div>
                    </td>
                    <td className="px-6 py-4">
                      {app.createdAt?.toDate ? new Date(app.createdAt.toDate()).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="px-6 py-4 text-right flex items-center justify-end gap-3">
                      <select 
                        value={app.status}
                        onChange={(e) => handleStatusChange(app, e.target.value as any)}
                        className="text-sm border border-slate-300 rounded-md px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 w-[180px]"
                      >
                        {STATUSES.map(status => (
                          <option key={status.value} value={status.value}>
                            {status.label}
                          </option>
                        ))}
                      </select>
                      
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedAppId(app.id || null)}
                      >
                        View
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Application Detail & Conversion Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Internship Application Review
                </h2>
                <p className="text-xs text-slate-500">
                  Application ID: <span className="font-mono">{selectedApp.id}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAppId(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
              <div>
                <p className="text-slate-400 uppercase font-semibold">Candidate</p>
                <p className="font-bold text-slate-900 text-sm mt-0.5">
                  {selectedApp.candidate
                    ? `${selectedApp.candidate.firstName} ${selectedApp.candidate.lastName}`
                    : selectedApp.candidateName || 'Applicant'}
                </p>
                <p className="font-mono text-slate-600">
                  {selectedApp.candidate?.email || selectedApp.candidateEmail || 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-slate-400 uppercase font-semibold">Program & Track</p>
                <p className="font-bold text-slate-900 text-sm mt-0.5">
                  {selectedApp.programTitle || selectedApp.programId}
                </p>
                <p className="text-slate-600">
                  Education: {selectedApp.education || 'Not specified'}
                </p>
              </div>
              {(selectedApp as any).skills && (
                <div className="sm:col-span-2">
                  <p className="text-slate-400 uppercase font-semibold">Technical Skills</p>
                  <p className="text-slate-700 mt-0.5">{(selectedApp as any).skills}</p>
                </div>
              )}
              {((selectedApp as any).resumeUrl || (selectedApp as any).portfolioUrl) && (
                <div className="sm:col-span-2 flex flex-wrap gap-3 pt-1">
                  {sanitizeSafeHttpUrl((selectedApp as any).resumeUrl) && (
                    <a
                      href={sanitizeSafeHttpUrl((selectedApp as any).resumeUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                    >
                      <span>Open Resume / CV Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {sanitizeSafeHttpUrl((selectedApp as any).portfolioUrl) && (
                    <a
                      href={sanitizeSafeHttpUrl((selectedApp as any).portfolioUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 font-semibold hover:underline"
                    >
                      <span>Open Portfolio / GitHub</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Update Operational Stage
              </label>
              <select
                value={selectedApp.status}
                onChange={(e) => handleStatusChange(selectedApp, e.target.value as any)}
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              {selectedApp.candidateId &&
                selectedApp.candidate?.role !== 'INTERN' && (
                  <Button
                    size="sm"
                    isLoading={promotingAppId === selectedApp.id}
                    onClick={() => handleConvertApplicantToIntern(selectedApp)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5"
                  >
                    <UserCheck className="w-4 h-4" />
                    Accept &amp; Convert to Intern
                  </Button>
                )}
              <div className="ml-auto">
                <Button variant="outline" size="sm" onClick={() => setSelectedAppId(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
