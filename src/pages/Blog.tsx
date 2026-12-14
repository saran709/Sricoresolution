import React, { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Calendar, Clock, Layers, Search, Tag } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';
import { EngineeringProjectsSection } from '../components/blog/EngineeringProjectsSection';

export interface TechnicalArticle {
  slug: string;
  title: string;
  category: 'Architecture' | 'FinOps & Billing' | 'Security' | 'Product Strategy';
  publishedDate: string;
  readTime: string;
  summary: string;
  ctaLabel: string;
  ctaPath: string;
  sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
}

export const TECHNICAL_ARTICLES: TechnicalArticle[] = [
  {
    slug: 'zero-cost-saas-architecture-firebase-spark-vercel',
    title: 'Zero-Cost SaaS Architecture on Firebase Spark & Vercel',
    category: 'Architecture',
    publishedDate: '2026-04-12',
    readTime: '6 min read',
    summary:
      'How small engineering teams and Indian SMEs run production multi-tenant business software with zero recurring cloud bills using Firebase Spark, Vercel Hobby, React Query caching, and disciplined Firestore indexing.',
    ctaLabel: 'Explore Ready-to-Deploy Software',
    ctaPath: '/products',
    sections: [
      {
        heading: 'Why Early-Stage Software Fails on Cloud Overhead',
        paragraphs: [
          'Many businesses abandon internal software projects not because the code fails, but because idle managed databases, always-on containers, and payment gateway platform fees drain operating budgets before the tool pays for itself.',
          'By combining static edge hosting on Vercel with Firebase Authentication and Cloud Firestore on the Spark plan, a company can operate real production portals, CRM pipelines, and customer dashboards within generous daily read/write allowances.',
        ],
      },
      {
        heading: 'Engineering Patterns That Keep Reads Predictable',
        paragraphs: [
          'Free-tier sustainability is an architecture discipline, not an accident. Every query in a Spark-backed application must be bounded, cached, and scoped to the active user.',
        ],
        bullets: [
          'Use React Query with explicit staleTime windows (2–10 minutes) instead of attaching permanent onSnapshot listeners to large admin tables.',
          'Enforce strict limit() bounds on every collection query and paginate tables rather than streaming full historical ledgers.',
          'Generate commercial PDFs (quotations, invoices, receipts, certificates) client-side with jsPDF so you never require paid serverless rendering clusters.',
          'Separate public catalog metadata from private delivery secrets using isolated Firestore collections.',
        ],
      },
      {
        heading: 'When to Upgrade Beyond Free Tiers',
        paragraphs: [
          'Once daily active traffic consistently approaches 70% of Spark read quotas or your business requires automated webhook reconciliation at high order volume, migrating to a metered plan or dedicated backend becomes self-funding from verified customer revenue.',
        ],
      },
    ],
  },
  {
    slug: 'manual-upi-verification-gst-billing-indian-smes',
    title: 'Manual UPI Payment Verification & GST Billing Workflow for Indian SMEs',
    category: 'FinOps & Billing',
    publishedDate: '2026-04-18',
    readTime: '5 min read',
    summary:
      'A practical blueprint for accepting zero-fee UPI and NEFT/IMPS payments with deterministic order IDs, UTR duplicate checks, audit trails, and instant PDF receipt generation.',
    ctaLabel: 'View Transparent INR Pricing',
    ctaPath: '/pricing',
    sections: [
      {
        heading: 'Eliminating 2–3% Gateway Leakage on High-Ticket Orders',
        paragraphs: [
          'For custom software milestones, annual SaaS subscriptions, and technical consulting retainers in India, third-party gateway commissions quickly consume tens of thousands of rupees per year.',
          'A structured manual verification flow gives buyers instant UPI QR codes with pre-filled order references while ensuring the finance administrator verifies actual bank credit before activating licenses or counting revenue.',
        ],
      },
      {
        heading: 'Five Safeguards Against Payment Fraud & Accounting Drift',
        paragraphs: [
          'Manual verification only scales cleanly when the workflow enforces strict data discipline:',
        ],
        bullets: [
          'Generate unique order numbers (e.g., SCS-ORD-YYYY-XXXXXX) before the customer pays so every bank statement entry maps cleanly to one record.',
          'Never mark an order as paid or count it in revenue dashboards merely because a customer submitted a screenshot or UTR string.',
          'Block duplicate UTR reuse across verified orders so a single bank transfer cannot unlock two entitlements.',
          'Atomically activate the linked subscription, digital vault entitlement, training seat, or consultation slot only inside the Admin verification step.',
          'Revoke linked entitlements automatically if an order is ever marked refunded, keeping revenue and access continuously synchronized.',
        ],
      },
    ],
  },
  {
    slug: 'hardening-multi-role-firestore-security-rules',
    title: 'Hardening Multi-Role Firestore Security Rules Against Privilege Escalation',
    category: 'Security',
    publishedDate: '2026-04-24',
    readTime: '7 min read',
    summary:
      'Lessons from production RBAC audits: preventing role self-escalation, locking down digital download URLs, protecting PII lookup tables, and automating security rule checks.',
    ctaLabel: 'Book an Architecture & Security Audit',
    ctaPath: '/consultations',
    sections: [
      {
        heading: 'Why Frontend Route Guards Are Never Enough',
        paragraphs: [
          'Hiding an admin button in React only improves usability; any authenticated user with your Firebase web config can invoke Firestore SDK writes directly from the browser console unless security rules explicitly forbid unauthorized mutations.',
        ],
      },
      {
        heading: 'Core Hardening Rules Every Multi-Role App Needs',
        paragraphs: [
          'When serving Customers, Interns, Employees, Mentors, and Administrators from one Firestore instance, apply defence-in-depth across every collection:',
        ],
        bullets: [
          'Lock user profile role and status fields on update so a client can edit their phone number or display name without ever promoting themselves to ADMIN.',
          'Force customer-created orders to start with status == "pending_payment" or "payment_submitted" and deny client writes to verifiedAt, verifiedBy, or linkedPaymentId.',
          'Isolate digital product download links into a three-tier model: public catalog specs, ADMIN-only secrets, and buyer-scoped entitlements readable only when status == "active".',
          'Never expose partner emails or phone numbers in public referral validation tables—publish a minimal zero-PII lookup document containing only the referral code and active flag.',
        ],
      },
    ],
  },
  {
    slug: 'custom-software-vs-ready-saas-roi-guide',
    title: 'Custom Software vs Ready-to-Deploy SaaS: Practical ROI Guide for Growing Businesses',
    category: 'Product Strategy',
    publishedDate: '2026-05-02',
    readTime: '5 min read',
    summary:
      'How business owners can decide between launching an off-the-shelf SaaS module in 48 hours versus commissioning bespoke software tailored to proprietary operations.',
    ctaLabel: 'Request a Custom Project Quotation',
    ctaPath: '/enquiry',
    sections: [
      {
        heading: 'Start With the Workflow, Not the Technology',
        paragraphs: [
          'Standard operations—such as GST invoicing, attendance logging, appointment scheduling, and basic inventory stock alerts—rarely differentiate your business from competitors. Using a ready-to-deploy software product saves months of engineering time and lets your team focus on sales.',
          'Custom software delivers the highest ROI when your competitive advantage lives inside unique pricing logic, specialized hardware/IoT telemetry, multi-branch approvals, or deep ERP integrations that generic tools force you to work around with spreadsheets.',
        ],
      },
      {
        heading: 'A Hybrid Path That Minimizes Risk',
        paragraphs: [
          'Many Sri Core Solutions clients combine both approaches: deploying a tested starter kit or SaaS module immediately for billing and CRM, then commissioning focused custom modules as revenue grows, backed by a predictable monthly maintenance plan.',
        ],
        bullets: [
          'Choose Ready SaaS when standard modules cover 85%+ of your daily workflow and you want to go live this week.',
          'Choose Custom Development when spreadsheet workarounds cost your staff more than 10 hours per week.',
          'Always budget a lightweight monthly maintenance plan so dependencies, security rules, and backups never fall behind after launch.',
        ],
      },
    ],
  },
];

export default function Blog() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const rawTab = (searchParams.get('tab') || 'all').toLowerCase();
  const activeTab: 'all' | 'articles' | 'projects' =
    rawTab === 'projects' ? 'projects' : rawTab === 'articles' ? 'articles' : 'all';

  const setActiveTab = (tab: 'all' | 'articles' | 'projects') => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'all') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const activeArticle = useMemo(
    () => (slug ? TECHNICAL_ARTICLES.find((a) => a.slug === slug) || null : null),
    [slug]
  );

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TECHNICAL_ARTICLES.filter((article) => {
      const catOk = selectedCategory === 'All' || article.category === selectedCategory;
      const queryOk =
        !q ||
        article.title.toLowerCase().includes(q) ||
        article.summary.toLowerCase().includes(q) ||
        article.category.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [search, selectedCategory]);

  if (slug && activeArticle) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12">
        <PageMeta
          title={`${activeArticle.title} | Sri Core Solutions Blog`}
          description={activeArticle.summary}
          canonicalPath={`/blog/${activeArticle.slug}`}
          ogType="article"
          jsonLd={{
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: activeArticle.title,
            description: activeArticle.summary,
            datePublished: activeArticle.publishedDate,
            author: {
              '@type': 'Organization',
              name: 'Sri Core Solutions Engineering Team',
            },
            publisher: {
              '@type': 'Organization',
              name: 'Sri Core Solutions',
            },
          }}
        />

        <Container className="max-w-3xl space-y-8">
          <div>
            <Link
              to="/blog"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Engineering Articles
            </Link>
          </div>

          <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 space-y-6">
            <header className="space-y-4 border-b border-slate-200 dark:border-slate-800 pb-6">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                  <Tag className="w-3.5 h-3.5" />
                  {activeArticle.category}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {activeArticle.publishedDate}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {activeArticle.readTime}
                </span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                {activeArticle.title}
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeArticle.summary}
              </p>
            </header>

            <div className="space-y-6">
              {activeArticle.sections.map((section) => (
                <section key={section.heading} className="space-y-3">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {section.heading}
                  </h2>
                  {section.paragraphs.map((p, idx) => (
                    <p
                      key={idx}
                      className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed"
                    >
                      {p}
                    </p>
                  ))}
                  {section.bullets && (
                    <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-slate-700 dark:text-slate-300">
                      {section.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Need help implementing this in your business?
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Work directly with Sri Core Solutions engineering — structured quotations and transparent INR pricing.
                </p>
              </div>
              <Link to={activeArticle.ctaPath}>
                <Button>
                  {activeArticle.ctaLabel}
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              </Link>
            </div>
          </article>
        </Container>
      </div>
    );
  }

  const categories = ['All', 'Architecture', 'FinOps & Billing', 'Security', 'Product Strategy'];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-14">
      <PageMeta
        title="Engineering Blog & Technical Guides | Sri Core Solutions"
        description="Practical software architecture, zero-cost Firebase Spark scaling, Firestore security, and business automation guides from Sri Core Solutions."
        canonicalPath="/blog"
      />

      <Container className="space-y-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <BookOpen className="w-4 h-4" />
              Engineering Knowledge Base &amp; Verified Projects
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
              Engineering Blog &amp; Projects
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Practical architecture playbooks and verified production case studies across Software, Embedded IoT Hardware, Applied AI/ML, and Research.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter Engineering Blog view"
            className="inline-flex flex-wrap gap-1.5 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shrink-0 self-start lg:self-end"
          >
            {(
              [
                { id: 'all', label: 'All (Articles & Projects)', icon: Layers },
                { id: 'articles', label: `Technical Articles (${TECHNICAL_ARTICLES.length})`, icon: BookOpen },
                { id: 'projects', label: 'Engineering Projects', icon: Tag },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <t.icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {(activeTab === 'all' || activeTab === 'articles') && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search articles by topic..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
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
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {filteredArticles.map((article) => (
                <article
                  key={article.slug}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-amber-500/70 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        {article.category}
                      </span>
                      <span>
                        {article.publishedDate} · {article.readTime}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white leading-snug">
                      <Link to={`/blog/${article.slug}`} className="hover:text-amber-600 dark:hover:text-amber-400">
                        {article.title}
                      </Link>
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {article.summary}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                    <Link
                      to={`/blog/${article.slug}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400"
                    >
                      Read Full Guide
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      to={article.ctaPath}
                      className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      {article.ctaLabel} →
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {filteredArticles.length === 0 && (
              <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
                No articles matched your filter. Try clearing the search query.
              </div>
            )}
          </section>
        )}

        {(activeTab === 'all' || activeTab === 'projects') && (
          <div className={activeTab === 'all' ? 'pt-6 border-t border-slate-200 dark:border-slate-800' : ''}>
            <EngineeringProjectsSection />
          </div>
        )}
      </Container>
    </div>
  );
}
