import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Layers, ShieldCheck } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { CUSTOM_SOFTWARE_SERVICES } from '../data/revenueCatalogData';
import { PageMeta } from '../components/seo/PageMeta';

export default function ServiceDetail() {
  const { slug } = useParams<{ slug: string }>();
  const service = CUSTOM_SOFTWARE_SERVICES.find((s) => s.slug === slug);

  if (!service) {
    return (
      <div className="min-h-[65vh] bg-slate-50 dark:bg-slate-950 py-20">
        <Container className="max-w-xl text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Service Not Found</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            The requested software development service could not be located.
          </p>
          <Link to="/services">
            <Button>Browse All Software Services</Button>
          </Link>
        </Container>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen pb-16">
      <PageMeta
        title={`${service.title} | Sri Core Solutions`}
        description={service.tagline}
        canonicalPath={`/services/${service.slug}`}
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <Link
            to="/services"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-6"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Software Services
          </Link>
          <div className="grid lg:grid-cols-3 gap-8 items-start">
            <div className="lg:col-span-2 space-y-3">
              <p className="text-xs text-amber-400 font-medium">
                {service.category} · Starting from ₹{service.startingPriceInr.toLocaleString('en-IN')} · {service.typicalTimeline}
              </p>
              <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
                {service.title}
              </h1>
              <p className="text-base text-slate-300 leading-relaxed max-w-2xl">
                {service.description}
              </p>
            </div>
            <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-5 space-y-4">
              <div>
                <p className="text-xs text-slate-400">Indicative Starting Scope</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-white mt-0.5">
                  ₹{service.startingPriceInr.toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Typical delivery: {service.typicalTimeline}
                </p>
              </div>
              <div className="space-y-2">
                <Link to={`/enquiry?service=${service.slug}`} className="block">
                  <Button fullWidth className="flex items-center justify-center gap-2">
                    Request Project Quotation
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link to="/consultations" className="block">
                  <Button fullWidth variant="outline" className="border-slate-600 text-slate-200 hover:bg-slate-700">
                    Book Architecture Review
                  </Button>
                </Link>
              </div>
              <p className="text-[11px] text-slate-400">
                100% asynchronous written quotation &amp; milestone tracking via your customer dashboard.
              </p>
            </div>
          </div>
        </Container>
      </div>

      <Container className="py-12 space-y-12">
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Key Deliverables Included
              </h2>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {service.deliverables.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Structured Delivery Workflow
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Designed for clarity without mandatory phone calls: submit requirements, review your PDF quotation, approve milestones, and confirm final delivery online.
              </p>
              <ol className="space-y-3">
                {service.workflowSteps.map((step, idx) => (
                  <li
                    key={step}
                    className="flex items-start gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
                  >
                    <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 pt-0.5">
                      0{idx + 1}.
                    </span>
                    <span className="text-sm text-slate-700 dark:text-slate-300">{step}</span>
                  </li>
                ))}
              </ol>
            </section>

            {service.faq.length > 0 && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Common Questions
                </h2>
                <div className="space-y-4">
                  {service.faq.map((q) => (
                    <div key={q.question} className="space-y-1">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {q.question}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400">{q.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Layers className="w-4 h-4 text-blue-600" />
                Recommended Technology Stack
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {service.techStack.join(' · ')}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Clock className="w-4 h-4 text-amber-600" />
                Ideal For
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {service.idealFor}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Zero-Cost Hosting Friendly
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                We architect projects to run efficiently on free-tier Vercel and Firebase Spark allowances wherever feasible, minimizing recurring infrastructure cost.
              </p>
            </div>
          </aside>
        </div>
      </Container>
    </div>
  );
}
