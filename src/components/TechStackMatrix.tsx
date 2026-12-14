import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BrainCircuit,
  Code2,
  Cpu,
  LayoutGrid,
  Radar as RadarIcon,
  Search,
  Server,
  SlidersHorizontal,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Container } from './ui/Container';

export type TechDomainId = 'react' | 'nodejs' | 'embedded' | 'aiml';

export interface TechStackItem {
  id: string;
  name: string;
  domain: TechDomainId;
  domainLabel: string;
  proficiency: number; // 0-100
  maturity: 'Production Core' | 'Enterprise Standard' | 'Specialized R&D';
  yearsActive: number;
  shippedProjects: number;
  summary: string;
  capabilities: string[];
  ecosystem: string[];
  solutionHref: string;
  solutionLabel: string;
  caseStudy: {
    title: string;
    slug: string;
    outcome: string;
  };
}

interface DomainMeta {
  id: TechDomainId;
  label: string;
  shortLabel: string;
  solutionHref: string;
  avgProficiency: number;
  leadSummary: string;
  icon: React.ComponentType<{ className?: string }>;
  radarScores: {
    architecture: number;
    production: number;
    testing: number;
    security: number;
    performance: number;
  };
}

const DOMAIN_META: Record<TechDomainId, DomainMeta> = {
  react: {
    id: 'react',
    label: 'React & Frontend',
    shortLabel: 'React',
    solutionHref: '/solutions/software',
    avgProficiency: 95,
    leadSummary:
      'Accessible multi-tenant web applications, real-time dashboards, and strict TypeScript component architectures.',
    icon: Code2,
    radarScores: {
      architecture: 96,
      production: 97,
      testing: 92,
      security: 94,
      performance: 95,
    },
  },
  nodejs: {
    id: 'nodejs',
    label: 'Node.js & Cloud',
    shortLabel: 'Node.js',
    solutionHref: '/solutions/software',
    avgProficiency: 94,
    leadSummary:
      'High-throughput Express APIs, FHIR/HL7 clinical data pipelines, serverless backends, and RBAC security middleware.',
    icon: Server,
    radarScores: {
      architecture: 95,
      production: 95,
      testing: 91,
      security: 96,
      performance: 93,
    },
  },
  embedded: {
    id: 'embedded',
    label: 'Embedded Systems',
    shortLabel: 'Embedded',
    solutionHref: '/solutions/hardware',
    avgProficiency: 92,
    leadSummary:
      'Bare-metal and FreeRTOS firmware on STM32 and ESP32, multi-layer PCB design, and industrial Modbus/MQTT telemetry.',
    icon: Cpu,
    radarScores: {
      architecture: 93,
      production: 91,
      testing: 90,
      security: 89,
      performance: 96,
    },
  },
  aiml: {
    id: 'aiml',
    label: 'AI/ML Frameworks',
    shortLabel: 'AI / ML',
    solutionHref: '/solutions/ai-ml',
    avgProficiency: 93,
    leadSummary:
      'Sub-millimeter YOLOv8 optical inspection, quantized TensorRT edge inference, predictive modeling, and grounded RAG.',
    icon: BrainCircuit,
    radarScores: {
      architecture: 94,
      production: 92,
      testing: 93,
      security: 90,
      performance: 95,
    },
  },
};

const DOMAIN_ORDER: TechDomainId[] = ['react', 'nodejs', 'embedded', 'aiml'];

const TECH_STACK_ITEMS: TechStackItem[] = [
  // React & Frontend
  {
    id: 'react-19',
    name: 'React 19 & Concurrent UI',
    domain: 'react',
    domainLabel: 'React & Frontend',
    proficiency: 97,
    maturity: 'Production Core',
    yearsActive: 6,
    shippedProjects: 28,
    summary:
      'Component-driven enterprise portals, role-based workspace shells, and streaming data tables tuned for sub-100ms interaction latency.',
    capabilities: [
      'Code-split route bundles with Suspense boundaries and resilient lazy retries',
      'WCAG AA accessible interactive tables, forms, and dual-theme design systems',
      'Real-time synchronized views backed by TanStack Query and WebSockets',
    ],
    ecosystem: ['React 19', 'React Router 7', 'TanStack Query', 'Vite 6'],
    solutionHref: '/solutions/software',
    solutionLabel: 'Software Engineering Practice',
    caseStudy: {
      title: 'NexusHR Enterprise HR Intelligence Platform',
      slug: 'nexushr-enterprise-hr-intelligence-platform',
      outcome: 'Multi-role HR dashboard serving automated attendance, payroll, and analytics',
    },
  },
  {
    id: 'typescript-ui',
    name: 'TypeScript & Design Systems',
    domain: 'react',
    domainLabel: 'React & Frontend',
    proficiency: 96,
    maturity: 'Production Core',
    yearsActive: 6,
    shippedProjects: 26,
    summary:
      'End-to-end static typing from Firestore/REST schemas to UI props with Tailwind CSS v4 semantic token palettes.',
    capabilities: [
      'Strict Zod schema validation shared across client forms and API endpoints',
      'Light and dark semantic token architecture with verified contrast ratios',
      'Reusable data visualization components using Recharts and tabular metrics',
    ],
    ecosystem: ['TypeScript 5.8', 'Tailwind CSS v4', 'Zod', 'Recharts'],
    solutionHref: '/solutions/software',
    solutionLabel: 'Software Engineering Practice',
    caseStudy: {
      title: 'Event Resource Allocation Management System',
      slug: 'event-resource-allocation-management',
      outcome: 'Conflict-free scheduling and live asset tracking across multi-venue teams',
    },
  },
  {
    id: 'pwa-data-viz',
    name: 'Real-Time Telemetry Frontends',
    domain: 'react',
    domainLabel: 'React & Frontend',
    proficiency: 92,
    maturity: 'Enterprise Standard',
    yearsActive: 5,
    shippedProjects: 14,
    summary:
      'Low-latency browser dashboards rendering live sensor feeds, alert thresholds, and downloadable PDF/CSV engineering reports.',
    capabilities: [
      'High-frequency time-series plotting without main-thread frame drops',
      'Client-side PDF certificate and technical report generation (jsPDF)',
      'Offline-resilient local state with automatic reconnection recovery',
    ],
    ecosystem: ['Recharts', 'jsPDF', 'WebSockets', 'IndexedDB'],
    solutionHref: '/solutions/software',
    solutionLabel: 'Software Engineering Practice',
    caseStudy: {
      title: 'Smart Factory IoT Dashboard',
      slug: 'iot-dashboard',
      outcome: 'Live telemetry across 50+ industrial sensors with sub-second anomaly alerts',
    },
  },

  // Node.js & Cloud Backends
  {
    id: 'nodejs-express',
    name: 'Node.js, Express & Serverless APIs',
    domain: 'nodejs',
    domainLabel: 'Node.js & Cloud',
    proficiency: 96,
    maturity: 'Production Core',
    yearsActive: 6,
    shippedProjects: 24,
    summary:
      'Hardened REST and webhook services running seamlessly on Express containers and edge/serverless functions.',
    capabilities: [
      'Cryptographic Firebase ID token verification and fine-grained RBAC middleware',
      'Sliding-window rate limiting, strict payload validation, and HMAC webhook checks',
      'Unified API handlers targeting both Express Node runtimes and Vercel functions',
    ],
    ecosystem: ['Node.js 22', 'Express 4', 'Zod', 'Nodemailer', 'Razorpay'],
    solutionHref: '/solutions/software',
    solutionLabel: 'Software Engineering Practice',
    caseStudy: {
      title: 'Healthcare Data Management FHIR R4 API',
      slug: 'health-api',
      outcome: 'HL7/FHIR R4 clinical interoperability gateway with role-scoped audit trails',
    },
  },
  {
    id: 'firebase-postgres',
    name: 'Firebase, Firestore & PostgreSQL',
    domain: 'nodejs',
    domainLabel: 'Node.js & Cloud',
    proficiency: 95,
    maturity: 'Production Core',
    yearsActive: 5,
    shippedProjects: 22,
    summary:
      'Transactional NoSQL and relational data modeling with hardened security rules, immutable audit logs, and quota enforcement.',
    capabilities: [
      'Atomic multi-document Firestore transactions and zero-trust security rules',
      'Normalized PostgreSQL schemas with parameterized query safety and indexing',
      'Quota-efficient cursor pagination and server-validated RBAC matrices',
    ],
    ecosystem: ['Cloud Firestore', 'Firebase Auth', 'PostgreSQL', 'Redis'],
    solutionHref: '/solutions/software',
    solutionLabel: 'Software Engineering Practice',
    caseStudy: {
      title: 'Institutional Library & Barcode Circulation System',
      slug: 'library-management-system',
      outcome: 'Automated catalog indexing, fine calculation, and real-time member borrowing',
    },
  },
  {
    id: 'cloud-devops',
    name: 'Docker, Cloud Run & CI/CD',
    domain: 'nodejs',
    domainLabel: 'Node.js & Cloud',
    proficiency: 91,
    maturity: 'Enterprise Standard',
    yearsActive: 4,
    shippedProjects: 16,
    summary:
      'Reproducible containerized builds, automated security audits, and zero-downtime deployment pipelines.',
    capabilities: [
      'Multi-stage Docker images and Cloud Run autoscaling configurations',
      'Automated TypeScript, ESLint security rules, and regression test gates',
      'Structured health endpoints, compression middleware, and cache headers',
    ],
    ecosystem: ['Docker', 'Google Cloud Run', 'Vercel', 'GitHub Actions'],
    solutionHref: '/solutions/software',
    solutionLabel: 'Software Engineering Practice',
    caseStudy: {
      title: 'Unified Health & Environmental Risk Platform',
      slug: 'unified-health-environmental-risk-prediction-platform',
      outcome: 'Cloud-hosted multi-source telemetry ingestion and risk scoring pipeline',
    },
  },

  // Embedded Systems & IoT
  {
    id: 'stm32-esp32',
    name: 'STM32, ESP32 & FreeRTOS Firmware',
    domain: 'embedded',
    domainLabel: 'Embedded Systems',
    proficiency: 95,
    maturity: 'Production Core',
    yearsActive: 6,
    shippedProjects: 19,
    summary:
      'Deterministic C/C++ real-time firmware for ARM Cortex-M and dual-core Xtensa/RISC-V microcontrollers.',
    capabilities: [
      'Preemptive FreeRTOS task scheduling, DMA peripheral pipelines, and watchdogs',
      'Low-power sleep profiling and OTA firmware signing for field gateways',
      'Closed-loop PID control for actuators, bioreactors, and safety interlocks',
    ],
    ecosystem: ['C / C++17', 'STM32CubeIDE', 'ESP-IDF', 'FreeRTOS'],
    solutionHref: '/solutions/hardware',
    solutionLabel: 'Hardware & IoT Practice',
    caseStudy: {
      title: 'Low-Cost AI-Enabled 3L Bioreactor IoT Process Control',
      slug: 'low-cost-ai-enabled-3l-bioreactor-iot-process-control',
      outcome: 'Autonomous closed-loop pH, dissolved oxygen, and thermal regulation',
    },
  },
  {
    id: 'pcb-kicad',
    name: 'Multi-Layer PCB & Hardware Prototyping',
    domain: 'embedded',
    domainLabel: 'Embedded Systems',
    proficiency: 91,
    maturity: 'Enterprise Standard',
    yearsActive: 5,
    shippedProjects: 15,
    summary:
      'Schematic capture, 4-layer impedance-controlled PCB layout, sensor signal conditioning, and EMI/ESD protection.',
    capabilities: [
      'Mixed-signal analog front-ends for load cells, optical, and gas sensors',
      '4-layer KiCad layout with DFM/DFA verification and BOM sourcing',
      'Hardware-in-the-loop bench testing with oscilloscope and logic analysis',
    ],
    ecosystem: ['KiCad', 'Altium', 'SPICE Simulation', 'CAN / RS-485'],
    solutionHref: '/solutions/hardware',
    solutionLabel: 'Hardware & IoT Practice',
    caseStudy: {
      title: 'Smart Helmet with Alcohol & Drowsiness Ignition Interlock',
      slug: 'smart-helmet-alcohol-drowsiness-detection',
      outcome: 'Custom wearable sensor PCB paired with RF vehicle ignition relay',
    },
  },
  {
    id: 'industrial-iot',
    name: 'Modbus, LoRaWAN & MQTT Telemetry',
    domain: 'embedded',
    domainLabel: 'Embedded Systems',
    proficiency: 92,
    maturity: 'Production Core',
    yearsActive: 5,
    shippedProjects: 17,
    summary:
      'Resilient industrial fieldbus and long-range wireless telemetry networks linking factory PLCs and remote sensors to cloud analytics.',
    capabilities: [
      'Modbus RTU/TCP polling bridges for legacy industrial machinery',
      'TLS-secured MQTT brokers with store-and-forward edge buffering',
      'Sub-GHz LoRaWAN and RF priority corridors for municipal infrastructure',
    ],
    ecosystem: ['MQTT / TLS', 'Modbus RTU/TCP', 'LoRaWAN', 'BLE 5.0'],
    solutionHref: '/solutions/hardware',
    solutionLabel: 'Hardware & IoT Practice',
    caseStudy: {
      title: 'Traffic Signal Communication Emergency Green Corridor',
      slug: 'traffic-signal-communication-tsc',
      outcome: 'Low-latency RF/IoT intersection preemption for emergency response vehicles',
    },
  },

  // AI/ML Frameworks
  {
    id: 'pytorch-yolo',
    name: 'PyTorch & YOLOv8 Computer Vision',
    domain: 'aiml',
    domainLabel: 'AI/ML Frameworks',
    proficiency: 96,
    maturity: 'Production Core',
    yearsActive: 5,
    shippedProjects: 18,
    summary:
      'Custom object detection, surface defect segmentation, and medical imaging classifiers trained on domain-curated datasets.',
    capabilities: [
      'Custom YOLOv8/PyTorch training pipelines with synthetic augmentation',
      'Sub-millimeter industrial quality inspection at 30+ FPS line speeds',
      'Explainable Grad-CAM visual diagnostics for clinical and industrial review',
    ],
    ecosystem: ['PyTorch', 'Ultralytics YOLOv8', 'OpenCV', 'Albumentations'],
    solutionHref: '/solutions/ai-ml',
    solutionLabel: 'Applied AI & ML Practice',
    caseStudy: {
      title: 'Automated Quality Inspection System',
      slug: 'quality-inspection',
      outcome: '99.4% defect detection accuracy on high-speed manufacturing lines',
    },
  },
  {
    id: 'tensorrt-edge',
    name: 'TensorRT, ONNX & Edge AI Inference',
    domain: 'aiml',
    domainLabel: 'AI/ML Frameworks',
    proficiency: 92,
    maturity: 'Enterprise Standard',
    yearsActive: 4,
    shippedProjects: 12,
    summary:
      'FP16/INT8 neural model quantization and hardware-accelerated inference deployed on NVIDIA Jetson and Coral edge modules.',
    capabilities: [
      'PyTorch-to-ONNX-to-TensorRT optimization cutting inference latency by 3-5x',
      'Zero-cloud offline vision pipelines for privacy-sensitive shop floors',
      'Multi-stream camera ingestion with deterministic memory footprints',
    ],
    ecosystem: ['TensorRT', 'ONNX Runtime', 'NVIDIA Jetson', 'TFLite'],
    solutionHref: '/solutions/ai-ml',
    solutionLabel: 'Applied AI & ML Practice',
    caseStudy: {
      title: 'EcoBinX Smart AI Waste-Sorting Dustbin',
      slug: 'ecobinx-smart-ai-dustbin',
      outcome: 'On-device multi-class waste classification actuating automated sorting bins',
    },
  },
  {
    id: 'sklearn-rag',
    name: 'Scikit-Learn, TensorFlow & RAG Pipelines',
    domain: 'aiml',
    domainLabel: 'AI/ML Frameworks',
    proficiency: 91,
    maturity: 'Specialized R&D',
    yearsActive: 5,
    shippedProjects: 16,
    summary:
      'Predictive regression models, NLP authenticity classifiers, and citation-grounded retrieval-augmented generation workflows.',
    capabilities: [
      'Time-series anomaly detection and chemical/process regression modeling',
      'Hybrid vector + lexical RAG architectures with strict source attribution',
      'Reproducible Jupyter/Python experimental benchmarks for IEEE/Scopus R&D',
    ],
    ecosystem: ['Scikit-Learn', 'TensorFlow', 'FastAPI', 'LangChain', 'SciPy'],
    solutionHref: '/solutions/ai-ml',
    solutionLabel: 'Applied AI & ML Practice',
    caseStudy: {
      title: 'Thavam AI Skin Disease Scanner',
      slug: 'thavam-skin-disease-scanner',
      outcome: 'Deep learning dermatology screening assistant with clinical triage scoring',
    },
  },
];

type SortMode = 'proficiency' | 'projects' | 'years';
type ViewMode = 'matrix' | 'comparison';

export function TechStackMatrix() {
  const [selectedDomain, setSelectedDomain] = useState<'all' | TechDomainId>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('matrix');
  const [sortMode, setSortMode] = useState<SortMode>('proficiency');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTechId, setSelectedTechId] = useState<string>(TECH_STACK_ITEMS[0].id);
  const [highlightedRadarDomain, setHighlightedRadarDomain] = useState<TechDomainId>('react');

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TECH_STACK_ITEMS.filter((item) => {
      if (selectedDomain !== 'all' && item.domain !== selectedDomain) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.domainLabel.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.ecosystem.some((tool) => tool.toLowerCase().includes(q)) ||
        item.capabilities.some((cap) => cap.toLowerCase().includes(q))
      );
    }).sort((a, b) => {
      if (sortMode === 'projects') return b.shippedProjects - a.shippedProjects;
      if (sortMode === 'years') return b.yearsActive - a.yearsActive;
      return b.proficiency - a.proficiency;
    });
  }, [selectedDomain, searchQuery, sortMode]);

  const activeTech = useMemo(() => {
    const foundInFiltered = filteredItems.find((item) => item.id === selectedTechId);
    if (foundInFiltered) return foundInFiltered;
    return filteredItems[0] || TECH_STACK_ITEMS[0];
  }, [filteredItems, selectedTechId]);

  const radarData = useMemo(() => {
    const axes: Array<{
      axis: string;
      key: keyof DomainMeta['radarScores'];
    }> = [
      { axis: 'Architecture', key: 'architecture' },
      { axis: 'Production', key: 'production' },
      { axis: 'Testing & QA', key: 'testing' },
      { axis: 'Security', key: 'security' },
      { axis: 'Performance', key: 'performance' },
    ];
    return axes.map(({ axis, key }) => ({
      dimension: axis,
      React: DOMAIN_META.react.radarScores[key],
      'Node.js': DOMAIN_META.nodejs.radarScores[key],
      Embedded: DOMAIN_META.embedded.radarScores[key],
      'AI / ML': DOMAIN_META.aiml.radarScores[key],
    }));
  }, []);

  const handleDomainSelect = (domain: 'all' | TechDomainId) => {
    setSelectedDomain(domain);
    if (domain !== 'all') {
      setHighlightedRadarDomain(domain);
      const firstInDomain = TECH_STACK_ITEMS.find((item) => item.domain === domain);
      if (firstInDomain) {
        setSelectedTechId(firstInDomain.id);
      }
    }
  };

  return (
    <section
      id="tech-stack-matrix"
      aria-labelledby="tech-stack-matrix-heading"
      className="py-12 md:py-16 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 transition-colors"
    >
      <Container>
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-amber-700 dark:text-amber-400 mb-2">
              Engineering Capabilities · 4 Core Disciplines
            </p>
            <h2
              id="tech-stack-matrix-heading"
              className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]"
            >
              Interactive Technology Stack Matrix
            </h2>
            <p className="mt-2.5 text-sm md:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Inspect our production proficiency across React, Node.js, Embedded Systems, and AI/ML frameworks. Select any capability to review architectural depth, toolchain, and verified case studies.
            </p>
          </div>

          {/* View Mode Segmented Switch */}
          <div
            role="tablist"
            aria-label="Matrix visualization mode"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start lg:self-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'matrix'}
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              Capability Matrix
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'comparison'}
              onClick={() => setViewMode('comparison')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'comparison'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <RadarIcon className="w-3.5 h-3.5" aria-hidden="true" />
              Domain Benchmark
            </button>
          </div>
        </div>

        {/* 4-Domain Interactive Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {DOMAIN_ORDER.map((domainId) => {
            const meta = DOMAIN_META[domainId];
            const Icon = meta.icon;
            const isSelected = selectedDomain === domainId;
            const domainTechCount = TECH_STACK_ITEMS.filter((i) => i.domain === domainId).length;
            const totalShipped = TECH_STACK_ITEMS.filter((i) => i.domain === domainId).reduce(
              (sum, i) => sum + i.shippedProjects,
              0
            );

            return (
              <button
                key={domainId}
                type="button"
                onClick={() => handleDomainSelect(isSelected ? 'all' : domainId)}
                aria-pressed={isSelected}
                className={`text-left p-5 rounded-xl border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isSelected
                    ? 'bg-slate-900 dark:bg-slate-800 border-slate-900 dark:border-amber-400 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected
                          ? 'text-amber-400'
                          : 'text-slate-700 dark:text-amber-400'
                      }`}
                    />
                    <span className="text-sm font-bold truncate">{meta.label}</span>
                  </div>
                  <span
                    className={`text-sm font-mono font-bold tabular-nums shrink-0 ${
                      isSelected
                        ? 'text-amber-400'
                        : 'text-slate-900 dark:text-amber-400'
                    }`}
                  >
                    {meta.avgProficiency}%
                  </span>
                </div>

                {/* Crisp Proficiency Track */}
                <div
                  className={`h-1.5 w-full rounded-full overflow-hidden mb-3 ${
                    isSelected ? 'bg-slate-700' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  <div
                    className="h-full rounded-full bg-amber-400 transition-transform duration-200 origin-left"
                    style={{ width: `${meta.avgProficiency}%` }}
                  />
                </div>

                <p
                  className={`text-xs leading-relaxed line-clamp-2 ${
                    isSelected
                      ? 'text-slate-300'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {meta.leadSummary}
                </p>

                <div
                  className={`mt-3 pt-2.5 border-t text-xs tabular-nums flex items-center gap-2 ${
                    isSelected
                      ? 'border-slate-700 text-slate-300'
                      : 'border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span>{domainTechCount} core tracks</span>
                  <span aria-hidden="true">·</span>
                  <span>{totalShipped} deployments</span>
                </div>
              </button>
            );
          })}
        </div>

        {viewMode === 'matrix' ? (
          <>
            {/* Filter, Search & Sort Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                <button
                  type="button"
                  onClick={() => handleDomainSelect('all')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedDomain === 'all'
                      ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  All Domains ({TECH_STACK_ITEMS.length})
                </button>
                {DOMAIN_ORDER.map((domainId) => (
                  <button
                    key={domainId}
                    type="button"
                    onClick={() => handleDomainSelect(domainId)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedDomain === domainId
                        ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    {DOMAIN_META[domainId].shortLabel}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative min-w-[220px]">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter framework, MCU, or protocol..."
                    aria-label="Filter technologies"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 shrink-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span className="sr-only">Sort capabilities by</span>
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="proficiency" className="bg-white dark:bg-slate-900">
                      Sort: Proficiency
                    </option>
                    <option value="projects" className="bg-white dark:bg-slate-900">
                      Sort: Production Projects
                    </option>
                    <option value="years" className="bg-white dark:bg-slate-900">
                      Sort: Years Active
                    </option>
                  </select>
                </label>
              </div>
            </div>

            {/* Interactive 2-Column Matrix + Deep-Dive Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left: Matrix Table */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
                <div className="grid grid-cols-12 gap-3 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <div className="col-span-6 sm:col-span-6">Technology & Discipline</div>
                  <div className="col-span-3 sm:col-span-3">Proficiency</div>
                  <div className="col-span-3 sm:col-span-3 text-right">Track Record</div>
                </div>

                {filteredItems.length === 0 ? (
                  <div className="p-10 text-center flex-1 flex flex-col items-center justify-center">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      No technologies match “{searchQuery}”
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Try searching for React, Node.js, STM32, FreeRTOS, PyTorch, or TensorRT.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedDomain('all');
                      }}
                      className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div
                    role="listbox"
                    aria-label="Technology capabilities"
                    className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1"
                  >
                    {filteredItems.map((item) => {
                      const isActive = activeTech.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onClick={() => setSelectedTechId(item.id)}
                          className={`w-full text-left grid grid-cols-12 gap-3 items-center px-5 py-4 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 ${
                            isActive
                              ? 'bg-amber-50/70 dark:bg-slate-800/90'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="col-span-6 min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              <span>{item.domainLabel}</span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span>{item.maturity}</span>
                            </div>
                          </div>

                          <div className="col-span-3">
                            <div className="flex items-center justify-between text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mb-1.5">
                              <span>{item.proficiency}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-200 ${
                                  isActive
                                    ? 'bg-slate-900 dark:bg-amber-400'
                                    : 'bg-amber-500 dark:bg-amber-400/90'
                                }`}
                                style={{ width: `${item.proficiency}%` }}
                              />
                            </div>
                          </div>

                          <div className="col-span-3 text-right text-xs tabular-nums">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.shippedProjects} projects
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.yearsActive} yrs active
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Selected Technology Deep-Dive Inspector */}
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 md:p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 mb-2">
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      {activeTech.domainLabel}
                    </span>
                    <span className="tabular-nums font-mono">
                      {activeTech.maturity} · {activeTech.proficiency}%
                    </span>
                  </div>

                  <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {activeTech.name}
                  </h3>

                  <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeTech.summary}
                  </p>

                  {/* Numeric KPI Row */}
                  <div className="grid grid-cols-3 gap-4 mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Proficiency
                      </div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                        {activeTech.proficiency}%
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Shipped Systems
                      </div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                        {activeTech.shippedProjects}+
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Production Tenure
                      </div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                        {activeTech.yearsActive} yrs
                      </div>
                    </div>
                  </div>

                  {/* Production Capabilities */}
                  <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                      Engineering Scope
                    </h4>
                    <ul className="space-y-2.5">
                      {activeTech.capabilities.map((cap, idx) => (
                        <li
                          key={idx}
                          className="text-sm text-slate-700 dark:text-slate-300 leading-snug flex items-start gap-2.5"
                        >
                          <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400 mt-0.5 tabular-nums shrink-0">
                            0{idx + 1}.
                          </span>
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Companion Toolchain (Unboxed typographic list) */}
                  <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Core Toolchain
                    </h4>
                    <p className="text-xs font-mono text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activeTech.ecosystem.join(' · ')}
                    </p>
                  </div>

                  {/* Adjacent Proof: Verified Case Study */}
                  <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Verified Case Study
                    </div>
                    <Link
                      to={`/projects/${activeTech.caseStudy.slug}`}
                      className="group inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
                    >
                      <span>{activeTech.caseStudy.title}</span>
                      <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {activeTech.caseStudy.outcome}
                    </p>
                  </div>
                </div>

                {/* Single Primary CTA + Quiet Secondary Link */}
                <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <Link
                    to="/enquiry"
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-500 text-slate-950 transition-colors whitespace-nowrap shrink-0"
                  >
                    Request Architecture Review
                  </Link>
                  <Link
                    to={activeTech.solutionHref}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
                  >
                    {activeTech.solutionLabel}
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* Cross-Domain Radar & Numeric Benchmark Comparison View */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Cross-Discipline Proficiency Profile
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select a practice below to isolate its five-axis engineering benchmark.
                  </p>
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  {DOMAIN_ORDER.map((domainId) => (
                    <button
                      key={domainId}
                      type="button"
                      onClick={() => setHighlightedRadarDomain(domainId)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        highlightedRadarDomain === domainId
                          ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {DOMAIN_META[domainId].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-full h-[320px] mt-auto">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarData}>
                    <PolarGrid stroke="#94a3b8" strokeOpacity={0.28} />
                    <PolarAngleAxis
                      dataKey="dimension"
                      tick={{ fill: '#64748b', fontSize: 12, fontWeight: 600 }}
                    />
                    <PolarRadiusAxis
                      angle={90}
                      domain={[75, 100]}
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      tickCount={4}
                    />
                    <Radar
                      name={DOMAIN_META[highlightedRadarDomain].shortLabel}
                      dataKey={DOMAIN_META[highlightedRadarDomain].shortLabel}
                      stroke="#EAB308"
                      strokeWidth={2.5}
                      fill="#FACC15"
                      fillOpacity={0.28}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#263147',
                        borderRadius: '8px',
                        color: '#F8FAFC',
                        fontSize: '12px',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Numeric Comparison Matrix Table */}
            <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between">
              <div className="p-6 pb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Dimension-by-Dimension Engineering Matrix
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Scores reflect internal delivery maturity across architecture, QA, security, and production performance.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Practice</th>
                      <th className="py-3 px-3 text-right">Arch</th>
                      <th className="py-3 px-3 text-right">Prod</th>
                      <th className="py-3 px-3 text-right">QA</th>
                      <th className="py-3 px-3 text-right">Sec</th>
                      <th className="py-3 px-5 text-right">Perf</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs tabular-nums font-mono">
                    {DOMAIN_ORDER.map((domainId) => {
                      const meta = DOMAIN_META[domainId];
                      const isFocused = highlightedRadarDomain === domainId;
                      return (
                        <tr
                          key={domainId}
                          onClick={() => setHighlightedRadarDomain(domainId)}
                          className={`cursor-pointer transition-colors ${
                            isFocused
                              ? 'bg-amber-50/80 dark:bg-slate-800/90 text-slate-950 dark:text-white font-bold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-3.5 px-5 font-sans font-semibold text-slate-900 dark:text-slate-100">
                            {meta.label}
                          </td>
                          <td className="py-3.5 px-3 text-right">{meta.radarScores.architecture}%</td>
                          <td className="py-3.5 px-3 text-right">{meta.radarScores.production}%</td>
                          <td className="py-3.5 px-3 text-right">{meta.radarScores.testing}%</td>
                          <td className="py-3.5 px-3 text-right">{meta.radarScores.security}%</td>
                          <td className="py-3.5 px-5 text-right">{meta.radarScores.performance}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="p-5 bg-slate-50/70 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Combining multiple domains in one system?
                </span>
                <Link
                  to="/enquiry"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-500 text-slate-950 transition-colors whitespace-nowrap shrink-0"
                >
                  Scope a Cross-Stack Build
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}

export default TechStackMatrix;
