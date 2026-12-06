import React, { useState } from 'react';
import { Container } from '../../components/ui/Container';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { CTASection } from '../../components/ui/CTASection';
import { EditorialHighlightSlot as AdUnit } from '../../components/ui/EditorialHighlightSlot';
import { ServiceSchema } from '../../components/seo/ServiceSchema';
import { ServiceFAQSection } from '../../components/seo/FAQSchema';
import {
  Monitor,
  Server,
  Cloud,
  Code,
  Shield,
  Smartphone,
  Layers,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

type TechCategory = 'All' | 'Frontend' | 'Backend' | 'Data & Storage' | 'DevOps';

interface ProductionTechLogo {
  id: string;
  name: string;
  category: Exclude<TechCategory, 'All'>;
  accentColor: string;
  productionRole: string;
  svg: React.ReactNode;
}

const VERIFIED_TECH_LOGOS: ProductionTechLogo[] = [
  {
    id: 'react',
    name: 'React 19',
    category: 'Frontend',
    accentColor: '#61DAFB',
    productionRole: 'Component-driven enterprise UIs, concurrent rendering & high-frequency telemetry dashboards',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <circle cx="16" cy="16" r="2.6" fill="#61DAFB" />
        <ellipse cx="16" cy="16" rx="13" ry="5" stroke="#61DAFB" strokeWidth="1.8" />
        <ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(60 16 16)" stroke="#61DAFB" strokeWidth="1.8" />
        <ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(120 16 16)" stroke="#61DAFB" strokeWidth="1.8" />
      </svg>
    ),
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    category: 'Frontend',
    accentColor: '#3178C6',
    productionRole: 'End-to-end strict static typing, domain modeling & compile-time contract safety',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <rect x="3" y="3" width="26" height="26" rx="5" fill="#3178C6" />
        <path
          d="M17.2 15.2H13.8V24H11.4V15.2H8V13.2H17.2V15.2ZM25.2 21.3C25.2 23.1 23.7 24.2 21.3 24.2C19.6 24.2 18.2 23.6 17.4 22.8L18.7 21.1C19.3 21.7 20.2 22.2 21.2 22.2C22.2 22.2 22.8 21.8 22.8 21.2C22.8 20.6 22.2 20.3 20.9 19.8C19.1 19.2 17.8 18.4 17.8 16.4C17.8 14.6 19.2 13.1 21.6 13.1C23.1 13.1 24.3 13.6 25 14.3L23.8 16C23.1 15.4 22.3 15.1 21.5 15.1C20.6 15.1 20.1 15.5 20.1 16.1C20.1 16.7 20.7 17 22 17.5C23.9 18.2 25.2 19 25.2 21.3Z"
          fill="#FFFFFF"
        />
      </svg>
    ),
  },
  {
    id: 'tailwind',
    name: 'Tailwind CSS',
    category: 'Frontend',
    accentColor: '#38BDF8',
    productionRole: 'Design-token utility architecture, responsive grid systems & zero-runtime CSS bundles',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <path
          d="M16 8C11.7 8 9.1 10.1 8 14.4C9.6 12.3 11.5 11.5 13.6 12C14.8 12.3 15.7 13.2 16.7 14.2C18.3 15.8 20.1 17.6 24 17.6C28.3 17.6 30.9 15.5 32 11.2C30.4 13.3 28.5 14.1 26.4 13.6C25.2 13.3 24.3 12.4 23.3 11.4C21.7 9.8 19.9 8 16 8ZM8 17.6C3.7 17.6 1.1 19.7 0 24C1.6 21.9 3.5 21.1 5.6 21.6C6.8 21.9 7.7 22.8 8.7 23.8C10.3 25.4 12.1 27.2 16 27.2C20.3 27.2 22.9 25.1 24 20.8C22.4 22.9 20.5 23.7 18.4 23.2C17.2 22.9 16.3 22 15.3 21C13.7 19.4 11.9 17.6 8 17.6Z"
          fill="#38BDF8"
        />
      </svg>
    ),
  },
  {
    id: 'vite',
    name: 'Vite',
    category: 'Frontend',
    accentColor: '#F5B800',
    productionRole: 'Sub-second ES module bundler, code-splitting optimization & production Rollup builds',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <path d="M28.8 5.2L16.7 27.4C16.3 28.1 15.2 28.1 14.8 27.4L3.2 5.2C2.8 4.4 3.5 3.5 4.4 3.7L16 5.8L27.6 3.7C28.5 3.5 29.2 4.4 28.8 5.2Z" fill="#646CFF" />
        <path d="M21.8 3.2L13.2 4.9L11.6 15.4L16.3 14.4L14.9 22.8L23.5 11.8L18.7 12.7L21.8 3.2Z" fill="#F5B800" />
      </svg>
    ),
  },
  {
    id: 'nextjs',
    name: 'Next.js',
    category: 'Frontend',
    accentColor: '#FFFFFF',
    productionRole: 'Hybrid SSR/SSG rendering, edge middleware & SEO-critical enterprise portals',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <circle cx="16" cy="16" r="13" fill="#0B1220" stroke="#F8FAFC" strokeWidth="1.6" />
        <path d="M11 21V11L22.5 24.5" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M21 11V18" stroke="#F5B800" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'nodejs',
    name: 'Node.js',
    category: 'Backend',
    accentColor: '#5FA04E',
    productionRole: 'High-concurrency event-driven backend runtime, WebSocket gateways & worker pools',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <path
          d="M16 3L27.2 9.5V22.5L16 29L4.8 22.5V9.5L16 3Z"
          fill="#5FA04E"
          fillOpacity="0.2"
          stroke="#5FA04E"
          strokeWidth="2"
        />
        <path
          d="M12 11.5V20.5L16 22.8L20 20.5V11.5L16 9.2L12 11.5Z"
          fill="#5FA04E"
        />
      </svg>
    ),
  },
  {
    id: 'express',
    name: 'Express / REST',
    category: 'Backend',
    accentColor: '#F5B800',
    productionRole: 'Structured RESTful API routing, RBAC middleware chains & rate-limited gateways',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <rect x="3" y="5" width="26" height="22" rx="5" fill="#1D2939" stroke="#F5B800" strokeWidth="1.6" />
        <path d="M8 12H15M8 16H13M8 20H15" stroke="#F8FAFC" strokeWidth="2" strokeLinecap="round" />
        <path d="M18 13L24 19M24 13L18 19" stroke="#F5B800" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'golang',
    name: 'Go (Golang)',
    category: 'Backend',
    accentColor: '#00ADD8',
    productionRole: 'Ultra-low-latency microservices, concurrent telemetry ingestion & CLI tooling',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <rect x="2" y="6" width="28" height="20" rx="6" fill="#00ADD8" />
        <path
          d="M12.5 14.5H15.8V19.2C14.9 19.9 13.7 20.3 12.3 20.3C9.6 20.3 7.8 18.5 7.8 16C7.8 13.5 9.6 11.7 12.4 11.7C13.8 11.7 14.9 12.2 15.6 13L14.2 14.3C13.7 13.8 13.1 13.5 12.3 13.5C10.8 13.5 9.8 14.5 9.8 16C9.8 17.5 10.8 18.5 12.3 18.5C13 18.5 13.5 18.3 13.9 18V16.2H12.5V14.5ZM21.2 20.3C18.7 20.3 16.9 18.5 16.9 16C16.9 13.5 18.7 11.7 21.2 11.7C23.7 11.7 25.5 13.5 25.5 16C25.5 18.5 23.7 20.3 21.2 20.3ZM21.2 18.4C22.5 18.4 23.4 17.4 23.4 16C23.4 14.6 22.5 13.6 21.2 13.6C19.9 13.6 19 14.6 19 16C19 17.4 19.9 18.4 21.2 18.4Z"
          fill="#FFFFFF"
        />
      </svg>
    ),
  },
  {
    id: 'fastapi',
    name: 'Python FastAPI',
    category: 'Backend',
    accentColor: '#009688',
    productionRole: 'Async AI/ML model inference endpoints, Pydantic schema validation & OpenAPI specs',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <circle cx="16" cy="16" r="13" fill="#009688" />
        <path d="M17.5 7L10 17.5H16L14.5 25L22 14.5H16L17.5 7Z" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'grpc',
    name: 'gRPC / GraphQL',
    category: 'Backend',
    accentColor: '#E535AB',
    productionRole: 'High-throughput Protocol Buffer RPCs & federated schema graph queries',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <polygon points="16,4 26.4,10 26.4,22 16,28 5.6,22 5.6,10" stroke="#E535AB" strokeWidth="1.8" fill="none" />
        <polygon points="16,4 26.4,22 5.6,22" stroke="#E535AB" strokeWidth="1.5" fill="none" />
        <circle cx="16" cy="4" r="2.2" fill="#E535AB" />
        <circle cx="26.4" cy="10" r="2.2" fill="#E535AB" />
        <circle cx="26.4" cy="22" r="2.2" fill="#E535AB" />
        <circle cx="16" cy="28" r="2.2" fill="#E535AB" />
        <circle cx="5.6" cy="22" r="2.2" fill="#E535AB" />
        <circle cx="5.6" cy="10" r="2.2" fill="#E535AB" />
      </svg>
    ),
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    category: 'Data & Storage',
    accentColor: '#336791',
    productionRole: 'ACID relational persistence, JSONB indexing, TimescaleDB time-series & pgvector',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <rect x="3" y="4" width="26" height="24" rx="6" fill="#336791" />
        <ellipse cx="16" cy="11" rx="8" ry="3.2" stroke="#FFFFFF" strokeWidth="1.8" />
        <path d="M8 11V16C8 17.8 11.6 19.2 16 19.2C20.4 19.2 24 17.8 24 16V11" stroke="#FFFFFF" strokeWidth="1.8" />
        <path d="M8 16V21C8 22.8 11.6 24.2 16 24.2C20.4 24.2 24 22.8 24 21V16" stroke="#F5B800" strokeWidth="1.8" />
      </svg>
    ),
  },
  {
    id: 'firestore',
    name: 'Firestore',
    category: 'Data & Storage',
    accentColor: '#FFCA28',
    productionRole: 'Real-time document synchronization, security rules RBAC & multi-region replication',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <path d="M7 24L11.5 6L16.5 15.5L7 24Z" fill="#FFA000" />
        <path d="M7 24L16 12L21 18L7 24Z" fill="#F57C00" />
        <path d="M7 24L22.5 9L25 24L16 28.5L7 24Z" fill="#FFCA28" />
      </svg>
    ),
  },
  {
    id: 'redis',
    name: 'Redis',
    category: 'Data & Storage',
    accentColor: '#DC382D',
    productionRole: 'Sub-millisecond in-memory caching, distributed pub/sub & token-bucket rate limiting',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <path d="M16 5L28 10.5L16 16L4 10.5L16 5Z" fill="#DC382D" />
        <path d="M28 15.5L16 21L4 15.5" stroke="#DC382D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M28 20.5L16 26L4 20.5" stroke="#FF786E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'docker',
    name: 'Docker',
    category: 'DevOps',
    accentColor: '#2496ED',
    productionRole: 'Immutable multi-stage container images, reproducible runtime environments & compose stacks',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <rect x="6" y="13" width="3.8" height="3.5" rx="0.6" fill="#2496ED" />
        <rect x="10.5" y="13" width="3.8" height="3.5" rx="0.6" fill="#2496ED" />
        <rect x="15" y="13" width="3.8" height="3.5" rx="0.6" fill="#2496ED" />
        <rect x="10.5" y="8.8" width="3.8" height="3.5" rx="0.6" fill="#2496ED" />
        <rect x="15" y="8.8" width="3.8" height="3.5" rx="0.6" fill="#2496ED" />
        <path
          d="M4 17.5H23.5C25.2 17.5 26.8 16.5 27.6 15C28.8 15.6 29.5 16.9 29 18.4C28.2 20.2 26.2 20.5 24.8 20.5C23.5 24.2 19.6 26 14.5 26C8.5 26 4.5 22.8 4 17.5Z"
          fill="#2496ED"
        />
      </svg>
    ),
  },
  {
    id: 'kubernetes',
    name: 'Kubernetes',
    category: 'DevOps',
    accentColor: '#326CE5',
    productionRole: 'Auto-scaling container orchestration, self-healing pods & zero-downtime rolling updates',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <polygon points="16,3 27,8.5 29.5,20.5 21.5,29 10.5,29 2.5,20.5 5,8.5" fill="#326CE5" />
        <circle cx="16" cy="16" r="5.5" stroke="#FFFFFF" strokeWidth="1.8" />
        <circle cx="16" cy="16" r="1.8" fill="#FFFFFF" />
        <path d="M16 7.5V10.5M16 21.5V24.5M8.5 12L11 13.5M21 18.5L23.5 20M23.5 12L21 13.5M11 18.5L8.5 20" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'github-actions',
    name: 'GitHub Actions',
    category: 'DevOps',
    accentColor: '#2088FF',
    productionRole: 'Automated CI/CD test matrix, SAST security scanning & automated cloud deployments',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <circle cx="10" cy="10" r="3.5" stroke="#2088FF" strokeWidth="2" />
        <circle cx="22" cy="10" r="3.5" stroke="#F5B800" strokeWidth="2" />
        <circle cx="22" cy="22" r="3.5" stroke="#16A36A" strokeWidth="2" />
        <circle cx="10" cy="22" r="3.5" stroke="#2088FF" strokeWidth="2" />
        <path d="M13.5 10H18.5M10 13.5V18.5M13.5 22H18.5" stroke="#98A2B3" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'terraform',
    name: 'Terraform',
    category: 'DevOps',
    accentColor: '#844FBA',
    productionRole: 'Declarative Infrastructure-as-Code (IaC) provisioning across AWS, GCP & Cloud Run',
    svg: (
      <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
        <polygon points="5,5 12,9 12,17 5,13" fill="#844FBA" />
        <polygon points="13.5,9.8 20.5,13.8 20.5,21.8 13.5,17.8" fill="#844FBA" />
        <polygon points="22,13.8 29,9.8 29,17.8 22,21.8" fill="#A06CD5" />
        <polygon points="13.5,19.3 20.5,23.3 20.5,30.5 13.5,26.5" fill="#844FBA" />
      </svg>
    ),
  },
];

const TECH_CATEGORIES: TechCategory[] = ['All', 'Frontend', 'Backend', 'Data & Storage', 'DevOps'];

export default function SoftwareSolutions() {
  const [activeTechCategory, setActiveTechCategory] = useState<TechCategory>('All');
  const [selectedTechId, setSelectedTechId] = useState<string>(VERIFIED_TECH_LOGOS[0].id);

  const filteredTechLogos =
    activeTechCategory === 'All'
      ? VERIFIED_TECH_LOGOS
      : VERIFIED_TECH_LOGOS.filter((item) => item.category === activeTechCategory);

  const selectedTech =
    VERIFIED_TECH_LOGOS.find((item) => item.id === selectedTechId) || filteredTechLogos[0] || VERIFIED_TECH_LOGOS[0];

  const offerings = [
    {
      title: 'Enterprise Web Applications',
      description:
        'Robust, multi-tenant, and fault-tolerant web applications engineered using TypeScript, React 19, Next.js, and Node.js microservices with sub-second API latencies.',
      icon: <Monitor className="w-6 h-6" />,
      features: [
        'Micro-frontends & SSR',
        'Role-Based Access Control (RBAC)',
        'Real-time WebSockets',
        'Progressive Web App (PWA)',
      ],
    },
    {
      title: 'Distributed Backend & API Engineering',
      description:
        'Developing scalable RESTful, gRPC, and GraphQL API architectures with message brokering (Kafka/RabbitMQ) and distributed caching (Redis).',
      icon: <Server className="w-6 h-6" />,
      features: [
        'Clean Architecture & CQRS',
        'Rate Limiting & Token Bucket',
        'Database Sharding & Read Replicas',
        'OpenAPI 3.0 Documentation',
      ],
    },
    {
      title: 'Cloud Infrastructure & DevOps Automation',
      description:
        'Automated Infrastructure as Code (Terraform, Pulumi) deploying containerized applications (Docker, Kubernetes) to AWS, Google Cloud, and Azure.',
      icon: <Cloud className="w-6 h-6" />,
      features: [
        'Zero-Downtime Blue/Green Deploys',
        'CI/CD GitHub Actions Pipelines',
        'Prometheus & Grafana Telemetry',
        'SOC 2 Compliance Guardrails',
      ],
    },
    {
      title: 'Cross-Platform Mobile Applications',
      description:
        'High-performance native and cross-platform mobile apps engineered with React Native and Kotlin/Swift, featuring offline-first local synchronization.',
      icon: <Smartphone className="w-6 h-6" />,
      features: [
        'Offline SQLite/WatermelonDB Sync',
        'Biometric Authentication',
        'Push Notification Gateways',
        'Smooth 60/120 FPS UI',
      ],
    },
    {
      title: 'Legacy Monolith Modernization',
      description:
        'Strangler-pattern migration of legacy monolithic codebases into decoupled, resilient cloud-native services with zero operational disruption.',
      icon: <Layers className="w-6 h-6" />,
      features: [
        'Dependency Graph Decoupling',
        'Incremental Strangler Migrations',
        'Database Schema De-normalization',
        'Automated Regression Harnesses',
      ],
    },
    {
      title: 'Application Security & Zero-Trust Auditing',
      description:
        'End-to-end security audits including SAST/DAST scanning, OWASP Top 10 mitigation, OAuth 2.0 / OIDC integrations, and cryptographic key rotation.',
      icon: <Shield className="w-6 h-6" />,
      features: [
        'OWASP ASVS Verification',
        'AES-256 / ChaCha20 Encryption',
        'Automated Penetration Testing',
        'Audit Event Immutability',
      ],
    },
  ];

  const architecturalPrinciples = [
    {
      title: 'Domain-Driven Design (DDD)',
      description:
        'Structuring domain models, bounded contexts, and aggregates to align code directly with complex business logic.',
    },
    {
      title: 'Asynchronous Event-Driven Decoupling',
      description:
        'Utilizing pub/sub patterns and durable queues to prevent cascading failures and guarantee high write throughput.',
    },
    {
      title: 'Zero-Trust Perimeter Security',
      description:
        'Authenticating and authorizing every API call with short-lived JWT tokens, HMAC signature verification, and least-privilege IAM roles.',
    },
    {
      title: 'Comprehensive Automated Testing',
      description:
        'Enforcing minimum 85% test coverage through unit tests (Vitest/Jest), integration tests, and end-to-end browser journeys (Playwright).',
    },
  ];

  return (
    <div className="bg-slate-50 min-h-screen">
      <ServiceSchema serviceKey="software-solutions" />
      {/* Hero Header */}
      <div className="bg-slate-900 text-white py-12 md:py-18">
        <Container>
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold mb-3.5 border border-amber-500/30">
              <Code className="w-3.5 h-3.5 text-amber-400" /> Engineering Practice
            </div>
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight mb-3.5">
              Software Engineering &amp; Architecture
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              We design and engineer resilient, high-performance software systems. From distributed backend architectures to intuitive web and mobile interfaces, our engineering practices prioritize scalability, security, and developer ergonomics.
            </p>
          </div>
        </Container>
      </div>

      {/* Capabilities Grid */}
      <Container className="py-12 md:py-16">
        <SectionHeader
          title="Full-Lifecycle Software Capabilities"
          description="Sricore Solutions utilizes modern cloud architectures and rigorous agile engineering to build mission-critical enterprise platforms."
          badge="Core Services"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8 mt-6">
          {offerings.map((offering, index) => (
            <div
              key={index}
              className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition-shadow flex flex-col"
            >
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4 border border-amber-100">
                {offering.icon}
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-2 leading-snug">{offering.title}</h3>
              <p className="text-slate-600 text-xs md:text-sm leading-relaxed mb-4 flex-grow">
                {offering.description}
              </p>

              <div className="pt-3 border-t border-slate-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Key Features:
                </span>
                <ul className="space-y-1">
                  {offering.features.map((feat, fIdx) => (
                    <li key={fIdx} className="text-xs text-slate-600 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      {feat}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </Container>

      {/* Policy Compliant AdSense Slot */}
      <Container>
        <AdUnit className="my-6" />
      </Container>

      {/* Architectural Pillars Section */}
      <section className="py-12 md:py-16 bg-white border-t border-slate-200">
        <Container>
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-10">
              <span className="text-xs font-bold uppercase tracking-widest text-blue-600">
                Engineering Rigor
              </span>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight mt-1 mb-3">
                Our System Architecture Principles
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl mx-auto">
                Every line of production code adheres to architectural blueprints designed for long-term maintainability, high availability, and rapid disaster recovery.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {architecturalPrinciples.map((pillar, i) => (
                <div key={i} className="p-6 rounded-2xl bg-slate-50 border border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    {pillar.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{pillar.description}</p>
                </div>
              ))}
            </div>

            {/* Interactive Logo Showcase — Verified Production Tech Stacks */}
            <div className="mt-10 p-6 sm:p-8 rounded-3xl bg-[#101828] text-white border border-[#1D2939] shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#F5B800] mb-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Verified Production Tech Stacks</span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Hover or click any technology logo below to inspect its production role
                  </p>
                </div>

                {/* Category Filter Pills */}
                <div
                  role="tablist"
                  aria-label="Filter production tech stack logos by category"
                  className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#1D2939] border border-white/10"
                >
                  {TECH_CATEGORIES.map((category) => {
                    const isActive = activeTechCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => {
                          setActiveTechCategory(category);
                          const firstInCat =
                            category === 'All'
                              ? VERIFIED_TECH_LOGOS[0]
                              : VERIFIED_TECH_LOGOS.find((t) => t.category === category);
                          if (firstInCat) setSelectedTechId(firstInCat.id);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#F5B800] text-[#101828] shadow-xs'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Logo Grid */}
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-8 gap-3 sm:gap-4">
                {filteredTechLogos.map((tech) => {
                  const isSelected = selectedTech.id === tech.id;
                  return (
                    <button
                      key={tech.id}
                      type="button"
                      onClick={() => setSelectedTechId(tech.id)}
                      onMouseEnter={() => setSelectedTechId(tech.id)}
                      aria-label={tech.name}
                      title={`${tech.name} (${tech.category})`}
                      className={`group relative flex flex-col items-center justify-center p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? 'bg-[#1D2939] border-[#F5B800] shadow-lg scale-[1.05]'
                          : 'bg-[#1D2939]/60 border-white/10 hover:bg-[#1D2939] hover:border-[#F5B800]/60 hover:scale-[1.04]'
                      }`}
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#101828] border border-white/10 flex items-center justify-center mb-2 transition-transform duration-200 group-hover:scale-110">
                        {tech.svg}
                      </div>
                      <span
                        className={`text-[11px] font-bold text-center leading-tight transition-colors ${
                          isSelected ? 'text-[#F5B800]' : 'text-slate-200 group-hover:text-white'
                        }`}
                      >
                        {tech.name}
                      </span>
                      <span
                        className="mt-1 w-1.5 h-1.5 rounded-full transition-opacity"
                        style={{
                          backgroundColor: tech.accentColor,
                          opacity: isSelected ? 1 : 0.45,
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Live Selected Logo Inspector Bar */}
              {selectedTech && (
                <div className="mt-6 p-4 rounded-2xl bg-[#1D2939]/90 border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-[#101828] border border-[#F5B800]/40 flex items-center justify-center shrink-0">
                      {selectedTech.svg}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h5 className="text-sm font-extrabold text-white">{selectedTech.name}</h5>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#F5B800]/20 text-[#F5B800] border border-[#F5B800]/30">
                          {selectedTech.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        {selectedTech.productionRole}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Container>
      </section>

      <ServiceFAQSection serviceKey="software-solutions" />

      <CTASection
        title="Ready to Build Your Next Production Platform?"
        description="Schedule a technical discovery session with our software engineering leads to review architecture, scalability requirements, and milestone delivery."
        primaryAction={{
          label: 'Inquire About Software Services',
          href: '/contact?service=software',
        }}
        secondaryAction={{ label: 'Browse Production Case Studies', href: '/projects' }}
      />
    </div>
  );
}
