import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ActiveDownloadState,
  AppListing,
  AppReviewRecord,
  AppVersionRecord,
  InstalledAppRecord,
} from '../types/store';
import {
  fetchAppVersions,
  submitAppReview,
  subscribeAppReviews,
} from '../services/storeService';
import { formatBytes } from '../lib/apkDownloader';
import { AppIcon, MediaFrame } from './AppArtwork';

interface AppDetailSheetProps {
  app: AppListing;
  user: User | null;
  installed?: InstalledAppRecord;
  downloadState?: ActiveDownloadState;
  onClose: () => void;
  onInstallOrUpdate: (app: AppListing, resume?: boolean) => void;
  onPauseDownload: (appId: string) => void;
  onCancelDownload: (appId: string) => void;
  onRequestSignIn: () => void;
}

export function AppDetailSheet({
  app,
  user,
  installed,
  downloadState,
  onClose,
  onInstallOrUpdate,
  onPauseDownload,
  onCancelDownload,
  onRequestSignIn,
}: AppDetailSheetProps) {
  const [versions, setVersions] = useState<AppVersionRecord[]>([]);
  const [reviews, setReviews] = useState<AppReviewRecord[]>([]);
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [commentInput, setCommentInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');

  useEffect(() => {
    let mounted = true;
    fetchAppVersions(app.id)
      .then((list) => {
        if (mounted) setVersions(list);
      })
      .catch(() => {
        if (mounted) setVersions([]);
      });
    const unsub = subscribeAppReviews(app.id, (items) => {
      if (mounted) setReviews(items);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, [app.id]);

  const hasUpdate = Boolean(installed && app.latestVersionCode > installed.installedVersionCode);
  const isInstalledCurrent = Boolean(
    installed && app.latestVersionCode <= installed.installedVersionCode
  );
  const isDownloading = downloadState?.status === 'downloading';
  const isPaused = downloadState?.status === 'paused';
  const isVerifying = downloadState?.status === 'verifying';
  const isFailed = downloadState?.status === 'failed';
  const progressPct =
    downloadState && downloadState.totalBytes > 0
      ? Math.min(100, Math.round((downloadState.receivedBytes / downloadState.totalBytes) * 100))
      : 0;

  const updatedLabel = new Date(app.updatedAtMs).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    setReviewError('');
    setReviewSuccess('');
    if (!user) {
      onRequestSignIn();
      return;
    }
    if (commentInput.trim().length < 2) {
      setReviewError('Please enter at least 2 characters for your review.');
      return;
    }
    setSubmittingReview(true);
    try {
      await submitAppReview({
        user,
        appId: app.id,
        rating: ratingInput,
        comment: commentInput,
      });
      setCommentInput('');
      setReviewSuccess('Review published.');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to save review.');
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-detail-title"
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100">
        {/* Sticky modal header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-4 bg-white/90 dark:bg-[#111115]/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-3 min-w-0">
            <AppIcon src={app.iconAssetUrl} name={app.name} sizeClass="w-10 h-10" roundedClass="rounded-xl" />
            <div className="min-w-0">
              <h2 id="app-detail-title" className="text-base font-semibold truncate font-display">
                {app.name}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {app.developerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-8">
          {/* Top Overview Module */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <AppIcon src={app.iconAssetUrl} name={app.name} sizeClass="w-20 h-20" />
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold tracking-tight font-display">{app.name}</h1>
                <p className="text-sm font-medium text-violet-600 dark:text-violet-400">
                  {app.developerName}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                  {app.packageName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {isDownloading || isVerifying ? (
                <>
                  <div className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium tabular-nums">
                    {isVerifying
                      ? 'Verifying SHA-256...'
                      : `${progressPct}% · ${formatBytes(downloadState?.receivedBytes || 0)} / ${formatBytes(downloadState?.totalBytes || app.apkSizeBytes)}`}
                  </div>
                  {isDownloading && (
                    <button
                      type="button"
                      onClick={() => onPauseDownload(app.id)}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Pause className="w-4 h-4" />
                      Pause
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCancelDownload(app.id)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                </>
              ) : isPaused ? (
                <>
                  <button
                    type="button"
                    onClick={() => onInstallOrUpdate(app, true)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    Resume ({progressPct}%)
                  </button>
                  <button
                    type="button"
                    onClick={() => onCancelDownload(app.id)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium"
                  >
                    Cancel
                  </button>
                </>
              ) : isFailed ? (
                <button
                  type="button"
                  onClick={() => onInstallOrUpdate(app, false)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry Download
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onInstallOrUpdate(app, false)}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  {hasUpdate ? (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      Update to v{app.latestVersionName}
                    </>
                  ) : isInstalledCurrent ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Installed (Download APK)
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Install APK
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {downloadState?.errorMessage && (
            <p className="text-sm text-red-500 font-medium">{downloadState.errorMessage}</p>
          )}

          {/* Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-zinc-200 dark:border-zinc-800">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Rating</div>
              <div className="mt-1 text-lg font-semibold tabular-nums flex items-center gap-1.5">
                <span>{app.ratingCount > 0 ? app.ratingAvg.toFixed(1) : '—'}</span>
                <Star className="w-4 h-4 fill-violet-500 text-violet-500" />
                <span className="text-xs font-normal text-zinc-500">({app.ratingCount})</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Downloads</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">
                {app.downloadCount.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">App Size</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">
                {formatBytes(app.apkSizeBytes)}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Version & Updated</div>
              <div className="mt-1 text-sm font-semibold tabular-nums font-mono">
                v{app.latestVersionName} ({app.latestVersionCode})
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">{updatedLabel}</div>
            </div>
          </div>

          {/* Screenshots Gallery */}
          {app.screenshotUrls.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-base font-semibold font-display">Screenshots</h3>
              <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                {app.screenshotUrls.map((url, idx) => (
                  <MediaFrame
                    key={`${url}-${idx}`}
                    src={url}
                    alt={`${app.name} screenshot ${idx + 1}`}
                    className="h-56 w-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 object-cover shrink-0"
                  />
                ))}
              </div>
            </section>
          )}

          {/* About & What's New */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="space-y-2.5">
              <h3 className="text-base font-semibold font-display">About this app</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                {app.description}
              </p>
            </section>

            <section className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-base font-semibold font-display">What&apos;s new</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                  {app.whatsNew || 'Initial release on NOX STORE.'}
                </p>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  <ShieldCheck className="w-4 h-4 text-violet-500" />
                  <span>SHA-256 Package Verification</span>
                </div>
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 break-all">
                  {app.apkSha256}
                </p>
                {installed && (
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                    Installed on your account: v{installed.installedVersionName} (code{' '}
                    {installed.installedVersionCode})
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Version History */}
          {versions.length > 0 && (
            <section className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <h3 className="text-base font-semibold font-display">Release history</h3>
              <div className="space-y-2">
                {versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5 border-b border-zinc-100 dark:border-zinc-800/70 last:border-0 text-sm"
                  >
                    <div>
                      <span className="font-mono font-semibold">
                        v{ver.versionName} (build {ver.versionCode})
                      </span>
                      <span className="mx-2 text-zinc-400">·</span>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {formatBytes(ver.apkSizeBytes)}
                      </span>
                      {ver.changelog && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                          {ver.changelog}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                      {new Date(ver.createdAtMs).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Ratings & Reviews */}
          <section className="space-y-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <h3 className="text-base font-semibold font-display">Ratings & reviews</h3>

            <form onSubmit={handleReviewSubmit} className="space-y-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 p-4 border border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-medium">Rate {app.name}</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRatingInput(star)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= ratingInput
                            ? 'fill-violet-500 text-violet-500'
                            : 'text-zinc-400'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder={
                  user
                    ? 'Share your experience with this application...'
                    : 'Sign in with Google to write a review.'
                }
                rows={2}
                maxLength={1000}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#09090B] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              {reviewError && <p className="text-xs text-red-500">{reviewError}</p>}
              {reviewSuccess && <p className="text-xs text-emerald-500">{reviewSuccess}</p>}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-violet-600 hover:bg-zinc-800 dark:hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {user ? (submittingReview ? 'Submitting...' : 'Submit Review') : 'Sign in to Review'}
                </button>
              </div>
            </form>

            {reviews.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                No reviews yet. Be the first to review {app.name}.
              </p>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="py-3 border-b border-zinc-100 dark:border-zinc-800/80 last:border-0 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{rev.authorName}</span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {new Date(rev.updatedAtMs).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= rev.rating
                              ? 'fill-violet-500 text-violet-500'
                              : 'text-zinc-300 dark:text-zinc-700'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
