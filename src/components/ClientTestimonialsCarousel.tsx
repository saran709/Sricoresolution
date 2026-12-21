import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Quote,
} from 'lucide-react';
import { Container } from './ui/Container';
import {
  ENTERPRISE_TESTIMONIALS,
  EnterpriseTestimonial,
  TestimonialTrack,
} from '../data/clientTestimonials';

type FilterTrack = 'all' | TestimonialTrack;

const AUTOPLAY_INTERVAL_MS = 7500;

interface ExecutiveAvatarProps {
  name: string;
  initials: string;
  portraitUrl: string;
  sizeClass: string;
}

function ExecutiveAvatar({
  name,
  initials,
  portraitUrl,
  sizeClass,
}: ExecutiveAvatarProps) {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [portraitUrl]);

  if (imageError || !portraitUrl) {
    return (
      <div
        aria-hidden="true"
        className={`${sizeClass} rounded-xl bg-[#101828] text-[#F5B800] font-bold flex items-center justify-center shrink-0 select-none border border-[var(--border-color)]`}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={portraitUrl}
      alt={`Portrait of ${name}`}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setImageError(true)}
      className={`${sizeClass} rounded-xl object-cover object-top shrink-0 border border-[var(--border-color)] bg-slate-100 dark:bg-slate-800`}
    />
  );
}

export const ClientTestimonialsCarousel = React.memo(
  function ClientTestimonialsCarousel() {
    const [activeFilter, setActiveFilter] = useState<FilterTrack>('all');
    const [activeIndex, setActiveIndex] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [isHoveredOrFocused, setIsHoveredOrFocused] = useState(false);
    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
    const touchStartXRef = useRef<number | null>(null);

    useEffect(() => {
      if (typeof window === 'undefined' || !window.matchMedia) return;
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const updateMotion = () => setPrefersReducedMotion(mq.matches);
      updateMotion();
      mq.addEventListener?.('change', updateMotion);
      return () => mq.removeEventListener?.('change', updateMotion);
    }, []);

    const filteredTestimonials = useMemo<EnterpriseTestimonial[]>(() => {
      if (activeFilter === 'all') return ENTERPRISE_TESTIMONIALS;
      return ENTERPRISE_TESTIMONIALS.filter((item) => item.track === activeFilter);
    }, [activeFilter]);

    const safeIndex =
      filteredTestimonials.length > 0
        ? activeIndex % filteredTestimonials.length
        : 0;
    const activeItem =
      filteredTestimonials[safeIndex] || ENTERPRISE_TESTIMONIALS[0];

    const trackCounts = useMemo(
      () => ({
        all: ENTERPRISE_TESTIMONIALS.length,
        ai: ENTERPRISE_TESTIMONIALS.filter((t) => t.track === 'ai').length,
        iot: ENTERPRISE_TESTIMONIALS.filter((t) => t.track === 'iot').length,
        software: ENTERPRISE_TESTIMONIALS.filter((t) => t.track === 'software').length,
      }),
      []
    );

    const handleFilterChange = (nextFilter: FilterTrack) => {
      setActiveFilter(nextFilter);
      setActiveIndex(0);
    };

    const handlePrev = useCallback(() => {
      if (filteredTestimonials.length <= 1) return;
      setActiveIndex(
        (prev) =>
          (prev - 1 + filteredTestimonials.length) % filteredTestimonials.length
      );
    }, [filteredTestimonials.length]);

    const handleNext = useCallback(() => {
      if (filteredTestimonials.length <= 1) return;
      setActiveIndex((prev) => (prev + 1) % filteredTestimonials.length);
    }, [filteredTestimonials.length]);

    const isAutoPlaying =
      !isPaused &&
      !isHoveredOrFocused &&
      !prefersReducedMotion &&
      filteredTestimonials.length > 1;

    useEffect(() => {
      if (!isAutoPlaying) return;
      const timer = window.setInterval(() => {
        setActiveIndex((prev) => (prev + 1) % filteredTestimonials.length);
      }, AUTOPLAY_INTERVAL_MS);
      return () => window.clearInterval(timer);
    }, [isAutoPlaying, filteredTestimonials.length]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      }
    };

    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
      touchStartXRef.current = e.touches[0]?.clientX ?? null;
    };

    const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
      const startX = touchStartXRef.current;
      const endX = e.changedTouches[0]?.clientX;
      touchStartXRef.current = null;
      if (startX === null || typeof endX !== 'number') return;
      const deltaX = endX - startX;
      if (Math.abs(deltaX) >= 48) {
        if (deltaX < 0) {
          handleNext();
        } else {
          handlePrev();
        }
      }
    };

    const filterTabs: { id: FilterTrack; label: string; count: number }[] = [
      { id: 'all', label: 'All Feedback', count: trackCounts.all },
      { id: 'ai', label: 'AI & Vision', count: trackCounts.ai },
      { id: 'iot', label: 'IoT & Hardware', count: trackCounts.iot },
      { id: 'software', label: 'Software & Cloud', count: trackCounts.software },
    ];

    const formattedIndex = String(safeIndex + 1).padStart(2, '0');
    const formattedTotal = String(filteredTestimonials.length).padStart(2, '0');

    return (
      <section
        id="client-testimonials"
        aria-labelledby="client-testimonials-heading"
        className="content-visibility-auto py-12 md:py-16 lg:py-20 bg-white dark:bg-slate-950 border-b border-[var(--border-color)] transition-colors"
      >
        <Container>
          {/* Section Header + Interactive Track Filter Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8 md:mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-amber-700 dark:text-[#F5B800] tracking-wide mb-2">
                Enterprise Client Feedback · Verified Production Outcomes
              </p>
              <h2
                id="client-testimonials-heading"
                className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight mb-2.5"
                style={{ textWrap: 'balance' } as React.CSSProperties}
              >
                Trusted by Operations and Engineering Leaders
              </h2>
              <p className="text-sm md:text-base text-[var(--text-secondary)] leading-relaxed">
                Measured production results shared by manufacturing plants, logistics networks, and multi-campus organizations running Sricore-built systems.
              </p>
            </div>

            {/* Interactive Segmented Filter Controls */}
            <div
              role="group"
              aria-label="Filter enterprise testimonials by engineering track"
              className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-light)] border border-[var(--border-color)]"
            >
              {filterTabs.map((tab) => {
                const isSelected = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleFilterChange(tab.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800] ${
                      isSelected
                        ? 'bg-[#101828] text-[#F5B800] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isSelected
                          ? 'text-amber-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Carousel Region */}
          <div
            role="region"
            aria-roledescription="carousel"
            aria-label="Enterprise client testimonials"
            tabIndex={0}
            onKeyDown={handleKeyDown}
            onMouseEnter={() => setIsHoveredOrFocused(true)}
            onMouseLeave={() => setIsHoveredOrFocused(false)}
            onFocus={() => setIsHoveredOrFocused(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setIsHoveredOrFocused(false);
              }
            }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-light)] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800]"
          >
            {/* Primary Spotlight Layout (Asymmetric 12-Col Grid, Hairline Dividers Only) */}
            <div
              key={activeItem.id}
              aria-live="polite"
              className="grid grid-cols-1 lg:grid-cols-12 transition-opacity duration-200"
            >
              {/* Left Column: Executive Attribution & Verified Outcomes */}
              <div className="lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-[var(--border-color)] bg-white dark:bg-slate-900">
                <div className="space-y-5">
                  <div className="flex items-center gap-4">
                    <ExecutiveAvatar
                      name={activeItem.authorName}
                      initials={activeItem.authorInitials}
                      portraitUrl={activeItem.portraitUrl}
                      sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                    />
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] leading-snug">
                        {activeItem.authorName}
                      </h3>
                      <p className="text-xs sm:text-sm font-medium text-[var(--text-secondary)] leading-snug mt-0.5">
                        {activeItem.authorRole}
                      </p>
                      <p className="text-xs font-semibold text-amber-700 dark:text-[#F5B800] mt-1">
                        {activeItem.organization}
                      </p>
                    </div>
                  </div>

                  {/* Unboxed Clean Metadata Line */}
                  <div className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-x-2 gap-y-1 pt-4 border-t border-[var(--border-color)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {activeItem.industry}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeItem.location}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeItem.deliveryWindow}</span>
                  </div>
                </div>

                {/* Quantified Impact Metrics Strip */}
                <div className="pt-5 border-t border-[var(--border-color)]">
                  <p className="text-xs font-semibold text-[var(--text-secondary)] mb-3">
                    Measured Delivery Impact
                  </p>
                  <dl className="grid grid-cols-3 gap-3 tabular-nums">
                    {activeItem.metrics.map((metric) => (
                      <div key={metric.label} className="flex flex-col">
                        <dt className="text-[11px] text-[var(--text-secondary)] leading-tight order-2">
                          {metric.label}
                        </dt>
                        <dd className="order-1 text-lg sm:text-xl font-extrabold text-[var(--text-primary)] tracking-tight mb-0.5">
                          {metric.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>

              {/* Right Column: Editorial Blockquote, Engagement Context & Carousel Controls */}
              <div className="lg:col-span-8 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-6">
                  {/* Engagement Header Line (No Pill Capsules) */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {activeItem.engagementName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeItem.trackLabel}</span>
                    </div>
                    <Quote
                      className="w-6 h-6 text-[#F5B800] shrink-0"
                      aria-hidden="true"
                    />
                  </div>

                  <blockquote className="text-base sm:text-lg lg:text-xl font-medium text-[var(--text-primary)] leading-relaxed">
                    &ldquo;{activeItem.quote}&rdquo;
                  </blockquote>

                  {/* Before / After Summary Separated by Hairline Divider */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5 border-t border-[var(--border-color)]">
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-secondary)] mb-1">
                        Operational Challenge
                      </p>
                      <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                        {activeItem.challenge}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-amber-700 dark:text-[#F5B800] mb-1">
                        Production Result
                      </p>
                      <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                        {activeItem.outcome}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bottom Controls Bar: Actions + Prev/Next + Play/Pause + Slide Index */}
                <div className="pt-5 border-t border-[var(--border-color)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <Link
                      to="/enquiry"
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg bg-[#101828] dark:bg-[#F5B800] text-white dark:text-[#101828] text-xs font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800]"
                    >
                      <span>Discuss a Similar Project</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      to={activeItem.relatedCaseStudyPath}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:text-amber-700 dark:hover:text-[#F5B800] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>View Technical Domain</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {/* Carousel Transport Controls */}
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <span className="text-xs font-mono font-semibold text-[var(--text-secondary)] tabular-nums mr-1">
                      {formattedIndex} / {formattedTotal}
                    </span>

                    {filteredTestimonials.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsPaused((prev) => !prev)}
                          aria-label={
                            isPaused
                              ? 'Resume automatic testimonial rotation'
                              : 'Pause automatic testimonial rotation'
                          }
                          title={isPaused ? 'Resume auto-play' : 'Pause auto-play'}
                          className="inline-flex items-center justify-center w-11 h-11 sm:w-10 sm:h-10 rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-900 text-[var(--text-primary)] hover:border-[#F5B800] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800]"
                        >
                          {isPaused || prefersReducedMotion ? (
                            <Play className="w-4 h-4" />
                          ) : (
                            <Pause className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handlePrev}
                          aria-label="Previous client testimonial"
                          className="inline-flex items-center justify-center w-11 h-11 sm:w-10 sm:h-10 rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-900 text-[var(--text-primary)] hover:border-[#F5B800] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800]"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={handleNext}
                          aria-label="Next client testimonial"
                          className="inline-flex items-center justify-center w-11 h-11 sm:w-10 sm:h-10 rounded-lg border border-[var(--border-color)] bg-white dark:bg-slate-900 text-[var(--text-primary)] hover:border-[#F5B800] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800]"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Client Selector Strip (Direct Jump Navigation) */}
            {filteredTestimonials.length > 1 && (
              <div
                role="tablist"
                aria-label="Select an enterprise client testimonial"
                className={`grid grid-cols-1 ${
                  filteredTestimonials.length === 2
                    ? 'sm:grid-cols-2'
                    : filteredTestimonials.length === 3
                      ? 'sm:grid-cols-3'
                      : 'sm:grid-cols-2 lg:grid-cols-4'
                } border-t border-[var(--border-color)] bg-white dark:bg-slate-900 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-color)]`}
              >
                {filteredTestimonials.map((item, idx) => {
                  const isCurrent = idx === safeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      onClick={() => setActiveIndex(idx)}
                      className={`text-left px-5 py-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F5B800] ${
                        isCurrent
                          ? 'bg-[var(--bg-light)] dark:bg-slate-800/70'
                          : 'hover:bg-[var(--bg-light)]/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <ExecutiveAvatar
                          name={item.authorName}
                          initials={item.authorInitials}
                          portraitUrl={item.portraitUrl}
                          sizeClass="w-10 h-10"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {item.organization}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] truncate">
                            {item.authorName} · {item.metrics[0]?.value}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`mt-3 h-0.5 rounded-full transition-opacity duration-200 ${
                          isCurrent
                            ? 'bg-[#F5B800] opacity-100'
                            : 'bg-slate-200 dark:bg-slate-700 opacity-40'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </Container>
      </section>
    );
  }
);
