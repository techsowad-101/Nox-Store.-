import React from 'react';
import { Download, RefreshCw, Star } from 'lucide-react';
import type { ActiveDownloadState, AppListing, InstalledAppRecord } from '../types/store';
import { formatBytes } from '../lib/apkDownloader';
import { AppIcon } from './AppArtwork';

interface AppCardProps {
  app: AppListing;
  installed?: InstalledAppRecord;
  downloadState?: ActiveDownloadState;
  onSelect: (app: AppListing) => void;
  onAction: (app: AppListing) => void;
  variant?: 'grid' | 'compact';
}

export function AppCard({
  app,
  installed,
  downloadState,
  onSelect,
  onAction,
  variant = 'grid',
}: AppCardProps) {
  const hasUpdate = Boolean(installed && app.latestVersionCode > installed.installedVersionCode);
  const isInstalledCurrent = Boolean(
    installed && app.latestVersionCode <= installed.installedVersionCode
  );
  const isDownloading =
    downloadState?.status === 'downloading' || downloadState?.status === 'verifying';
  const progressPct =
    downloadState && downloadState.totalBytes > 0
      ? Math.min(100, Math.round((downloadState.receivedBytes / downloadState.totalBytes) * 100))
      : 0;

  return (
    <div className="group flex flex-col justify-between rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#121216] p-4 transition-transform duration-200 hover:-translate-y-0.5 hover:border-violet-500/40">
      <button
        type="button"
        onClick={() => onSelect(app)}
        className="flex items-start gap-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-xl"
      >
        <AppIcon
          src={app.iconAssetUrl}
          name={app.name}
          sizeClass={variant === 'compact' ? 'w-12 h-12' : 'w-16 h-16'}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate font-display">
              {app.name}
            </h3>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
            {app.developerName}
            <span aria-hidden="true"> · </span>
            {app.category}
          </p>
          {variant === 'grid' && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-snug pt-0.5">
              {app.summary}
            </p>
          )}
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums pt-1">
            <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 font-medium">
              <Star className="w-3.5 h-3.5 fill-violet-500 text-violet-500" />
              {app.ratingCount > 0 ? app.ratingAvg.toFixed(1) : 'New'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(app.apkSizeBytes)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">v{app.latestVersionName}</span>
          </div>
        </div>
      </button>

      <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-3">
        <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
          {app.downloadCount.toLocaleString()} downloads
        </span>
        <button
          type="button"
          onClick={() => onAction(app)}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
            hasUpdate
              ? 'bg-violet-600 hover:bg-violet-500 text-white'
              : isInstalledCurrent
              ? 'bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200'
              : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-white'
          }`}
        >
          {isDownloading ? (
            <span className="tabular-nums">
              {downloadState?.status === 'verifying' ? 'Verifying...' : `${progressPct}%`}
            </span>
          ) : hasUpdate ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              Update
            </>
          ) : isInstalledCurrent ? (
            <>
              <Download className="w-3.5 h-3.5" />
              Reinstall
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" />
              Install
            </>
          )}
        </button>
      </div>
    </div>
  );
}
