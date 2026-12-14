import React, { useState, useMemo, useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  GraduationCap,
  Search,
  MapPin,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  Sparkles,
  Award,
  Code2,
  Cpu,
  Layers,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Send,
  ExternalLink,
  X,
  Building2,
  SlidersHorizontal,
  FolderGit2,
  BookOpen,
  FileCheck2,
  RotateCcw,
  FilterX,
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Container } from '../components/ui/Container';
import { OFFICIAL_GFORM_INTERNSHIPS, GFORM_CONFIG, FormInternshipDomain } from '../data/internshipsData';
import { OFFICIAL_JOB_OPENINGS, JobOpening } from '../data/careersData';
import { JobApplicationModal } from '../components/forms/JobApplicationModal';
import { ServiceSchema } from '../components/seo/ServiceSchema';
import { ServiceFAQSection } from '../components/seo/FAQSchema';

export type OpportunityTypeFilter = 'all' | 'job' | 'internship';

export interface UnifiedOpportunity {
  id: string;
  type: 'job' | 'internship';
  title: string;
  category: string;
  departmentOrTrack: string;
  badgeText: string;
  locationOrMode: string;
  locationGroup: 'Salem, Tamil Nadu' | 'Online / Remote' | 'Hybrid' | 'On-Site Lab';
  employmentType: 'Full-Time' | 'Internship';
  workArrangement: 'Hybrid' | 'On-Site' | 'Remote / Online';
  duration: string;
  compensationOrProjects: string;
  experienceOrEligibility: string;
  summary: string;
  highlightsLabel: string;
  highlights: string[];
  secondaryLabel: string;
  secondaryPoints: string[];
  technologies: string[];
  featured: boolean;
  rawJob?: JobOpening;
  rawInternship?: FormInternshipDomain;
}

const CURATED_SKILL_OPTIONS = [
  'All Skills',
  'Python',
  'Java',
  'React',
  'TypeScript',
  'Node.js',
  'Embedded C / C++',
  'ESP32 / STM32',
  'FreeRTOS',
  'IoT / MQTT',
  'PyTorch / AI-ML',
  'OpenCV',
  'FastAPI',
  'Docker / DevOps',
  'PostgreSQL / SQL',
  'KiCad / PCB Design',
  'Figma / UI-UX',
  'Marketing & SEO',
] as const;

const LOCATION_FILTER_OPTIONS = [
  'All Locations',
  'Salem, Tamil Nadu',
  'Online / Remote',
  'Hybrid',
  'On-Site Lab',
] as const;

const EMPLOYMENT_TYPE_OPTIONS = [
  'All Employment Types',
  'Full-Time',
  'Internship',
  'Hybrid',
  'On-Site',
  'Remote / Online',
] as const;

function classifyLocationGroup(rawLocationOrMode: string): UnifiedOpportunity['locationGroup'] {
  const normalized = rawLocationOrMode.toLowerCase();
  if (normalized.includes('online') || (normalized.includes('remote') && !normalized.includes('salem'))) {
    return 'Online / Remote';
  }
  if (normalized.includes('on-site lab')) {
    return 'On-Site Lab';
  }
  if (normalized.includes('hybrid')) {
    return 'Hybrid';
  }
  return 'Salem, Tamil Nadu';
}

function classifyWorkArrangement(rawLocationOrMode: string): UnifiedOpportunity['workArrangement'] {
  const normalized = rawLocationOrMode.toLowerCase();
  if (normalized.includes('hybrid')) {
    return 'Hybrid';
  }
  if (normalized.includes('online') || normalized.includes('remote')) {
    return 'Remote / Online';
  }
  return 'On-Site';
}

function matchesSelectedSkill(technologies: string[], title: string, selectedSkill: string): boolean {
  if (selectedSkill === 'All Skills') return true;
  const normalizedSkill = selectedSkill.toLowerCase();
  const haystack = `${title} ${technologies.join(' ')}`.toLowerCase();

  // Direct exact match against any technology chip
  if (technologies.some((t) => t.toLowerCase() === normalizedSkill)) {
    return true;
  }

  switch (selectedSkill) {
    case 'Python':
      return haystack.includes('python');
    case 'Java':
      return /\bjava\b/.test(haystack);
    case 'React':
      return haystack.includes('react');
    case 'TypeScript':
      return haystack.includes('typescript');
    case 'Node.js':
      return haystack.includes('node');
    case 'Embedded C / C++':
      return haystack.includes('embedded c') || haystack.includes('c++');
    case 'ESP32 / STM32':
      return haystack.includes('esp32') || haystack.includes('stm32') || haystack.includes('arduino');
    case 'FreeRTOS':
      return haystack.includes('freertos');
    case 'IoT / MQTT':
      return haystack.includes('mqtt') || haystack.includes('iot') || haystack.includes('modbus') || haystack.includes('ble');
    case 'PyTorch / AI-ML':
      return haystack.includes('pytorch') || haystack.includes('scikit') || haystack.includes('machine learning') || haystack.includes('hugging face');
    case 'OpenCV':
      return haystack.includes('opencv');
    case 'FastAPI':
      return haystack.includes('fastapi');
    case 'Docker / DevOps':
      return haystack.includes('docker') || haystack.includes('kubernetes') || haystack.includes('devops') || haystack.includes('aws') || haystack.includes('terraform');
    case 'PostgreSQL / SQL':
      return haystack.includes('postgresql') || haystack.includes('sql') || haystack.includes('mysql') || haystack.includes('jdbc');
    case 'KiCad / PCB Design':
      return haystack.includes('kicad') || haystack.includes('altium') || haystack.includes('pcb') || haystack.includes('spice');
    case 'Figma / UI-UX':
      return haystack.includes('figma') || haystack.includes('wireframing') || haystack.includes('ui/ux') || haystack.includes('design systems');
    case 'Marketing & SEO':
      return haystack.includes('seo') || haystack.includes('marketing') || haystack.includes('growth');
    default:
      return haystack.includes(normalizedSkill);
  }
}

interface CareersProps {
  defaultType?: OpportunityTypeFilter;
}

export function Careers({ defaultType }: CareersProps = {}) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Resolve initial type filter from prop, URL pathname (/internships), or query param (?type=internship | ?type=job)
  const resolveTypeFromUrl = (): OpportunityTypeFilter => {
    const paramType = (searchParams.get('type') || searchParams.get('tab') || '').toLowerCase();
    if (paramType === 'intern' || paramType === 'internship' || paramType === 'internships') {
      return 'internship';
    }
    if (paramType === 'job' || paramType === 'jobs' || paramType === 'full-time') {
      return 'job';
    }
    if (defaultType) {
      return defaultType;
    }
    if (location.pathname.startsWith('/internships')) {
      return 'internship';
    }
    return 'all';
  };

  // React State for all unified filter controls:
  // 1. Job/Internship Type, 2. Location, 3. Employment Type, 4. Required Skills, 5. Duration, plus Role/Keyword search
  const [selectedType, setSelectedType] = useState<OpportunityTypeFilter>(resolveTypeFromUrl);
  const [jobQuery, setJobQuery] = useState<string>(
    searchParams.get('job') || searchParams.get('q') || searchParams.get('role') || ''
  );
  const [selectedLocation, setSelectedLocation] = useState<string>(
    searchParams.get('location') || 'All Locations'
  );
  const [selectedEmploymentType, setSelectedEmploymentType] = useState<string>('All Employment Types');
  const [selectedSkill, setSelectedSkill] = useState<string>(
    searchParams.get('skill') || 'All Skills'
  );
  const [selectedDuration, setSelectedDuration] = useState<string>(
    searchParams.get('duration') || 'All Durations'
  );

  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [showEmbedFormModal, setShowEmbedFormModal] = useState(false);
  const [selectedDomainForModal, setSelectedDomainForModal] = useState<string | null>(null);
  const [selectedJobForModal, setSelectedJobForModal] = useState<JobOpening | null>(null);
  const [liveFirestoreInternships, setLiveFirestoreInternships] = useState<FormInternshipDomain[]>([]);

  // Synchronize state when navigating between /careers and /internships or external query links
  useEffect(() => {
    const nextType = resolveTypeFromUrl();
    setSelectedType(nextType);
    const paramQuery =
      searchParams.get('job') || searchParams.get('q') || searchParams.get('role');
    if (paramQuery !== null) {
      setJobQuery(paramQuery);
    }
    const paramLocation = searchParams.get('location');
    if (paramLocation) {
      setSelectedLocation(paramLocation);
    }
    const paramSkill = searchParams.get('skill');
    if (paramSkill) {
      setSelectedSkill(paramSkill);
    }
    const paramDuration = searchParams.get('duration');
    if (paramDuration) {
      setSelectedDuration(paramDuration);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search, defaultType]);

  // Load any live active internships from Firestore so admin-created tracks appear in the unified list
  useEffect(() => {
    let isMounted = true;
    async function loadLiveInternships() {
      try {
        const snap = await getDocs(
          query(collection(db, 'internships'), where('status', '==', 'active'))
        );
        if (!isMounted || snap.empty) return;
        const officialNames = new Set(
          OFFICIAL_GFORM_INTERNSHIPS.map((item) => item.name.toLowerCase())
        );
        const extraTracks: FormInternshipDomain[] = [];
        snap.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const title = String(data.title || data.name || '').trim();
          if (!title || officialNames.has(title.toLowerCase())) return;
          extraTracks.push({
            id: docSnap.id,
            name: title,
            category: 'Software & Engineering',
            tagline: String(data.description || 'Hands-on industrial engineering internship track.'),
            duration: String(data.duration || '1 Month'),
            stipend: String(data.stipend || '₹5,000 - ₹10,000 / month'),
            projectsCount: '2+ Projects',
            mode: String(data.location || data.mode || 'Online (Self-Paced & Mentor Support)'),
            description: String(
              data.description ||
                'Practical engineering internship with mentor code reviews and live project delivery.'
            ),
            technologies: Array.isArray(data.skills)
              ? data.skills
              : Array.isArray(data.technologies)
              ? data.technologies
              : ['Engineering', 'Project Delivery'],
            keyTopics:
              Array.isArray(data.topics) && data.topics.length > 0
                ? data.topics
                : [
                    'Core domain architecture & technical fundamentals',
                    'Guided implementation of production-grade modules',
                    'Testing, code review, and documentation standards',
                  ],
            projectExamples: [`${title} Capstone Implementation Project`],
            eligibility: String(
              data.eligibility || 'Open to engineering and computer science students.'
            ),
            perks: [
              'Verified Internship Certificate',
              'Mentor Code Review',
              'Offer Letter in 24-48h',
            ],
          });
        });
        if (isMounted && extraTracks.length > 0) {
          setLiveFirestoreInternships(extraTracks);
        }
      } catch {
        // Fallback cleanly to official static catalog if offline
      }
    }
    void loadLiveInternships();
    return () => {
      isMounted = false;
    };
  }, []);

  const allInternshipTracks = useMemo(
    () => [...OFFICIAL_GFORM_INTERNSHIPS, ...liveFirestoreInternships],
    [liveFirestoreInternships]
  );

  // Build unified list of both Jobs and Internships
  const allOpportunities: UnifiedOpportunity[] = useMemo(() => {
    const jobItems: UnifiedOpportunity[] = OFFICIAL_JOB_OPENINGS.map((job) => ({
      id: `job-${job.id}`,
      type: 'job',
      title: job.title,
      category: job.category,
      departmentOrTrack: job.department,
      badgeText: job.postedDate,
      locationOrMode: job.location,
      locationGroup: classifyLocationGroup(job.location),
      employmentType: 'Full-Time',
      workArrangement: classifyWorkArrangement(job.location),
      duration: 'Full-Time (Permanent)',
      compensationOrProjects: job.salary,
      experienceOrEligibility: `${job.experience} Experience`,
      summary: job.overview,
      highlightsLabel: 'Key Responsibilities',
      highlights: job.keyResponsibilities,
      secondaryLabel: 'Candidate Requirements',
      secondaryPoints: job.requirements,
      technologies: job.technologies,
      featured: Boolean(job.featured),
      rawJob: job,
    }));

    const internshipItems: UnifiedOpportunity[] = allInternshipTracks.map((intern) => ({
      id: `intern-${intern.id}`,
      type: 'internship',
      title: `${intern.name} Internship`,
      category: intern.category,
      departmentOrTrack: 'Industrial Internship Track',
      badgeText: intern.popular ? 'Popular Track' : 'Open Cohort',
      locationOrMode: intern.mode,
      locationGroup: classifyLocationGroup(intern.mode),
      employmentType: 'Internship',
      workArrangement: classifyWorkArrangement(intern.mode),
      duration: intern.duration, // e.g. '1 Month'
      compensationOrProjects: `${intern.stipend} • ${intern.projectsCount}`,
      experienceOrEligibility: intern.eligibility,
      summary: intern.description,
      highlightsLabel: 'What You Will Master (Syllabus)',
      highlights: intern.keyTopics,
      secondaryLabel: 'Hands-On Industry Projects',
      secondaryPoints: intern.projectExamples,
      technologies: intern.technologies,
      featured: Boolean(intern.popular),
      rawInternship: intern,
    }));

    return [...jobItems, ...internshipItems];
  }, [allInternshipTracks]);

  // Dynamic duration options derived from the unified catalog
  const durationOptions = useMemo(() => {
    const set = new Set<string>(['All Durations', 'Full-Time (Permanent)', '1 Month']);
    allOpportunities.forEach((item) => {
      if (item.duration) set.add(item.duration);
    });
    return Array.from(set);
  }, [allOpportunities]);

  // Dynamic skill options combining curated categories and any custom skills from the catalog
  const skillOptions = useMemo(() => {
    const base = new Set<string>(CURATED_SKILL_OPTIONS);
    allOpportunities.forEach((item) => {
      item.technologies.forEach((tech) => {
        if (tech && !base.has(tech)) {
          base.add(tech);
        }
      });
    });
    return Array.from(base);
  }, [allOpportunities]);

  // Reactive filter logic across all 5 filter controls + search query
  const filteredOpportunities = useMemo(() => {
    return allOpportunities.filter((item) => {
      // 1. Job / Internship Type Filter
      if (selectedType === 'job' && item.type !== 'job') return false;
      if (selectedType === 'internship' && item.type !== 'internship') return false;

      // 2. Role / Keyword Search Filter
      if (jobQuery.trim() !== '') {
        const q = jobQuery.toLowerCase().trim();
        const matchesQuery =
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.departmentOrTrack.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.locationOrMode.toLowerCase().includes(q) ||
          item.technologies.some((t) => t.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      // 3. Location Filter
      if (selectedLocation !== 'All Locations') {
        const locLower = item.locationOrMode.toLowerCase();
        if (selectedLocation === 'Salem, Tamil Nadu') {
          if (!locLower.includes('salem')) return false;
        } else if (selectedLocation === 'Online / Remote') {
          if (!locLower.includes('online') && !locLower.includes('remote')) return false;
        } else if (selectedLocation === 'Hybrid') {
          if (!locLower.includes('hybrid')) return false;
        } else if (selectedLocation === 'On-Site Lab') {
          if (!locLower.includes('on-site')) return false;
        } else if (item.locationGroup !== selectedLocation) {
          return false;
        }
      }

      // 4. Employment Type Filter
      if (selectedEmploymentType !== 'All Employment Types') {
        if (selectedEmploymentType === 'Full-Time') {
          if (item.employmentType !== 'Full-Time') return false;
        } else if (selectedEmploymentType === 'Internship') {
          if (item.employmentType !== 'Internship') return false;
        } else if (selectedEmploymentType === 'Hybrid') {
          if (item.workArrangement !== 'Hybrid') return false;
        } else if (selectedEmploymentType === 'On-Site') {
          if (item.workArrangement !== 'On-Site' && !item.locationOrMode.toLowerCase().includes('on-site')) {
            return false;
          }
        } else if (selectedEmploymentType === 'Remote / Online') {
          if (
            item.workArrangement !== 'Remote / Online' &&
            !item.locationOrMode.toLowerCase().includes('remote') &&
            !item.locationOrMode.toLowerCase().includes('online')
          ) {
            return false;
          }
        }
      }

      // 5. Required Skills Filter
      if (!matchesSelectedSkill(item.technologies, item.title, selectedSkill)) {
        return false;
      }

      // 6. Duration Filter
      if (selectedDuration !== 'All Durations') {
        const durLower = item.duration.toLowerCase();
        const selDurLower = selectedDuration.toLowerCase();
        if (selDurLower.includes('full-time')) {
          if (!durLower.includes('full-time')) return false;
        } else if (durLower !== selDurLower) {
          return false;
        }
      }

      return true;
    });
  }, [
    allOpportunities,
    selectedType,
    jobQuery,
    selectedLocation,
    selectedEmploymentType,
    selectedSkill,
    selectedDuration,
  ]);

  const hasActiveFilters =
    selectedType !== 'all' ||
    jobQuery.trim() !== '' ||
    selectedLocation !== 'All Locations' ||
    selectedEmploymentType !== 'All Employment Types' ||
    selectedSkill !== 'All Skills' ||
    selectedDuration !== 'All Durations';

  const resetAllFilters = () => {
    setSelectedType('all');
    setJobQuery('');
    setSelectedLocation('All Locations');
    setSelectedEmploymentType('All Employment Types');
    setSelectedSkill('All Skills');
    setSelectedDuration('All Durations');
    if (
      searchParams.has('type') ||
      searchParams.has('tab') ||
      searchParams.has('job') ||
      searchParams.has('q')
    ) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleTypeChange = (nextType: OpportunityTypeFilter) => {
    setSelectedType(nextType);

    // Keep URL searchParams in sync so external query params don't overwrite user selection
    if (searchParams.has('type') || searchParams.has('tab')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('tab');
      if (nextType === 'all') {
        nextParams.delete('type');
      } else {
        nextParams.set('type', nextType);
      }
      setSearchParams(nextParams, { replace: true });
    }

    // Prevent contradictory sub-filters when switching top-level Job vs Internship type
    if (nextType === 'job') {
      if (selectedDuration === '1 Month') setSelectedDuration('All Durations');
      if (selectedEmploymentType === 'Internship') setSelectedEmploymentType('All Employment Types');
    } else if (nextType === 'internship') {
      if (selectedDuration.toLowerCase().includes('full-time')) setSelectedDuration('All Durations');
      if (selectedEmploymentType === 'Full-Time') setSelectedEmploymentType('All Employment Types');
    }
  };

  const handleApplyInternship = (domainName?: string) => {
    setSelectedDomainForModal(domainName || null);
    setShowEmbedFormModal(true);
  };

  const handleApplyJob = (job: JobOpening) => {
    setSelectedJobForModal(job);
  };

  const toggleExpand = (id: string) => {
    setExpandedCardId((prev) => (prev === id ? null : id));
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Software & Engineering':
        return <Code2 className="w-3.5 h-3.5 text-[#101828] dark:text-[#F5B800]" />;
      case 'Hardware & IoT':
        return <Cpu className="w-3.5 h-3.5 text-[#101828] dark:text-[#F5B800]" />;
      case 'AI & Machine Learning':
        return <Sparkles className="w-3.5 h-3.5 text-[#F5B800]" />;
      case 'Design & Creative':
        return <Layers className="w-3.5 h-3.5 text-[#101828] dark:text-[#F5B800]" />;
      case 'Business & Growth':
        return <TrendingUp className="w-3.5 h-3.5 text-[#16A36A]" />;
      default:
        return <Briefcase className="w-3.5 h-3.5 text-[#101828] dark:text-[#F5B800]" />;
    }
  };

  const jobsCount = OFFICIAL_JOB_OPENINGS.length;
  const internshipsCount = allInternshipTracks.length;

  return (
    <div className="min-h-screen bg-[var(--bg-secondary)] text-[var(--text-primary)] pb-24 transition-colors">
      <ServiceSchema serviceKey="internship-programs" />

      {/* Hero Section — Navy Brand Identity */}
      <section className="relative bg-[#101828] text-white pt-16 pb-20 overflow-hidden border-b border-[#1D2939]">
        <Container className="relative z-10">
          <div className="max-w-4xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1D2939] border border-white/10 text-[#F5B800] text-xs font-bold uppercase tracking-wider mb-5">
              <Briefcase className="w-3.5 h-3.5 text-[#F5B800]" />
              <span>Careers at Sri Core Solutions • Full-Time Jobs & Industrial Internships</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] mb-5 text-white">
              Careers &amp; Internships
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed mb-8 max-w-2xl mx-auto">
              Explore full-time engineering roles and structured 1-month industrial internship programs across Software Engineering, Embedded IoT Hardware, Applied AI/ML, and Product Design.
            </p>

            {/* Primary Type Switcher (All / Job / Internship) */}
            <div
              role="tablist"
              aria-label="Filter by opportunity type"
              className="inline-flex flex-wrap items-center justify-center gap-2 p-1.5 rounded-xl bg-[#1D2939] border border-white/10"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedType === 'all'}
                onClick={() => handleTypeChange('all')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  selectedType === 'all'
                    ? 'bg-[#F5B800] text-[#101828] shadow-sm'
                    : 'text-slate-200 hover:text-white hover:bg-white/5'
                }`}
              >
                <span>All Opportunities</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    selectedType === 'all'
                      ? 'bg-[#101828]/15 text-[#101828]'
                      : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {jobsCount + internshipsCount}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={selectedType === 'job'}
                onClick={() => handleTypeChange('job')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  selectedType === 'job'
                    ? 'bg-[#F5B800] text-[#101828] shadow-sm'
                    : 'text-slate-200 hover:text-white hover:bg-white/5'
                }`}
              >
                <Briefcase className="w-4 h-4" />
                <span>Full-Time Jobs</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    selectedType === 'job'
                      ? 'bg-[#101828]/15 text-[#101828]'
                      : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {jobsCount}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={selectedType === 'internship'}
                onClick={() => handleTypeChange('internship')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  selectedType === 'internship'
                    ? 'bg-[#F5B800] text-[#101828] shadow-sm'
                    : 'text-slate-200 hover:text-white hover:bg-white/5'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                <span>Internships</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                    selectedType === 'internship'
                      ? 'bg-[#101828]/15 text-[#101828]'
                      : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {internshipsCount}
                </span>
              </button>
            </div>
          </div>
        </Container>
      </section>

      {/* Unified Filter Bar: Search, Job/Internship Type, Location, Employment Type, Required Skills, Duration */}
      <section id="careers-filter-bar" className="relative -mt-8 z-20 mb-10">
        <Container>
          <div className="bg-[var(--bg-card)] rounded-2xl shadow-lg border border-[var(--border-color)] p-4 sm:p-6 transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <SlidersHorizontal className="w-4 h-4 text-[#F5B800]" />
                <span>Filter Jobs & Internships</span>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] normal-case">
                  ({filteredOpportunities.length} of {allOpportunities.length} shown)
                </span>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)] hover:text-[#F5B800] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All Filters</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5">
              {/* 1. Search by Role / Title / Keyword */}
              <div>
                <label
                  htmlFor="filter-job"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Job / Role Search
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="filter-job"
                    type="text"
                    value={jobQuery}
                    onChange={(e) => setJobQuery(e.target.value)}
                    placeholder="Search title or role..."
                    className="w-full pl-9 pr-8 py-2.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[#F5B800] transition-all"
                  />
                  {jobQuery && (
                    <button
                      type="button"
                      onClick={() => setJobQuery('')}
                      aria-label="Clear job search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 2. Job / Internship Type Filter */}
              <div>
                <label
                  htmlFor="filter-type"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Job / Internship Type
                </label>
                <select
                  id="filter-type"
                  value={selectedType}
                  onChange={(e) => handleTypeChange(e.target.value as OpportunityTypeFilter)}
                  className="w-full px-3 py-2.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#F5B800] cursor-pointer transition-all"
                >
                  <option value="all">All (Jobs & Internships)</option>
                  <option value="job">Job (Full-Time Role)</option>
                  <option value="internship">Internship Program</option>
                </select>
              </div>

              {/* 3. Location Filter */}
              <div>
                <label
                  htmlFor="filter-location"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Location
                </label>
                <select
                  id="filter-location"
                  value={selectedLocation}
                  onChange={(e) => setSelectedLocation(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#F5B800] cursor-pointer transition-all"
                >
                  {LOCATION_FILTER_OPTIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. Employment Type Filter */}
              <div>
                <label
                  htmlFor="filter-employment-type"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Employment Type
                </label>
                <select
                  id="filter-employment-type"
                  value={selectedEmploymentType}
                  onChange={(e) => setSelectedEmploymentType(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#F5B800] cursor-pointer transition-all"
                >
                  {EMPLOYMENT_TYPE_OPTIONS.map((emp) => (
                    <option key={emp} value={emp}>
                      {emp}
                    </option>
                  ))}
                </select>
              </div>

              {/* 5. Required Skills Filter */}
              <div>
                <label
                  htmlFor="filter-skills"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Required Skills
                </label>
                <select
                  id="filter-skills"
                  value={selectedSkill}
                  onChange={(e) => setSelectedSkill(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#F5B800] cursor-pointer transition-all"
                >
                  {skillOptions.map((skill) => (
                    <option key={skill} value={skill}>
                      {skill}
                    </option>
                  ))}
                </select>
              </div>

              {/* 6. Duration Filter */}
              <div>
                <label
                  htmlFor="filter-duration"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
                >
                  Duration
                </label>
                <select
                  id="filter-duration"
                  value={selectedDuration}
                  onChange={(e) => setSelectedDuration(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#F5B800] cursor-pointer transition-all"
                >
                  {durationOptions.map((dur) => (
                    <option key={dur} value={dur}>
                      {dur}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Active Filter Pills Bar */}
            {hasActiveFilters && (
              <div className="mt-4 pt-3.5 border-t border-[var(--border-color)] flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
                  Active Filters:
                </span>

                {selectedType !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleTypeChange('all')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF7DB] dark:bg-[#F5B800]/15 text-[#101828] dark:text-[#F5B800] border border-[#F5B800]/40 text-xs font-bold cursor-pointer hover:opacity-90"
                  >
                    <span>Type: {selectedType === 'job' ? 'Job' : 'Internship'}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}

                {jobQuery.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setJobQuery('')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] text-xs font-semibold cursor-pointer hover:border-[#F5B800]"
                  >
                    <span>Role: &ldquo;{jobQuery.trim()}&rdquo;</span>
                    <X className="w-3 h-3" />
                  </button>
                )}

                {selectedLocation !== 'All Locations' && (
                  <button
                    type="button"
                    onClick={() => setSelectedLocation('All Locations')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] text-xs font-semibold cursor-pointer hover:border-[#F5B800]"
                  >
                    <span>Location: {selectedLocation}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}

                {selectedEmploymentType !== 'All Employment Types' && (
                  <button
                    type="button"
                    onClick={() => setSelectedEmploymentType('All Employment Types')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] text-xs font-semibold cursor-pointer hover:border-[#F5B800]"
                  >
                    <span>Employment: {selectedEmploymentType}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}

                {selectedSkill !== 'All Skills' && (
                  <button
                    type="button"
                    onClick={() => setSelectedSkill('All Skills')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] text-xs font-semibold cursor-pointer hover:border-[#F5B800]"
                  >
                    <span>Skill: {selectedSkill}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}

                {selectedDuration !== 'All Durations' && (
                  <button
                    type="button"
                    onClick={() => setSelectedDuration('All Durations')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] text-xs font-semibold cursor-pointer hover:border-[#F5B800]"
                  >
                    <span>Duration: {selectedDuration}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </Container>
      </section>

      {/* Main Unified Listings Feed */}
      <section id="openings-feed">
        <Container>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] flex items-center gap-2.5">
                {selectedType === 'all' && 'All Open Jobs & Internship Programs'}
                {selectedType === 'job' && 'Full-Time Engineering & Product Positions'}
                {selectedType === 'internship' && '1-Month Industrial Internship Programs'}
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#F5B800]/20 text-[var(--text-primary)] border border-[#F5B800]/40">
                  {filteredOpportunities.length}
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                Click any skill badge or use the filter controls above to narrow down opportunities by type, location, employment type, skills, or duration.
              </p>
            </div>

            {(selectedType === 'all' || selectedType === 'internship') && (
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Link
                  to="/internships/apply"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F5B800] hover:bg-[#DCA500] text-[#101828] text-xs font-bold transition-colors shadow-xs"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Direct Internship Portal</span>
                </Link>
              </div>
            )}
          </div>

          {/* Graceful 'No Results' Empty State */}
          {filteredOpportunities.length === 0 ? (
            <div
              role="status"
              aria-live="polite"
              className="bg-[var(--bg-card)] rounded-2xl border border-[var(--border-color)] p-8 sm:p-12 text-center max-w-2xl mx-auto my-6 shadow-xs"
            >
              <div className="w-14 h-14 rounded-2xl bg-[#FFF7DB] dark:bg-[#F5B800]/15 border border-[#F5B800]/40 flex items-center justify-center mx-auto mb-4 text-[#101828] dark:text-[#F5B800]">
                <FilterX className="w-7 h-7" />
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)] mb-2">
                No matching jobs or internships found
              </h3>
              <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto mb-6">
                No opportunities matched your current combination of filters. Remove an individual filter below or reset all filters to browse our full catalog of {allOpportunities.length} openings.
              </p>

              {/* Show active filters inside empty state so user can relax one constraint */}
              {hasActiveFilters && (
                <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
                  {selectedType !== 'all' && (
                    <button
                      type="button"
                      onClick={() => handleTypeChange('all')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#F5B800] cursor-pointer"
                    >
                      <span>Clear Type ({selectedType === 'job' ? 'Job' : 'Internship'})</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {jobQuery.trim() !== '' && (
                    <button
                      type="button"
                      onClick={() => setJobQuery('')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#F5B800] cursor-pointer"
                    >
                      <span>Clear Search (&ldquo;{jobQuery.trim()}&rdquo;)</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {selectedLocation !== 'All Locations' && (
                    <button
                      type="button"
                      onClick={() => setSelectedLocation('All Locations')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#F5B800] cursor-pointer"
                    >
                      <span>Clear Location ({selectedLocation})</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {selectedEmploymentType !== 'All Employment Types' && (
                    <button
                      type="button"
                      onClick={() => setSelectedEmploymentType('All Employment Types')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#F5B800] cursor-pointer"
                    >
                      <span>Clear Employment ({selectedEmploymentType})</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {selectedSkill !== 'All Skills' && (
                    <button
                      type="button"
                      onClick={() => setSelectedSkill('All Skills')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#F5B800] cursor-pointer"
                    >
                      <span>Clear Skill ({selectedSkill})</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {selectedDuration !== 'All Durations' && (
                    <button
                      type="button"
                      onClick={() => setSelectedDuration('All Durations')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] hover:border-[#F5B800] cursor-pointer"
                    >
                      <span>Clear Duration ({selectedDuration})</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F5B800] text-[#101828] text-xs sm:text-sm font-bold rounded-xl hover:bg-[#DCA500] transition-colors cursor-pointer shadow-xs"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset All Filters</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetAllFilters();
                    setSelectedType('job');
                  }}
                  className="px-4 py-2.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold rounded-xl hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  Browse Full-Time Jobs ({jobsCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetAllFilters();
                    setSelectedType('internship');
                  }}
                  className="px-4 py-2.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold rounded-xl hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  Browse Internships ({internshipsCount})
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredOpportunities.map((item) => {
                const isExpanded = expandedCardId === item.id;
                const isJob = item.type === 'job';

                return (
                  <div
                    key={item.id}
                    className={`bg-[var(--bg-card)] rounded-2xl border transition-all duration-200 flex flex-col justify-between overflow-hidden ${
                      item.featured
                        ? 'border-[#F5B800]/60 shadow-md hover:border-[#F5B800]'
                        : 'border-[var(--border-color)] shadow-xs hover:border-[#F5B800]/50 hover:shadow-md'
                    }`}
                  >
                    <div className="p-6 sm:p-7">
                      {/* Top Metadata Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${
                              isJob
                                ? 'bg-[#101828] text-white dark:bg-[#111C2E] dark:text-[#F5B800] dark:border dark:border-[#263449]'
                                : 'bg-[#FFF7DB] text-[#101828] border border-[#F5B800]/40 dark:bg-[#F5B800]/15 dark:text-[#F5B800]'
                            }`}
                          >
                            {isJob ? (
                              <Briefcase className="w-3.5 h-3.5 text-[#F5B800]" />
                            ) : (
                              <GraduationCap className="w-3.5 h-3.5" />
                            )}
                            {isJob ? 'Job • Full-Time' : 'Internship'}
                          </span>

                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)]">
                            {getCategoryIcon(item.category)}
                            {item.category}
                          </span>

                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-color)]">
                            {item.workArrangement}
                          </span>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                            item.featured
                              ? 'bg-[#F5B800] text-[#101828]'
                              : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-color)]'
                          }`}
                        >
                          {item.featured && <Sparkles className="w-3 h-3" />}
                          {item.badgeText}
                        </span>
                      </div>

                      {/* Title & Summary */}
                      <h3 className="text-xl font-extrabold text-[var(--text-primary)] mb-1.5">
                        {item.title}
                      </h3>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-4">
                        {item.summary}
                      </p>

                      {/* Core Attributes (Location, Duration, Compensation/Deliverables) */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] mb-5 text-xs">
                        <div className="flex items-center gap-2 text-[var(--text-primary)]">
                          <MapPin className="w-4 h-4 text-[#F5B800] shrink-0" />
                          <span className="truncate font-semibold" title={item.locationOrMode}>
                            {item.locationOrMode}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[var(--text-primary)]">
                          <Clock className="w-4 h-4 text-[#F5B800] shrink-0" />
                          <span className="truncate font-semibold" title={item.duration}>
                            {item.duration}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[var(--text-primary)]">
                          <Award className="w-4 h-4 text-[#16A36A] shrink-0" />
                          <span className="truncate font-semibold" title={item.compensationOrProjects}>
                            {item.compensationOrProjects}
                          </span>
                        </div>
                      </div>

                      {/* Interactive Clickable Skills / Technologies */}
                      <div className="mb-5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                          Required Skills & Technologies
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {item.technologies.map((tech) => {
                            const isSkillActive =
                              selectedSkill !== 'All Skills' &&
                              (selectedSkill.toLowerCase() === tech.toLowerCase() ||
                                matchesSelectedSkill([tech], '', selectedSkill));
                            return (
                              <button
                                key={tech}
                                type="button"
                                onClick={() =>
                                  setSelectedSkill((prev) => (prev === tech ? 'All Skills' : tech))
                                }
                                title={`Filter by ${tech}`}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                  isSkillActive
                                    ? 'bg-[#F5B800] text-[#101828] border-[#F5B800] font-bold'
                                    : 'bg-[var(--bg-secondary)] border-[var(--border-color)] text-[var(--text-primary)] hover:border-[#F5B800]'
                                }`}
                              >
                                {tech}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Key Responsibilities / Syllabus Preview */}
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                          {item.highlightsLabel}
                        </div>
                        <ul className="space-y-1.5">
                          {(isExpanded ? item.highlights : item.highlights.slice(0, 3)).map(
                            (point, i) => (
                              <li
                                key={i}
                                className="flex items-start gap-2 text-xs sm:text-sm text-[var(--text-secondary)]"
                              >
                                <CheckCircle2 className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />
                                <span>{point}</span>
                              </li>
                            )
                          )}
                        </ul>
                      </div>

                      {/* Expandable Details */}
                      {isExpanded && (
                        <div className="mt-5 pt-5 border-t border-[var(--border-color)] space-y-4">
                          <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-[#F5B800] mb-2 flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5" />
                              {item.secondaryLabel}
                            </div>
                            <div className="grid grid-cols-1 gap-2">
                              {item.secondaryPoints.map((pt, i) => (
                                <div
                                  key={i}
                                  className="p-3 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs sm:text-sm font-medium text-[var(--text-primary)] flex items-start gap-2.5"
                                >
                                  <span className="w-5 h-5 rounded-full bg-[#101828] text-[#F5B800] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                                    {i + 1}
                                  </span>
                                  <span>{pt}</span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
                            <span className="font-bold text-[var(--text-primary)]">
                              {isJob ? 'Experience & Background: ' : 'Eligibility Criteria: '}
                            </span>
                            {item.experienceOrEligibility}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="px-6 py-4 bg-[var(--bg-secondary)] border-t border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleExpand(item.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            <span>Show Less</span>
                            <ChevronUp className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            <span>
                              {isJob ? 'View Requirements & Details' : 'View Projects & Syllabus'}
                            </span>
                            <ChevronDown className="w-4 h-4" />
                          </>
                        )}
                      </button>

                      {isJob && item.rawJob ? (
                        <button
                          type="button"
                          onClick={() => handleApplyJob(item.rawJob!)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#101828] hover:bg-[#1D2939] dark:bg-[#F5B800] dark:hover:bg-[#DCA500] text-white dark:text-[#101828] text-xs font-bold transition-all shadow-xs cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Apply for Job</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/internships/apply?track=${encodeURIComponent(
                              item.rawInternship?.name || item.title
                            )}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F5B800] hover:bg-[#DCA500] text-[#101828] text-xs font-bold transition-all shadow-xs"
                          >
                            <span>Apply on Portal</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyInternship(item.rawInternship?.name || item.title)
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
                            title="Apply via Google Form"
                          >
                            <span>Quick Form</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Container>
      </section>

      {/* 4-Phase Internship Evaluation & Certification Framework */}
      {(selectedType === 'all' || selectedType === 'internship') && (
        <section className="mt-16">
          <Container>
            <div className="bg-[var(--bg-card)] rounded-3xl border border-[var(--border-color)] p-6 sm:p-10 shadow-xs">
              <div className="max-w-3xl mb-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF7DB] dark:bg-[#F5B800]/15 text-[#101828] dark:text-[#F5B800] text-xs font-bold uppercase tracking-wider mb-3">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Structured Industrial Internship Program</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mb-2">
                  How Our 1-Month Industrial Internship Works
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)]">
                  Every intern progresses through a structured 4-phase engineering lifecycle—combining domain onboarding, real project execution, mentor code reviews, and verified ISO 9001:2015 certification.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="p-5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#F5B800]">
                      Phase 01 • Week 1
                    </span>
                    <BookOpen className="w-5 h-5 text-[#F5B800]" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] mb-1.5">
                    Onboarding & Architecture
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Receive your official Offer Letter within 24–48 hours, configure your Git workflow, and complete foundational domain modules.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#F5B800]">
                      Phase 02 • Week 2
                    </span>
                    <Code2 className="w-5 h-5 text-[#F5B800]" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] mb-1.5">
                    Core Project #1 Build
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Implement your first structured technical project with modular code architecture, database/hardware interfacing, and unit validation.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#F5B800]">
                      Phase 03 • Week 3
                    </span>
                    <FolderGit2 className="w-5 h-5 text-[#F5B800]" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] mb-1.5">
                    Capstone Project & Review
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Build an end-to-end industry capstone application, document your repository, and receive feedback from engineering mentors.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#16A36A]">
                      Phase 04 • Week 4
                    </span>
                    <FileCheck2 className="w-5 h-5 text-[#16A36A]" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] mb-1.5">
                    Evaluation & Certificate
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Submit project deliverables via the Intern Dashboard to unlock your QR-verified Completion Certificate and Recommendation Letter.
                  </p>
                </div>
              </div>
            </div>
          </Container>
        </section>
      )}

      {/* SEO FAQ Section */}
      <div className="mt-16">
        <ServiceFAQSection serviceKey="internship-programs" />
      </div>

      {/* Job Application Modal */}
      <JobApplicationModal
        job={selectedJobForModal}
        isOpen={Boolean(selectedJobForModal)}
        onClose={() => setSelectedJobForModal(null)}
        primaryColor="#F5B800"
      />

      {/* Embedded Google Form Modal for Internships */}
      {showEmbedFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6">
          <div className="bg-[var(--bg-card)] rounded-2xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-[var(--border-color)]">
            <div className="px-5 py-4 bg-[#101828] text-white flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F5B800]/20 border border-[#F5B800]/40 flex items-center justify-center text-[#F5B800]">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm sm:text-base text-white">
                      Official Internship Application Form
                    </h3>
                    {selectedDomainForModal && (
                      <span className="hidden md:inline-block px-2.5 py-0.5 bg-[#F5B800] text-[#101828] rounded-full text-xs font-bold">
                        Track: {selectedDomainForModal}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Select{' '}
                    <strong className="text-slate-200">
                      {selectedDomainForModal || 'your preferred track'}
                    </strong>{' '}
                    inside the form below
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={GFORM_CONFIG.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors"
                >
                  <span>Open in New Tab</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setShowEmbedFormModal(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-red-500/20 text-slate-300 hover:text-red-300 transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-[var(--bg-secondary)] relative overflow-hidden">
              <iframe
                src={GFORM_CONFIG.embedUrl}
                title="Sricore Solutions Internship Registration Google Form"
                className="w-full h-full border-0"
                loading="lazy"
              >
                Loading official registration form...
              </iframe>
            </div>

            <div className="px-5 py-3 bg-[var(--bg-card)] border-t border-[var(--border-color)] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                Prefer applying through your Sri Core Candidate Portal account?{' '}
                <Link
                  to="/internships/apply"
                  onClick={() => setShowEmbedFormModal(false)}
                  className="font-bold text-[var(--text-primary)] underline hover:text-[#F5B800]"
                >
                  Use Direct Portal Registration
                </Link>
              </span>
              <a
                href={GFORM_CONFIG.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[var(--text-primary)] hover:text-[#F5B800] inline-flex items-center gap-1"
              >
                <span>Open Direct Google Form Link ({GFORM_CONFIG.url})</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Careers;
