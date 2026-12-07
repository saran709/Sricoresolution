import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Code2, Cpu, BrainCircuit, Microscope, ShieldCheck } from 'lucide-react';
import { Container } from './ui/Container';
import { useWebsiteSettings } from '../contexts/WebsiteSettingsContext';

export function Hero() {
  const { settings } = useWebsiteSettings();
  const hero = settings?.hero;
  const primaryColor = settings?.theme?.primary || '#F5B800';

  const badgeText = hero?.badge || 'Sricore Solutions · Engineering & Applied Research';
  const titleLead = hero?.title || 'Engineering Enterprise';
  const titleAccent = hero?.titleHighlight || 'Digital & Hardware Foundations';
  const missionStatement =
    hero?.description ||
    'Sricore Solutions bridges rigorous academic research and commercial engineering execution. Our mission is to design, validate, and deploy resilient enterprise software architectures, industrial IoT embedded hardware, and applied AI systems that solve complex real-world operational challenges.';

  const primaryCtaText = hero?.primaryCtaText || 'Schedule Discovery Call';
  const primaryCtaLink = hero?.primaryCtaLink || '/enquiry';
  const secondaryCtaText = hero?.secondaryCtaText || 'Explore Case Studies';
  const secondaryCtaLink = hero?.secondaryCtaLink || '/projects';

  const trustSignals =
    hero?.statsBadges && hero.statsBadges.length > 0
      ? hero.statsBadges
      : ['ISO-Aligned Engineering', 'Industrial IoT & Firmware', 'Applied AI & Research'];

  const coreDisciplines = [
    {
      index: '01',
      title: 'Enterprise Software Systems',
      detail: 'Distributed cloud-native platforms, RBAC portals, and high-throughput APIs.',
      metric: '99.95% SLA',
      icon: Code2,
      href: '/solutions/software',
    },
    {
      index: '02',
      title: 'Industrial IoT & Embedded Hardware',
      detail: 'Multi-layer PCB layout, STM32/ESP32 firmware, and Modbus/MQTT telemetry.',
      metric: '< 15ms Edge',
      icon: Cpu,
      href: '/solutions/hardware',
    },
    {
      index: '03',
      title: 'Applied AI & Computer Vision',
      detail: 'Custom defect inspection models, RAG pipelines, and quantized edge inference.',
      metric: '98.4% mAP',
      icon: BrainCircuit,
      href: '/solutions/ai-ml',
    },
    {
      index: '04',
      title: 'Scientific R&D & Prototyping',
      detail: 'Simulation validation, algorithm benchmarking, and IEEE/Scopus publication support.',
      metric: '100% Reproducible',
      icon: Microscope,
      href: '/services/research',
    },
  ];

  return (
    <section
      aria-label="Sricore Solutions Mission and Introduction"
      className="relative overflow-hidden bg-[var(--brand-navy)] text-white border-b border-[var(--brand-navy-secondary)] py-12 md:py-16 lg:py-20"
    >
      {/* Subtle architectural grid backdrop on Primary Navy */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#1D2939_1px,transparent_1px),linear-gradient(to_bottom,#1D2939_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_0%,#000_65%,transparent_100%)] opacity-55"
      />

      <Container className="relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Column: Brand Proposition, Mission Statement & Primary CTA */}
          <div className="lg:col-span-7 flex flex-col justify-between pt-1">
            <div>
              {/* Clean typographic kicker — zero-pill discipline */}
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-300 mb-4">
                <span className="text-[var(--brand-yellow)]" style={{ color: primaryColor }}>
                  {badgeText}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>Salem, Tamil Nadu</span>
              </div>

              {/* High-impact balanced display headline */}
              <h1
                className="text-3xl sm:text-4xl lg:text-[3.25rem] font-extrabold text-white tracking-tight leading-[1.08] mb-5"
                style={{ textWrap: 'balance' } as React.CSSProperties}
              >
                {titleLead}{' '}
                <span
                  className="block mt-1 text-[var(--brand-yellow)]"
                  style={{ color: primaryColor }}
                >
                  {titleAccent}
                </span>
              </h1>

              {/* Concrete Mission Statement */}
              <p className="text-base md:text-lg text-slate-300 leading-relaxed max-w-[62ch] mb-6">
                {missionStatement}
              </p>

              {/* Mission Pillar Callout (Clean Secondary Navy Surface) */}
              <div className="rounded-lg bg-[var(--brand-navy-secondary)] border border-white/10 p-4 mb-8 max-w-[60ch]">
                <p className="text-xs md:text-sm font-medium text-slate-200 leading-relaxed">
                  <strong className="font-bold text-[var(--brand-yellow)]">Our Mission:</strong>{' '}
                  Transform complex theoretical specifications into production-grade software, reliable industrial hardware, and verifiable research outcomes with full IP transparency.
                </p>
              </div>

              {/* Primary & Secondary Call-To-Action Buttons */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 mb-8">
                <Link
                  to={primaryCtaLink}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold text-[var(--brand-navy)] bg-[var(--brand-yellow)] hover:bg-[var(--brand-yellow-hover)] rounded-lg shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--brand-yellow)] focus:ring-offset-2 focus:ring-offset-[var(--brand-navy)] w-full sm:w-auto"
                >
                  <span>{primaryCtaText}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>

                {secondaryCtaLink.startsWith('http') ? (
                  <a
                    href={secondaryCtaLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center px-6 py-3.5 text-sm font-semibold text-white bg-[var(--brand-navy-secondary)] border border-white/15 rounded-lg transition-colors hover:bg-slate-700 w-full sm:w-auto"
                  >
                    {secondaryCtaText}
                  </a>
                ) : (
                  <Link
                    to={secondaryCtaLink}
                    className="inline-flex items-center justify-center px-6 py-3.5 text-sm font-semibold text-white bg-[var(--brand-navy-secondary)] border border-white/15 rounded-lg transition-colors hover:bg-slate-700 w-full sm:w-auto"
                  >
                    {secondaryCtaText}
                  </Link>
                )}
              </div>
            </div>

            {/* Trust Signals & Quantitative Proof Bar */}
            <div className="pt-6 border-t border-[var(--brand-navy-secondary)]">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-300">
                {trustSignals.map((signal, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <ShieldCheck
                      className="w-4 h-4 shrink-0 text-[var(--brand-yellow)]"
                      style={{ color: primaryColor }}
                    />
                    <span>{signal}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Engineering Architecture & Practice Matrix */}
          <div className="lg:col-span-5 w-full">
            <div className="bg-[var(--brand-navy-secondary)] border border-white/10 rounded-xl p-5 md:p-6 shadow-xs">
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/10">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {hero?.monitorLabel || 'Core Engineering Divisions'}
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    Full-Stack & Hardware Execution Matrix
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div
                    className="text-xs font-bold text-[var(--brand-yellow)]"
                    style={{ color: primaryColor }}
                  >
                    {hero?.uptime || '99.9%'}
                  </div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                    System Reliability
                  </div>
                </div>
              </div>

              {/* Numbered Engineering Practice Tracks */}
              <div className="divide-y divide-white/10">
                {coreDisciplines.map((item) => {
                  const IconComponent = item.icon;
                  return (
                    <Link
                      key={item.index}
                      to={item.href}
                      className="group py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3.5 transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <span className="font-mono text-xs font-bold text-slate-400 tabular-nums pt-0.5">
                          {item.index}.
                        </span>
                        <div>
                          <div className="text-xs md:text-sm font-bold text-white group-hover:text-[var(--brand-yellow)] transition-colors flex items-center gap-1.5">
                            <IconComponent
                              className="w-3.5 h-3.5 shrink-0 text-[var(--brand-yellow)]"
                              style={{ color: primaryColor }}
                            />
                            <span>{item.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-relaxed mt-0.5">
                            {item.detail}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums shrink-0 pt-0.5">
                        {item.metric}
                      </span>
                    </Link>
                  );
                })}
              </div>

              {/* Bottom Telemetry & Delivery Benchmark Bar */}
              <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-3 gap-3 text-center">
                <div className="p-2.5 rounded-lg bg-[var(--brand-navy)] border border-white/10">
                  <div className="font-mono text-sm md:text-base font-extrabold text-white tabular-nums">
                    4 Domains
                  </div>
                  <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mt-0.5">
                    R&D Coverage
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--brand-navy)] border border-white/10">
                  <div className="font-mono text-sm md:text-base font-extrabold text-white tabular-nums">
                    {hero?.cpuLoad || '100%'}
                  </div>
                  <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mt-0.5">
                    IP Handover
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--brand-navy)] border border-white/10">
                  <div
                    className="font-mono text-sm md:text-base font-extrabold text-[var(--brand-yellow)] tabular-nums"
                    style={{ color: primaryColor }}
                  >
                    24h SLA
                  </div>
                  <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mt-0.5">
                    Tech Response
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

export default Hero;
