import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Award,
  Briefcase,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderGit2,
  Github,
  Globe,
  GraduationCap,
  Linkedin,
  Lock,
  MapPin,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { fetchPublicProfileBySlug } from '../lib/publicProfileService';
import { exportPublicProfilePdf } from '../lib/pdfExportService';
import { PublicProfile as PublicProfileType } from '../types';
import { sanitizeSafeHttpUrl } from '../components/ui/DriveLinkInput';
import { Button } from '../components/ui/Button';

const ROLE_LABELS: Record<PublicProfileType['role'], string> = {
  CLIENT: 'Verified Client Partner',
  EMPLOYEE: 'Sri Core Solutions Team',
  MENTOR: 'Technical Mentor',
  INTERN_STUDENT: 'Student / Intern',
  ADMIN: 'Leadership & Administration',
};

export default function PublicProfile() {
  const { slug } = useParams<{ slug: string }>();
  const [profile, setProfile] = useState<PublicProfileType | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPublicProfileBySlug(slug || '')
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch((err) => {
        console.error('Error loading public profile:', err);
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const shareUrl =
    typeof window !== 'undefined' && profile
      ? `${window.location.origin}/profile/${profile.slug}`
      : `https://sricoresolution.vercel.app/profile/${slug || ''}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  };

  const handleNativeShare = async () => {
    if (!profile) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${profile.displayName} — Sri Core Solutions`,
          text: profile.designation
            ? `${profile.displayName}, ${profile.designation}`
            : profile.displayName,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported
      }
    }
    await handleCopyUrl();
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] bg-slate-50 dark:bg-slate-950 py-12 px-4">
        <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
          <div className="h-52 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="lg:col-span-2 h-96 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-[70vh] bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Profile Unavailable
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            This profile does not exist or has not been published publicly by its owner.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/">
              <Button variant="outline" size="sm">
                Return Home
              </Button>
            </Link>
            <Link to="/projects">
              <Button size="sm">Explore Projects</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const linkedinShareHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    shareUrl
  )}`;
  const safeBanner = sanitizeSafeHttpUrl(profile.bannerUrl);
  const safePhoto = sanitizeSafeHttpUrl(profile.photoUrl);
  const initials = (profile.displayName || 'SC')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const safeLinkedin = sanitizeSafeHttpUrl(profile.links?.linkedin);
  const safeGithub = sanitizeSafeHttpUrl(profile.links?.github);
  const safePortfolio = sanitizeSafeHttpUrl(profile.links?.portfolio);
  const safeWebsite = sanitizeSafeHttpUrl(profile.links?.website);
  const hasLinks = Boolean(safeLinkedin || safeGithub || safePortfolio || safeWebsite);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-16">
      {/* Top Banner */}
      <div className="relative h-48 sm:h-60 bg-[#101828] overflow-hidden border-b border-slate-200 dark:border-slate-800">
        {safeBanner ? (
          <img
            src={safeBanner}
            alt={`${profile.displayName} banner`}
            className="w-full h-full object-cover opacity-85"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-r from-[#101828] via-[#172542] to-[#101828] relative">
            <div className="absolute inset-x-0 bottom-0 h-1 bg-[#F5B800]" />
          </div>
        )}
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-16 relative z-10 space-y-6">
        {/* Identity Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-end gap-5">
              {safePhoto ? (
                <img
                  src={safePhoto}
                  alt={profile.displayName}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border-4 border-white dark:border-slate-900 shadow-md bg-slate-100"
                />
              ) : (
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-4 border-white dark:border-slate-900 shadow-md bg-[#101828] text-[#F5B800] flex items-center justify-center text-3xl font-bold">
                  {initials}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                    {profile.displayName}
                  </h1>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 px-2.5 py-0.5 rounded-md">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {ROLE_LABELS[profile.role] || 'Verified Member'}
                  </span>
                </div>

                {profile.designation && (
                  <p className="text-base font-medium text-slate-700 dark:text-slate-200">
                    {profile.designation}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {profile.organization && (
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      {profile.organization}
                    </span>
                  )}
                  {profile.department && (
                    <span className="inline-flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5" />
                      {profile.department}
                    </span>
                  )}
                  {profile.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      {profile.location}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Link Copied' : 'Copy Link'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleNativeShare}
                className="inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </Button>
              <a
                href={linkedinShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Linkedin className="w-3.5 h-3.5 text-[#0A66C2]" />
                LinkedIn
              </a>
              <Button
                size="sm"
                onClick={() => exportPublicProfilePdf(profile, window.location.origin)}
                className="inline-flex items-center gap-1.5 bg-[#F5B800] hover:bg-[#dca500] text-[#101828] font-semibold border-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </Button>
            </div>
          </div>
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Role Highlights, Skills, Links */}
          <div className="space-y-6">
            {profile.visibility?.roleDetails &&
              (profile.industry ||
                profile.companyDescription ||
                (profile.mentoringAreas && profile.mentoringAreas.length > 0) ||
                profile.internshipTrack) && (
                <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {profile.role === 'CLIENT'
                      ? 'Company Profile'
                      : profile.role === 'MENTOR'
                      ? 'Mentoring Focus'
                      : profile.role === 'INTERN_STUDENT'
                      ? 'Internship Track'
                      : 'Role Profile'}
                  </h2>
                  {profile.role === 'CLIENT' && (
                    <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                      {profile.industry && (
                        <p>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Industry:{' '}
                          </span>
                          {profile.industry}
                        </p>
                      )}
                      {profile.companyDescription && (
                        <p className="leading-relaxed">{profile.companyDescription}</p>
                      )}
                    </div>
                  )}
                  {profile.role === 'MENTOR' && profile.mentoringAreas && (
                    <div className="flex flex-wrap gap-2">
                      {profile.mentoringAreas.map((area) => (
                        <span
                          key={area}
                          className="text-xs font-medium px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  )}
                  {profile.role === 'INTERN_STUDENT' && (
                    <div className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {profile.internshipTrack && (
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {profile.internshipTrack}
                        </p>
                      )}
                      {profile.internshipDuration && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Duration: {profile.internshipDuration}
                        </p>
                      )}
                    </div>
                  )}
                </section>
              )}

            {profile.skills && profile.skills.length > 0 && (
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Skills &amp; Expertise
                </h2>
                <div className="flex flex-wrap gap-2">
                  {profile.skills.map((skill) => (
                    <span
                      key={skill}
                      className="text-xs font-medium px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {hasLinks && (
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Professional Links
                </h2>
                <div className="space-y-2 text-sm">
                  {safeLinkedin && (
                    <a
                      href={safeLinkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 font-medium">
                        <Linkedin className="w-4 h-4 text-[#0A66C2]" />
                        LinkedIn
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>
                  )}
                  {safeGithub && (
                    <a
                      href={safeGithub}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 font-medium">
                        <Github className="w-4 h-4" />
                        GitHub
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>
                  )}
                  {safePortfolio && (
                    <a
                      href={safePortfolio}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 font-medium">
                        <Globe className="w-4 h-4 text-amber-600" />
                        Portfolio
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>
                  )}
                  {safeWebsite && (
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 font-medium">
                        <Building2 className="w-4 h-4 text-slate-500" />
                        Website
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Summary, Experience, Projects, Education, Certifications, Achievements */}
          <div className="lg:col-span-2 space-y-6">
            {profile.summary && (
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  About
                </h2>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {profile.summary}
                </p>
              </section>
            )}

            {profile.experience && profile.experience.length > 0 && (
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#F5B800]" />
                  Experience
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {profile.experience.map((exp) => (
                    <div key={exp.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                          {exp.role}
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {exp.period}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-400 mt-0.5">
                        {exp.organization}
                      </p>
                      {exp.summary && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                          {exp.summary}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {profile.projects && profile.projects.length > 0 && (
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <FolderGit2 className="w-4 h-4 text-[#F5B800]" />
                  Featured Projects
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {profile.projects.map((proj) => {
                    const safeRepo = sanitizeSafeHttpUrl(proj.repoUrl);
                    const safeDemo = sanitizeSafeHttpUrl(proj.demoUrl);
                    return (
                      <div
                        key={proj.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                              {proj.title}
                            </h3>
                            {proj.status && (
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                                {proj.status}
                              </span>
                            )}
                          </div>
                          {proj.summary && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                              {proj.summary}
                            </p>
                          )}
                          {proj.techStack && proj.techStack.length > 0 && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-mono">
                              {proj.techStack.join(' · ')}
                            </p>
                          )}
                        </div>
                        {(safeRepo || safeDemo) && (
                          <div className="flex items-center gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-xs font-semibold">
                            {safeRepo && (
                              <a
                                href={safeRepo}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:underline"
                              >
                                <Github className="w-3.5 h-3.5" />
                                Repository
                              </a>
                            )}
                            {safeDemo && (
                              <a
                                href={safeDemo}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Live Demo
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {profile.education && profile.education.length > 0 && (
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#F5B800]" />
                  Education
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {profile.education.map((edu) => (
                    <div key={edu.id} className="py-3 first:pt-0 last:pb-0 flex justify-between gap-4">
                      <div>
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">
                          {edu.degree}
                          {edu.field ? ` — ${edu.field}` : ''}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {edu.institution}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {edu.yearRange}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {profile.certifications && profile.certifications.length > 0 && (
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#F5B800]" />
                  Certifications
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {profile.certifications.map((cert) => {
                    const safeCred = sanitizeSafeHttpUrl(cert.credentialUrl);
                    return (
                      <div key={cert.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                        <div>
                          <p className="font-semibold text-sm text-slate-900 dark:text-white">
                            {cert.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {cert.issuer}
                            {cert.issueDate ? ` · ${cert.issueDate}` : ''}
                          </p>
                        </div>
                        {safeCred && (
                          <a
                            href={safeCred}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline shrink-0"
                          >
                            Verify <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {profile.achievements && profile.achievements.length > 0 && (
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F5B800]" />
                  Achievements
                </h2>
                <ul className="space-y-3">
                  {profile.achievements.map((ach) => (
                    <li key={ach.id} className="text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white">{ach.title}</p>
                        {ach.date && (
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {ach.date}
                          </span>
                        )}
                      </div>
                      {ach.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {ach.description}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
