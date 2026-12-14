import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { CompanySettings } from '../../types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import {
  Save,
  Building,
  QrCode,
  CheckCircle2,
  Lock,
  FileText,
  KeyRound,
  ArrowUpRight,
  Bell,
  Eye,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useRBAC } from '../../contexts/RBACContext';
import { useWebsiteSettings } from '../../contexts/WebsiteSettingsContext';
import { logActivity } from '../../lib/activityLogger';
import {
  LATEST_PLATFORM_RELEASE,
  triggerReleasePopupPreview,
} from '../../data/platformUpdates';

export default function AdminSettings() {
  const { currentUser, userProfile, isAdmin } = useAuth();
  const { actualRole, simulatedRole } = useRBAC();
  const { settings: websiteSettings, saveSettings: saveWebsiteSettings } = useWebsiteSettings();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const isAuthorizedAdmin = Boolean(
    currentUser &&
      !currentUser.isAnonymous &&
      userProfile?.uid === currentUser.uid &&
      isAdmin &&
      actualRole === 'ADMIN' &&
      !simulatedRole
  );
  const [settings, setSettings] = useState<CompanySettings>({
    companyName: 'Sricore Solutions',
    address: 'Salem, Tamil Nadu, India',
    email: 'contact@sricoresolutions.com',
    phone: '+91 98402 34567',
    taxId: '',
    bankName: '',
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankDetails: '',
    termsAndConditions: 'Payment is due within 15 days of invoice date.',
    upiId: '',
    upiName: 'Sricore Solutions',
    qrCodeUrl: '',
  });

  // Live "What's New" Update Popup publisher state
  const [popupEnabled, setPopupEnabled] = useState<boolean>(
    Boolean(websiteSettings.releasePopup?.enabled)
  );
  const [popupVersion, setPopupVersion] = useState<string>(
    websiteSettings.releasePopup?.versionLabel || LATEST_PLATFORM_RELEASE.versionLabel
  );
  const [popupTitle, setPopupTitle] = useState<string>(
    websiteSettings.releasePopup?.title || LATEST_PLATFORM_RELEASE.title
  );
  const [popupSummary, setPopupSummary] = useState<string>(
    websiteSettings.releasePopup?.summary || LATEST_PLATFORM_RELEASE.summary
  );
  const [popupChangesText, setPopupChangesText] = useState<string>(
    websiteSettings.releasePopup?.changes?.length
      ? websiteSettings.releasePopup.changes.join('\n')
      : LATEST_PLATFORM_RELEASE.changes
          .map((item) => `${item.title} — ${item.description}`)
          .join('\n')
  );
  const [popupCtaLabel, setPopupCtaLabel] = useState<string>(
    websiteSettings.releasePopup?.ctaLabel || LATEST_PLATFORM_RELEASE.ctaLabel || ''
  );
  const [popupCtaUrl, setPopupCtaUrl] = useState<string>(
    websiteSettings.releasePopup?.ctaUrl || LATEST_PLATFORM_RELEASE.ctaUrl || ''
  );
  const [savingPopup, setSavingPopup] = useState(false);
  const [popupStatus, setPopupStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (websiteSettings.releasePopup) {
      setPopupEnabled(Boolean(websiteSettings.releasePopup.enabled));
      setPopupVersion(
        websiteSettings.releasePopup.versionLabel || LATEST_PLATFORM_RELEASE.versionLabel
      );
      setPopupTitle(websiteSettings.releasePopup.title || LATEST_PLATFORM_RELEASE.title);
      setPopupSummary(websiteSettings.releasePopup.summary || LATEST_PLATFORM_RELEASE.summary);
      if (websiteSettings.releasePopup.changes?.length) {
        setPopupChangesText(websiteSettings.releasePopup.changes.join('\n'));
      }
      setPopupCtaLabel(websiteSettings.releasePopup.ctaLabel || '');
      setPopupCtaUrl(websiteSettings.releasePopup.ctaUrl || '');
    }
  }, [websiteSettings.releasePopup]);

  useEffect(() => {
    if (isAuthorizedAdmin) {
      fetchSettings();
    } else {
      setLoading(false);
    }
  }, [isAuthorizedAdmin]);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const snap = await getDoc(doc(db, 'settings', 'company_billing'));
      if (snap.exists()) {
        const data = snap.data() as Partial<CompanySettings>;
        const normalizedAddress =
          data.address && !/\bnamakkal\b|\b637018\b|namakkal.*chennai/i.test(data.address)
            ? data.address
            : 'Salem, Tamil Nadu, India';
        setSettings((prev) => ({ ...prev, ...data, address: normalizedAddress } as CompanySettings));
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const [errorMessage, setErrorMessage] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedAdmin) {
      setErrorMessage('Administrator authorization is required to modify system settings.');
      return;
    }
    setSaving(true);
    setSuccess(false);
    setErrorMessage('');
    try {
      await setDoc(
        doc(db, 'settings', 'company_billing'),
        {
          ...settings,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      if (currentUser) {
        await logActivity(
          'UPDATE_SETTINGS',
          currentUser.uid,
          'company_billing',
          'system',
          'Updated enterprise organization and billing settings'
        );
      }

      setSuccess(true);
      setTimeout(() => setSuccess(false), 4000);
    } catch (err: any) {
      console.error('Failed to save settings:', err);
      setErrorMessage(err?.message || 'Failed to save settings to database.');
    } finally {
      setSaving(false);
    }
  };

  const parsedPopupChanges = popupChangesText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8);

  const handlePreviewPopup = () => {
    const todayLabel = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    triggerReleasePopupPreview({
      id: `preview-${Date.now()}`,
      versionLabel: popupVersion.trim() || 'Platform Update',
      dateLabel: todayLabel,
      title: popupTitle.trim() || 'What’s New on Sricore Solutions',
      summary: popupSummary.trim() || 'Summary of the latest changes on the platform.',
      changes: (parsedPopupChanges.length
        ? parsedPopupChanges
        : ['Platform improvements and updates are now live.']
      ).map((line) => {
        const splitIdx = line.indexOf(' — ');
        if (splitIdx > 0) {
          return {
            title: line.slice(0, splitIdx).trim(),
            description: line.slice(splitIdx + 3).trim(),
          };
        }
        return { title: line, description: '' };
      }),
      ctaLabel: popupCtaLabel.trim() || undefined,
      ctaUrl: popupCtaUrl.trim() || undefined,
    });
  };

  const handlePublishUpdatePopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedAdmin) return;
    if (popupEnabled && (!popupTitle.trim() || parsedPopupChanges.length === 0)) {
      setPopupStatus({
        type: 'error',
        message: 'Please provide a popup title and at least one change line before publishing.',
      });
      return;
    }

    setSavingPopup(true);
    setPopupStatus(null);
    try {
      const todayLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const releaseId = `live-${Date.now()}`;
      const ok = await saveWebsiteSettings(
        {
          releasePopup: {
            id: releaseId,
            enabled: popupEnabled,
            versionLabel: popupVersion.trim() || 'Platform Update',
            dateLabel: todayLabel,
            title: popupTitle.trim() || 'What’s New on Sricore Solutions',
            summary: popupSummary.trim(),
            changes: parsedPopupChanges,
            ctaLabel: popupCtaLabel.trim() || undefined,
            ctaUrl: popupCtaUrl.trim() || undefined,
          },
        },
        currentUser?.uid
      );

      if (!ok) {
        setPopupStatus({
          type: 'error',
          message:
            'Only the verified site owner account can publish live site-wide update popups.',
        });
      } else {
        if (currentUser) {
          await logActivity(
            'PUBLISH_RELEASE_POPUP',
            currentUser.uid,
            releaseId,
            'system',
            `Published live update popup: ${popupTitle.trim()}`
          );
        }
        setPopupStatus({
          type: 'success',
          message: popupEnabled
            ? 'New update popup published. Visitors and users will see it once on their current page.'
            : 'Live update popup disabled.',
        });
      }
    } catch (err: any) {
      setPopupStatus({
        type: 'error',
        message: err?.message || 'Failed to publish update popup.',
      });
    } finally {
      setSavingPopup(false);
    }
  };

  if (!isAuthorizedAdmin) {
    return (
      <div className="max-w-xl mx-auto mt-12 p-6 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-2xl text-center space-y-3 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Administrator Access Required
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Organization and billing settings can only be viewed or modified by a verified Administrator
          account.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Company & Billing Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Configure organization identity, tax registration, UPI QR payment channels, bank wire
            details, and invoice terms
          </p>
        </div>
        <Link
          to="/admin/permissions"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors shrink-0"
        >
          <KeyRound className="w-3.5 h-3.5 text-amber-500" />
          <span>Role Permissions</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
        </Link>
      </div>

      {success && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 rounded-xl flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Organization and billing settings saved and synced to Firestore.</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-800 dark:text-red-300 rounded-xl flex items-center gap-2 text-sm">
          <span>{errorMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading company & billing settings...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Company Profile */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Building className="w-4 h-4 text-blue-600" />
              Company Identity
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Company Legal Name
                </label>
                <Input
                  value={settings.companyName || ''}
                  onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tax / GSTIN ID
                </label>
                <Input
                  placeholder="Optional GSTIN / Tax ID"
                  value={settings.taxId || ''}
                  onChange={(e) => setSettings({ ...settings, taxId: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Official Contact Email
                </label>
                <Input
                  type="email"
                  value={settings.email || ''}
                  onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <Input
                  value={settings.phone || ''}
                  onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Registered Office Address
                </label>
                <Input
                  value={settings.address || ''}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* UPI QR Payment Settings */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <QrCode className="w-4 h-4 text-blue-600" />
              UPI Direct QR Code & Banking Configuration
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  UPI ID / VPA *
                </label>
                <Input
                  required
                  placeholder="e.g. sricoresolutions@okhdfcbank"
                  value={settings.upiId || ''}
                  onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                  className="font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payee Name on UPI
                </label>
                <Input
                  placeholder="e.g. Sricore Solutions"
                  value={settings.upiName || ''}
                  onChange={(e) => setSettings({ ...settings, upiName: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Custom Static QR Image URL (Optional)
                </label>
                <Input
                  placeholder="Leave blank to dynamically encode invoice amounts automatically"
                  value={settings.qrCodeUrl || ''}
                  onChange={(e) => setSettings({ ...settings, qrCodeUrl: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Bank Name
                </label>
                <Input
                  placeholder="e.g. HDFC Bank"
                  value={settings.bankName || ''}
                  onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Account Holder Name
                </label>
                <Input
                  placeholder="e.g. Sricore Solutions"
                  value={settings.accountHolderName || ''}
                  onChange={(e) => setSettings({ ...settings, accountHolderName: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Account Number
                </label>
                <Input
                  placeholder="Bank account number for NEFT / IMPS"
                  value={settings.accountNumber || ''}
                  onChange={(e) => setSettings({ ...settings, accountNumber: e.target.value })}
                  className="font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  IFSC Code
                </label>
                <Input
                  placeholder="e.g. HDFC0001234"
                  value={settings.ifscCode || ''}
                  onChange={(e) => setSettings({ ...settings, ifscCode: e.target.value })}
                  className="font-mono text-sm uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Additional Bank Wire Instructions (NEFT / RTGS)
                </label>
                <textarea
                  rows={3}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  value={settings.bankDetails || ''}
                  onChange={(e) => setSettings({ ...settings, bankDetails: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Invoice & Billing Terms */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <FileText className="w-4 h-4 text-blue-600" />
              Default Invoice Terms & Conditions
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Footer Terms Printed on Generated PDF Invoices
              </label>
              <textarea
                rows={3}
                className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                value={settings.termsAndConditions || ''}
                onChange={(e) => setSettings({ ...settings, termsAndConditions: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" isLoading={saving} className="flex items-center gap-2 px-6">
              <Save className="w-4 h-4" />
              Save Company & Billing Settings
            </Button>
          </div>
        </form>
      )}

      {/* Live "What's New" Update Popup Publisher */}
      <form
        onSubmit={handlePublishUpdatePopup}
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-500" />
              In-Page &ldquo;What&apos;s New&rdquo; Update Popup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Publish a new change summary to display once on every visitor and user&apos;s current
              page.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={popupEnabled}
              onChange={(e) => setPopupEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
            />
            <span>Enable live override</span>
          </label>
        </div>

        {popupStatus && (
          <div
            className={`p-3 rounded-lg border text-xs font-medium ${
              popupStatus.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
            }`}
          >
            {popupStatus.message}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Release Label
            </label>
            <Input
              placeholder="e.g. Release 2026.12"
              value={popupVersion}
              onChange={(e) => setPopupVersion(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Popup Headline
            </label>
            <Input
              placeholder="e.g. What's New on Sricore Solutions"
              value={popupTitle}
              onChange={(e) => setPopupTitle(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Short Summary
            </label>
            <Input
              placeholder="One-line overview of this update"
              value={popupSummary}
              onChange={(e) => setPopupSummary(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Changes List (one change per line; optionally use &ldquo;Title — Description&rdquo;)
            </label>
            <textarea
              rows={4}
              className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              value={popupChangesText}
              onChange={(e) => setPopupChangesText(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Optional Action Link Label
            </label>
            <Input
              placeholder="e.g. Explore Engineering Blog"
              value={popupCtaLabel}
              onChange={(e) => setPopupCtaLabel(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Optional Action Link Path
            </label>
            <Input
              placeholder="e.g. /blog or /careers"
              value={popupCtaUrl}
              onChange={(e) => setPopupCtaUrl(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={handlePreviewPopup}
            className="flex items-center gap-1.5"
          >
            <Eye className="w-4 h-4" />
            Preview Popup
          </Button>
          <Button type="submit" isLoading={savingPopup} className="flex items-center gap-1.5">
            <Save className="w-4 h-4" />
            Publish Update Popup
          </Button>
        </div>
      </form>
    </div>
  );
}
