import React, { useEffect, useState, useMemo } from 'react';
import { collection, query, where, limit, QuerySnapshot, DocumentData } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { getDocsWithCacheHint } from '../../lib/firestoreFast';
import { Project, ProjectType } from '../../types';
import {
  ArrowRight,
  Search,
  Sparkles,
  Filter,
  Layers,
  Cpu,
  BrainCircuit,
  Code2,
  FlaskConical,
  X,
  RotateCcw,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { HISTORICAL_PROJECTS_INVENTORY } from '../../lib/projectMigration';
import { SELECTED_WORKS, getProjectWebImage, ProjectCaseStudy } from '../../data/projectsData';

export type ShowcaseFilterCategory = 'all' | 'iot' | 'ai_ml' | 'software' | 'research';

interface CategoryFilterOption {
  id: ShowcaseFilterCategory;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SHOWCASE_FILTER_OPTIONS: CategoryFilterOption[] = [
  { id: 'all', label: 'All Projects', description: 'Complete verified engineering & R&D portfolio', icon: Layers },
  { id: 'iot', label: 'IoT', description: 'Embedded hardware, industrial telemetry & edge sensors', icon: Cpu },
  { id: 'ai_ml', label: 'AI/ML', description: 'Computer vision, deep learning, NLP & predictive models', icon: BrainCircuit },
  { id: 'software', label: 'Software', description: 'Enterprise web platforms, SaaS portals & clinical APIs', icon: Code2 },
  { id: 'research', label: 'Research', description: 'Scientific modeling, bioprocess R&D & empirical studies', icon: FlaskConical },
];

const EXCLUDED_PROJECT_IDENTIFIERS = [
  'hackerrank-campus-crew-paavai',
  'paavai-bloodconnect',
  'sri-hackerrank-campus-crew',
  'sri-paavai-bloodconnect',
];

function isExcludedProject(p: {
  id?: string;
  projectSlug?: string;
  projectTitle?: string;
  name?: string;
}): boolean {
  const slug = (p.projectSlug || '').toLowerCase();
  const id = (p.id || '').toLowerCase();
  const title = (p.projectTitle || p.name || '').toLowerCase();
  if (EXCLUDED_PROJECT_IDENTIFIERS.includes(slug) || EXCLUDED_PROJECT_IDENTIFIERS.includes(id)) {
    return true;
  }
  if (
    title.includes('paavai') &&
    (title.includes('hackerrank') || title.includes('bloodconnect') || title.includes('blood connect'))
  ) {
    return true;
  }
  return false;
}

function inferSelectedWorkProjectType(sw: ProjectCaseStudy): ProjectType {
  const combined = `${sw.type} ${sw.category} ${sw.domain}`.toLowerCase();
  if (combined.includes('ai/ml') || combined.includes('computer vision')) return 'ai_ml';
  if (combined.includes('iot') || combined.includes('hardware')) return 'iot';
  if (combined.includes('research')) return 'research';
  return 'software';
}

export function resolveShowcaseCategoriesForProject(
  project: Project
): Exclude<ShowcaseFilterCategory, 'all'>[] {
  const matched = new Set<Exclude<ShowcaseFilterCategory, 'all'>>();
  const rawType = (project.projectType || '').toLowerCase();
  const rawCategory = (project.projectCategory || '').toLowerCase();
  const rawDept = (project.departmentId || '').toLowerCase();
  const stackText = (project.technologyStack || []).join(' ').toLowerCase();
  const metaText = `${rawCategory} ${rawDept}`;

  if (rawType === 'iot') matched.add('iot');
  if (rawType === 'ai_ml') matched.add('ai_ml');
  if (rawType === 'software' || rawType === 'android') matched.add('software');
  if (rawType === 'research') matched.add('research');

  if (
    metaText.includes('iot') ||
    metaText.includes('hardware') ||
    metaText.includes('embedded') ||
    metaText.includes('v2x') ||
    metaText.includes('wearables') ||
    stackText.includes('esp32') ||
    stackText.includes('arduino') ||
    stackText.includes('stm32') ||
    stackText.includes('modbus') ||
    stackText.includes('lorawan')
  ) {
    matched.add('iot');
  }

  if (
    metaText.includes('ai') ||
    metaText.includes('ml') ||
    metaText.includes('machine learning') ||
    metaText.includes('deep learning') ||
    metaText.includes('computer vision') ||
    metaText.includes('natural language processing') ||
    stackText.includes('yolov8') ||
    stackText.includes('tensorflow') ||
    stackText.includes('pytorch') ||
    stackText.includes('scikit-learn') ||
    stackText.includes('xgboost')
  ) {
    matched.add('ai_ml');
  }

  if (
    metaText.includes('software') ||
    metaText.includes('web applications') ||
    metaText.includes('enterprise') ||
    metaText.includes('healthtech') ||
    metaText.includes('edtech') ||
    metaText.includes('cataloging')
  ) {
    matched.add('software');
  }

  if (
    metaText.includes('research') ||
    metaText.includes('data science') ||
    metaText.includes('bio-process') ||
    metaText.includes('chemical') ||
    metaText.includes('informatics') ||
    metaText.includes('sustainable hardware')
  ) {
    matched.add('research');
  }

  if (matched.size === 0) {
    matched.add('software');
  }
  return Array.from(matched);
}

const VALID_FILTERS = new Set<ShowcaseFilterCategory>(['all', 'iot', 'ai_ml', 'software', 'research']);

function normalizeFilterParam(param: string | null): ShowcaseFilterCategory {
  if (!param) return 'all';
  const cleaned = param.trim().toLowerCase().replace('-', '_');
  if (cleaned === 'ai' || cleaned === 'ml' || cleaned === 'ai/ml') return 'ai_ml';
  if (VALID_FILTERS.has(cleaned as ShowcaseFilterCategory)) {
    return cleaned as ShowcaseFilterCategory;
  }
  return 'all';
}

const TYPE_BADGE_LABELS: Record<Exclude<ShowcaseFilterCategory, 'all'>, string> = {
  iot: 'IoT',
  ai_ml: 'AI/ML',
  software: 'Software',
  research: 'Research',
};

export function EngineeringProjectsSection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<ShowcaseFilterCategory>(() =>
    normalizeFilterParam(searchParams.get('category') || searchParams.get('type'))
  );
  const [selectedSubDomain, setSelectedSubDomain] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');

  const defaultPortfolioProjects = useMemo(() => {
    const flagshipProjects: Project[] = SELECTED_WORKS.filter(
      (sw) => !isExcludedProject({ id: sw.id, projectSlug: sw.slug, projectTitle: sw.title })
    ).map((sw) => ({
      id: sw.id,
      projectCode: sw.projectCode,
      projectTitle: sw.title,
      projectSlug: sw.slug,
      name: sw.title,
      description: sw.summary,
      projectDescription: sw.summary,
      projectCategory: sw.category,
      imageUrl: sw.imageUrl || getProjectWebImage(sw.slug, sw.category),
      projectType: inferSelectedWorkProjectType(sw),
      technologyStack: sw.technologyStack.flatMap((t) => t.items).slice(0, 6),
      portfolioVisibility: true,
      featured: true,
      createdAt: null,
      updatedAt: null,
      status: 'active',
    }));

    const historical = HISTORICAL_PROJECTS_INVENTORY.filter(
      (p) =>
        p.portfolioVisibility &&
        !isExcludedProject({
          id: p.canonicalId,
          projectSlug: p.projectSlug,
          projectTitle: p.projectTitle,
        })
    ).map(
      (p) =>
        ({
          id: p.canonicalId,
          projectCode: p.projectCode,
          projectTitle: p.projectTitle,
          projectSlug: p.projectSlug,
          name: p.projectTitle,
          description: p.projectDescription,
          projectDescription: p.projectDescription,
          projectCategory: p.projectCategory,
          departmentId: p.departmentId,
          imageUrl: getProjectWebImage(p.canonicalId || p.projectSlug, p.projectCategory),
          projectType: p.projectType,
          technologyStack: p.technologyStack,
          portfolioVisibility: true,
          featured: p.featured,
          createdAt: null,
          updatedAt: null,
          status: 'active' as const,
        }) as Project
    );

    return [...flagshipProjects, ...historical];
  }, []);

  useEffect(() => {
    let cancelled = false;
    setProjects((prev) => (prev.length > 0 ? prev : defaultPortfolioProjects));
    setLoading(false);

    const mapSnapshotToProjects = (snapshot: QuerySnapshot<DocumentData>): Project[] => {
      const list: Project[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const projectItem = {
          id: docSnap.id,
          projectCode: data.projectCode || `SRI-${docSnap.id.slice(0, 4).toUpperCase()}`,
          projectTitle: data.projectTitle || data.name || 'Sricore Project',
          projectSlug: data.projectSlug || docSnap.id,
          name: data.projectTitle || data.name || 'Sricore Project',
          description: data.projectDescription || data.description || '',
          projectDescription: data.projectDescription || data.description || '',
          projectCategory: data.projectCategory || 'Engineering & Software',
          departmentId: data.departmentId || '',
          imageUrl:
            data.imageUrl ||
            getProjectWebImage(data.projectSlug || docSnap.id, data.projectCategory),
          projectType: data.projectType || 'software',
          technologyStack: data.technologyStack || [],
          portfolioVisibility: true,
          featured: data.featured || false,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
          status: 'active',
        } as Project;

        if (!isExcludedProject(projectItem)) {
          list.push(projectItem);
        }
      });
      return list;
    };

    const loadPortfolioProjects = async () => {
      try {
        const q = query(
          collection(db, 'projects'),
          where('portfolioVisibility', '==', true),
          limit(100)
        );
        const snapshot = await getDocsWithCacheHint(q, (cachedSnap) => {
          if (cancelled || cachedSnap.empty) return;
          const cachedList = mapSnapshotToProjects(cachedSnap);
          if (cachedList.length > 0) setProjects(cachedList);
        });
        if (cancelled) return;
        if (!snapshot.empty) {
          const freshList = mapSnapshotToProjects(snapshot);
          setProjects(freshList.length > 0 ? freshList : defaultPortfolioProjects);
        } else {
          setProjects(defaultPortfolioProjects);
        }
      } catch {
        if (!cancelled) setProjects(defaultPortfolioProjects);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadPortfolioProjects();
    return () => {
      cancelled = true;
    };
  }, [defaultPortfolioProjects]);

  const projectsWithSchemaTags = useMemo(
    () =>
      projects
        .filter((p) => !isExcludedProject(p))
        .map((project) => ({
          project,
          schemaCategories: resolveShowcaseCategoriesForProject(project),
        })),
    [projects]
  );

  const filterCounts = useMemo(() => {
    const counts: Record<ShowcaseFilterCategory, number> = {
      all: projectsWithSchemaTags.length,
      iot: 0,
      ai_ml: 0,
      software: 0,
      research: 0,
    };
    for (const item of projectsWithSchemaTags) {
      for (const cat of item.schemaCategories) counts[cat] += 1;
    }
    return counts;
  }, [projectsWithSchemaTags]);

  const subDomainOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of projectsWithSchemaTags) {
      if (activeFilter === 'all' || item.schemaCategories.includes(activeFilter)) {
        if (item.project.projectCategory) set.add(item.project.projectCategory);
      }
    }
    return ['all', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [projectsWithSchemaTags, activeFilter]);

  const handleSelectPrimaryFilter = (nextFilter: ShowcaseFilterCategory) => {
    setActiveFilter(nextFilter);
    setSelectedSubDomain('all');
    const nextParams = new URLSearchParams(searchParams);
    if (nextFilter === 'all') nextParams.delete('category');
    else nextParams.set('category', nextFilter);
    setSearchParams(nextParams, { replace: true });
  };

  const handleResetFilters = () => {
    setActiveFilter('all');
    setSelectedSubDomain('all');
    setSearchQuery('');
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projectsWithSchemaTags.filter(({ project, schemaCategories }) => {
      if (activeFilter !== 'all' && !schemaCategories.includes(activeFilter)) return false;
      if (selectedSubDomain !== 'all' && project.projectCategory !== selectedSubDomain) return false;
      if (!q) return true;
      const hay = `${project.projectTitle || project.name || ''} ${
        project.projectDescription || project.description || ''
      } ${project.projectCategory || ''} ${project.projectCode || ''} ${(
        project.technologyStack || []
      ).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [projectsWithSchemaTags, activeFilter, selectedSubDomain, searchQuery]);

  const hasActiveFilters =
    activeFilter !== 'all' || selectedSubDomain !== 'all' || searchQuery.trim().length > 0;

  return (
    <section id="engineering-projects" className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Engineering Projects &amp; Case Studies
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Verified software platforms, industrial IoT hardware builds, AI/ML pipelines, and applied research systems.
          </p>
        </div>

        <div className="w-full md:w-80 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              aria-label="Search engineering projects by technology, title, or domain"
              placeholder="Search projects by tech, title, code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-9 py-2 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear project search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {SHOWCASE_FILTER_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isActive = activeFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleSelectPrimaryFilter(option.id)}
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      isActive ? 'text-amber-400 dark:text-slate-950' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span>{option.label}</span>
                  <span className="font-mono text-[10px] opacity-80">{filterCounts[option.id]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="blog-project-subdomain"
              className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1"
            >
              <Filter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Domain:</span>
            </label>
            <select
              id="blog-project-subdomain"
              value={selectedSubDomain}
              onChange={(e) => setSelectedSubDomain(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              {subDomainOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'all' ? 'All Specializations' : cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Showing <strong className="text-slate-900 dark:text-white">{filteredProjects.length}</strong> of{' '}
            {projectsWithSchemaTags.length} verified engineering projects
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-64 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-sm text-slate-500 mb-3">No matching engineering projects found.</p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            View All Projects
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map(({ project, schemaCategories }, index) => {
            const projectTarget = `/projects/${project.projectSlug || project.id}`;
            const imageSrc =
              project.imageUrl ||
              getProjectWebImage(project.projectSlug || project.id, project.projectCategory);
            return (
              <div
                key={project.id || index}
                className="group flex flex-col bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500 hover:shadow-lg transition-all"
              >
                <Link to={projectTarget} className="relative h-44 bg-slate-900 overflow-hidden block">
                  <img
                    src={imageSrc}
                    alt={project.projectTitle || project.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-slate-950/40" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-900/85 text-amber-300 border border-amber-400/30 truncate max-w-[70%]">
                      {project.projectCategory || 'Technical System'}
                    </span>
                    {project.featured && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--accent-yellow)] text-[var(--accent-text)] text-[10px] font-bold flex items-center gap-1 shrink-0">
                        <Sparkles className="w-3 h-3" /> Featured
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
                    <div className="flex flex-wrap items-center gap-1">
                      {schemaCategories.map((catKey) => (
                        <button
                          key={catKey}
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            handleSelectPrimaryFilter(catKey);
                          }}
                          className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-900/85 hover:bg-amber-500 text-slate-100 hover:text-slate-950 border border-slate-700"
                        >
                          {TYPE_BADGE_LABELS[catKey]}
                        </button>
                      ))}
                    </div>
                    {project.projectCode && (
                      <span className="text-[10px] font-mono text-slate-200 bg-slate-900/85 px-2 py-0.5 rounded border border-slate-700 shrink-0">
                        {project.projectCode}
                      </span>
                    )}
                  </div>
                </Link>

                <div className="p-5 flex flex-col flex-grow">
                  <Link
                    to={projectTarget}
                    className="block group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors"
                  >
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2 leading-snug">
                      {project.projectTitle || project.name}
                    </h3>
                  </Link>
                  <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm mb-4 flex-grow line-clamp-3 leading-relaxed">
                    {project.projectDescription || project.description}
                  </p>
                  {project.technologyStack && project.technologyStack.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {project.technologyStack.slice(0, 3).map((tech, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold mt-auto">
                    <Link
                      to={projectTarget}
                      className="inline-flex items-center text-amber-600 dark:text-amber-400 hover:text-amber-700 font-bold"
                    >
                      View Case Study <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                    <span className="font-mono text-[10px] text-slate-400">{project.projectCode}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
