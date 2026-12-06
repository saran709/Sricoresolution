import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  ShieldCheck,
  ClipboardCheck,
  Lock,
} from 'lucide-react';
import { Container } from './ui/Container';
import { useAuth } from '../contexts/AuthContext';
import { useWebsiteSettings } from '../contexts/WebsiteSettingsContext';

interface CorporateSOPStage {
  stage: string;
  code: string;
  title: string;
  summary: string;
  deliverable: string;
}

const CORPORATE_SOP_STAGES: CorporateSOPStage[] = [
  {
    stage: '01',
    code: 'SOP-DISCOVERY',
    title: 'Requirement Intake & Feasibility Triage',
    summary:
      'Every client inquiry or R&D brief is logged with a unique CSRI reference ID and triaged by a lead systems architect within 24 hours.',
    deliverable: 'Feasibility Matrix & Mutual NDA',
  },
  {
    stage: '02',
    code: 'SOP-ARCH',
    title: 'System Architecture & Resource Allocation',
    summary:
      'Cross-functional software, PCB/IoT, and AI engineers define the technical blueprint, milestone schedule, and project workspace scope.',
    deliverable: 'Architecture Spec & Sprint Roadmap',
  },
  {
    stage: '03',
    code: 'SOP-EXECUTION',
    title: 'Agile Sprint & Hardware Lab Execution',
    summary:
      'Engineers execute tracked sprint tasks across code repositories, STM32/ESP32 test benches, and GPU training clusters with continuous QA tracking.',
    deliverable: 'Versioned Builds & Lab Prototypes',
  },
  {
    stage: '04',
    code: 'SOP-VERIFY',
    title: 'Automated QA, Benchmarking & Peer Review',
    summary:
      'Deliverables undergo automated CI/CD regression suites, RF/thermal validation, or IEEE/Scopus ablation benchmarking prior to sign-off.',
    deliverable: 'QA Verification & Test Report',
  },
  {
    stage: '05',
    code: 'SOP-HANDOVER',
    title: 'IP Transfer, Deployment & SLA Support',
    summary:
      '100% of custom source code, Gerber schematics, and trained model weights are handed over with production monitoring and SLA support.',
    deliverable: 'Full IP Handover & SLA Portal',
  },
];

export function EnterpriseOperationsSection() {
  const { currentUser } = useAuth();
  const { settings } = useWebsiteSettings();
  const primaryColor = settings?.theme?.primary || '#F5B800';
  const brandName = settings?.brandName || 'Sricore Solutions';

  return (
    <section
      id="enterprise-operations"
      aria-labelledby="enterprise-operations-heading"
      className="content-visibility-auto py-12 md:py-16 bg-[var(--bg-light)] border-b border-[var(--border-color)] transition-colors"
    >
      <Container>
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest mb-2.5">
              <span className="px-2.5 py-0.5 rounded-md bg-[#101828] text-[#F5B800]">
                ISO 9001:2015 Structured Operations
              </span>
              <span className="text-slate-400 dark:text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 text-[var(--status-success)]">
                <ShieldCheck className="w-3.5 h-3.5" /> Unified Client &amp; Cohort Delivery
              </span>
            </div>
            <h2
              id="enterprise-operations-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight"
            >
              Structured Engineering &amp; Delivery Operations
            </h2>
            <p className="text-xs sm:text-sm md:text-base text-[var(--text-secondary)] mt-2.5 leading-relaxed">
              {brandName} operates on a structured engineering delivery workflow. Every client engagement, R&amp;D simulation, and industrial cohort follows a five-stage Standard Operating Procedure (SOP) with clear milestone verification from intake to final handover.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to={currentUser ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-[#101828] shadow-xs hover:opacity-95 transition-opacity"
              style={{ backgroundColor: primaryColor }}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{currentUser ? 'Launch My Workspace' : 'Member Workspace Sign In'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/enquiry"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold border border-[var(--border-color)] bg-white dark:bg-slate-900 text-[var(--text-primary)] hover:border-[#101828] transition-colors"
            >
              <span>Initiate Client RFP</span>
            </Link>
          </div>
        </div>

        {/* 5-Stage Corporate Standard Operating Procedure (SOP) */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#F5B800]" />
              <span>End-to-End Corporate Execution Lifecycle (SOP-01 to SOP-05)</span>
            </h3>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <ClipboardCheck className="w-3.5 h-3.5 text-[var(--status-success)]" />
              Audited Milestone Gates
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {CORPORATE_SOP_STAGES.map((item) => (
              <div
                key={item.code}
                className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-[var(--border-color)] shadow-2xs flex flex-col justify-between hover:border-[#F5B800] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-mono font-extrabold px-2 py-0.5 rounded bg-[#101828] text-[#F5B800]">
                      Stage {item.stage}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--text-secondary)]">
                      {item.code}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)] mb-1.5 leading-snug">
                    {item.title}
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-3">
                    {item.summary}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-color)]">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-0.5">
                    Gate Deliverable
                  </span>
                  <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--status-success)] shrink-0" />
                    <span className="truncate">{item.deliverable}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

export default EnterpriseOperationsSection;
