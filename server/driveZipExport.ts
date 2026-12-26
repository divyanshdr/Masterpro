import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';

const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_FULL_SCOPE = 'https://www.googleapis.com/auth/drive';
const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MiB (multiple of 256 KiB required by Drive API)
export const DOWNLOAD_CHUNK_BYTES = 16 * 1024 * 1024; // 16 MiB (stays safely below Cloud Run's 32 MiB limit)
const LEASE_TTL_MS = 10 * 60 * 1000;
const ARCHIVE_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_LEASES = 16;
const TOKEN_CACHE_TTL_MS = 60 * 1000;
const MAX_TOKEN_CACHE_ENTRIES = 64;

const IGNORED_TOP = new Set([
  'node_modules',
  '.git',
  '.aistudio',
  'dist',
  'data',
  'tmp',
  'build',
  'docs',
  'assets',
  'coverage',
  'server.js',
  'sw.js',
  'registerSW.js',
  'manifest.webmanifest',
  '404.html',
]);

export type ProjectZipMode = 'full' | 'code';

export interface VerifiedTokenInfo {
  email?: string;
  ownerKey: string;
  scopes: string[];
}

export interface ProjectZipArtifact {
  zipPath: string;
  tempDir: string;
  sizeBytes: number;
  fileCount: number;
  mode: ProjectZipMode;
  fingerprint: string;
  createdAt: number;
  expiresAt: number;
  activeLeases: number;
  evicted: boolean;
}

export interface PreparedExportStatus {
  exportId: string;
  status: 'building' | 'ready' | 'error';
  fileName: string;
  mode: ProjectZipMode;
  done: number;
  total: number;
  percent: number;
  sizeBytes?: number;
  fileCount?: number;
  chunkSize: number;
  error?: string;
  cached?: boolean;
}

export interface PreparedZipDownload {
  exportId: string;
  fileName: string;
  zipPath: string;
  sizeBytes: number;
  fileCount: number;
  mode: ProjectZipMode;
}

export interface DriveUploadedFile {
  id: string;
  name: string;
  sizeBytes: number;
  fileCount: number;
  webViewLink: string;
  createdTime: string;
}

interface BuildJob {
  mode: ProjectZipMode;
  fingerprint: string;
  status: 'building' | 'ready' | 'error';
  done: number;
  total: number;
  artifact?: ProjectZipArtifact;
  error?: string;
  promise: Promise<ProjectZipArtifact>;
}

interface ExportLease {
  exportId: string;
  ownerKey: string;
  mode: ProjectZipMode;
  fileName: string;
  createdAt: number;
  expiresAt: number;
  cached: boolean;
  artifact?: ProjectZipArtifact;
  job?: BuildJob;
}

interface CachedTokenEntry {
  info: VerifiedTokenInfo;
  expiresAt: number;
}

const tokenCache = new Map<string, CachedTokenEntry>();
const cachedArchives = new Map<ProjectZipMode, ProjectZipArtifact>();
const activeJobs = new Map<ProjectZipMode, BuildJob>();
const exportLeases = new Map<string, ExportLease>();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getExpectedOAuthClientId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      oAuthClientId?: unknown;
    };
    return typeof raw.oAuthClientId === 'string' && raw.oAuthClientId.trim()
      ? raw.oAuthClientId.trim()
      : null;
  } catch {
    return null;
  }
}

export function normalizeZipMode(raw: unknown): ProjectZipMode {
  return raw === 'code' ? 'code' : 'full';
}

export function makeProjectZipFileName(mode: ProjectZipMode): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return mode === 'code'
    ? `fmge-master-prep-code-${stamp}.zip`
    : `fmge-master-prep-source-${stamp}.zip`;
}

export async function verifyGoogleDriveToken(
  accessToken: string,
): Promise<VerifiedTokenInfo | null> {
  if (!accessToken || accessToken.length < 20 || /\s/.test(accessToken)) {
    return null;
  }

  const tokenHash = crypto.createHash('sha256').update(accessToken).digest('hex');
  const now = Date.now();
  const cached = tokenCache.get(tokenHash);
  if (cached && cached.expiresAt > now) {
    return cached.info;
  }
  if (cached) {
    tokenCache.delete(tokenHash);
  }

  try {
    const body = new URLSearchParams({ access_token: accessToken });
    const res = await fetch('https://oauth2.googleapis.com/tokeninfo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) return null;

    const info = (await res.json()) as {
      scope?: string;
      aud?: string;
      azp?: string;
      email?: string;
      expires_in?: string;
    };

    const scopes = typeof info.scope === 'string' ? info.scope.split(/\s+/).filter(Boolean) : [];
    const hasDriveScope =
      scopes.includes(DRIVE_FILE_SCOPE) || scopes.includes(DRIVE_FULL_SCOPE);
    if (!hasDriveScope) {
      return null;
    }

    const expectedClientId = getExpectedOAuthClientId();
    if (expectedClientId) {
      const tokenAud = info.aud ?? '';
      const tokenAzp = info.azp ?? '';
      if (tokenAud !== expectedClientId && tokenAzp !== expectedClientId) {
        return null;
      }
    }

    const expiresIn = Number(info.expires_in ?? '0');
    if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
      return null;
    }

    const email = typeof info.email === 'string' && info.email.trim() ? info.email.trim() : undefined;
    const ownerKey = email ? `email:${email.toLowerCase()}` : `tok:${tokenHash}`;
    const verified: VerifiedTokenInfo = { email, ownerKey, scopes };

    const ttlMs = Math.min(TOKEN_CACHE_TTL_MS, expiresIn * 1000);
    if (ttlMs > 1000) {
      while (tokenCache.size >= MAX_TOKEN_CACHE_ENTRIES) {
        const oldestKey = tokenCache.keys().next().value;
        if (!oldestKey) break;
        tokenCache.delete(oldestKey);
      }
      tokenCache.set(tokenHash, { info: verified, expiresAt: now + ttlMs });
    }

    return verified;
  } catch {
    return null;
  }
}

function shouldSkipFilename(name: string): boolean {
  if (
    name === '.DS_Store' ||
    name.endsWith('.log') ||
    name.endsWith('.tmp') ||
    name.startsWith('.opt_')
  ) {
    return true;
  }
  if ((name === '.env' || name.startsWith('.env.')) && name !== '.env.example') {
    return true;
  }
  const dot = name.lastIndexOf('.');
  if (dot !== -1 && name.slice(dot).toLowerCase() === '.pdf') {
    return true;
  }
  return false;
}

/**
 * Fast stat-only fingerprint of included files (~20-50 ms) to reuse cached ZIPs safely.
 */
function computeProjectFingerprint(rootDir: string, mode: ProjectZipMode): string {
  let fileCount = 0;
  let totalBytes = 0;
  let maxMtimeMs = 0;

  const walk = (absDir: string, relDir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const name = entry.name;
      if (relDir === '.' && IGNORED_TOP.has(name)) continue;
      if (entry.isSymbolicLink()) continue;

      const full = path.join(absDir, name);
      if (entry.isDirectory()) {
        if (mode === 'code' && relDir === 'public/assets' && name === 'aistudio') continue;
        walk(full, relDir === '.' ? name : `${relDir}/${name}`);
      } else if (entry.isFile()) {
        if (shouldSkipFilename(name)) continue;
        try {
          const st = fs.lstatSync(full);
          if (!st.isFile() || st.isSymbolicLink()) continue;
          fileCount += 1;
          totalBytes += st.size;
          if (st.mtimeMs > maxMtimeMs) maxMtimeMs = st.mtimeMs;
        } catch {
          // Skip transient unreadable files
        }
      }
    }
  };

  walk(rootDir, '.');
  return `${mode}:${fileCount}:${totalBytes}:${Math.floor(maxMtimeMs)}`;
}

const PYTHON_ZIP_SCRIPT = `
import json, os, sys, time, zipfile

root_dir = os.path.realpath(sys.argv[1])
zip_path = sys.argv[2]
mode = sys.argv[3] if len(sys.argv) > 3 else "full"

ignored_top = {
    "node_modules", ".git", ".aistudio", "dist", "data", "tmp",
    "build", "docs", "assets", "coverage", "server.js", "sw.js",
    "registerSW.js", "manifest.webmanifest", "404.html"
}

already_compressed = {
    ".jpg", ".jpeg", ".png", ".webp", ".gif", ".woff", ".woff2", ".ico", ".zip"
}

items = []

def walk_dir(abs_dir, rel_dir):
    if rel_dir != ".":
        real_dir = os.path.realpath(abs_dir)
        if not real_dir.startswith(root_dir + os.sep):
            return
    try:
        with os.scandir(abs_dir) as it:
            entries = sorted(it, key=lambda e: e.name)
    except OSError:
        return
    subdirs = []
    for e in entries:
        name = e.name
        if rel_dir == "." and name in ignored_top:
            continue
        try:
            if e.is_symlink():
                continue
            if e.is_dir(follow_symlinks=False):
                if mode == "code" and rel_dir == "public/assets" and name == "aistudio":
                    continue
                subdirs.append((e.path, name if rel_dir == "." else rel_dir + "/" + name))
            elif e.is_file(follow_symlinks=False):
                if name == ".DS_Store" or name.endswith(".log") or name.endswith(".tmp") or name.startswith(".opt_"):
                    continue
                if (name == ".env" or name.startswith(".env.")) and name != ".env.example":
                    continue
                dot = name.rfind(".")
                ext = name[dot:].lower() if dot != -1 else ""
                if ext == ".pdf":
                    continue
                rel = name if rel_dir == "." else rel_dir + "/" + name
                items.append((e.path, "fmge-master-prep/" + rel, ext))
        except OSError:
            continue
    for sp, srel in subdirs:
        walk_dir(sp, srel)

walk_dir(root_dir, ".")
total = len(items)
print(json.dumps({"type": "progress", "done": 0, "total": total}), flush=True)

last_emit = time.monotonic()
done = 0
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as zf:
    for full, arcname, ext in items:
        try:
            if ext in already_compressed:
                zf.write(full, arcname, compress_type=zipfile.ZIP_STORED)
            else:
                # Level 1 DEFLATE is ~2x faster than level 6 with nearly identical JSON size
                zf.write(full, arcname, compress_type=zipfile.ZIP_DEFLATED, compresslevel=1)
        except OSError:
            continue
        done += 1
        now = time.monotonic()
        if done == total or now - last_emit >= 0.15:
            last_emit = now
            print(json.dumps({"type": "progress", "done": done, "total": total}), flush=True)

print(json.dumps({"type": "done", "fileCount": done, "sizeBytes": os.path.getsize(zip_path)}), flush=True)
`;

function disposeArtifactIfUnused(artifact: ProjectZipArtifact): void {
  if (artifact.evicted && artifact.activeLeases <= 0) {
    cleanupTempDir(artifact.tempDir);
  }
}

function retainArtifact(artifact: ProjectZipArtifact): void {
  artifact.activeLeases += 1;
}

function releaseArtifact(artifact: ProjectZipArtifact): void {
  artifact.activeLeases = Math.max(0, artifact.activeLeases - 1);
  disposeArtifactIfUnused(artifact);
}

function evictCachedArchive(mode: ProjectZipMode): void {
  const existing = cachedArchives.get(mode);
  if (!existing) return;
  cachedArchives.delete(mode);
  existing.evicted = true;
  disposeArtifactIfUnused(existing);
}

export function pruneExpiredPreparedExports(): void {
  const now = Date.now();
  for (const [id, lease] of exportLeases.entries()) {
    if (lease.expiresAt <= now) {
      exportLeases.delete(id);
      if (lease.artifact) {
        releaseArtifact(lease.artifact);
      }
    }
  }
  for (const [mode, artifact] of cachedArchives.entries()) {
    if (artifact.expiresAt <= now || !fs.existsSync(artifact.zipPath)) {
      evictCachedArchive(mode);
    }
  }
}

function getFreshCachedArchive(
  mode: ProjectZipMode,
  fingerprint: string,
): ProjectZipArtifact | null {
  pruneExpiredPreparedExports();
  const cached = cachedArchives.get(mode);
  if (!cached) return null;
  if (
    cached.fingerprint !== fingerprint ||
    cached.expiresAt <= Date.now() ||
    !fs.existsSync(cached.zipPath)
  ) {
    evictCachedArchive(mode);
    return null;
  }
  return cached;
}

function runPythonZipBuild(
  rootDir: string,
  mode: ProjectZipMode,
  fingerprint: string,
  onProgress: (done: number, total: number) => void,
): Promise<ProjectZipArtifact> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fmge-drive-zip-'));
  const zipPath = path.join(tempDir, 'fmge-master-prep.zip');

  return new Promise<ProjectZipArtifact>((resolve, reject) => {
    const child = spawn('python3', ['-c', PYTHON_ZIP_SCRIPT, rootDir, zipPath, mode], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderrBuf = '';
    let finalMeta: { fileCount: number; sizeBytes: number } | null = null;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      cleanupTempDir(tempDir);
      reject(new Error('Project ZIP creation timed out. Try Code Only mode for an instant export.'));
    }, 120_000);

    const rl = readline.createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const msg = JSON.parse(trimmed) as {
          type?: string;
          done?: number;
          total?: number;
          fileCount?: number;
          sizeBytes?: number;
        };
        if (msg.type === 'progress') {
          onProgress(Number(msg.done ?? 0), Number(msg.total ?? 0));
        } else if (msg.type === 'done') {
          finalMeta = {
            fileCount: Number(msg.fileCount ?? 0),
            sizeBytes: Number(msg.sizeBytes ?? 0),
          };
        }
      } catch {
        // Ignore non-JSON stdout lines
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrBuf.length < 4096) {
        stderrBuf += chunk.toString('utf-8');
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rl.close();
      cleanupTempDir(tempDir);
      reject(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rl.close();

      if (code !== 0) {
        cleanupTempDir(tempDir);
        reject(new Error(stderrBuf.trim() || `ZIP builder exited with code ${code}.`));
        return;
      }

      if (
        !finalMeta ||
        finalMeta.fileCount <= 0 ||
        finalMeta.sizeBytes <= 0 ||
        !fs.existsSync(zipPath)
      ) {
        cleanupTempDir(tempDir);
        reject(new Error('Generated zip archive was empty.'));
        return;
      }

      const now = Date.now();
      resolve({
        zipPath,
        tempDir,
        sizeBytes: finalMeta.sizeBytes,
        fileCount: finalMeta.fileCount,
        mode,
        fingerprint,
        createdAt: now,
        expiresAt: now + ARCHIVE_CACHE_TTL_MS,
        activeLeases: 0,
        evicted: false,
      });
    });
  });
}

function getOrStartBuildJob(mode: ProjectZipMode, rootDir: string, fingerprint: string): BuildJob {
  const existing = activeJobs.get(mode);
  if (existing && existing.status === 'building' && existing.fingerprint === fingerprint) {
    return existing;
  }

  const job: BuildJob = {
    mode,
    fingerprint,
    status: 'building',
    done: 0,
    total: 0,
    promise: Promise.resolve(null as unknown as ProjectZipArtifact),
  };

  job.promise = runPythonZipBuild(rootDir, mode, fingerprint, (done, total) => {
    job.done = done;
    job.total = total;
  })
    .then((artifact) => {
      // Cache the newly built archive (replacing any older version for this mode)
      evictCachedArchive(mode);
      cachedArchives.set(mode, artifact);
      job.artifact = artifact;
      job.done = artifact.fileCount;
      job.total = artifact.fileCount;
      job.status = 'ready';
      if (activeJobs.get(mode) === job) {
        activeJobs.delete(mode);
      }
      return artifact;
    })
    .catch((err) => {
      job.error = err instanceof Error ? err.message : 'Unable to create project ZIP.';
      job.status = 'error';
      if (activeJobs.get(mode) === job) {
        activeJobs.delete(mode);
      }
      throw err;
    });

  // Prevent unhandled rejection warnings when callers poll status instead of awaiting
  job.promise.catch(() => {});

  activeJobs.set(mode, job);
  return job;
}

function enforceLeaseCap(): void {
  while (exportLeases.size >= MAX_LEASES) {
    const oldestId = exportLeases.keys().next().value;
    if (!oldestId) break;
    const oldest = exportLeases.get(oldestId);
    exportLeases.delete(oldestId);
    if (oldest?.artifact) {
      releaseArtifact(oldest.artifact);
    }
  }
}

/**
 * Returns a retained cached (or newly built) project ZIP artifact.
 * Callers must call releaseProjectZipArtifact(artifact) when done.
 */
export async function acquireProjectZipArtifact(
  mode: ProjectZipMode = 'full',
): Promise<ProjectZipArtifact> {
  const safeMode = normalizeZipMode(mode);
  const rootDir = path.resolve(process.cwd());
  const fingerprint = computeProjectFingerprint(rootDir, safeMode);
  const cached = getFreshCachedArchive(safeMode, fingerprint);
  if (cached) {
    retainArtifact(cached);
    return cached;
  }

  const job = getOrStartBuildJob(safeMode, rootDir, fingerprint);
  const artifact = await job.promise;
  retainArtifact(artifact);
  return artifact;
}

export function releaseProjectZipArtifact(artifact: ProjectZipArtifact): void {
  releaseArtifact(artifact);
}

/**
 * Starts (or immediately reuses a cached) project ZIP export lease with live progress.
 */
export function startProjectZipPrepare(
  ownerKey: string,
  mode: ProjectZipMode = 'full',
): PreparedExportStatus {
  pruneExpiredPreparedExports();
  enforceLeaseCap();

  const safeMode = normalizeZipMode(mode);
  const rootDir = path.resolve(process.cwd());
  const fingerprint = computeProjectFingerprint(rootDir, safeMode);
  const fileName = makeProjectZipFileName(safeMode);
  const exportId = crypto.randomUUID();
  const now = Date.now();

  const cached = getFreshCachedArchive(safeMode, fingerprint);
  if (cached) {
    retainArtifact(cached);
    const lease: ExportLease = {
      exportId,
      ownerKey,
      mode: safeMode,
      fileName,
      createdAt: now,
      expiresAt: now + LEASE_TTL_MS,
      cached: true,
      artifact: cached,
    };
    exportLeases.set(exportId, lease);
    return {
      exportId,
      status: 'ready',
      fileName,
      mode: safeMode,
      done: cached.fileCount,
      total: cached.fileCount,
      percent: 100,
      sizeBytes: cached.sizeBytes,
      fileCount: cached.fileCount,
      chunkSize: DOWNLOAD_CHUNK_BYTES,
      cached: true,
    };
  }

  const job = getOrStartBuildJob(safeMode, rootDir, fingerprint);
  const lease: ExportLease = {
    exportId,
    ownerKey,
    mode: safeMode,
    fileName,
    createdAt: now,
    expiresAt: now + LEASE_TTL_MS,
    cached: false,
    job,
  };
  exportLeases.set(exportId, lease);

  // Retain the finished artifact once the job completes (if the lease is still alive)
  void job.promise
    .then((artifact) => {
      const current = exportLeases.get(exportId);
      if (current && !current.artifact) {
        retainArtifact(artifact);
        current.artifact = artifact;
      }
    })
    .catch(() => {});

  const percent = job.total > 0 ? Math.min(99, Math.round((job.done / job.total) * 100)) : 0;
  return {
    exportId,
    status: 'building',
    fileName,
    mode: safeMode,
    done: job.done,
    total: job.total,
    percent,
    chunkSize: DOWNLOAD_CHUNK_BYTES,
    cached: false,
  };
}

export function getPreparedExportStatus(
  exportId: string,
  ownerKey: string,
): PreparedExportStatus | null {
  pruneExpiredPreparedExports();
  if (!UUID_RE.test(exportId)) return null;
  const lease = exportLeases.get(exportId);
  if (!lease || lease.ownerKey !== ownerKey) return null;

  if (lease.artifact && fs.existsSync(lease.artifact.zipPath)) {
    return {
      exportId: lease.exportId,
      status: 'ready',
      fileName: lease.fileName,
      mode: lease.mode,
      done: lease.artifact.fileCount,
      total: lease.artifact.fileCount,
      percent: 100,
      sizeBytes: lease.artifact.sizeBytes,
      fileCount: lease.artifact.fileCount,
      chunkSize: DOWNLOAD_CHUNK_BYTES,
      cached: lease.cached,
    };
  }

  const job = lease.job;
  if (!job) return null;

  if (job.status === 'ready' && job.artifact && fs.existsSync(job.artifact.zipPath)) {
    if (!lease.artifact) {
      retainArtifact(job.artifact);
      lease.artifact = job.artifact;
    }
    return {
      exportId: lease.exportId,
      status: 'ready',
      fileName: lease.fileName,
      mode: lease.mode,
      done: job.artifact.fileCount,
      total: job.artifact.fileCount,
      percent: 100,
      sizeBytes: job.artifact.sizeBytes,
      fileCount: job.artifact.fileCount,
      chunkSize: DOWNLOAD_CHUNK_BYTES,
      cached: lease.cached,
    };
  }

  if (job.status === 'error') {
    return {
      exportId: lease.exportId,
      status: 'error',
      fileName: lease.fileName,
      mode: lease.mode,
      done: job.done,
      total: job.total,
      percent: 0,
      chunkSize: DOWNLOAD_CHUNK_BYTES,
      error: job.error || 'Unable to create project ZIP.',
    };
  }

  const percent = job.total > 0 ? Math.min(99, Math.round((job.done / job.total) * 100)) : 0;
  return {
    exportId: lease.exportId,
    status: 'building',
    fileName: lease.fileName,
    mode: lease.mode,
    done: job.done,
    total: job.total,
    percent,
    chunkSize: DOWNLOAD_CHUNK_BYTES,
    cached: lease.cached,
  };
}

export function getPreparedProjectZip(
  exportId: string,
  ownerKey: string,
): PreparedZipDownload | null {
  pruneExpiredPreparedExports();
  if (!UUID_RE.test(exportId)) return null;
  const lease = exportLeases.get(exportId);
  if (!lease || lease.ownerKey !== ownerKey) return null;

  const artifact = lease.artifact ?? (lease.job?.status === 'ready' ? lease.job.artifact : undefined);
  if (!artifact || !fs.existsSync(artifact.zipPath)) return null;
  if (!lease.artifact) {
    retainArtifact(artifact);
    lease.artifact = artifact;
  }

  return {
    exportId: lease.exportId,
    fileName: lease.fileName,
    zipPath: artifact.zipPath,
    sizeBytes: artifact.sizeBytes,
    fileCount: artifact.fileCount,
    mode: lease.mode,
  };
}

export function deletePreparedProjectZip(exportId: string, ownerKey: string): boolean {
  if (!UUID_RE.test(exportId)) return false;
  const lease = exportLeases.get(exportId);
  if (!lease || lease.ownerKey !== ownerKey) return false;
  exportLeases.delete(exportId);
  if (lease.artifact) {
    releaseArtifact(lease.artifact);
  }
  return true;
}

export async function uploadZipToGoogleDriveResumable(
  accessToken: string,
  artifact: ProjectZipArtifact,
  fileName: string,
): Promise<DriveUploadedFile> {
  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,webViewLink,createdTime',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'application/zip',
        'X-Upload-Content-Length': String(artifact.sizeBytes),
      },
      body: JSON.stringify({
        name: fileName,
        mimeType: 'application/zip',
        description: `Clean FMGE Master Prep source backup (${artifact.fileCount} files). Excludes node_modules, dist, data, tmp, raw PDFs, and .env secrets.`,
      }),
    },
  );

  if (initRes.status === 401) {
    const authErr = new Error('Google Drive authorization expired. Please sign in again.');
    (authErr as Error & { statusCode?: number }).statusCode = 401;
    throw authErr;
  }
  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => '');
    throw new Error(`Google Drive upload init failed (${initRes.status}): ${errText.slice(0, 200)}`);
  }

  const uploadUrl = initRes.headers.get('location') ?? '';
  if (!uploadUrl.startsWith('https://www.googleapis.com/')) {
    throw new Error('Received unexpected upload endpoint from Google Drive.');
  }

  const fd = fs.openSync(artifact.zipPath, 'r');
  try {
    let offset = 0;
    let finalMeta: {
      id?: string;
      name?: string;
      size?: string;
      webViewLink?: string;
      createdTime?: string;
    } | null = null;

    while (offset < artifact.sizeBytes) {
      const remaining = artifact.sizeBytes - offset;
      const chunkLen = Math.min(UPLOAD_CHUNK_BYTES, remaining);
      const buffer = Buffer.allocUnsafe(chunkLen);
      const bytesRead = fs.readSync(fd, buffer, 0, chunkLen, offset);
      if (bytesRead <= 0) {
        throw new Error('Unexpected end of zip file while uploading.');
      }
      const chunk = bytesRead === chunkLen ? buffer : buffer.subarray(0, bytesRead);
      const endByte = offset + bytesRead - 1;

      const chunkRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Length': String(bytesRead),
          'Content-Type': 'application/zip',
          'Content-Range': `bytes ${offset}-${endByte}/${artifact.sizeBytes}`,
        },
        body: chunk,
      });

      if (chunkRes.status === 308) {
        const rangeHeader = chunkRes.headers.get('range');
        if (rangeHeader) {
          const match = /bytes=0-(\d+)/.exec(rangeHeader);
          if (match) {
            offset = Number(match[1]) + 1;
            continue;
          }
        }
        offset += bytesRead;
        continue;
      }

      if (chunkRes.status === 200 || chunkRes.status === 201) {
        finalMeta = (await chunkRes.json()) as {
          id?: string;
          name?: string;
          size?: string;
          webViewLink?: string;
          createdTime?: string;
        };
        break;
      }

      if (chunkRes.status === 401) {
        const authErr = new Error('Google Drive authorization expired. Please sign in again.');
        (authErr as Error & { statusCode?: number }).statusCode = 401;
        throw authErr;
      }

      const detail = await chunkRes.text().catch(() => '');
      throw new Error(`Google Drive upload chunk failed (${chunkRes.status}): ${detail.slice(0, 200)}`);
    }

    if (!finalMeta?.id) {
      throw new Error('Google Drive upload finished without returning a file ID.');
    }

    const safeLink =
      typeof finalMeta.webViewLink === 'string' &&
      finalMeta.webViewLink.startsWith('https://drive.google.com/')
        ? finalMeta.webViewLink
        : `https://drive.google.com/file/d/${encodeURIComponent(finalMeta.id)}/view`;

    return {
      id: finalMeta.id,
      name: finalMeta.name ?? fileName,
      sizeBytes: Number(finalMeta.size ?? artifact.sizeBytes),
      fileCount: artifact.fileCount,
      webViewLink: safeLink,
      createdTime: finalMeta.createdTime ?? new Date().toISOString(),
    };
  } finally {
    fs.closeSync(fd);
  }
}

export function cleanupTempDir(tempDir: string): void {
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors
  }
}
