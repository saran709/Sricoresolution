import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, PackagePlus, RefreshCw } from 'lucide-react';
import { db } from '../../lib/firebase';
import { Button } from '../ui/Button';
import {
  DigitalProduct,
  SoftwareProduct,
  TrainingProgram,
} from '../../types';
import {
  invalidateRevenueCaches,
  useDigitalProductsCatalog,
  useSoftwareProductsCatalog,
  useTrainingProgramsCatalog,
} from '../../hooks/useRevenueQueries';
import { trackFirestoreWrite } from '../../lib/resourceQuotaTracker';
import { logActivity } from '../../lib/activityLogger';

interface CatalogManagerPanelProps {
  adminUid: string;
  onNotify: (banner: { type: 'success' | 'error'; message: string }) => void;
}

type CatalogSection = 'software' | 'digital' | 'training';

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function CatalogManagerPanel({ adminUid, onNotify }: CatalogManagerPanelProps) {
  const [section, setSection] = useState<CatalogSection>('software');
  const [saving, setSaving] = useState(false);

  const { data: softwareProducts = [], refetch: refetchSoftware } = useSoftwareProductsCatalog();
  const { data: digitalProducts = [], refetch: refetchDigital } = useDigitalProductsCatalog();
  const { data: trainingPrograms = [], refetch: refetchTraining } = useTrainingProgramsCatalog();

  // Software product form
  const [swName, setSwName] = useState('');
  const [swTagline, setSwTagline] = useState('');
  const [swCategory, setSwCategory] = useState<SoftwareProduct['category']>('Inventory & Billing');
  const [swMonthly, setSwMonthly] = useState('999');
  const [swAnnual, setSwAnnual] = useState('9999');
  const [swOneTime, setSwOneTime] = useState('24999');
  const [swDescription, setSwDescription] = useState('');
  const [swFeatures, setSwFeatures] = useState('Role-based dashboard\nGST invoice PDFs\nAutomated backups');

  // Digital product form (strictly zero private delivery fields per Firestore rules)
  const [dgTitle, setDgTitle] = useState('');
  const [dgTagline, setDgTagline] = useState('');
  const [dgCategory, setDgCategory] = useState<DigitalProduct['category']>('Full-Stack Kits');
  const [dgPrice, setDgPrice] = useState('1499');
  const [dgVersion, setDgVersion] = useState('v1.0.0');
  const [dgLicense, setDgLicense] = useState<DigitalProduct['licenseType']>(
    'Single Project Commercial License'
  );
  const [dgDescription, setDgDescription] = useState('');
  const [dgIncluded, setDgIncluded] = useState(
    'Complete TypeScript source code\nFirestore security rules template\nDeployment README'
  );

  // Paid Training program form (always enforces isPaidTrainingOnly: true)
  const [trTitle, setTrTitle] = useState('');
  const [trTagline, setTrTagline] = useState('');
  const [trCategory, setTrCategory] = useState<TrainingProgram['category']>('Full-Stack Engineering');
  const [trLevel, setTrLevel] = useState<TrainingProgram['level']>('Intermediate');
  const [trWeeks, setTrWeeks] = useState('6');
  const [trPrice, setTrPrice] = useState('4999');
  const [trSchedule, setTrSchedule] = useState('Weekend Live + Project Reviews');
  const [trDescription, setTrDescription] = useState('');

  const handlePublishSoftware = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = toSlug(swName);
    if (!slug) return;
    setSaving(true);
    try {
      const payload: Omit<SoftwareProduct, 'id'> = {
        slug,
        name: swName.trim(),
        tagline: swTagline.trim() || 'Production-ready business software built by Sri Core Solutions',
        category: swCategory,
        description: swDescription.trim() || swTagline.trim() || swName.trim(),
        features: swFeatures
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        techStack: ['React', 'TypeScript', 'Firebase Spark', 'Tailwind CSS'],
        pricingModel: 'hybrid',
        monthlyPriceInr: Number(swMonthly) || 999,
        annualPriceInr: Number(swAnnual) || 9999,
        oneTimePriceInr: Number(swOneTime) || 24999,
        deploymentType: 'Hybrid',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'software_products', slug), payload, { merge: true });
      trackFirestoreWrite(1);
      await logActivity('SOFTWARE_PRODUCT_PUBLISHED', adminUid, slug, 'product', `Published software product ${payload.name}`);
      invalidateRevenueCaches();
      void refetchSoftware();
      setSwName('');
      setSwTagline('');
      setSwDescription('');
      onNotify({ type: 'success', message: `Published software product "${payload.name}" to live catalog.` });
    } catch (err: any) {
      onNotify({ type: 'error', message: err?.message || 'Failed to publish software product.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePublishDigital = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = toSlug(dgTitle);
    if (!slug) return;
    setSaving(true);
    try {
      // Strictly excludes private deliveryUrl/downloadUrl/secretKey/accessInstructions
      const payload: Omit<DigitalProduct, 'id'> = {
        slug,
        title: dgTitle.trim(),
        tagline: dgTagline.trim() || 'Clean commercial starter kit ready for rapid customization',
        category: dgCategory,
        description: dgDescription.trim() || dgTagline.trim() || dgTitle.trim(),
        priceInr: Number(dgPrice) || 999,
        version: dgVersion.trim() || 'v1.0.0',
        licenseType: dgLicense,
        includedItems: dgIncluded
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        techStack: ['React', 'TypeScript', 'Tailwind CSS'],
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'digital_products', slug), payload, { merge: true });
      trackFirestoreWrite(1);
      await logActivity('DIGITAL_PRODUCT_PUBLISHED', adminUid, slug, 'digital_product', `Published digital kit ${payload.title}`);
      invalidateRevenueCaches();
      void refetchDigital();
      setDgTitle('');
      setDgTagline('');
      setDgDescription('');
      onNotify({
        type: 'success',
        message: `Published "${payload.title}". Remember to add its private download link in the Digital Delivery Vault tab.`,
      });
    } catch (err: any) {
      onNotify({ type: 'error', message: err?.message || 'Failed to publish digital product.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePublishTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = toSlug(trTitle);
    if (!slug) return;
    setSaving(true);
    try {
      const payload: Omit<TrainingProgram, 'id'> = {
        slug,
        title: trTitle.trim(),
        tagline: trTagline.trim() || 'Hands-on technical training cohort with verified completion certificate',
        category: trCategory,
        level: trLevel,
        durationWeeks: Number(trWeeks) || 6,
        scheduleFormat: trSchedule.trim() || 'Weekend Live + Mentor Reviews',
        priceInr: Number(trPrice) || 4999,
        description: trDescription.trim() || trTagline.trim() || trTitle.trim(),
        syllabus: [
          { week: 'Week 1–2', topic: 'Architecture & Core Foundations', outcome: 'Production project setup' },
          { week: 'Week 3–4', topic: 'Full-Stack Implementation & Security', outcome: 'Verified end-to-end build' },
          { week: 'Week 5–6', topic: 'Deployment, Testing & Portfolio Review', outcome: 'Live deployed capstone' },
        ],
        deliverables: ['Live Capstone Project', 'Code Review Feedback', 'Verifiable Completion Certificate'],
        prerequisites: 'Basic programming familiarity and a laptop with Git & Node.js installed.',
        isPaidTrainingOnly: true,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'training_programs', slug), payload, { merge: true });
      trackFirestoreWrite(1);
      await logActivity('TRAINING_PROGRAM_PUBLISHED', adminUid, slug, 'training', `Published paid training program ${payload.title}`);
      invalidateRevenueCaches();
      void refetchTraining();
      setTrTitle('');
      setTrTagline('');
      setTrDescription('');
      onNotify({ type: 'success', message: `Published paid training program "${payload.title}".` });
    } catch (err: any) {
      onNotify({ type: 'error', message: err?.message || 'Failed to publish training program.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleItemStatus = async (
    collectionName: 'software_products' | 'digital_products' | 'training_programs',
    item: any,
    nextStatus: string
  ) => {
    const docId = item.id || item.slug;
    if (!docId) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        ...item,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };
      delete payload.id;
      if (collectionName === 'training_programs') {
        payload.isPaidTrainingOnly = true;
      }
      if (collectionName === 'digital_products') {
        delete payload.deliveryUrl;
        delete payload.downloadUrl;
        delete payload.secretKey;
        delete payload.privateRepoUrl;
        delete payload.accessInstructions;
      }
      await setDoc(doc(db, collectionName, docId), payload, { merge: true });
      trackFirestoreWrite(1);
      invalidateRevenueCaches();
      void refetchSoftware();
      void refetchDigital();
      void refetchTraining();
      onNotify({ type: 'success', message: `Updated status for ${item.name || item.title} to ${nextStatus}.` });
    } catch (err: any) {
      onNotify({ type: 'error', message: err?.message || 'Failed to update status.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              { id: 'software', label: `Software Products (${softwareProducts.length})` },
              { id: 'digital', label: `Digital Store (${digitalProducts.length})` },
              { id: 'training', label: `Paid Training (${trainingPrograms.length})` },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                section === s.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            invalidateRevenueCaches();
            void refetchSoftware();
            void refetchDigital();
            void refetchTraining();
          }}
        >
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Sync Catalog
        </Button>
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Left: Publish / Upsert Form */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {section === 'software'
                ? 'Publish Software Product'
                : section === 'digital'
                  ? 'Publish Digital Kit (Public Spec Only)'
                  : 'Publish Paid Training Cohort'}
            </h3>
          </div>

          {section === 'software' && (
            <form onSubmit={handlePublishSoftware} className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={swName}
                onChange={(e) => setSwName(e.target.value)}
                placeholder="Product Name (e.g. ClinicFlow Pro)"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                required
                value={swTagline}
                onChange={(e) => setSwTagline(e.target.value)}
                placeholder="Short one-line value proposition"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <select
                value={swCategory}
                onChange={(e) => setSwCategory(e.target.value as SoftwareProduct['category'])}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="Inventory & Billing">Inventory &amp; Billing</option>
                <option value="Education & Campus">Education &amp; Campus</option>
                <option value="HR & Workforce">HR &amp; Workforce</option>
                <option value="CRM & Bookings">CRM &amp; Bookings</option>
                <option value="Retail & POS">Retail &amp; POS</option>
                <option value="Custom SaaS">Custom SaaS</option>
              </select>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500">Monthly (₹)</label>
                  <input
                    type="number"
                    min={99}
                    value={swMonthly}
                    onChange={(e) => setSwMonthly(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Annual (₹)</label>
                  <input
                    type="number"
                    min={999}
                    value={swAnnual}
                    onChange={(e) => setSwAnnual(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">One-Time (₹)</label>
                  <input
                    type="number"
                    min={999}
                    value={swOneTime}
                    onChange={(e) => setSwOneTime(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                value={swDescription}
                onChange={(e) => setSwDescription(e.target.value)}
                placeholder="Detailed description..."
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <textarea
                rows={3}
                value={swFeatures}
                onChange={(e) => setSwFeatures(e.target.value)}
                placeholder="One feature per line..."
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <Button type="submit" isLoading={saving} className="w-full">
                Publish to /products
              </Button>
            </form>
          )}

          {section === 'digital' && (
            <form onSubmit={handlePublishDigital} className="space-y-3 text-xs">
              <p className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-lg">
                Security Policy: Never paste download URLs here. Publish the public spec first, then attach the private release URL in the Digital Delivery Vault tab.
              </p>
              <input
                type="text"
                required
                value={dgTitle}
                onChange={(e) => setDgTitle(e.target.value)}
                placeholder="Kit Title (e.g. React + Firebase Admin Starter)"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                required
                value={dgTagline}
                onChange={(e) => setDgTagline(e.target.value)}
                placeholder="Short tagline"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={dgCategory}
                  onChange={(e) => setDgCategory(e.target.value as DigitalProduct['category'])}
                  className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="Full-Stack Kits">Full-Stack Kits</option>
                  <option value="Admin Dashboards">Admin Dashboards</option>
                  <option value="Website Templates">Website Templates</option>
                  <option value="API Boilerplates">API Boilerplates</option>
                  <option value="UI Component Kits">UI Component Kits</option>
                  <option value="Automation Scripts">Automation Scripts</option>
                </select>
                <select
                  value={dgLicense}
                  onChange={(e) => setDgLicense(e.target.value as DigitalProduct['licenseType'])}
                  className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="Single Project Commercial License">Single Project License</option>
                  <option value="Multi-Project Agency License">Multi-Project Agency</option>
                  <option value="Personal & Learning License">Personal &amp; Learning</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min={99}
                  value={dgPrice}
                  onChange={(e) => setDgPrice(e.target.value)}
                  placeholder="Price (INR)"
                  className="px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={dgVersion}
                  onChange={(e) => setDgVersion(e.target.value)}
                  placeholder="v1.0.0"
                  className="px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <textarea
                rows={2}
                value={dgDescription}
                onChange={(e) => setDgDescription(e.target.value)}
                placeholder="Public description..."
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <textarea
                rows={3}
                value={dgIncluded}
                onChange={(e) => setDgIncluded(e.target.value)}
                placeholder="Included items (one per line)..."
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <Button type="submit" isLoading={saving} className="w-full">
                Publish to /digital-store
              </Button>
            </form>
          )}

          {section === 'training' && (
            <form onSubmit={handlePublishTraining} className="space-y-3 text-xs">
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-lg">
                Student Protection Guard: All programs created here carry <code>isPaidTrainingOnly: true</code> and remain strictly separate from 100% free internships.
              </p>
              <input
                type="text"
                required
                value={trTitle}
                onChange={(e) => setTrTitle(e.target.value)}
                placeholder="Program Title (e.g. Production React & Firebase Bootcamp)"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                required
                value={trTagline}
                onChange={(e) => setTrTagline(e.target.value)}
                placeholder="Short cohort tagline"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={trCategory}
                  onChange={(e) => setTrCategory(e.target.value as TrainingProgram['category'])}
                  className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="Full-Stack Engineering">Full-Stack Engineering</option>
                  <option value="Backend & Firebase">Backend &amp; Firebase</option>
                  <option value="Mobile Development">Mobile Development</option>
                  <option value="UI/UX & Frontend">UI/UX &amp; Frontend</option>
                  <option value="Embedded & AI">Embedded &amp; AI</option>
                </select>
                <select
                  value={trLevel}
                  onChange={(e) => setTrLevel(e.target.value as TrainingProgram['level'])}
                  className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  value={trWeeks}
                  onChange={(e) => setTrWeeks(e.target.value)}
                  placeholder="Duration (weeks)"
                  className="px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  required
                  min={499}
                  value={trPrice}
                  onChange={(e) => setTrPrice(e.target.value)}
                  placeholder="Fee (INR)"
                  className="px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <input
                type="text"
                value={trSchedule}
                onChange={(e) => setTrSchedule(e.target.value)}
                placeholder="Schedule format"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <textarea
                rows={2}
                value={trDescription}
                onChange={(e) => setTrDescription(e.target.value)}
                placeholder="Program outcomes & description..."
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <Button type="submit" isLoading={saving} className="w-full">
                Publish to /training
              </Button>
            </form>
          )}
        </div>

        {/* Right: Active Catalog List */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Live Catalog Items
            </h3>
            <p className="text-xs text-slate-500">
              Archive or re-activate items in Firestore without modifying source code.
            </p>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
            {section === 'software' &&
              softwareProducts.map((p) => (
                <div key={p.slug} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{p.name}</div>
                    <div className="text-slate-500">
                      {p.category} · ₹{Number(p.monthlyPriceInr || 0).toLocaleString('en-IN')}/mo · slug: {p.slug}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold capitalize">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {p.status}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saving}
                      onClick={() =>
                        handleToggleItemStatus(
                          'software_products',
                          p,
                          p.status === 'active' ? 'archived' : 'active'
                        )
                      }
                    >
                      {p.status === 'active' ? 'Archive' : 'Activate'}
                    </Button>
                  </div>
                </div>
              ))}

            {section === 'digital' &&
              digitalProducts.map((p) => (
                <div key={p.slug} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {p.title} <span className="font-mono text-slate-500">({p.version})</span>
                    </div>
                    <div className="text-slate-500">
                      {p.category} · ₹{Number(p.priceInr || 0).toLocaleString('en-IN')} · {p.licenseType}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() =>
                      handleToggleItemStatus(
                        'digital_products',
                        p,
                        p.status === 'active' ? 'archived' : 'active'
                      )
                    }
                  >
                    {p.status === 'active' ? 'Archive' : 'Activate'}
                  </Button>
                </div>
              ))}

            {section === 'training' &&
              trainingPrograms.map((p) => (
                <div key={p.slug} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{p.title}</div>
                    <div className="text-slate-500">
                      {p.category} · {p.durationWeeks} weeks · ₹{Number(p.priceInr || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={() =>
                      handleToggleItemStatus(
                        'training_programs',
                        p,
                        p.status === 'active' ? 'archived' : 'active'
                      )
                    }
                  >
                    {p.status === 'active' ? 'Archive' : 'Activate'}
                  </Button>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
