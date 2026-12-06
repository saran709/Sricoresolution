import React from 'react';
import { Container } from '../components/ui/Container';
import { SectionHeader } from '../components/ui/SectionHeader';
import { ShieldCheck, ArrowUpRight } from 'lucide-react';
import { useWebsiteSettings } from '../contexts/WebsiteSettingsContext';
import { ContactForm } from '../components/forms/ContactForm';
import { Link } from 'react-router-dom';

export default function Contact() {
  const { settings } = useWebsiteSettings();
  const primaryColor = settings?.theme?.primary || '#F5B800';

  return (
    <div className="py-10 md:py-16 bg-slate-50 min-h-screen">
      <Container>
        {/* 1. Request a Project Consultation Form (First on the Contact Page) */}
        <div className="max-w-4xl mx-auto mb-12">
          <ContactForm />
        </div>

        {/* 2. Remaining Information & Service Tracks Thereafter */}
        <div className="max-w-4xl mx-auto space-y-8">
          <SectionHeader
            title="Connect with Our Engineering Team"
            description="Inquire about custom software development, artificial intelligence systems, or hardware and IoT solutions. Our team provides comprehensive technical reviews and preliminary architecture roadmaps."
            badge="Client Inquiries"
          />

          {/* Quick Service Direct Links */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Link
              to="/contact?service=software"
              className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-xs hover:border-amber-400 hover:shadow-sm transition-all group flex items-center justify-between"
            >
              <div>
                <span className="text-[10px] font-bold text-amber-600 tracking-wider uppercase block mb-0.5">
                  Software Track
                </span>
                <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                  Web, Mobile &amp; Cloud Engineering
                </h4>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </Link>

            <Link
              to="/contact?service=ai"
              className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-xs hover:border-amber-400 hover:shadow-sm transition-all group flex items-center justify-between"
            >
              <div>
                <span className="text-[10px] font-bold text-amber-600 tracking-wider uppercase block mb-0.5">
                  AI Track
                </span>
                <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                  Generative AI, Vision &amp; ML Models
                </h4>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </Link>

            <Link
              to="/contact?service=hardware"
              className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-xs hover:border-amber-400 hover:shadow-sm transition-all group flex items-center justify-between"
            >
              <div>
                <span className="text-[10px] font-bold text-amber-600 tracking-wider uppercase block mb-0.5">
                  Hardware Track
                </span>
                <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                  IoT, Embedded Systems &amp; PCB
                </h4>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </Link>
          </div>

          {/* Client Commitments & Formal RFP Box */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Client Guarantee & NDA */}
            <div className="bg-slate-900 text-slate-200 p-6 rounded-2xl shadow-xs border border-slate-800">
              <div className="flex items-center gap-2 mb-3 text-amber-400 font-bold text-xs uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>Our Client Commitments</span>
              </div>
              <ul className="space-y-3 text-xs text-slate-300">
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold">•</span>
                  <span>
                    <strong>Mutual NDA Security:</strong> We execute non-disclosure agreements prior to reviewing proprietary designs or datasets.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold">•</span>
                  <span>
                    <strong>Full IP Ownership:</strong> 100% of custom source code, schematics, and model weights are transferred to you.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 font-bold">•</span>
                  <span>
                    <strong>Transparent Milestone Scoping:</strong> Transparent deliverables with clear milestones, unit testing, and post-deployment warranties.
                  </span>
                </li>
              </ul>
            </div>

            {/* Quote / Formal RFP Box */}
            <div
              className="p-6 rounded-2xl shadow-xs text-[#101828] flex flex-col justify-between"
              style={{ backgroundColor: primaryColor }}
            >
              <div>
                <h3 className="text-base font-bold mb-2">Need a Formal RFP / Quote?</h3>
                <p className="text-[#101828]/85 mb-4 text-xs leading-relaxed font-medium">
                  If you already have a detailed Request for Proposal (RFP), budget allocation, or research documentation, access our multi-step RFP portal.
                </p>
              </div>
              <Link
                to="/enquiry"
                className="inline-block px-5 py-2.5 bg-[#101828] text-white text-xs rounded-xl font-bold hover:bg-[#1D2939] transition-colors w-full text-center shadow-xs"
              >
                Go to Structured RFP Form
              </Link>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
