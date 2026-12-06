import React, { useEffect, useState } from 'react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  writeBatch,
  serverTimestamp,
  limit,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Enquiry, Project } from '../../types';
import { Search, ArrowRightCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { logActivity } from '../../lib/activityLogger';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShimmerTableRows } from '../../components/ui/DashboardSuspense';
import { queryClient } from '../../lib/queryClient';
import { dashboardQueryKeys, invalidateAdminCaches } from '../../hooks/useDashboardQueries';

export default function Enquiries() {
  const { userProfile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [enquiries, setEnquiries] = useState<Enquiry[]>(
    () => queryClient.getQueryData<Enquiry[]>(dashboardQueryKeys.adminEnquiries) || []
  );
  const [loading, setLoading] = useState(
    () => !queryClient.getQueryData<Enquiry[]>(dashboardQueryKeys.adminEnquiries)
  );
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('search') || '');
  const [convertingId, setConvertingId] = useState<string | null>(null);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) {
      setSearchTerm(q);
    }
  }, [searchParams]);

  useEffect(() => {
    let fallbackUnsub: (() => void) | null = null;
    const q = query(collection(db, 'enquiries'), orderBy('createdAt', 'desc'), limit(250));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: Enquiry[] = [];
        snapshot.forEach((docSnap) => {
          items.push({ id: docSnap.id, ...docSnap.data() } as Enquiry);
        });
        setEnquiries(items);
        queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, items);
        setLoading(false);
      },
      (error) => {
        console.warn('Realtime enquiries listener error, falling back:', error);
        fallbackUnsub = onSnapshot(
          query(collection(db, 'enquiries'), limit(250)),
          (snap) => {
            const items: Enquiry[] = [];
            snap.forEach((d) => items.push({ id: d.id, ...d.data() } as Enquiry));
            setEnquiries(items);
            queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, items);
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

  const handleStatusChange = async (id: string, newStatus: string) => {
    const previousList = enquiries;
    const nextList = enquiries.map((e) =>
      e.id === id ? ({ ...e, status: newStatus as any } as Enquiry) : e
    );
    setEnquiries(nextList);
    queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, nextList);

    try {
      await updateDoc(doc(db, 'enquiries', id), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      invalidateAdminCaches(['overview']);
    } catch (error) {
      console.error('Failed to update status', error);
      setEnquiries(previousList);
      queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, previousList);
    }
  };

  const convertToProject = async (enquiry: Enquiry) => {
    if (!enquiry.id || enquiry.status === 'CONVERTED' || convertingId === enquiry.id) return;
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

      // Deterministic project ID prevents duplicate project creation if Convert is triggered more than once
      const deterministicProjectId = `proj_from_enq_${enquiry.id}`;
      const newProjectRef = doc(db, 'projects', deterministicProjectId);
      const projectName = `${enquiry.serviceInterest || 'Project'} for ${enquiry.company || enquiry.firstName || 'Client'}`;
      const newProjectData: Omit<Project, 'id'> = {
        clientId: effectiveClientId,
        name: projectName,
        projectTitle: projectName,
        description: enquiry.projectDetails || enquiry.message || '',
        projectType: pType,
        status: 'active',
        stage: startingStage as any,
        progressPercentage: 0,
        startDate: serverTimestamp(),
        assignedEmployees: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      // Optimistically update enquiries state & cache immediately
      const nextEnquiries = enquiries.map((e) =>
        e.id === enquiry.id ? { ...e, status: 'CONVERTED' as any } : e
      );
      setEnquiries(nextEnquiries);
      queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, nextEnquiries);

      // Single atomic roundtrip creating the project, updating the enquiry status, and notifying the client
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

      invalidateAdminCaches(['projects', 'overview']);

      if (userProfile?.uid) {
        void logActivity(
          'PROJECT_CREATED',
          userProfile.uid,
          newProjectRef.id,
          'project',
          `Project created from Enquiry: ${enquiry.id}`
        );
      }

      navigate('/admin/projects');
    } catch (error) {
      console.error('Failed to convert to project', error);
      setEnquiries(previousList);
      queryClient.setQueryData(dashboardQueryKeys.adminEnquiries, previousList);
    } finally {
      setConvertingId(null);
    }
  };

  const filteredEnquiries = enquiries.filter((e) =>
    `${e.name || ''} ${e.firstName || ''} ${e.lastName || ''} ${e.company || ''} ${e.email || ''} ${e.subject || ''} ${e.serviceInterest || ''} ${e.message || ''}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Enquiries</h1>
          <p className="text-sm text-slate-500">Manage client project enquiries</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <div className="relative w-full max-w-md">
            <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search enquiries..." 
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
                <th className="px-6 py-4">Client Info</th>
                <th className="px-6 py-4">Service</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4 text-right">Status & Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <ShimmerTableRows rows={5} cols={4} />
              ) : filteredEnquiries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                    No enquiries found.
                  </td>
                </tr>
              ) : (
                filteredEnquiries.map((enq) => (
                  <tr key={enq.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900">{enq.firstName} {enq.lastName}</div>
                      <div className="text-slate-500 text-xs mt-1">{enq.company || 'N/A'} • {enq.email}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="capitalize font-medium text-slate-800">{enq.serviceInterest || 'N/A'}</div>
                      <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">{enq.enquiryType || 'commercial'}</div>
                    </td>
                    <td className="px-6 py-4">
                      {enq.createdAt?.toDate ? new Date(enq.createdAt.toDate()).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="px-6 py-4 text-right flex items-center justify-end gap-3">
                      <select 
                        value={enq.status}
                        onChange={(e) => handleStatusChange(enq.id!, e.target.value)}
                        className="text-sm border border-slate-300 rounded-md px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={enq.status === 'CONVERTED'}
                      >
                        <option value="NEW">New</option>
                        <option value="CONTACTED">Contacted</option>
                        <option value="QUALIFIED">Qualified</option>
                        <option value="PROPOSAL">Proposal</option>
                        <option value="NEGOTIATION">Negotiation</option>
                        <option value="APPROVED">Approved</option>
                        <option value="REJECTED">Rejected</option>
                        <option value="CONVERTED" disabled>Converted</option>
                      </select>
                      
                      {enq.status !== 'CONVERTED' && enq.status !== 'REJECTED' && enq.enquiryType !== 'internship' && (
                        <Button 
                          onClick={() => convertToProject(enq)} 
                          size="sm" 
                          variant="outline"
                          className="flex items-center gap-1 bg-white border-blue-200 text-blue-700 hover:bg-blue-50"
                        >
                          Convert <ArrowRightCircle className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
