import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { ShieldCheck, ShieldX, Search, Download } from 'lucide-react';
import { getCertificateByCode } from '../../lib/coding/codingService';
import { downloadCertificatePdf } from '../../lib/coding/pdfReport';
import { formatDateOnly } from '../../lib/coding/constants';
import type { AssessmentCertificate } from '../../types/coding';

export default function VerifyCertificatePage() {
  const { certificateId } = useParams<{ certificateId?: string }>();
  const navigate = useNavigate();
  const [inputCode, setInputCode] = useState(certificateId || '');
  const [cert, setCert] = useState<AssessmentCertificate | null>(null);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const performLookup = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setSearched(true);
    try {
      const found = await getCertificateByCode(clean);
      setCert(found);
      if (found) {
        const dataUrl = await QRCode.toDataURL(
          found.verificationUrl || `${window.location.origin}/verify-certificate/${found.certificateId}`,
          { width: 160, margin: 1 }
        );
        setQrUrl(dataUrl);
      } else {
        setQrUrl('');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (certificateId) {
      setInputCode(certificateId);
      performLookup(certificateId);
    }
  }, [certificateId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCode.trim()) return;
    navigate(`/verify-certificate/${inputCode.trim().toUpperCase()}`);
  };

  return (
    <div className="min-h-[80vh] bg-slate-50 dark:bg-slate-950 py-14 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" /> Official Credential Verification
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">
            Verify Sri Core Solutions Certificate
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Enter a Certificate ID (e.g. <code className="font-mono">SCS-PY-2026-XXXXXX</code>) to verify authenticity.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value.toUpperCase())}
              placeholder="Enter Certificate ID..."
              className="w-full h-11 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 h-11 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white font-bold text-sm transition-colors disabled:opacity-50"
          >
            {loading ? 'Checking...' : 'Verify'}
          </button>
        </form>

        {searched && !loading && (
          cert ? (
            <div className="rounded-2xl border-2 border-slate-900 dark:border-amber-500/60 bg-white dark:bg-slate-900 p-8 shadow-lg space-y-6">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  {cert.status === 'valid' ? (
                    <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                      <ShieldCheck className="w-7 h-7" />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                      <ShieldX className="w-7 h-7" />
                    </div>
                  )}
                  <div>
                    <p className={`text-sm font-extrabold uppercase ${cert.status === 'valid' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {cert.status === 'valid' ? 'Authentic & Valid Certificate' : 'Certificate Revoked'}
                    </p>
                    <p className="text-xs font-mono text-slate-500">{cert.certificateId}</p>
                  </div>
                </div>
                {qrUrl && <img src={qrUrl} alt="Verification QR" className="w-20 h-20 rounded border border-slate-200 bg-white p-1" />}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500 uppercase">Recipient Name</p>
                  <p className="font-bold text-slate-900 dark:text-white text-base">{cert.studentName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase">Issuing Organization</p>
                  <p className="font-bold text-slate-900 dark:text-white text-base">{cert.companyName}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-500 uppercase">Assessment Completed</p>
                  <p className="font-bold text-amber-600 dark:text-amber-400 text-base">{cert.assessmentTitle}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase">Achieved Score</p>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {cert.score} / {cert.totalMarks} ({cert.percentage.toFixed(1)}%)
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase">Completion Date</p>
                  <p className="font-bold text-slate-900 dark:text-white">{formatDateOnly(cert.completionDate)}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-500 uppercase">Authorized Signatory</p>
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {cert.signerName} — {cert.signerTitle}
                  </p>
                </div>
              </div>

              {cert.status === 'valid' && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => downloadCertificatePdf(cert)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
                  >
                    <Download className="w-4 h-4" /> Download Certificate PDF
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-8 text-center">
              <ShieldX className="w-10 h-10 text-rose-500 mx-auto mb-2" />
              <h2 className="font-bold text-rose-900 dark:text-rose-200">Certificate Not Found</h2>
              <p className="text-sm text-rose-700 dark:text-rose-300 mt-1">
                No credential matched ID <code className="font-mono font-bold">{inputCode}</code>. Double-check the ID and try again.
              </p>
            </div>
          )
        )}
      </div>
    </div>
  );
}
