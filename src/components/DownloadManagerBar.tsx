import React from 'react';
import { CheckCircle2, Pause, Play, RefreshCw, X } from 'lucide-react';
import type { ActiveDownloadState } from '../types/store';
import { formatBytes } from '../lib/apkDownloader';

interface DownloadManagerBarProps {
  downloads: ActiveDownloadState[];
  onPause: (appId: string) => void;
  onResume: (appId: string) => void;
  onRetry: (appId: string) => void;
  onCancel: (appId: string) => void;
  onDismiss: (appId: string) => void;
}

export function DownloadManagerBar({
  downloads,
  onPause,
  onResume,
  onRetry,
  onCancel,
  onDismiss,
}: DownloadManagerBarProps) {
  if (downloads.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:w-96 z-40 space-y-2"
      aria-live="polite"
    >
      {downloads.map((dl) => {
        const pct =
          dl.totalBytes > 0
            ? Math.min(100, Math.round((dl.receivedBytes / dl.totalBytes) * 100))
            : 0;

        return (
          <div
            key={dl.appId}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#141418]/95 backdrop-blur-md p-4 shadow-xl space-y-2.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate text-zinc-900 dark:text-zinc-100">
                  {dl.appName} <span className="font-mono text-xs text-zinc-500">v{dl.versionName}</span>
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {dl.status === 'verifying'
                    ? 'Verifying SHA-256 checksum...'
                    : dl.status === 'completed'
                    ? 'Verified & saved to device'
                    : dl.status === 'failed'
                    ? dl.errorMessage || 'Download failed'
                    : dl.status === 'paused'
                    ? `Paused at ${pct}%`
                    : `${formatBytes(dl.receivedBytes)} of ${formatBytes(dl.totalBytes)} (${pct}%)`}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {dl.status === 'downloading' && (
                  <button
                    type="button"
                    onClick={() => onPause(dl.appId)}
                    aria-label="Pause download"
                    className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                  >
                    <Pause className="w-4 h-4" />
                  </button>
                )}
                {dl.status === 'paused' && (
                  <button
                    type="button"
                    onClick={() => onResume(dl.appId)}
                    aria-label="Resume download"
                    className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-violet-500"
                  >
                    <Play className="w-4 h-4" />
                  </button>
                )}
                {dl.status === 'failed' && (
                  <button
                    type="button"
                    onClick={() => onRetry(dl.appId)}
                    aria-label="Retry download"
                    className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-violet-500"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
                {dl.status === 'completed' ? (
                  <button
                    type="button"
                    onClick={() => onDismiss(dl.appId)}
                    aria-label="Dismiss notification"
                    className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-emerald-500"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onCancel(dl.appId)}
                    aria-label="Cancel download"
                    className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {(dl.status === 'downloading' || dl.status === 'paused' || dl.status === 'verifying') && (
              <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-violet-600 transition-all duration-150"
                  style={{ width: `${dl.status === 'verifying' ? 100 : pct}%` }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
