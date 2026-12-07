import React, { useState } from 'react';
import { JobOpening } from '../../data/careersData';
import { db } from '../../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { X, CheckCircle2, AlertCircle, Send, Briefcase, Mail, Phone, User, Link as LinkIcon } from 'lucide-react';

interface JobApplicationModalProps {
  job: JobOpening | null;
  isOpen: boolean;
  onClose: () => void;
  primaryColor?: string;
}

export function JobApplicationModal({ job, isOpen, onClose, primaryColor = '#F5B800' }: JobApplicationModalProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !job) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      setError('Please provide your name, email address, and phone number.');
      return;
    }

    setSubmitting(true);

    try {
      await addDoc(collection(db, 'job_applications'), {
        jobId: job.id,
        jobTitle: job.title,
        department: job.department,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        experienceYears: experienceYears.trim(),
        portfolioUrl: portfolioUrl.trim(),
        coverNotes: notes.trim(),
        status: 'SUBMITTED',
        createdAt: serverTimestamp(),
      });

      try {
        await fetch('/api/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: 'careers@sricoresolutions.com',
            subject: `New Job Application: ${job.title} - ${fullName}`,
            body: `
Job Title: ${job.title} (${job.department})
Applicant: ${fullName}
Email: ${email}
Phone: ${phone}
Experience: ${experienceYears || 'Not specified'}
Portfolio/LinkedIn: ${portfolioUrl || 'None provided'}
Notes: ${notes || 'None'}
            `,
          }),
        });
      } catch (emailErr) {
        console.warn('Job application notification email could not be sent:', emailErr);
      }

      setSubmitted(true);
    } catch (err: any) {
      console.error('Error submitting job application:', err);
      setError(err?.message || 'Failed to submit application. Please reach out via careers@sricoresolutions.com');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setSubmitted(false);
    setError(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setExperienceYears('');
    setPortfolioUrl('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="relative bg-[var(--bg-card)] text-[var(--text-primary)] rounded-2xl max-w-xl w-full shadow-2xl border border-[var(--border-color)] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#101828] text-white px-6 py-5 flex items-start justify-between border-b border-white/10">
          <div className="pr-4">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F5B800]/20 text-[#F5B800] text-xs font-bold mb-1 border border-[#F5B800]/30">
              <Briefcase className="w-3.5 h-3.5" />
              <span>Full-Time Opening • {job.department}</span>
            </div>
            <h3 className="text-xl font-bold text-white tracking-tight">{job.title}</h3>
            <p className="text-xs text-slate-300 mt-0.5">
              {job.location} • {job.experience} • {job.salary}
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close application modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {submitted ? (
            <div className="py-6 text-center">
              <div className="w-16 h-16 bg-[#16A36A]/15 text-[#16A36A] rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h4 className="text-xl font-bold text-[var(--text-primary)] mb-2">Application Submitted!</h4>
              <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto mb-6">
                Thank you for applying for the <strong>{job.title}</strong> role at Sricore Solutions. Our engineering leadership will review your profile and contact you within 2-3 business days.
              </p>
              <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-4 text-xs text-[var(--text-secondary)] max-w-sm mx-auto mb-6 text-left">
                <p className="font-semibold text-[var(--text-primary)] mb-1">Confirmation Details:</p>
                <p>• Role: {job.title}</p>
                <p>• Applicant: {fullName}</p>
                <p>• Contact Email: {email}</p>
              </div>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="px-6 py-2.5 rounded-xl font-bold text-sm text-[#101828] transition-all shadow-md cursor-pointer"
                style={{ backgroundColor: primaryColor }}
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ramesh Kumar"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-xl focus:ring-2 focus:ring-[#F5B800] outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      placeholder="e.g. ramesh@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-xl focus:ring-2 focus:ring-[#F5B800] outline-none transition-all"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                    Contact Number (Phone / WhatsApp) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" />
                    <input
                      type="tel"
                      required
                      placeholder="+91 98402 XXXXX"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-xl focus:ring-2 focus:ring-[#F5B800] outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                    Years of Relevant Experience
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 2.5 years / Fresher"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-xl focus:ring-2 focus:ring-[#F5B800] outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                  LinkedIn Profile, GitHub, or Portfolio Link
                </label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" />
                  <input
                    type="url"
                    placeholder="https://linkedin.com/in/... or https://github.com/..."
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-xl focus:ring-2 focus:ring-[#F5B800] outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                  Brief Summary or Link to Resume (Google Drive / Notion)
                </label>
                <div className="relative">
                  <textarea
                    rows={3}
                    placeholder="Tell us about your background, key projects, or paste your public resume link..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-xl focus:ring-2 focus:ring-[#F5B800] outline-none transition-all resize-none"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-[var(--border-color)]">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-[#101828] shadow-md hover:shadow-lg transition-all disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  {submitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-[#101828] border-t-transparent rounded-full animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Submit Application</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
