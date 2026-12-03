import type { ActiveDownloadState } from '../types/store';

interface DownloadSession {
  chunks: Uint8Array[];
  receivedBytes: number;
  totalBytes: number;
  abortController: AbortController | null;
  paused: boolean;
  cancelled: boolean;
}

const activeSessions = new Map<string, DownloadSession>();

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export async function startOrResumeApkDownload(
  params: {
    appId: string;
    appName: string;
    packageName: string;
    versionName: string;
    versionCode: number;
    fileId: string;
    fileName: string;
    expectedSha256: string;
    totalBytes: number;
    isResume?: boolean;
  },
  onProgress: (state: ActiveDownloadState) => void,
  onVerifiedComplete: (verifiedSha256: string) => Promise<void>
): Promise<void> {
  const existing = activeSessions.get(params.appId);
  const session: DownloadSession =
    params.isResume && existing
      ? existing
      : {
          chunks: [],
          receivedBytes: 0,
          totalBytes: params.totalBytes,
          abortController: null,
          paused: false,
          cancelled: false,
        };

  session.paused = false;
  session.cancelled = false;
  session.abortController = new AbortController();
  activeSessions.set(params.appId, session);

  const emit = (status: ActiveDownloadState['status'], errorMessage?: string) => {
    onProgress({
      appId: params.appId,
      appName: params.appName,
      packageName: params.packageName,
      versionName: params.versionName,
      versionCode: params.versionCode,
      fileId: params.fileId,
      fileName: params.fileName,
      expectedSha256: params.expectedSha256,
      totalBytes: session.totalBytes,
      receivedBytes: session.receivedBytes,
      status,
      errorMessage,
    });
  };

  emit('downloading');

  try {
    const headers: HeadersInit = {};
    if (session.receivedBytes > 0) {
      headers['Range'] = `bytes=${session.receivedBytes}-`;
    }

    const response = await fetch(`/api/download/${encodeURIComponent(params.fileId)}`, {
      headers,
      signal: session.abortController.signal,
    });

    if (!response.ok && response.status !== 206) {
      throw new Error(`Server returned status ${response.status}`);
    }

    if (response.status === 200 && session.receivedBytes > 0) {
      // Server sent full content; reset buffer
      session.chunks = [];
      session.receivedBytes = 0;
    }

    const contentLengthHeader = response.headers.get('Content-Length');
    if (contentLengthHeader) {
      const len = Number(contentLengthHeader);
      if (Number.isFinite(len) && len > 0) {
        session.totalBytes =
          response.status === 206 ? session.receivedBytes + len : len;
      }
    }

    if (!response.body) {
      throw new Error('Readable stream is unavailable.');
    }

    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        session.chunks.push(value);
        session.receivedBytes += value.byteLength;
        emit('downloading');
      }
    }

    emit('verifying');

    // Assemble buffer for SHA-256 verification
    const totalLength = session.chunks.reduce((acc, c) => acc + c.byteLength, 0);
    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of session.chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const actualSha256 = await computeSha256Hex(merged.buffer);
    if (actualSha256.toLowerCase() !== params.expectedSha256.toLowerCase()) {
      activeSessions.delete(params.appId);
      emit('failed', 'SHA-256 integrity verification failed. Please retry.');
      return;
    }

    // Trigger real APK download save
    const blob = new Blob([merged], { type: 'application/vnd.android.package-archive' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = params.fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

    await onVerifiedComplete(actualSha256);
    activeSessions.delete(params.appId);
    emit('completed');
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (session.cancelled) {
        activeSessions.delete(params.appId);
        emit('cancelled');
      } else if (session.paused) {
        emit('paused');
      }
      return;
    }

    const message = err instanceof Error ? err.message : 'Download interrupted.';
    emit('failed', message);
  }
}

export function pauseApkDownload(appId: string): void {
  const session = activeSessions.get(appId);
  if (session?.abortController) {
    session.paused = true;
    session.abortController.abort();
  }
}

export function cancelApkDownload(appId: string): void {
  const session = activeSessions.get(appId);
  if (session?.abortController) {
    session.cancelled = true;
    session.abortController.abort();
  } else {
    activeSessions.delete(appId);
  }
}
