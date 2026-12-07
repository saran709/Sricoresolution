import React from 'react';
import { Container } from '../components/ui/Container';
import {
  GFORM_CONFIG,
  OFFICIAL_GFORM_INTERNSHIPS,
} from '../data/internshipsData';
import { useWebsiteSettings } from '../contexts/WebsiteSettingsContext';
import {
  GraduationCap,
  ExternalLink,
  CheckCircle2,
  Award,
  Clock,
  ArrowRight,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

export default function InternshipRegistration() {
  const { settings } = useWebsiteSettings();
  const [searchParams] = useSearchParams();
  const selectedTrack = searchParams.get('track') || '';
  const primaryColor = settings?.theme?.primary || '#F5B800';

  return (
    <div className="py-10 md:py-16 bg-[var(--bg-secondary)] text-[var(--text-primary)] min-h-screen transition-colors">
      <Container>
        {/* Top Header Card */}
        <div className="bg-[#101828] rounded-3xl p-6 sm:p-10 text-white shadow-md border border-[#1D2939] mb-8 relative overflow-hidden">
          <div className="max-w-3xl relative z-10">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1D2939] text-[#F5B800] text-xs font-bold mb-4 border border-white/10">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Official Registration Portal</span>
              {selectedTrack && (
                <span className="ml-1 px-2 py-0.5 rounded-full bg-[#F5B800] text-[#101828] text-[11px] font-extrabold">
                  Selected Track: {selectedTrack}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight mb-3 text-white">
              {GFORM_CONFIG.title}
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6">
              Welcome to the official Sricore Solutions Industrial Internship Application. Review the{' '}
              <strong>{OFFICIAL_GFORM_INTERNSHIPS.length} open domains</strong> below and complete your registration via our official form. Your verified Offer Letter will be issued within{' '}
              <strong>24 to 48 hours</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={GFORM_CONFIG.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-xs sm:text-sm font-bold rounded-xl text-[#101828] shadow-lg hover:shadow-xl transition-all"
                style={{ backgroundColor: primaryColor }}
              >
                <span>Open Form in New Window</span>
                <ArrowRight className="w-4 h-4" />
              </a>

              <Link
                to="/careers?type=internship"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 text-xs font-semibold rounded-xl text-slate-300 hover:text-white transition-colors"
              >
                <span>Back to Careers &amp; Internships</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* 2-Column Layout: Form Embed on Left, Domain Selection & Details on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Main Embedded Google Form */}
          <div className="lg:col-span-7 bg-[var(--bg-card)] rounded-2xl border border-[var(--border-color)] shadow-sm p-4 sm:p-6 overflow-hidden">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--border-color)]">
              <div>
                <h3 className="font-bold text-sm text-[var(--text-primary)]">Live Application Form</h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Fill in directly or open in a new browser tab
                </p>
              </div>
              <a
                href={GFORM_CONFIG.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-[#F5B800] hover:underline flex items-center gap-1"
              >
                <span>Direct Window</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="w-full flex justify-center bg-[var(--bg-secondary)] rounded-xl overflow-hidden border border-[var(--border-color)]">
              <iframe
                src={GFORM_CONFIG.embedUrl}
                width="100%"
                height="950"
                frameBorder="0"
                marginHeight={0}
                marginWidth={0}
                title="Sricore Internship Google Form"
                className="w-full"
              >
                Loading Google Form…
              </iframe>
            </div>
          </div>

          {/* Right Sidebar: All Internship Domains & Requirements */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[var(--bg-card)] rounded-2xl border border-[var(--border-color)] p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-[var(--border-color)]">
                <h3 className="font-bold text-sm text-[var(--text-primary)] flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#F5B800]" />
                  <span>Choose Your Domain in the Form</span>
                </h3>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FFF7DB] dark:bg-[#F5B800]/15 text-[#101828] dark:text-[#F5B800] border border-[#F5B800]/40">
                  {OFFICIAL_GFORM_INTERNSHIPS.length} Options
                </span>
              </div>

              <div className="space-y-3">
                {OFFICIAL_GFORM_INTERNSHIPS.map((dom, idx) => {
                  const isHighlighted =
                    selectedTrack &&
                    selectedTrack.toLowerCase().includes(dom.name.toLowerCase());
                  return (
                    <div
                      key={dom.id}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        isHighlighted
                          ? 'bg-[#FFF7DB] dark:bg-[#F5B800]/15 border-[#F5B800]'
                          : 'bg-[var(--bg-secondary)] border-[var(--border-color)] hover:border-[#F5B800]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-bold text-[var(--text-primary)]">
                          {idx + 1}. {dom.name}
                        </h4>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-semibold text-[#16A36A] bg-[#16A36A]/10 px-2 py-0.5 rounded border border-[#16A36A]/30">
                            {dom.stipend}
                          </span>
                          <span className="text-[10px] font-semibold text-[var(--text-secondary)] bg-[var(--bg-card)] px-2 py-0.5 rounded border border-[var(--border-color)]">
                            {dom.duration}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 line-clamp-2">
                        {dom.tagline}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {dom.technologies.slice(0, 3).map((t) => (
                          <span
                            key={t}
                            className="text-[10px] px-1.5 py-0.5 bg-[var(--bg-card)] text-[var(--text-secondary)] rounded border border-[var(--border-color)]"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Program Completion Deliverables */}
            <div className="bg-[#101828] text-slate-200 rounded-2xl p-6 border border-[#1D2939] shadow-xs">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#F5B800] mb-3 flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                <span>Certification &amp; Benefits</span>
              </h4>

              <ul className="space-y-2.5 text-xs">
                {GFORM_CONFIG.certificates.map((cert, i) => (
                  <li key={i} className="flex items-start gap-2 text-slate-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#F5B800] shrink-0 mt-0.5" />
                    <span>{cert}</span>
                  </li>
                ))}
                {GFORM_CONFIG.perks.map((perk, i) => (
                  <li key={`p-${i}`} className="flex items-start gap-2 text-slate-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0 mt-0.5" />
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Quick Helper Box */}
            <div className="bg-[var(--bg-card)] border border-[#F5B800]/40 rounded-2xl p-5 text-[var(--text-primary)] text-xs space-y-2">
              <h5 className="font-bold flex items-center gap-1.5 text-[var(--text-primary)]">
                <Clock className="w-4 h-4 text-[#F5B800]" />
                <span>Important Note on Offer Letters &amp; Resume Links</span>
              </h5>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Ensure your Email Address and WhatsApp contact number are entered correctly in the Google Form. All credentials, project repositories, and offer letters are dispatched electronically.
              </p>
              <p className="text-[var(--text-primary)] font-medium bg-[var(--bg-secondary)] p-2.5 rounded-xl border border-[var(--border-color)] leading-relaxed">
                <strong>Link-Only Submission Policy:</strong> Direct file uploads are disabled across the portal. When submitting your Resume, Academic ID, or Project Deliverables, always paste a <strong>Google Drive link</strong> with sharing set to <strong>&ldquo;Anyone with the link &rarr; Viewer&rdquo;</strong>.
              </p>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
