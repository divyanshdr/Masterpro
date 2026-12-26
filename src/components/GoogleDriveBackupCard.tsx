import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  deleteDriveProjectBackup,
  downloadDriveProjectBackup,
  DriveBackupSummary,
  initDriveAuth,
  listDriveProjectBackups,
  signInForGoogleDrive,
  signOutGoogleDrive,
} from '../services/googleDriveAuth.ts';

type ZipMode = 'full' | 'code';

interface UploadResult extends DriveBackupSummary {
  fileCount: number;
}

interface DownloadProgress {
  loaded: number;
  total: number;
  percent: number;
  stage: 'preparing' | 'downloading';
  filesDone?: number;
  filesTotal?: number;
  cached?: boolean;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${Math.round(bytes / 1_000)} KB`;
  return `${bytes} B`;
}

function formatTimestamp(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function GoogleDriveBackupCard() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [backups, setBackups] = useState<DriveBackupSummary[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [backupsError, setBackupsError] = useState<string | null>(null);

  const [zipMode, setZipMode] = useState<ZipMode>('full');
  const [confirmUploadOpen, setConfirmUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [lastUpload, setLastUpload] = useState<UploadResult | null>(null);

  const [pendingDelete, setPendingDelete] = useState<DriveBackupSummary | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingDriveId, setDownloadingDriveId] = useState<string | null>(null);

  const handleAuthExpired = useCallback((message: string) => {
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
    setBackups([]);
    setAuthNotice(message);
  }, []);

  const refreshBackups = useCallback(
    async (accessToken: string) => {
      setLoadingBackups(true);
      setBackupsError(null);
      try {
        const items = await listDriveProjectBackups(accessToken);
        setBackups(items);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          handleAuthExpired('Your Google Drive session expired. Please sign in again.');
          return;
        }
        setBackupsError(err instanceof Error ? err.message : 'Unable to load Drive backups.');
      } finally {
        setLoadingBackups(false);
      }
    },
    [handleAuthExpired],
  );

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        void refreshBackups(accessToken);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsubscribe;
  }, [refreshBackups]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    setUploadError(null);
    try {
      const result = await signInForGoogleDrive();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      await refreshBackups(result.accessToken);
    } catch {
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setConfirmUploadOpen(false);
    setPendingDelete(null);
    setLastUpload(null);
    setUploadError(null);
    setBackups([]);
    await signOutGoogleDrive();
  };

  const retryableStatuses = new Set([429, 502, 503, 504]);

  const formatZipRequestError = (
    status: number,
    serverError: string | undefined,
    fallback: string,
  ): string => {
    if (serverError) return serverError;
    if (status === 429) {
      return 'Rate limit exceeded (429) on the app host. Wait 15–30 seconds and try again, or switch to Code Only for a single quick download.';
    }
    return fallback;
  };

  const fetchWithBackoff = async (
    url: string,
    init: RequestInit,
    maxRetries = 3,
  ): Promise<Response> => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, init);
      if (!retryableStatuses.has(res.status) || attempt >= maxRetries) {
        return res;
      }
      const retryAfter = Number(res.headers.get('retry-after') ?? '');
      const waitMs =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(10_000, Math.max(1000, Math.round(retryAfter * 1000)))
          : 1500 * Math.pow(2, attempt);
      const waitSec = Math.max(1, Math.round(waitMs / 1000));
      setUploadError(`Server temporarily busy (${res.status}). Retrying in ${waitSec}s...`);
      await new Promise((resolve) => window.setTimeout(resolve, waitMs));
      setUploadError(null);
    }
  };

  const handleUploadProjectZip = async () => {
    if (!token || uploading) return;
    setConfirmUploadOpen(false);
    setUploading(true);
    setUploadError(null);
    setLastUpload(null);

    try {
      const res = await fetchWithBackoff('/api/drive/upload-project-zip', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mode: zipMode }),
      });
      if (res.status === 401) {
        handleAuthExpired('Your Google Drive session expired. Please sign in again.');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        file?: UploadResult;
      };
      if (!res.ok || !data.file) {
        throw new Error(
          formatZipRequestError(res.status, data.error, `Upload failed (${res.status}).`),
        );
      }
      setLastUpload(data.file);
      await refreshBackups(token);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not upload the project zip to Google Drive.',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadProjectZip = async () => {
    if (!token || downloadingZip || uploading) return;
    setDownloadingZip(true);
    setUploadError(null);
    setDownloadProgress({ loaded: 0, total: 0, percent: 0, stage: 'preparing' });

    let exportId: string | null = null;
    try {
      const prepRes = await fetchWithBackoff('/api/drive/prepare-project-zip', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mode: zipMode }),
      });
      if (prepRes.status === 401) {
        handleAuthExpired('Your Google Drive session expired. Please sign in again.');
        return;
      }
      let statusData = (await prepRes.json().catch(() => ({}))) as {
        error?: string;
        exportId?: string;
        status?: 'building' | 'ready' | 'error';
        fileName?: string;
        sizeBytes?: number;
        chunkSize?: number;
        done?: number;
        total?: number;
        percent?: number;
        cached?: boolean;
      };
      if (!prepRes.ok || !statusData.exportId) {
        throw new Error(
          formatZipRequestError(
            prepRes.status,
            statusData.error,
            `Could not prepare ZIP (${prepRes.status}).`,
          ),
        );
      }

      exportId = statusData.exportId;

      while (statusData.status === 'building') {
        setDownloadProgress({
          loaded: 0,
          total: 0,
          percent: Math.min(99, Number(statusData.percent ?? 0)),
          stage: 'preparing',
          filesDone: Number(statusData.done ?? 0),
          filesTotal: Number(statusData.total ?? 0),
        });
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        const pollRes = await fetchWithBackoff(
          `/api/drive/project-zip-status/${encodeURIComponent(exportId)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );
        if (pollRes.status === 401) {
          handleAuthExpired('Your Google Drive session expired. Please sign in again.');
          return;
        }
        statusData = (await pollRes.json().catch(() => ({}))) as typeof statusData;
        if (!pollRes.ok) {
          throw new Error(
            formatZipRequestError(
              pollRes.status,
              statusData.error,
              `ZIP status check failed (${pollRes.status}).`,
            ),
          );
        }
      }

      if (statusData.status === 'error') {
        throw new Error(statusData.error ?? 'Could not create project ZIP.');
      }

      if (!statusData.sizeBytes || !statusData.chunkSize) {
        throw new Error('Could not prepare ZIP metadata.');
      }

      const totalBytes = statusData.sizeBytes;
      const chunkSize = statusData.chunkSize;
      const fileName = statusData.fileName || 'fmge-master-prep-source.zip';
      const numChunks = Math.ceil(totalBytes / chunkSize);
      const parts: BlobPart[] = [];
      let loadedBytes = 0;
      const wasCached = Boolean(statusData.cached);

      setDownloadProgress({
        loaded: 0,
        total: totalBytes,
        percent: 0,
        stage: 'downloading',
        cached: wasCached,
      });

      // Fetch chunks sequentially with backoff to avoid tripping host 429 rate limits
      for (let chunkIndex = 0; chunkIndex < numChunks; chunkIndex++) {
        const offset = chunkIndex * chunkSize;
        const reqLen = Math.min(chunkSize, totalBytes - offset);
        const chunkRes = await fetchWithBackoff(
          `/api/drive/project-zip-chunk/${encodeURIComponent(exportId)}?offset=${offset}&length=${reqLen}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );
        if (chunkRes.status === 401) {
          handleAuthExpired('Your Google Drive session expired. Please sign in again.');
          return;
        }
        if (!chunkRes.ok) {
          const errData = (await chunkRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(
            formatZipRequestError(
              chunkRes.status,
              errData.error,
              `Download chunk failed (${chunkRes.status}).`,
            ),
          );
        }
        const buf = await chunkRes.arrayBuffer();
        if (buf.byteLength === 0) {
          throw new Error('Received empty chunk while downloading ZIP.');
        }
        parts.push(new Uint8Array(buf));
        loadedBytes += buf.byteLength;
        setDownloadProgress({
          loaded: Math.min(loadedBytes, totalBytes),
          total: totalBytes,
          percent: Math.min(100, Math.round((loadedBytes / totalBytes) * 100)),
          stage: 'downloading',
          cached: wasCached,
        });
      }

      const blob = new Blob(parts, { type: 'application/zip' });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired('Your Google Drive session expired. Please sign in again.');
        return;
      }
      setUploadError(
        err instanceof Error ? err.message : 'Could not download the project zip.',
      );
    } finally {
      if (exportId && token) {
        void fetch(`/api/drive/project-zip/${encodeURIComponent(exportId)}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }).catch(() => {});
      }
      setDownloadProgress(null);
      setDownloadingZip(false);
    }
  };

  const handleDownloadDriveBackup = async (item: DriveBackupSummary) => {
    if (!token || downloadingDriveId) return;
    setDownloadingDriveId(item.id);
    setBackupsError(null);
    try {
      await downloadDriveProjectBackup(token, item.id, item.name);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired('Your Google Drive session expired. Please sign in again.');
        return;
      }
      setBackupsError(err instanceof Error ? err.message : 'Unable to download backup from Drive.');
    } finally {
      setDownloadingDriveId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !pendingDelete || deletingId) return;
    const target = pendingDelete;
    setPendingDelete(null);
    setDeletingId(target.id);
    setBackupsError(null);
    try {
      await deleteDriveProjectBackup(token, target.id);
      setBackups((prev) => prev.filter((item) => item.id !== target.id));
      if (lastUpload?.id === target.id) {
        setLastUpload(null);
      }
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        handleAuthExpired('Your Google Drive session expired. Please sign in again.');
        return;
      }
      setBackupsError(err instanceof Error ? err.message : 'Unable to delete backup.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400" />
          <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
            Save Project ZIP to Google Drive
          </h2>
        </div>

        {!needsAuth && user && (
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        )}
      </div>

      {isCheckingAuth ? (
        <div className="flex items-center gap-2 py-4 text-xs text-stone-600 dark:text-stone-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8] dark:text-sky-400" />
          <span>Checking Google Drive connection...</span>
        </div>
      ) : needsAuth ? (
        <div className="space-y-3.5">
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            Connect Google Drive to package your clean source files (excluding{' '}
            <span className="font-mono text-[11px]">node_modules</span>,{' '}
            <span className="font-mono text-[11px]">dist</span>,{' '}
            <span className="font-mono text-[11px]">data</span>, and{' '}
            <span className="font-mono text-[11px]">.env</span> files) into a single ZIP and save
            it straight to your Drive—ideal for downloading and pushing to GitHub. This app only
            creates and manages the backup files it uploads.
          </p>

          {authNotice && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleSignIn()}
            disabled={isSigningIn}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-white dark:bg-[#131314] border border-[#747775] dark:border-[#8E918F] text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-[#F7F8F8] dark:hover:bg-[#1E1F20] text-sm font-medium inline-flex items-center gap-3 shadow-sm transition-colors disabled:opacity-60"
          >
            <svg
              version="1.1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 48 48"
              className="w-4 h-4 shrink-0"
              aria-hidden="true"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
              <path fill="none" d="M0 0h48v48H0z" />
            </svg>
            <span>{isSigningIn ? 'Connecting...' : 'Sign in with Google'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] px-4 py-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                  Connected as {user?.displayName || user?.email || 'Google account'}
                </p>
                {user?.email && user?.displayName && (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    {user.email}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadProjectZip()}
                  disabled={downloadingZip || uploading}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#D8D6CD] dark:border-[#343C4A] bg-white dark:bg-[#1A202B] hover:bg-[#F5F4EF] dark:hover:bg-[#232A38] text-stone-800 dark:text-stone-100 text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {downloadingZip ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {downloadProgress?.stage === 'downloading'
                          ? `Downloading ${downloadProgress.percent}%`
                          : downloadProgress?.filesTotal
                            ? `Creating ${downloadProgress.percent}%`
                            : 'Preparing ZIP...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Download Latest ZIP</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmUploadOpen(true)}
                  disabled={uploading || downloadingZip}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Zipping & Uploading...</span>
                    </>
                  ) : (
                    <>
                      <CloudUpload className="w-4 h-4" />
                      <span>Save Project ZIP to Drive</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#ECEAE2] dark:border-[#262C36]">
              <div
                className="inline-flex rounded-lg border border-[#DCDAD1] dark:border-[#2E3542] bg-white dark:bg-[#1A202B] p-0.5"
                role="group"
                aria-label="ZIP package size"
              >
                <button
                  type="button"
                  disabled={uploading || downloadingZip}
                  onClick={() => setZipMode('full')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                    zipMode === 'full'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-[#F5F4EF] dark:hover:bg-[#232A38]'
                  }`}
                >
                  Full Project (~130 MB)
                </button>
                <button
                  type="button"
                  disabled={uploading || downloadingZip}
                  onClick={() => setZipMode('code')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                    zipMode === 'code'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-[#F5F4EF] dark:hover:bg-[#232A38]'
                  }`}
                >
                  Code Only (~1.9 MB)
                </button>
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {zipMode === 'full'
                  ? 'Includes source, MCQs & images. Cached after first build for instant reuse.'
                  : 'Fastest option: app code, configs & scripts only (under 1 second).'}
              </p>
            </div>
          </div>

          {downloadingZip && downloadProgress && (
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-[#1D4ED8] dark:bg-sky-500 transition-all duration-200 ${
                    downloadProgress.stage === 'preparing' && !downloadProgress.filesTotal
                      ? 'w-1/4 animate-pulse'
                      : ''
                  }`}
                  style={
                    downloadProgress.stage === 'downloading' || downloadProgress.filesTotal
                      ? { width: `${Math.max(2, downloadProgress.percent)}%` }
                      : undefined
                  }
                />
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                {downloadProgress.stage === 'preparing'
                  ? downloadProgress.filesTotal
                    ? `Creating ZIP: ${downloadProgress.filesDone?.toLocaleString() ?? 0} / ${downloadProgress.filesTotal.toLocaleString()} files (${downloadProgress.percent}%)`
                    : 'Scanning project files...'
                  : `${downloadProgress.cached ? 'Reusing ready ZIP · ' : ''}Downloading: ${formatBytes(downloadProgress.loaded)} of ${formatBytes(downloadProgress.total)} (${downloadProgress.percent}%)`}
              </p>
            </div>
          )}

          {uploading && (
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              {zipMode === 'full'
                ? 'Packaging your clean project files (~130 MB, or instant if cached) and uploading to Google Drive. Keep this page open until finished.'
                : 'Packaging your code-only archive (~1.9 MB) and uploading to Google Drive.'}
            </p>
          )}

          {uploadError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/90 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {lastUpload && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/90 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <p className="font-semibold truncate">Saved {lastUpload.name}</p>
                  <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                    {lastUpload.fileCount} files · {formatBytes(lastUpload.sizeBytes)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadDriveBackup(lastUpload)}
                  disabled={downloadingDriveId === lastUpload.id}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                >
                  {downloadingDriveId === lastUpload.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Download</span>
                </button>
                <a
                  href={lastUpload.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[34px] px-3 py-1.5 rounded-lg border border-emerald-600/40 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* Uploaded Backups List */}
          <div className="pt-2 border-t border-[#ECEAE2] dark:border-[#262C36] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                Uploaded Project ZIPs
              </p>
              <button
                type="button"
                onClick={() => token && void refreshBackups(token)}
                disabled={loadingBackups}
                className="text-[11px] font-semibold text-[#1D4ED8] dark:text-sky-400 hover:underline inline-flex items-center gap-1 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${loadingBackups ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {backupsError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{backupsError}</p>
            )}

            {loadingBackups ? (
              <div className="space-y-2">
                <div className="h-12 rounded-xl bg-stone-200/70 dark:bg-stone-800/60 animate-pulse" />
              </div>
            ) : backups.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 py-2">
                No project ZIP backups uploaded yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {backups.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-[#ECEAE2] dark:border-[#262C36] bg-[#FAF9F5] dark:bg-[#11151B] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        {formatBytes(item.sizeBytes)}
                        {item.createdTime ? ` · ${formatTimestamp(item.createdTime)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleDownloadDriveBackup(item)}
                        disabled={downloadingDriveId === item.id}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        {downloadingDriveId === item.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        <span>Download</span>
                      </button>
                      <a
                        href={item.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E4E2DA] dark:border-[#2E3542] text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-[#1F2530] inline-flex items-center gap-1"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(item)}
                        disabled={deletingId === item.id}
                        aria-label={`Delete ${item.name} from Google Drive`}
                        className="min-h-[32px] px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Confirmation dialog before creating & uploading ZIP */}
      {confirmUploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-upload-confirm-title"
        >
          <div className="glass-modal rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3
              id="drive-upload-confirm-title"
              className="font-display text-base font-bold text-stone-900 dark:text-white"
            >
              Upload project ZIP to Google Drive?
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              This will create a new{' '}
              <span className="font-semibold text-stone-900 dark:text-white">
                {zipMode === 'full' ? 'Full Project (~130 MB)' : 'Code Only (~1.9 MB)'}
              </span>{' '}
              ZIP archive and upload it to Google Drive for{' '}
              <span className="font-semibold text-stone-900 dark:text-white">
                {user?.email || 'your signed-in account'}
              </span>
              . Raw unused PDFs, environment secret files, and build caches are excluded.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmUploadOpen(false)}
                className="min-h-[38px] px-3.5 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleUploadProjectZip()}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold"
              >
                Confirm & Upload
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation dialog before deleting a backup ZIP from Drive */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-delete-confirm-title"
        >
          <div className="glass-modal rounded-2xl max-w-md w-full p-5 space-y-4">
            <h3
              id="drive-delete-confirm-title"
              className="font-display text-base font-bold text-stone-900 dark:text-white"
            >
              Delete backup from Google Drive?
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              This will permanently remove{' '}
              <span className="font-semibold text-stone-900 dark:text-white">
                {pendingDelete.name}
              </span>{' '}
              from your Google Drive. This cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[38px] px-3.5 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
