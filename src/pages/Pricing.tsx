import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';

const PRICING_STREAMS = [
  {
    name: 'Custom Software Development',
    starting: 'From ₹12,000',
    cadence: 'Milestone-based quotation',
    summary:
      'Business websites, e-commerce, Android apps, inventory, CRM, school/college ERPs, and custom automation.',
    highlights: [
      'Structured written quotation & PDF download',
      'Advance + milestone + final payment schedule',
      'Live client milestone dashboard & deliverable approval',
    ],
    ctaLabel: 'Request Quotation',
    ctaTo: '/enquiry',
    secondaryTo: '/services',
  },
  {
    name: 'Software Products & SaaS',
    starting: 'From ₹699 / mo',
    cadence: 'Monthly, Annual, or One-Time',
    summary:
      'Ready-to-deploy inventory, GST billing, campus management, HR, appointment booking, CRM, and POS platforms.',
    highlights: [
      'Deploy in days instead of months',
      'Save ~16% with annual subscriptions',
      'Optional one-time self-hosted deployment license',
    ],
    ctaLabel: 'Explore Software',
    ctaTo: '/products',
    secondaryTo: '/enquiry',
  },
  {
    name: 'Digital Products & Source Code',
    starting: 'From ₹499',
    cadence: 'One-time commercial license',
    summary:
      'Clean React, TypeScript, Firebase Spark starter kits, admin dashboards, billing templates, and automation scripts.',
    highlights: [
      'Protected buyer vault with unique license key',
      'Clean commercial licensing terms',
      'Minor version updates included in dashboard',
    ],
    ctaLabel: 'Browse Digital Store',
    ctaTo: '/digital-store',
    secondaryTo: '/faq',
  },
  {
    name: 'Monthly Maintenance Plans',
    starting: '₹499 – ₹2,499 / mo',
    cadence: 'Basic · Standard · Premium',
    summary:
      'Scheduled backups, security patching, uptime monitoring, bug fixes, and clear SLA response windows.',
    highlights: [
      'Basic ₹499/mo · Standard ₹999/mo · Premium ₹2,499/mo',
      'Transparent separation between covered bugs & new features',
      'Scoped maintenance tickets in Client Dashboard',
    ],
    ctaLabel: 'Compare Maintenance Plans',
    ctaTo: '/maintenance',
    secondaryTo: '/enquiry',
  },
  {
    name: 'Paid Technical Training Academy',
    starting: 'From ₹1,999',
    cadence: 'One-time program fee',
    summary:
      'Hands-on structured bootcamps in React, TypeScript, Node.js, Python, Firebase, and full-stack engineering.',
    highlights: [
      'Strictly separate from our 100% FREE internships',
      'Weekly syllabus + interactive progress tracker',
      'Verifiable training completion certificate',
    ],
    ctaLabel: 'Browse Paid Training',
    ctaTo: '/training',
    secondaryTo: '/internships',
  },
  {
    name: 'Technical Consultations',
    starting: 'From ₹799',
    cadence: 'Per 45–60 min session',
    summary:
      '1-on-1 architecture reviews, Firestore security rule audits, codebase refactoring, and MVP scoping.',
    highlights: [
      'Overlap-protected date & slot selection',
      'Written context submitted upfront',
      'Permanent written action plan in your dashboard',
    ],
    ctaLabel: 'Book Consultation',
    ctaTo: '/consultations',
    secondaryTo: '/faq',
  },
];

export default function Pricing() {
  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen pb-16">
      <PageMeta
        title="Transparent Pricing | Sri Core Solutions"
        description="Explore transparent INR pricing for custom software development, SaaS products, digital source-code kits, monthly maintenance plans, paid training, and technical consultations."
        canonicalPath="/pricing"
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              Transparent INR Pricing · Zero Hidden Gateway Fees
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
              Clear, Predictable Pricing Across Every Service &amp; Product
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              Whether you need a custom application, ready SaaS software, starter source code, ongoing maintenance, or an architecture consultation, every payment is verified directly via UPI or bank transfer with downloadable PDF receipts.
            </p>
          </div>
        </Container>
      </div>

      <Container className="py-12 space-y-10">
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {PRICING_STREAMS.map((stream) => (
            <article
              key={stream.name}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {stream.cadence}
                </p>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {stream.name}
                </h2>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-amber-400">
                  {stream.starting}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {stream.summary}
                </p>
                <ul className="space-y-1.5 pt-2 text-xs text-slate-700 dark:text-slate-300">
                  {stream.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <Link to={stream.ctaTo} className="block">
                  <Button fullWidth className="text-xs">
                    {stream.ctaLabel}
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </Link>
              </div>
            </article>
          ))}
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Partner Referral Commission Program (10% Verified Payouts)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Refer businesses to Sri Core Solutions and earn 10% commission on every admin-verified purchase made through your unique referral link.
              </p>
            </div>
          </div>
          <Link to="/partners" className="shrink-0">
            <Button variant="outline" size="sm">
              Join Referral Program
            </Button>
          </Link>
        </div>
      </Container>
    </div>
  );
}
