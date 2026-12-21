import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { CodingSubNav } from '../../components/coding/CodingSubNav';
import { useAuth } from '../../contexts/AuthContext';
import { listUserCertificates } from '../../lib/coding/codingService';
import { downloadCertificatePdf } from '../../lib/coding/pdfReport';
import { formatDateOnly } from '../../lib/coding/constants';
import type { AssessmentCertificate } from '../../types/coding';

export default function CertificatesPage() {
  const { userProfile, currentUser } = useAuth();
  const [certs, setCerts] = useState<AssessmentCertificate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = userProfile?.uid || currentUser?.uid;
    if (!uid) return;
    listUserCertificates(uid)
      .then(setCerts)
      .finally(() => setLoading(false));
  }, [userProfile?.uid, currentUser?.uid]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <CodingSubNav />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Certificates</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Download verified Sri Core Solutions Python certificates with embedded QR verification codes.
            </p>
          </div>
          <Link
            to="/verify-certificate"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ShieldCheck className="w-4 h-4 text-amber-500" />
            Verify Any Certificate
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-48 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : certs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {certs.map((c) => (
              <div
                key={c.certificateId}
                className="rounded-2xl border-2 border-slate-900 dark:border-amber-500/50 bg-white dark:bg-slate-900 p-6 space-y-4 relative overflow-hidden shadow-sm"
              >
                <div className="absolute top-0 left-0 right-0 h-2 bg-amber-500" />
                <div className="flex items-start justify-between gap-3 pt-1">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                      {c.companyName}
                    </p>
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {c.assessmentTitle}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      Awarded to <strong className="text-slate-900 dark:text-white">{c.studentName}</strong>
                    </p>
                  </div>
                  <Award className="w-10 h-10 text-amber-500 shrink-0" />
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
                  <div>
                    <p className="text-slate-500">Score</p>
                    <p className="font-bold text-slate-900 dark:text-white">{c.percentage.toFixed(1)}%</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Issued</p>
                    <p className="font-bold text-slate-900 dark:text-white">{formatDateOnly(c.completionDate)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Status</p>
                    <p className={`font-bold uppercase ${c.status === 'valid' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {c.status}
                    </p>
                  </div>
                </div>

                <div className="text-xs font-mono text-slate-500">ID: {c.certificateId}</div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => downloadCertificatePdf(c)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> Download PDF
                  </button>
                  <Link
                    to={`/verify-certificate/${c.certificateId}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Public Verification
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
            <Award className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-slate-900 dark:text-white">No certificates earned yet</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Certificates are issued automatically when you pass an eligible assessment meeting the minimum score criteria.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
