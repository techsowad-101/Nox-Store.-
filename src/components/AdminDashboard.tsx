import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  APP_CATEGORIES,
  type AppCategory,
  type AppListing,
} from '../types/store';
import {
  publishAppUpdate,
  publishNewApp,
  removeAppListing,
  subscribeAdminAllApps,
  updateAppMetadata,
} from '../services/storeService';
import { formatBytes } from '../lib/apkDownloader';
import { AppIcon } from './AppArtwork';

interface AdminDashboardProps {
  adminUser: User;
  onExit: () => void;
}

interface UploadedApkInfo {
  fileId: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
}

export function AdminDashboard({ adminUser, onExit }: AdminDashboardProps) {
  const [apps, setApps] = useState<AppListing[]>([]);
  const [mode, setMode] = useState<'list' | 'publish' | 'edit' | 'update'>('list');
  const [selectedApp, setSelectedApp] = useState<AppListing | null>(null);

  // Publish / Edit Form State
  const [name, setName] = useState('');
  const [packageName, setPackageName] = useState('com.sowad.');
  const [developerName, setDeveloperName] = useState('NOX Studio');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<AppCategory>('Tools');
  const [versionName, setVersionName] = useState('1.0.0');
  const [versionCode, setVersionCode] = useState<number>(1);
  const [whatsNew, setWhatsNew] = useState('');
  const [featured, setFeatured] = useState(false);
  const [recommended, setRecommended] = useState(true);
  const [iconUrl, setIconUrl] = useState('');
  const [screenshotUrls, setScreenshotUrls] = useState<string[]>([]);
  const [uploadedApk, setUploadedApk] = useState<UploadedApkInfo | null>(null);

  const [uploadingApk, setUploadingApk] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    const unsub = subscribeAdminAllApps(
      (list) => setApps(list),
      (err) => setFeedback({ type: 'error', text: err.message })
    );
    return () => unsub();
  }, []);

  function resetForm() {
    setName('');
    setPackageName('com.sowad.');
    setDeveloperName('NOX Studio');
    setSummary('');
    setDescription('');
    setCategory('Tools');
    setVersionName('1.0.0');
    setVersionCode(1);
    setWhatsNew('');
    setFeatured(false);
    setRecommended(true);
    setIconUrl('');
    setScreenshotUrls([]);
    setUploadedApk(null);
    setFeedback(null);
  }

  async function handleApkFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploadingApk(true);
    try {
      const token = await adminUser.getIdToken();
      const formData = new FormData();
      formData.append('apk', file);
      const res = await fetch('/api/admin/upload-apk', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to upload APK.');
      }
      setUploadedApk(data as UploadedApkInfo);
      setFeedback({ type: 'success', text: `APK uploaded (${formatBytes(data.sizeBytes)}).` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'APK upload failed.' });
    } finally {
      setUploadingApk(false);
    }
  }

  async function handleIconUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMedia(true);
    setFeedback(null);
    try {
      const token = await adminUser.getIdToken();
      const formData = new FormData();
      formData.append('asset', file);
      const res = await fetch('/api/admin/upload-asset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Icon upload failed.');
      setIconUrl(data.url);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Icon upload failed.' });
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleScreenshotsUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).slice(0, 8 - screenshotUrls.length);
    if (files.length === 0) return;
    setUploadingMedia(true);
    setFeedback(null);
    try {
      const token = await adminUser.getIdToken();
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('asset', file);
        const res = await fetch('/api/admin/upload-asset', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Screenshot upload failed.');
        uploadedUrls.push(data.url);
      }
      setScreenshotUrls((prev) => [...prev, ...uploadedUrls].slice(0, 8));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Screenshot upload failed.',
      });
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handlePublishSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!uploadedApk) {
      setFeedback({ type: 'error', text: 'Please upload a valid .apk package file first.' });
      return;
    }
    if (!iconUrl) {
      setFeedback({ type: 'error', text: 'Please upload an app icon image.' });
      return;
    }
    setSubmitting(true);
    try {
      await publishNewApp({
        adminUser,
        name,
        packageName,
        developerName,
        summary,
        description,
        category,
        iconAssetUrl: iconUrl,
        screenshotUrls,
        versionName,
        versionCode,
        apkFileId: uploadedApk.fileId,
        apkFileName: uploadedApk.fileName,
        apkSizeBytes: uploadedApk.sizeBytes,
        apkSha256: uploadedApk.sha256,
        whatsNew: whatsNew || 'Initial release on NOX STORE.',
        featured,
        recommended,
      });
      resetForm();
      setMode('list');
      setFeedback({ type: 'success', text: 'Application published to NOX STORE.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to publish application.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedApp) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await updateAppMetadata(selectedApp.id, {
        name,
        summary,
        description,
        category,
        iconAssetUrl: iconUrl,
        screenshotUrls,
        featured,
        recommended,
      });
      setMode('list');
      setSelectedApp(null);
      setFeedback({ type: 'success', text: 'Application updated.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePublishUpdateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedApp || !uploadedApk) {
      setFeedback({ type: 'error', text: 'Upload the updated .apk file first.' });
      return;
    }
    if (versionCode <= selectedApp.latestVersionCode) {
      setFeedback({
        type: 'error',
        text: `New version code must be greater than current (${selectedApp.latestVersionCode}).`,
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await publishAppUpdate({
        adminUser,
        app: selectedApp,
        versionName,
        versionCode,
        apkFileId: uploadedApk.fileId,
        apkFileName: uploadedApk.fileName,
        apkSizeBytes: uploadedApk.sizeBytes,
        apkSha256: uploadedApk.sha256,
        changelog: whatsNew,
      });
      setMode('list');
      setSelectedApp(null);
      resetForm();
      setFeedback({ type: 'success', text: 'New version update published.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to publish update.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(app: AppListing) {
    setSelectedApp(app);
    setName(app.name);
    setPackageName(app.packageName);
    setDeveloperName(app.developerName);
    setSummary(app.summary);
    setDescription(app.description);
    setCategory(app.category);
    setIconUrl(app.iconAssetUrl);
    setScreenshotUrls(app.screenshotUrls);
    setFeatured(app.featured);
    setRecommended(app.recommended);
    setFeedback(null);
    setMode('edit');
  }

  function startUpdate(app: AppListing) {
    setSelectedApp(app);
    setVersionCode(app.latestVersionCode + 1);
    setVersionName('');
    setWhatsNew('');
    setUploadedApk(null);
    setFeedback(null);
    setMode('update');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={mode === 'list' ? onExit : () => setMode('list')}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm font-medium inline-flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="w-4 h-4" />
            {mode === 'list' ? 'Return to Store' : 'Back to Catalog'}
          </button>
          <div>
            <h1 className="text-xl font-bold font-display">Store Publishing Console</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Manage NOX STORE applications, APK releases, and featured placements
            </p>
          </div>
        </div>

        {mode === 'list' && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setMode('publish');
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Publish Application
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-medium border ${
            feedback.type === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-500'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {mode === 'list' && (
        <div className="space-y-3">
          {apps.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center space-y-3">
              <p className="text-base font-medium">No applications published yet</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Upload your first signed Android APK package to publish it to NOX STORE.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216]">
              {apps.map((app) => (
                <div
                  key={app.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AppIcon src={app.iconAssetUrl} name={app.name} sizeClass="w-12 h-12" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold truncate">{app.name}</h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono truncate">
                        {app.packageName} · v{app.latestVersionName} ({app.latestVersionCode}) ·{' '}
                        {formatBytes(app.apkSizeBytes)}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {app.category} · {app.downloadCount.toLocaleString()} downloads
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateAppMetadata(app.id, { featured: !app.featured })}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border ${
                        app.featured
                          ? 'border-violet-500 bg-violet-600/15 text-violet-400'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      {app.featured ? 'Featured' : 'Feature'}
                    </button>

                    <button
                      type="button"
                      onClick={() => startUpdate(app)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Publish Update
                    </button>

                    <button
                      type="button"
                      onClick={() => startEdit(app)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => removeAppListing(adminUser, app)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-red-500/30 text-red-500 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(mode === 'publish' || mode === 'edit') && (
        <form
          onSubmit={mode === 'publish' ? handlePublishSubmit : handleEditSubmit}
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] p-6 space-y-6"
        >
          <h2 className="text-lg font-semibold font-display">
            {mode === 'publish' ? 'Publish New Android Application' : `Edit ${selectedApp?.name}`}
          </h2>

          {mode === 'publish' && (
            <div className="space-y-2">
              <label className="block text-sm font-medium">Android Package (.apk)</label>
              <label className="flex items-center justify-between gap-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 cursor-pointer hover:border-violet-500">
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    {uploadingApk
                      ? 'Uploading & computing SHA-256...'
                      : uploadedApk
                      ? `${uploadedApk.fileName} (${formatBytes(uploadedApk.sizeBytes)})`
                      : 'Select signed .apk file'}
                  </p>
                  {uploadedApk && (
                    <p className="text-xs font-mono text-zinc-500 break-all">
                      SHA-256: {uploadedApk.sha256}
                    </p>
                  )}
                </div>
                <Upload className="w-5 h-5 text-violet-500 shrink-0" />
                <input
                  type="file"
                  accept=".apk,application/vnd.android.package-archive"
                  onChange={handleApkFileChange}
                  className="hidden"
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                App Name
              </label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Package Name
              </label>
              <input
                required
                disabled={mode === 'edit'}
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                pattern="^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$"
                placeholder="com.sowad.myapp"
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm font-mono disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Developer Name
              </label>
              <input
                required
                value={developerName}
                onChange={(e) => setDeveloperName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AppCategory)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm"
              >
                {APP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {mode === 'publish' && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Version Name
                  </label>
                  <input
                    required
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    placeholder="1.0.0"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Version Code
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={versionCode}
                    onChange={(e) => setVersionCode(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Short Summary
            </label>
            <input
              required
              minLength={4}
              maxLength={160}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Full Description
            </label>
            <textarea
              required
              minLength={10}
              maxLength={4000}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm"
            />
          </div>

          {mode === 'publish' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                What&apos;s New / Initial Changelog
              </label>
              <textarea
                rows={2}
                maxLength={2000}
                value={whatsNew}
                onChange={(e) => setWhatsNew(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                App Icon (PNG / JPEG / WebP)
              </label>
              <div className="flex items-center gap-3">
                {iconUrl && <AppIcon src={iconUrl} name={name || 'App'} sizeClass="w-12 h-12" />}
                <label className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-2">
                  <Upload className="w-4 h-4" />
                  {uploadingMedia ? 'Uploading...' : iconUrl ? 'Replace Icon' : 'Upload Icon'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleIconUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Screenshots ({screenshotUrls.length}/8)
              </label>
              <label className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-2">
                <Upload className="w-4 h-4" />
                Add Screenshots
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleScreenshotsUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="rounded border-zinc-400 text-violet-600"
              />
              Featured Application
            </label>
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={recommended}
                onChange={(e) => setRecommended(e.target.checked)}
                className="rounded border-zinc-400 text-violet-600"
              />
              Recommended App
            </label>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingApk || uploadingMedia}
              className="min-h-[44px] px-6 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold disabled:opacity-50"
            >
              {submitting
                ? 'Saving...'
                : mode === 'publish'
                ? 'Publish Application'
                : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {mode === 'update' && selectedApp && (
        <form
          onSubmit={handlePublishUpdateSubmit}
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121216] p-6 space-y-5"
        >
          <h2 className="text-lg font-semibold font-display">
            Publish Update for {selectedApp.name}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
            Current version: v{selectedApp.latestVersionName} (code {selectedApp.latestVersionCode})
          </p>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 cursor-pointer hover:border-violet-500">
            <div>
              <p className="text-sm font-medium">
                {uploadingApk
                  ? 'Uploading & computing SHA-256...'
                  : uploadedApk
                  ? `${uploadedApk.fileName} (${formatBytes(uploadedApk.sizeBytes)})`
                  : 'Select new signed .apk release'}
              </p>
              {uploadedApk && (
                <p className="text-xs font-mono text-zinc-500 break-all">
                  SHA-256: {uploadedApk.sha256}
                </p>
              )}
            </div>
            <Upload className="w-5 h-5 text-violet-500 shrink-0" />
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              onChange={handleApkFileChange}
              className="hidden"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                New Version Name
              </label>
              <input
                required
                placeholder="1.1.0"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                New Version Code
              </label>
              <input
                required
                type="number"
                min={selectedApp.latestVersionCode + 1}
                value={versionCode}
                onChange={(e) => setVersionCode(Number(e.target.value))}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Release Changelog (What&apos;s New)
            </label>
            <textarea
              required
              rows={3}
              value={whatsNew}
              onChange={(e) => setWhatsNew(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090B] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingApk}
              className="min-h-[44px] px-6 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Update'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
