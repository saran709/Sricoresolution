import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, HelpCircle } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';

interface FaqItem {
  category: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    category: 'Payments & Verification',
    question: 'How does manual UPI and bank transfer payment verification work?',
    answer:
      'When you place an order for a software product, digital kit, maintenance plan, paid training cohort, or technical consultation, the platform creates a unique order ID (SCS-ORD-...) and displays the official Sri Core Solutions UPI QR code and bank details. After paying, submit your 12-digit UTR/reference number. Our administrator verifies credit in the bank statement and activates your license, download link, or booking directly in your dashboard.',
  },
  {
    category: 'Payments & Verification',
    question: 'Do I receive an invoice or payment receipt?',
    answer:
      'Yes. Once your payment is verified by an administrator, a downloadable PDF receipt and commercial invoice are generated immediately inside your Client Dashboard under the Orders & Billing section.',
  },
  {
    category: 'Custom Software',
    question: 'How are custom software development projects priced and delivered?',
    answer:
      'Submit your requirements through our structured Project Enquiry form without needing an account first. We prepare a written quotation with clear milestone breakdowns (typically Advance, Mid-Project Milestone, and Final Delivery). Active clients track milestones, files, support tickets, and invoices inside their dedicated Client Workspace.',
  },
  {
    category: 'Software Products & Digital Store',
    question: 'What is the difference between Software Products and Digital Store kits?',
    answer:
      'Software Products (/products) are complete, ready-to-deploy business applications (such as Inventory, Billing, Campus ERP, or CRM) available via monthly/annual subscription or one-time deployment. Digital Store kits (/digital-store) are one-time licensed source-code templates, dashboards, and automation kits delivered through your protected Buyer Vault after payment verification.',
  },
  {
    category: 'Software Products & Digital Store',
    question: 'How are digital source-code downloads protected?',
    answer:
      'Private package URLs are never exposed on public store pages. Only after your UTR is verified by our administrator is a buyer-scoped license key and protected delivery record activated for your account inside the Downloads tab of your dashboard.',
  },
  {
    category: 'Maintenance Plans',
    question: 'What is included in Monthly Maintenance Plans versus new feature requests?',
    answer:
      'Maintenance Plans (Basic ₹499/mo, Standard ₹999/mo, Premium ₹2,499/mo) cover uptime monitoring, scheduled backups, dependency and security patching, and bug fixes for existing functionality. Brand-new feature builds or architectural expansions are scoped transparently as separate custom quotations so there are never hidden surprises.',
  },
  {
    category: 'Training & Internships',
    question: 'Are Sri Core Solutions internships free, and how are Paid Training Programs different?',
    answer:
      'Yes — all Sri Core Solutions internship programs remain 100% FREE with zero registration, application, or certification fees. Our Paid Training Academy (/training) is completely separate and optional, offering structured instructor-led technical bootcamps, starter repositories, and verified completion certificates.',
  },
  {
    category: 'Consultations & Partners',
    question: 'How do Technical Consultations prevent double-booked slots?',
    answer:
      'When you select a date on /consultations, already-reserved time slots are automatically disabled. After you book and your payment is verified, your meeting link and post-session written technical action plan are delivered directly inside your dashboard.',
  },
  {
    category: 'Consultations & Partners',
    question: 'How does the Referral Partner commission program work?',
    answer:
      'Approved partners receive a unique referral code (?ref=CODE). When a new customer completes a verified purchase through your link, a 10% commission accrues in your partner dashboard (self-referrals are automatically excluded). Commissions are settled via manual UPI/bank payout with full audit references.',
  },
];

export default function FAQPage() {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const categories = [
    'All',
    'Payments & Verification',
    'Custom Software',
    'Software Products & Digital Store',
    'Maintenance Plans',
    'Training & Internships',
    'Consultations & Partners',
  ];

  const visibleFaqs =
    selectedCategory === 'All'
      ? FAQ_ITEMS
      : FAQ_ITEMS.filter((item) => item.category === selectedCategory);

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-14">
      <PageMeta
        title="Frequently Asked Questions | Sri Core Solutions"
        description="Answers about custom software quotations, manual UPI payment verification, digital product licensing, monthly maintenance SLAs, paid training, and free internships."
        canonicalPath="/faq"
        jsonLd={faqSchema}
      />

      <Container className="max-w-4xl space-y-10">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <HelpCircle className="w-4 h-4" />
            Help &amp; Transparency
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
            Frequently Asked Questions
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400">
            Clear answers on pricing, manual UPI/bank payment verification, licensing, SLAs, free internships, and partner commissions.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setOpenIndex(0);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-500'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {visibleFaqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.question}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 block mb-0.5">
                      {item.category}
                    </span>
                    <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {item.question}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180 text-amber-500' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 pt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-6 sm:p-8 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">Still have a specific technical or billing question?</h2>
            <p className="text-sm text-slate-300 mt-1">
              Submit a structured enquiry or book a 1-on-1 architecture consultation.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/enquiry">
              <Button>
                Submit Enquiry
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </Link>
            <Link to="/pricing">
              <Button variant="outline" className="border-slate-700 text-white hover:bg-slate-800">
                View Pricing
              </Button>
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}
