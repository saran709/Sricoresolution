import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { sendPasswordResetEmail } from 'firebase/auth';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
  AlertCircle,
  Award,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderGit2,
  Globe,
  GraduationCap,
  KeyRound,
  Linkedin,
  Lock,
  Plus,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useRBAC } from '../../contexts/RBACContext';
import { auth, db } from '../../lib/firebase';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import {
  DEFAULT_PUBLIC_VISIBILITY,
  checkSlugAvailability,
  fetchOwnPublicProfile,
  normalizeProfileSlug,
  savePublicProfile,
  uploadProfileAsset,
  validateProfileSlug,
} from '../../lib/publicProfileService';
import { exportPublicProfilePdf } from '../../lib/pdfExportService';
import {
  ProfileAchievementItem,
  ProfileCertificationItem,
  ProfileEducationItem,
  ProfileExperienceItem,
  ProfileProjectItem,
  PublicProfile,
  PublicProfileVisibility,
} from '../../types';

type ProfileStudioTab = 'identity' | 'portfolio' | 'privacy';

const VISIBILITY_LABELS: Array<{ key: keyof PublicProfileVisibility; label: string }> = [
  { key: 'summary', label: 'Professional Summary' },
  { key: 'roleDetails', label: 'Role / Company / Track Details' },
  { key: 'skills', label: 'Skills & Expertise' },
  { key: 'experience', label: 'Work Experience' },
  { key: 'projects', label: 'Featured Projects' },
  { key: 'education', label: 'Education History' },
  { key: 'certifications', label: 'Certifications' },
  { key: 'achievements', label: 'Achievements' },
  { key: 'links', label: 'Social & Portfolio Links' },
];

export const UserProfile: React.FC = () => {
  const { userProfile, currentUser, isEmailVerified, refreshProfile } = useAuth();
  const { activeRole } = useRBAC();

  const [tab, setTab] = useState<ProfileStudioTab>('identity');
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<'avatar' | 'banner' | null>(null);
  const [copied, setCopied] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [slugStatus, setSlugStatus] = useState<{
    checked: boolean;
    available: boolean;
    message: string;
  } | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [previousSlug, setPreviousSlug] = useState('');
  const [firstName, setFirstName] = useState(userProfile?.firstName || '');
  const [lastName, setLastName] = useState(userProfile?.lastName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');

  const [draft, setDraft] = useState<PublicProfile>({
    uid: userProfile?.uid || '',
    slug: '',
    isPublished: false,
    role: activeRole,
    displayName: `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim() || 'Member',
    designation: userProfile?.designation || '',
    organization: userProfile?.organization || userProfile?.companyName || 'Sri Core Solutions',
    department: userProfile?.department || '',
    location: '',
    photoUrl: userProfile?.photoUrl || '',
    bannerUrl: userProfile?.bannerUrl || '',
    summary: '',
    industry: userProfile?.industry || '',
    companyDescription: '',
    mentoringAreas: [],
    internshipTrack: '',
    internshipDuration: '',
    skills: Array.isArray(userProfile?.skills) ? userProfile.skills : [],
    education: [],
    experience: [],
    projects: [],
    certifications: [],
    achievements: [],
    links: { linkedin: '', github: '', portfolio: '', website: '' },
    visibility: { ...DEFAULT_PUBLIC_VISIBILITY },
  });

  // Inline item creation states
  const [skillInput, setSkillInput] = useState('');
  const [mentoringAreaInput, setMentoringAreaInput] = useState('');
  const [newExp, setNewExp] = useState({ role: '', organization: '', period: '', summary: '' });
  const [newEdu, setNewEdu] = useState({ institution: '', degree: '', field: '', yearRange: '' });
  const [newProj, setNewProj] = useState({
    title: '',
    summary: '',
    techStack: '',
    repoUrl: '',
    demoUrl: '',
    status: 'Completed',
  });
  const [newCert, setNewCert] = useState({
    title: '',
    issuer: '',
    issueDate: '',
    credentialUrl: '',
  });
  const [newAch, setNewAch] = useState({ title: '', date: '', description: '' });

  useEffect(() => {
    if (!userProfile?.uid) return;
    let active = true;
    setLoadingProfile(true);
    setFirstName(userProfile.firstName || '');
    setLastName(userProfile.lastName || '');
    setPhone(userProfile.phone || '');

    const suggestedSlug = normalizeProfileSlug(
      userProfile.publicProfileSlug ||
        `${userProfile.firstName || ''}-${userProfile.lastName || ''}` ||
        (userProfile.email || '').split('@')[0] ||
        `member-${userProfile.uid.slice(0, 6)}`
    );

    fetchOwnPublicProfile(userProfile.uid)
      .then((existing) => {
        if (!active) return;
        if (existing) {
          setPreviousSlug(existing.slug || '');
          setDraft({
            ...existing,
            role: activeRole,
            visibility: { ...DEFAULT_PUBLIC_VISIBILITY, ...(existing.visibility || {}) },
            links: {
              linkedin: existing.links?.linkedin || '',
              github: existing.links?.github || '',
              portfolio: existing.links?.portfolio || '',
              website: existing.links?.website || '',
            },
          });
        } else {
          setDraft((prev) => ({
            ...prev,
            uid: userProfile.uid,
            slug: suggestedSlug,
            role: activeRole,
            displayName:
              `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
              userProfile.email ||
              'Member',
            designation: userProfile.designation || userProfile.position || '',
            organization:
              userProfile.companyName || userProfile.organization || 'Sri Core Solutions',
            department: userProfile.department || '',
            photoUrl: userProfile.photoUrl || '',
            bannerUrl: userProfile.bannerUrl || '',
            industry: userProfile.industry || '',
            skills: Array.isArray(userProfile.skills) ? userProfile.skills : [],
          }));
        }
      })
      .catch((err) => {
        console.error('Failed to fetch public profile:', err);
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [userProfile?.uid, activeRole]);

  const publicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/profile/${normalizeProfileSlug(draft.slug)}`
      : `https://sricoresolution.vercel.app/profile/${normalizeProfileSlug(draft.slug)}`;

  const handleCheckSlug = async () => {
    const res = await checkSlugAvailability(draft.slug, userProfile?.uid);
    setDraft((prev) => ({ ...prev, slug: res.normalized }));
    setSlugStatus({
      checked: true,
      available: res.available,
      message: res.available
        ? `/profile/${res.normalized} is available.`
        : res.reason || 'Slug unavailable.',
    });
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !userProfile?.uid) return;
    setUploadingKind(kind);
    setBanner(null);
    try {
      const url = await uploadProfileAsset(userProfile.uid, file, kind);
      setDraft((prev) => ({
        ...prev,
        [kind === 'avatar' ? 'photoUrl' : 'bannerUrl']: url,
      }));
      setBanner({
        type: 'success',
        message: `${kind === 'avatar' ? 'Profile photo' : 'Banner image'} uploaded. Save profile to publish.`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        message:
          err?.message ||
          'Storage upload failed. You can also paste an HTTPS image URL directly.',
      });
    } finally {
      setUploadingKind(null);
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (overridePublished?: boolean) => {
    if (!userProfile?.uid) return;
    setBanner(null);

    const slugCheck = validateProfileSlug(draft.slug);
    if (!slugCheck.valid) {
      setBanner({ type: 'error', message: slugCheck.error || 'Please choose a valid URL slug.' });
      return;
    }

    setSaving(true);
    try {
      const nextDraft: PublicProfile = {
        ...draft,
        slug: slugCheck.normalized,
        isPublished:
          typeof overridePublished === 'boolean' ? overridePublished : draft.isPublished,
      };

      const saved = await savePublicProfile({
        uid: userProfile.uid,
        role: activeRole,
        draft: nextDraft,
        previousSlug,
      });

      // Keep private account names / private phone strictly on users/{uid}, NEVER in publicProfiles
      await updateDoc(doc(db, 'users', userProfile.uid), {
        firstName: firstName.trim() || userProfile.firstName || '',
        lastName: lastName.trim() || userProfile.lastName || '',
        phone: phone.trim(),
        updatedAt: serverTimestamp(),
      });

      setPreviousSlug(saved.slug);
      setDraft(saved);
      await refreshProfile();

      setBanner({
        type: 'success',
        message: saved.isPublished
          ? `Profile saved and published at /profile/${saved.slug}.`
          : 'Profile saved as private draft (not visible publicly).',
      });
    } catch (err: any) {
      console.error('Error saving public profile:', err);
      setBanner({
        type: 'error',
        message: err?.message || 'Failed to save profile. Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handlePasswordReset = async () => {
    const email = currentUser?.email || userProfile?.email;
    if (!email) return;
    setSendingReset(true);
    setBanner(null);
    try {
      await sendPasswordResetEmail(auth, email);
      setBanner({
        type: 'success',
        message: `Password reset email sent to ${email}.`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        message: err?.message || 'Could not send password reset email.',
      });
    } finally {
      setSendingReset(false);
    }
  };

  const addSkill = () => {
    const trimmed = skillInput.trim();
    if (!trimmed) return;
    if (!draft.skills.includes(trimmed)) {
      setDraft((prev) => ({ ...prev, skills: [...prev.skills, trimmed].slice(0, 30) }));
    }
    setSkillInput('');
  };

  const addMentoringArea = () => {
    const trimmed = mentoringAreaInput.trim();
    if (!trimmed) return;
    const current = draft.mentoringAreas || [];
    if (!current.includes(trimmed)) {
      setDraft((prev) => ({ ...prev, mentoringAreas: [...current, trimmed].slice(0, 15) }));
    }
    setMentoringAreaInput('');
  };

  const addExperience = () => {
    if (!newExp.role.trim() || !newExp.organization.trim()) return;
    const item: ProfileExperienceItem = {
      id: `exp_${Date.now()}`,
      role: newExp.role.trim(),
      organization: newExp.organization.trim(),
      period: newExp.period.trim(),
      summary: newExp.summary.trim(),
    };
    setDraft((prev) => ({ ...prev, experience: [item, ...prev.experience] }));
    setNewExp({ role: '', organization: '', period: '', summary: '' });
  };

  const addEducation = () => {
    if (!newEdu.institution.trim() || !newEdu.degree.trim()) return;
    const item: ProfileEducationItem = {
      id: `edu_${Date.now()}`,
      institution: newEdu.institution.trim(),
      degree: newEdu.degree.trim(),
      field: newEdu.field.trim(),
      yearRange: newEdu.yearRange.trim(),
    };
    setDraft((prev) => ({ ...prev, education: [item, ...prev.education] }));
    setNewEdu({ institution: '', degree: '', field: '', yearRange: '' });
  };

  const addProject = () => {
    if (!newProj.title.trim()) return;
    const item: ProfileProjectItem = {
      id: `proj_${Date.now()}`,
      title: newProj.title.trim(),
      summary: newProj.summary.trim(),
      techStack: newProj.techStack
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      repoUrl: newProj.repoUrl.trim(),
      demoUrl: newProj.demoUrl.trim(),
      status: newProj.status.trim() || 'Completed',
    };
    setDraft((prev) => ({ ...prev, projects: [item, ...prev.projects] }));
    setNewProj({
      title: '',
      summary: '',
      techStack: '',
      repoUrl: '',
      demoUrl: '',
      status: 'Completed',
    });
  };

  const addCertification = () => {
    if (!newCert.title.trim() || !newCert.issuer.trim()) return;
    const item: ProfileCertificationItem = {
      id: `cert_${Date.now()}`,
      title: newCert.title.trim(),
      issuer: newCert.issuer.trim(),
      issueDate: newCert.issueDate.trim(),
      credentialUrl: newCert.credentialUrl.trim(),
    };
    setDraft((prev) => ({ ...prev, certifications: [item, ...prev.certifications] }));
    setNewCert({ title: '', issuer: '', issueDate: '', credentialUrl: '' });
  };

  const addAchievement = () => {
    if (!newAch.title.trim()) return;
    const item: ProfileAchievementItem = {
      id: `ach_${Date.now()}`,
      title: newAch.title.trim(),
      date: newAch.date.trim(),
      description: newAch.description.trim(),
    };
    setDraft((prev) => ({ ...prev, achievements: [item, ...prev.achievements] }));
    setNewAch({ title: '', date: '', description: '' });
  };

  if (loadingProfile) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 animate-pulse space-y-4">
        <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-32 bg-slate-100 dark:bg-slate-800/60 rounded-xl" />
      </div>
    );
  }

  const linkedinShareHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    publicUrl
  )}`;

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs font-medium ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60 text-red-800 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Top Public Profile Status & Share Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Professional Profile &amp; Public Page
              </h2>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                  draft.isPublished
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {draft.isPublished ? 'Published' : 'Private Draft'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {publicUrl}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </Button>

            {draft.isPublished && previousSlug && (
              <>
                <Link
                  to={`/profile/${previousSlug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Preview Live
                </Link>
                <a
                  href={linkedinShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Linkedin className="w-3.5 h-3.5 text-[#0A66C2]" />
                  Share LinkedIn
                </a>
              </>
            )}

            <Button
              size="sm"
              variant="outline"
              onClick={() => exportPublicProfilePdf(draft, window.location.origin)}
              className="inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export PDF
            </Button>

            <Button
              size="sm"
              variant="outline"
              isLoading={saving}
              onClick={() => handleSaveProfile(!draft.isPublished)}
              className="inline-flex items-center gap-1.5"
            >
              {draft.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {draft.isPublished ? 'Unpublish' : 'Publish Profile'}
            </Button>

            <Button
              size="sm"
              isLoading={saving}
              onClick={() => handleSaveProfile()}
              className="inline-flex items-center gap-1.5 bg-[#F5B800] hover:bg-[#dca500] text-[#101828] font-semibold border-0"
            >
              <Save className="w-3.5 h-3.5" />
              Save Changes
            </Button>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
          {[
            { id: 'identity' as const, label: 'Identity & Public URL', icon: UserIcon },
            { id: 'portfolio' as const, label: 'Skills, Experience & Credentials', icon: Briefcase },
            { id: 'privacy' as const, label: 'Section Visibility & Account', icon: Lock },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#101828] text-white dark:bg-[#F5B800] dark:text-[#101828]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Identity & Public URL */}
      {tab === 'identity' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
              Public Profile Identity
            </h3>

            {/* Custom Slug */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Custom Public Profile URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex flex-1 items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 overflow-hidden">
                  <span className="px-3 text-xs text-slate-500 dark:text-slate-400 font-mono whitespace-nowrap">
                    /profile/
                  </span>
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, slug: e.target.value }));
                      setSlugStatus(null);
                    }}
                    placeholder="john-doe"
                    className="w-full px-2.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                <Button type="button" size="sm" variant="outline" onClick={handleCheckSlug}>
                  Check Availability
                </Button>
              </div>
              {slugStatus && (
                <p
                  className={`text-xs font-medium ${
                    slugStatus.available
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {slugStatus.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Public Display Name *"
                value={draft.displayName}
                onChange={(e) => setDraft((prev) => ({ ...prev, displayName: e.target.value }))}
                required
              />
              <Input
                label="Designation / Headline"
                value={draft.designation || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, designation: e.target.value }))}
                placeholder={
                  activeRole === 'CLIENT'
                    ? 'e.g., Founder / CTO'
                    : activeRole === 'MENTOR'
                    ? 'e.g., Principal Embedded Mentor'
                    : activeRole === 'INTERN_STUDENT'
                    ? 'e.g., AI & Full-Stack Intern'
                    : 'e.g., Senior Software Engineer'
                }
              />
              <Input
                label={activeRole === 'CLIENT' ? 'Company / Organization' : 'Organization'}
                value={draft.organization || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, organization: e.target.value }))}
              />
              <Input
                label="Department / Team"
                value={draft.department || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, department: e.target.value }))}
                placeholder="e.g., Engineering, IoT Labs, Research"
              />
              <Input
                label="Location"
                value={draft.location || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
                placeholder="e.g., Salem, Tamil Nadu, India"
              />
            </div>

            <Textarea
              label="Professional Summary"
              rows={4}
              value={draft.summary || ''}
              onChange={(e) => setDraft((prev) => ({ ...prev, summary: e.target.value }))}
              placeholder="Concise summary of your technical focus, engineering impact, or organizational profile..."
            />

            {/* Role-Specific Public Fields */}
            {activeRole === 'CLIENT' && (
              <div className="grid grid-cols-1 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Input
                  label="Industry"
                  value={draft.industry || ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, industry: e.target.value }))}
                  placeholder="e.g., Industrial Automation, FinTech, Healthcare"
                />
                <Textarea
                  label="Company Overview (Public)"
                  rows={3}
                  value={draft.companyDescription || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, companyDescription: e.target.value }))
                  }
                />
              </div>
            )}

            {activeRole === 'MENTOR' && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Mentoring Areas &amp; Domains
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={mentoringAreaInput}
                    onChange={(e) => setMentoringAreaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addMentoringArea();
                      }
                    }}
                    placeholder="e.g., Embedded Linux, System Design, Computer Vision"
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={addMentoringArea}>
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(draft.mentoringAreas || []).map((area) => (
                    <span
                      key={area}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      {area}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            mentoringAreas: (prev.mentoringAreas || []).filter((a) => a !== area),
                          }))
                        }
                        className="text-slate-400 hover:text-red-500"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {activeRole === 'INTERN_STUDENT' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Input
                  label="Internship Track"
                  value={draft.internshipTrack || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, internshipTrack: e.target.value }))
                  }
                  placeholder="e.g., Full-Stack Engineering & Cloud"
                />
                <Input
                  label="Internship Duration"
                  value={draft.internshipDuration || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, internshipDuration: e.target.value }))
                  }
                  placeholder="e.g., 3 Months (2026 Cohort)"
                />
              </div>
            )}
          </div>

          {/* Right Panel: Media & Social Links */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                Profile Photo &amp; Banner
              </h3>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Profile Photo
                </label>
                <div className="flex items-center gap-3">
                  {draft.photoUrl ? (
                    <img
                      src={draft.photoUrl}
                      alt="Profile preview"
                      className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-[#101828] text-[#F5B800] flex items-center justify-center font-bold">
                      {(draft.displayName || 'SC').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingKind === 'avatar' ? 'Uploading...' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadImage(e, 'avatar')}
                    />
                  </label>
                </div>
                <Input
                  label="Or Photo HTTPS URL"
                  value={draft.photoUrl || ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, photoUrl: e.target.value }))}
                  placeholder="https://..."
                />
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Header Banner
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingKind === 'banner' ? 'Uploading...' : 'Upload Banner'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadImage(e, 'banner')}
                    />
                  </label>
                </div>
                <Input
                  label="Or Banner HTTPS URL"
                  value={draft.bannerUrl || ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, bannerUrl: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#F5B800]" />
                Approved Professional Links
              </h3>
              <Input
                label="LinkedIn URL"
                value={draft.links.linkedin || ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    links: { ...prev.links, linkedin: e.target.value },
                  }))
                }
                placeholder="https://linkedin.com/in/..."
              />
              <Input
                label="GitHub URL"
                value={draft.links.github || ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    links: { ...prev.links, github: e.target.value },
                  }))
                }
                placeholder="https://github.com/..."
              />
              <Input
                label="Portfolio URL"
                value={draft.links.portfolio || ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    links: { ...prev.links, portfolio: e.target.value },
                  }))
                }
                placeholder="https://..."
              />
              <Input
                label="Company / Personal Website"
                value={draft.links.website || ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    links: { ...prev.links, website: e.target.value },
                  }))
                }
                placeholder="https://..."
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Skills, Experience, Projects, Education, Certs, Achievements */}
      {tab === 'portfolio' && (
        <div className="space-y-6">
          {/* Skills */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
              Technical &amp; Professional Skills
            </h3>
            <div className="flex gap-2 max-w-lg">
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                placeholder="Add skill (e.g. TypeScript, STM32, PyTorch)"
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <Button type="button" size="sm" onClick={addSkill}>
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {draft.skills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  {skill}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        skills: prev.skills.filter((s) => s !== skill),
                      }))
                    }
                    className="text-slate-400 hover:text-red-500"
                  >
                    ×
                  </button>
                </span>
              ))}
              {draft.skills.length === 0 && (
                <p className="text-xs text-slate-500">No skills added yet.</p>
              )}
            </div>
          </div>

          {/* Projects Showcase */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-[#F5B800]" />
              Featured Projects ({draft.projects.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80">
              <Input
                label="Project Title"
                value={newProj.title}
                onChange={(e) => setNewProj((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., Smart Grid Telemetry Platform"
              />
              <Input
                label="Tech Stack (comma separated)"
                value={newProj.techStack}
                onChange={(e) => setNewProj((p) => ({ ...p, techStack: e.target.value }))}
                placeholder="React, ESP32, MQTT, Firebase"
              />
              <Input
                label="GitHub Repository URL"
                value={newProj.repoUrl}
                onChange={(e) => setNewProj((p) => ({ ...p, repoUrl: e.target.value }))}
                placeholder="https://github.com/..."
              />
              <Input
                label="Live Demo URL"
                value={newProj.demoUrl}
                onChange={(e) => setNewProj((p) => ({ ...p, demoUrl: e.target.value }))}
                placeholder="https://..."
              />
              <div className="md:col-span-2">
                <Textarea
                  label="Summary"
                  rows={2}
                  value={newProj.summary}
                  onChange={(e) => setNewProj((p) => ({ ...p, summary: e.target.value }))}
                  placeholder="Key problem solved and architecture highlights..."
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <Button type="button" size="sm" variant="outline" onClick={addProject}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Project
                </Button>
              </div>
            </div>
            {draft.projects.length > 0 && (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {draft.projects.map((proj) => (
                  <li key={proj.id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">
                        {proj.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {proj.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          projects: prev.projects.filter((p) => p.id !== proj.id),
                        }))
                      }
                      className="text-slate-400 hover:text-red-500 p-1"
                      aria-label="Remove project"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Experience & Education Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-[#F5B800]" />
                Experience ({draft.experience.length})
              </h3>
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80">
                <Input
                  label="Role / Title"
                  value={newExp.role}
                  onChange={(e) => setNewExp((p) => ({ ...p, role: e.target.value }))}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Organization"
                    value={newExp.organization}
                    onChange={(e) => setNewExp((p) => ({ ...p, organization: e.target.value }))}
                  />
                  <Input
                    label="Period"
                    value={newExp.period}
                    onChange={(e) => setNewExp((p) => ({ ...p, period: e.target.value }))}
                    placeholder="2024 – Present"
                  />
                </div>
                <Textarea
                  label="Impact Summary"
                  rows={2}
                  value={newExp.summary}
                  onChange={(e) => setNewExp((p) => ({ ...p, summary: e.target.value }))}
                />
                <Button type="button" size="sm" variant="outline" onClick={addExperience}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Experience
                </Button>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {draft.experience.map((exp) => (
                  <li key={exp.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {exp.role} · {exp.organization}
                      </p>
                      <p className="text-xs text-slate-500">{exp.period}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          experience: prev.experience.filter((i) => i.id !== exp.id),
                        }))
                      }
                      className="text-slate-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#F5B800]" />
                Education ({draft.education.length})
              </h3>
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80">
                <Input
                  label="Institution"
                  value={newEdu.institution}
                  onChange={(e) => setNewEdu((p) => ({ ...p, institution: e.target.value }))}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Degree"
                    value={newEdu.degree}
                    onChange={(e) => setNewEdu((p) => ({ ...p, degree: e.target.value }))}
                    placeholder="B.Tech / M.E."
                  />
                  <Input
                    label="Years"
                    value={newEdu.yearRange}
                    onChange={(e) => setNewEdu((p) => ({ ...p, yearRange: e.target.value }))}
                    placeholder="2022 – 2026"
                  />
                </div>
                <Input
                  label="Field of Study"
                  value={newEdu.field}
                  onChange={(e) => setNewEdu((p) => ({ ...p, field: e.target.value }))}
                  placeholder="Computer Science & Engineering"
                />
                <Button type="button" size="sm" variant="outline" onClick={addEducation}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Education
                </Button>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {draft.education.map((edu) => (
                  <li key={edu.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {edu.degree} — {edu.institution}
                      </p>
                      <p className="text-xs text-slate-500">{edu.yearRange}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          education: prev.education.filter((i) => i.id !== edu.id),
                        }))
                      }
                      className="text-slate-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Certifications & Achievements Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Award className="w-4 h-4 text-[#F5B800]" />
                Certifications ({draft.certifications.length})
              </h3>
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80">
                <Input
                  label="Certificate Title"
                  value={newCert.title}
                  onChange={(e) => setNewCert((p) => ({ ...p, title: e.target.value }))}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Issuing Organization"
                    value={newCert.issuer}
                    onChange={(e) => setNewCert((p) => ({ ...p, issuer: e.target.value }))}
                  />
                  <Input
                    label="Issue Date"
                    value={newCert.issueDate}
                    onChange={(e) => setNewCert((p) => ({ ...p, issueDate: e.target.value }))}
                    placeholder="Mar 2026"
                  />
                </div>
                <Input
                  label="Verification URL (optional)"
                  value={newCert.credentialUrl}
                  onChange={(e) => setNewCert((p) => ({ ...p, credentialUrl: e.target.value }))}
                  placeholder="https://..."
                />
                <Button type="button" size="sm" variant="outline" onClick={addCertification}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Certification
                </Button>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {draft.certifications.map((cert) => (
                  <li key={cert.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {cert.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {cert.issuer} · {cert.issueDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          certifications: prev.certifications.filter((i) => i.id !== cert.id),
                        }))
                      }
                      className="text-slate-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#F5B800]" />
                Achievements ({draft.achievements.length})
              </h3>
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80">
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <Input
                      label="Achievement Title"
                      value={newAch.title}
                      onChange={(e) => setNewAch((p) => ({ ...p, title: e.target.value }))}
                    />
                  </div>
                  <Input
                    label="Date"
                    value={newAch.date}
                    onChange={(e) => setNewAch((p) => ({ ...p, date: e.target.value }))}
                    placeholder="2026"
                  />
                </div>
                <Textarea
                  label="Details"
                  rows={2}
                  value={newAch.description}
                  onChange={(e) => setNewAch((p) => ({ ...p, description: e.target.value }))}
                />
                <Button type="button" size="sm" variant="outline" onClick={addAchievement}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Achievement
                </Button>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {draft.achievements.map((ach) => (
                  <li key={ach.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ach.title}
                      </p>
                      <p className="text-xs text-slate-500">{ach.date}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          achievements: prev.achievements.filter((i) => i.id !== ach.id),
                        }))
                      }
                      className="text-slate-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Section Visibility & Private Account Settings */}
      {tab === 'privacy' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                Public Section Visibility
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Control exactly which approved sections appear on /profile/{draft.slug || 'your-slug'}.
              </p>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {VISIBILITY_LABELS.map(({ key, label }) => (
                <label
                  key={key}
                  className="py-2.5 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <span className="text-sm text-slate-700 dark:text-slate-200">{label}</span>
                  <input
                    type="checkbox"
                    checked={draft.visibility[key] !== false}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        visibility: { ...prev.visibility, [key]: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                  />
                </label>
              ))}
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Private by Design:</strong> Attendance logs, salary/stipend, private phone,
                email, payments, leave requests, mentor evaluations, and admin notes are stored in
                protected collections and never written to public profile documents.
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
              Private Account Settings
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              <Input
                label="Last Name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
              <Input
                label="Private Contact Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 ..."
              />
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Account Role
                </label>
                <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm font-medium text-slate-700 dark:text-slate-300">
                  {activeRole.replace('_', ' ')}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase">Account Email</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {userProfile?.email}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                    isEmailVerified
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {isEmailVerified ? 'Verified' : 'Unverified'}
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Password Security
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Send a secure password reset link to your verified email.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={sendingReset}
                  onClick={handlePasswordReset}
                  className="inline-flex items-center gap-1.5 shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Reset Password
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
