import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Container } from '../components/ui/Container';
import { SectionHeader } from '../components/ui/SectionHeader';
import { Input } from '../components/ui/Input';
import { Textarea } from '../components/ui/Textarea';
import { Button } from '../components/ui/Button';
import { DriveLinkInput, validateShareableLink } from '../components/ui/DriveLinkInput';
import { APP_CONFIG } from '../config';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { queryClient } from '../lib/queryClient';
import { Enquiry as EnquiryType } from '../types';
import { CUSTOM_SOFTWARE_SERVICES } from '../data/revenueCatalogData';
import { generateEnquiryReference, getStoredReferralCode } from '../lib/revenueOrderEngine';
import { trackFirestoreWrite } from '../lib/resourceQuotaTracker';

const BUDGET_RANGES = [
  'Under ₹15,000',
  '₹15,000 – ₹35,000',
  '₹35,000 – ₹75,000',
  '₹75,000 – ₹1,50,000',
  '₹1,50,000+',
  'Need Architecture Estimate',
];

export default function Enquiry() {
  const { currentUser, userProfile } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedService = searchParams.get('service') || 'custom-web-applications';

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [specLink, setSpecLink] = useState('');
  const [openAccessConfirmed, setOpenAccessConfirmed] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const serviceInterest = (formData.get('serviceInterest') as string) || 'custom-web-applications';
    const budgetRange = (formData.get('budgetRange') as string) || '';
    const expectedDeliveryDate = (formData.get('expectedDeliveryDate') as string) || '';
    const firstName = String(formData.get('firstName') || '').trim();
    const lastName = String(formData.get('lastName') || '').trim();

    let enquiryType: EnquiryType['enquiryType'] = 'commercial';
    if (serviceInterest === 'research') enquiryType = 'research';
    else if (serviceInterest === 'student_project') enquiryType = 'student';

    const rawDetails = (formData.get('projectDetails') as string) || '';
    let finalProjectDetails = rawDetails;
    let normalizedAttachmentUrl = '';

    if (specLink.trim()) {
      const linkCheck = validateShareableLink(specLink);
      if (!linkCheck.isValid) {
        setError(linkCheck.error || 'Please provide a valid shareable URL for your specification document.');
        setIsSubmitting(false);
        return;
      }
      if (!openAccessConfirmed) {
        setError(
          'Please enable "Anyone with the link can view" (Open to View) on your Google Drive specification link and check the confirmation box.'
        );
        setIsSubmitting(false);
        return;
      }
      normalizedAttachmentUrl = linkCheck.normalizedUrl;
      finalProjectDetails = `${rawDetails}\n\nShared Specification Link (Open to View): ${linkCheck.normalizedUrl}`;
    }

    const referenceCode = generateEnquiryReference();
    const matchedCatalog = CUSTOM_SOFTWARE_SERVICES.find((s) => s.slug === serviceInterest);
    const storedRef = getStoredReferralCode();

    const data: Record<string, any> = {
      referenceCode,
      firstName,
      lastName,
      name: `${firstName} ${lastName}`.trim(),
      email: String(formData.get('email') || '').trim(),
      phone: String(formData.get('phone') || '').trim(),
      company: String(formData.get('company') || '').trim(),
      serviceInterest: matchedCatalog ? matchedCatalog.title : serviceInterest,
      serviceSlug: matchedCatalog ? matchedCatalog.slug : serviceInterest,
      budgetRange,
      expectedDeliveryDate,
      projectDetails: finalProjectDetails,
      message: finalProjectDetails,
      ...(normalizedAttachmentUrl ? { attachmentUrl: normalizedAttachmentUrl } : {}),
      ...(storedRef ? { referralCode: storedRef } : {}),
      createdAt: serverTimestamp(),
      status: 'NEW',
      enquiryType,
    };

    if (currentUser?.uid) {
      data.clientId = currentUser.uid;
    }

    try {
      await addDoc(collection(db, 'enquiries'), data);
      trackFirestoreWrite(1);
      if (currentUser?.uid) {
        queryClient.invalidateQueries({ queryKey: ['client-dashboard', currentUser.uid] });
      }
      setSpecLink('');
      setOpenAccessConfirmed(false);
      setSubmittedRef(referenceCode);
    } catch (err) {
      console.error('Error submitting enquiry:', err);
      setError('An error occurred while submitting your request. Please try again later.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <div className="py-24 bg-slate-50 dark:bg-slate-950 min-h-[70vh] flex flex-col justify-center">
        <Container className="max-w-2xl text-center">
          <div className="bg-white dark:bg-slate-900 p-10 sm:p-12 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
            <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6">
              <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <p className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400 mb-2">
              Reference ID: {submittedRef}
            </p>
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">
              Project Quotation Request Received
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300 mb-8">
              Thank you for reaching out to {APP_CONFIG.company.name}. We will review your requirements and publish a structured PDF quotation with timeline and milestone billing directly to your customer dashboard—no phone calls required.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {currentUser ? (
                <Link to="/dashboard">
                  <Button>Track Enquiry &amp; Quotations</Button>
                </Link>
              ) : (
                <Link to="/signup">
                  <Button>Create Account to Review Quotation</Button>
                </Link>
              )}
              <Button variant="outline" onClick={() => setSubmittedRef(null)}>
                Submit Another Request
              </Button>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  return (
    <div className="py-10 md:py-16 bg-slate-50 dark:bg-slate-950 transition-colors">
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          <div>
            <SectionHeader
              title="Request a Project Quotation"
              description="Submit structured requirements, target budget, and expected timeline. Receive a written PDF quotation and track milestones asynchronously from your dashboard."
              align="left"
              badge="Project Quotation"
            />

            <div className="mt-5 space-y-4 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Self-Service Project Workflow
              </h3>
              <ul className="space-y-3.5">
                {[
                  {
                    step: '1',
                    title: 'Structured Scope Review',
                    desc: 'We review your requirements, reference links, budget bracket, and expected delivery date.',
                  },
                  {
                    step: '2',
                    title: 'Written PDF Quotation in Dashboard',
                    desc: 'You receive an itemized PDF quotation you can accept, request revisions on, or decline online.',
                  },
                  {
                    step: '3',
                    title: 'Verified Advance & Milestone Delivery',
                    desc: 'Once advance payment is verified, your project goes live in your portal with milestone sign-offs and final delivery.',
                  },
                ].map((item) => (
                  <li key={item.step} className="flex gap-3">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 flex items-center justify-center font-bold text-xs">
                      {item.step}
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </h4>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5 text-xs">
                        {item.desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-5 md:p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
            {error && (
              <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-md text-red-600 dark:text-red-300 text-xs">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="First Name"
                  name="firstName"
                  defaultValue={userProfile?.firstName || ''}
                  required
                  placeholder="Ramesh"
                />
                <Input
                  label="Last Name"
                  name="lastName"
                  defaultValue={userProfile?.lastName || ''}
                  required
                  placeholder="Kumar"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Email Address"
                  name="email"
                  type="email"
                  defaultValue={userProfile?.email || currentUser?.email || ''}
                  required
                  placeholder="you@company.com"
                />
                <Input label="Phone / WhatsApp (Optional)" name="phone" type="tel" placeholder="+91 98765 43210" />
              </div>

              <Input
                label="Company / Organization"
                name="company"
                placeholder="Your Business, Startup or Institution"
              />

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Service Category
                </label>
                <select
                  name="serviceInterest"
                  defaultValue={preselectedService}
                  className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-colors"
                >
                  <optgroup label="Custom Software Development (12 Services)">
                    {CUSTOM_SOFTWARE_SERVICES.map((svc) => (
                      <option key={svc.slug} value={svc.slug}>
                        {svc.title} (from ₹{svc.startingPriceInr.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Specialized Engineering & R&D">
                    <option value="hardware">Commercial Hardware &amp; Embedded IoT</option>
                    <option value="ai">Commercial AI / Machine Learning</option>
                    <option value="research">Research &amp; Prototyping</option>
                    <option value="student_project">Academic Project Engineering</option>
                    <option value="other">Other Custom Requirement</option>
                  </optgroup>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Estimated Budget Range
                  </label>
                  <select
                    name="budgetRange"
                    defaultValue={BUDGET_RANGES[1]}
                    className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {BUDGET_RANGES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  label="Target Delivery Date (Optional)"
                  name="expectedDeliveryDate"
                  type="date"
                />
              </div>

              <Textarea
                label="Requirement Description"
                name="projectDetails"
                required
                placeholder="Outline key features, user roles, integrations, and goals..."
                className="min-h-[110px]"
              />

              <DriveLinkInput
                label="Specification / Wireframe Link (Optional — Google Drive)"
                value={specLink}
                onChange={setSpecLink}
                accessConfirmed={openAccessConfirmed}
                onAccessConfirmedChange={setOpenAccessConfirmed}
                required={false}
                placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                compact
              />

              <Button type="submit" isLoading={isSubmitting} fullWidth className="py-2.5 mt-2 text-xs">
                Submit Quotation Request
              </Button>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center mt-2">
                By submitting this form, you agree to our{' '}
                <Link to="/privacy-policy" className="underline hover:text-slate-800 dark:hover:text-white">
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link to="/terms-of-service" className="underline hover:text-slate-800 dark:hover:text-white">
                  Terms of Service
                </Link>
                .
              </p>
            </form>
          </div>
        </div>
      </Container>
    </div>
  );
}

