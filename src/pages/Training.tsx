import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, ChevronUp, GraduationCap, ShieldCheck } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';
import { useTrainingProgramsCatalog } from '../hooks/useRevenueQueries';
import { OrderCheckoutItem, OrderCheckoutModal } from '../components/payments/OrderCheckoutModal';
import { TrainingProgram } from '../types';

export default function Training() {
  const { data: programs = [], isLoading } = useTrainingProgramsCatalog();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [checkoutItem, setCheckoutItem] = useState<OrderCheckoutItem | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(programs.map((p) => p.category)));
    return ['All', ...unique];
  }, [programs]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'All') return programs;
    return programs.filter((p) => p.category === selectedCategory);
  }, [programs, selectedCategory]);

  const handleEnrol = (program: TrainingProgram) => {
    setCheckoutItem({
      orderType: 'training_program',
      itemId: program.id || program.slug,
      itemSlug: program.slug,
      itemName: program.title,
      amount: program.priceInr,
      billingCycle: 'one_time',
      subtitle: `${program.durationWeeks} Weeks · ${program.level} · Optional Paid Training Course`,
      metadata: {
        category: program.category,
        level: program.level,
        durationWeeks: String(program.durationWeeks),
      },
    });
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen pb-16">
      <PageMeta
        title="Technical Training Academy | Sri Core Solutions"
        description="Practical, project-based paid engineering courses in React, TypeScript, Firebase Security, Node.js APIs, and Embedded IoT. Strictly separate from our free internships."
        canonicalPath="/training"
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              Sri Core Technical Training Academy · Optional Skill Courses
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
              Practical Software Engineering Courses &amp; Bootcamps
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              Learn production architecture, clean TypeScript, hardened Firebase security, and API engineering through hands-on capstone builds with written code reviews.
            </p>
          </div>
        </Container>
      </div>

      <Container className="py-10 space-y-8">
        {/* Mandatory Student Protection Transparency Notice */}
        <div className="p-5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Student Protection Commitment: Optional Paid Courses vs. 100% Free Internships
              </h2>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                These are optional, structured educational training courses with syllabus modules and training completion certificates. <strong>Purchasing a training course is never required to apply for or be selected for an internship.</strong> Genuine internships at Sri Core Solutions are always free to apply for, free of placement or certificate charges, and evaluated strictly on merit.
              </p>
            </div>
          </div>
          <Link to="/internships" className="shrink-0">
            <Button variant="outline" size="sm">
              View Free Internships
            </Button>
          </Link>
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 w-fit">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                selectedCategory === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Courses List */}
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {filtered.map((program) => {
              const isExpanded = expandedSlug === program.slug;
              return (
                <article
                  key={program.id || program.slug}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
                >
                  <div className="grid lg:grid-cols-3 gap-6 items-start">
                    <div className="lg:col-span-2 space-y-3">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {program.category} · {program.level} · {program.durationWeeks} Weeks
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                        {program.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {program.description}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <strong className="text-slate-700 dark:text-slate-300">Format:</strong> {program.scheduleFormat}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <strong className="text-slate-700 dark:text-slate-300">Prerequisites:</strong> {program.prerequisites}
                      </p>
                    </div>

                    <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Course Fee (One-Time)</p>
                        <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                          ₹{program.priceInr.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                        {program.deliverables.map((del) => (
                          <li key={del} className="flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{del}</span>
                          </li>
                        ))}
                      </ul>
                      <Button onClick={() => handleEnrol(program)} fullWidth className="text-xs">
                        Enrol in Course
                        <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Expandable Weekly Syllabus */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setExpandedSlug(isExpanded ? null : program.slug)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      {isExpanded ? 'Hide Detailed Syllabus' : `View ${program.syllabus.length}-Week Syllabus`}
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>

                    {isExpanded && (
                      <div className="mt-4 grid md:grid-cols-2 gap-3">
                        {program.syllabus.map((mod) => (
                          <div
                            key={mod.week}
                            className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800"
                          >
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              {mod.week}: {mod.topic}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                              Outcome: {mod.outcome}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
          <GraduationCap className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Verified Training Completion Certificates
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Upon completing all weekly modules and submitting your capstone project for review, a verifiable Training Completion Certificate code is issued directly in your dashboard. These are educational training credentials and are clearly distinguished from employment or internship experience letters.
            </p>
          </div>
        </div>
      </Container>

      <OrderCheckoutModal
        isOpen={Boolean(checkoutItem)}
        onClose={() => setCheckoutItem(null)}
        item={checkoutItem}
      />
    </div>
  );
}
