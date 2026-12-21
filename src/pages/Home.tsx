import React from 'react';
import { Container } from '../components/ui/Container';
import { SectionHeader } from '../components/ui/SectionHeader';
import { Hero } from '../components/Hero';
import { HeroBanner } from '../components/HeroBanner';
import { ServicesSection } from '../components/ServicesSection';
import { TechStackMatrix } from '../components/TechStackMatrix';
import { FeaturedProjects } from '../components/FeaturedProjects';
import { ClientTestimonialsCarousel } from '../components/ClientTestimonialsCarousel';
import { FAQ } from '../components/FAQ';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWebsiteSettings } from '../contexts/WebsiteSettingsContext';

export default function Home() {
  const { settings } = useWebsiteSettings();
  const primaryColor = settings?.theme?.primary || '#F5B800';
  const metrics = settings?.metrics || [];

  return (
    <div className="flex flex-col w-full">
      {/* Hero Banner */}
      <Hero />

      {/* Clear 3-Path Visitor Orientation Bar */}
      <section
        aria-label="Choose Your Starting Path"
        className="py-6 bg-white dark:bg-slate-900 border-b border-[var(--border-color)] transition-colors"
      >
        <Container>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to="/enquiry"
              className="group p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-light)] hover:border-[#F5B800] transition-colors flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#101828] dark:text-[#F5B800] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F5B800]" />
                  For Businesses & Researchers
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  Request a Custom Project Quote
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  No sign-in needed · Response within 24 hours
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#F5B800] shrink-0 transition-colors" />
            </Link>

            <Link
              to="/internships"
              className="group p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-light)] hover:border-[#F5B800] transition-colors flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#101828] dark:text-[#F5B800] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F5B800]" />
                  For Students & Graduates
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  Explore & Apply for Internships
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Software, IoT, AI/ML & Embedded cohorts
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#F5B800] shrink-0 transition-colors" />
            </Link>

            <Link
              to="/login"
              className="group p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-light)] hover:border-[#F5B800] transition-colors flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#101828] dark:text-[#F5B800] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F5B800]" />
                  For Existing Members & Staff
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  Sign In to Your Workspace
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Client projects, interns &amp; engineering team
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#F5B800] shrink-0 transition-colors" />
            </Link>
          </div>
        </Container>
      </section>

      {/* Dynamic Key Metrics & Milestones */}
      {metrics && metrics.length > 0 && (
        <section className="content-visibility-auto py-6 md:py-8 bg-white dark:bg-slate-900 border-b border-[var(--border-color)] transition-colors">
          <Container>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
              {metrics.map((metric) => (
                <div
                  key={metric.id}
                  className="p-4 md:p-5 rounded-xl bg-[var(--bg-light)] border border-[var(--border-color)] border-t-2 border-t-[#F5B800] text-center flex flex-col items-center justify-center hover:shadow-xs transition-all tabular-nums"
                >
                  <div className="text-xl md:text-2xl lg:text-3xl font-extrabold tracking-tight mb-1 text-[var(--text-primary)]">
                    {metric.value}
                  </div>
                  <div className="font-semibold text-[var(--text-primary)] text-[11px] md:text-xs mb-1">
                    {metric.label}
                  </div>
                  {metric.description && (
                    <div className="text-[10px] md:text-[11px] text-[var(--text-secondary)] max-w-xs">
                      {metric.description}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* Compelling Call-To-Action Banner */}
      <HeroBanner />

      {/* Core Services Section (Software, Hardware/IoT, AI/ML, Research, Internships) */}
      <ServicesSection />

      {/* Multi-Revenue Business Platform & Self-Service Catalog */}
      <section className="content-visibility-auto py-10 md:py-14 bg-[var(--bg-light)] border-y border-[var(--border-color)] transition-colors">
        <Container>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <SectionHeader
              title="Complete Software &amp; Revenue Ecosystem"
              align="left"
              badge="Products · Kits · Maintenance · Academy"
              className="mb-0"
            />
            <Link
              to="/pricing"
              className="inline-flex items-center gap-1.5 text-xs md:text-sm font-bold text-[#101828] dark:text-[#F5B800] hover:underline shrink-0"
            >
              View Full INR Pricing Overview
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                tag: 'Ready SaaS',
                title: 'Software Products',
                price: 'From ₹699 / mo',
                desc: 'Inventory, GST Billing, Campus ERP, HR, CRM, Appointment & POS platforms ready to deploy.',
                to: '/products',
              },
              {
                tag: 'Source Code Vault',
                title: 'Digital Store & Starter Kits',
                price: 'From ₹499 one-time',
                desc: 'Production React, TypeScript & Firebase templates with commercial licensing and buyer vault access.',
                to: '/digital-store',
              },
              {
                tag: 'Recurring SLA',
                title: 'Monthly Maintenance Plans',
                price: '₹499 – ₹2,499 / mo',
                desc: 'Backups, security patching, uptime checks, and guaranteed bug-fix response windows.',
                to: '/maintenance',
              },
              {
                tag: 'Paid Academy',
                title: 'Practical Training Programs',
                price: 'Structured Cohorts',
                desc: 'Project-driven technical bootcamps with verified certificates (separate from our 100% free internships).',
                to: '/training',
              },
              {
                tag: '1-on-1 Advisory',
                title: 'Technical Consultations',
                price: 'From ₹999 / session',
                desc: 'Architecture audits, code reviews, cloud cost optimization, and written engineering action plans.',
                to: '/consultations',
              },
              {
                tag: '10% Commission',
                title: 'Referral Partner Program',
                price: 'Zero Upfront Cost',
                desc: 'Share your approved partner link and earn transparent commissions on verified client purchases.',
                to: '/partners',
              },
            ].map((item) => (
              <Link
                key={item.title}
                to={item.to}
                className="group p-5 rounded-xl bg-white dark:bg-slate-900 border border-[var(--border-color)] hover:border-[#F5B800] transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-[#F5B800]">
                    <span>{item.tag}</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 normal-case">
                      {item.price}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] mt-1.5 group-hover:text-amber-600 dark:group-hover:text-[#F5B800] transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-white">
                  Explore <ArrowRight className="w-3.5 h-3.5 text-[#F5B800]" />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* Interactive Technology Stack Proficiency Matrix */}
      <TechStackMatrix />

      {/* Featured Projects Carousel & Case Study Grid */}
      <FeaturedProjects />

      {/* Interactive Enterprise Client Testimonials Carousel */}
      <ClientTestimonialsCarousel />

      {/* Why Choose Us Section */}
      <section className="content-visibility-auto py-10 md:py-14 bg-white dark:bg-slate-950 border-b border-[var(--border-color)] transition-colors">
        <Container>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-center">
            <div>
              <SectionHeader
                title="Built on Engineering Excellence"
                align="left"
                badge={`Why ${settings?.brandName || 'Sricore Solutions'}`}
                className="mb-3 md:mb-4"
              />
              <p className="text-sm text-[var(--text-secondary)] mb-4 leading-relaxed">
                We bridge the gap between academic research and industrial application. Our team of experienced engineers and domain experts deliver solutions that are not only technologically advanced but also practically viable and commercially scalable.
              </p>

              <ul className="space-y-2.5">
                {[
                  'Integrated approach combining software, hardware, and AI',
                  'Rigorous research-backed development methodologies',
                  'End-to-end project lifecycle support and maintenance',
                  'Dedicated training and mentorship programs',
                  'Focus on scalable and secure architectures',
                ].map((item, i) => (
                  <li key={i} className="flex items-start">
                    <CheckCircle2
                      className="h-4 w-4 mr-2 shrink-0 mt-0.5"
                      style={{ color: primaryColor }}
                    />
                    <span className="text-[var(--text-primary)] text-xs md:text-sm font-medium">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-[var(--bg-light)] p-6 md:p-8 rounded-xl border border-[var(--border-color)] shadow-xs">
              <h3 className="text-lg font-bold text-[var(--text-primary)] mb-4">
                Our Engineering Workflow
              </h3>
              <div className="space-y-3.5">
                {[
                  {
                    step: '01',
                    title: 'Analysis & Research',
                    desc: 'Thorough requirement gathering and technical feasibility studies.',
                  },
                  {
                    step: '02',
                    title: 'Architecture & Design',
                    desc: 'Scalable system design encompassing software, hardware, and data flows.',
                  },
                  {
                    step: '03',
                    title: 'Development & Integration',
                    desc: 'Agile development with continuous integration and rigorous testing.',
                  },
                  {
                    step: '04',
                    title: 'Deployment & Support',
                    desc: 'Seamless transition to production with ongoing maintenance and updates.',
                  },
                ].map((phase, i) => (
                  <div key={i} className="flex gap-3">
                    <div className="w-7 h-7 rounded-md bg-[#101828] text-[#F5B800] text-xs font-bold font-mono flex items-center justify-center shrink-0 tabular-nums">
                      {phase.step}
                    </div>
                    <div>
                      <h4 className="text-xs md:text-sm font-bold text-[var(--text-primary)] mb-0.5">
                        {phase.title}
                      </h4>
                      <p className="text-[var(--text-secondary)] text-xs">
                        {phase.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Internships & Training Highlight */}
      <section className="content-visibility-auto py-10 md:py-14 bg-[var(--bg-light)] transition-colors">
        <Container>
          <div className="bg-[#101828] rounded-2xl overflow-hidden shadow-lg border border-[#1D2939]">
            <div className="grid grid-cols-1 lg:grid-cols-2">
              <div className="p-6 md:p-10 flex flex-col justify-center">
                <span
                  className="text-xs font-bold uppercase tracking-widest mb-2.5"
                  style={{ color: primaryColor }}
                >
                  Education & Growth · Industrial Cohorts
                </span>
                <h2 className="text-xl md:text-2xl lg:text-3xl font-bold text-white mb-2.5">
                  Launch Your Career with Practical Training
                </h2>
                <p className="text-slate-300 text-xs md:text-sm mb-5 leading-relaxed">
                  {settings?.brandName || 'Sricore Solutions'} offers paid internships and specialized practical training programs. Work on live industrial projects, receive mentorship from senior engineers, and build a portfolio that stands out.
                </p>
                <div>
                  <Link
                    to="/careers?type=internships"
                    className="inline-flex items-center px-5 py-2.5 rounded-lg font-bold transition-opacity text-xs text-[#101828] hover:opacity-90"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Explore Jobs & Internship Programs{' '}
                    <ArrowRight className="ml-1.5 h-4 w-4" />
                  </Link>
                </div>
              </div>
              <div className="bg-[#1D2939]/90 relative p-6 md:p-8 flex flex-col justify-center border-t lg:border-t-0 lg:border-l border-[#1D2939]">
                <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      title: 'Full-Stack Web & Cloud',
                      meta: 'React · TypeScript · APIs',
                      detail: '1 Month · 2+ Live Projects',
                    },
                    {
                      title: 'Embedded Systems & IoT',
                      meta: 'ESP32 · STM32 · MQTT',
                      detail: '1 Month · Hardware Lab',
                    },
                    {
                      title: 'AI & Computer Vision',
                      meta: 'PyTorch · OpenCV · Edge',
                      detail: '1 Month · Model Benchmarking',
                    },
                    {
                      title: 'Python & Data Engineering',
                      meta: 'FastAPI · ETL · Analytics',
                      detail: '1 Month · Mentor Reviewed',
                    },
                  ].map((track) => (
                    <Link
                      key={track.title}
                      to="/internships"
                      className="p-3.5 rounded-xl bg-[#101828] border border-white/10 hover:border-[#F5B800] transition-colors"
                    >
                      <div className="text-xs font-bold text-white">{track.title}</div>
                      <div className="text-[11px] font-mono mt-1" style={{ color: primaryColor }}>
                        {track.meta}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{track.detail}</div>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Frequently Asked Questions (Services & Internship Programs) */}
      <FAQ />
    </div>
  );
}
