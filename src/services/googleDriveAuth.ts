import { getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

let cachedAuth: Auth | null = null;
let cachedProvider: GoogleAuthProvider | null = null;

function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  try {
    if (!firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.projectId) {
      return null;
    }
    const firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    cachedAuth = getAuth(firebaseApp);
    return cachedAuth;
  } catch {
    return null;
  }
}

function getGoogleProvider(): GoogleAuthProvider {
  if (cachedProvider) return cachedProvider;
  const provider = new GoogleAuthProvider();
  for (const scope of DRIVE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent' });
  cachedProvider = provider;
  return cachedProvider;
}

let isSigningIn = false;
// Keep OAuth access token strictly in JS memory — never in localStorage or sessionStorage
let cachedAccessToken: string | null = null;

export interface DriveBackupSummary {
  id: string;
  name: string;
  sizeBytes: number;
  webViewLink: string;
  createdTime: string;
}

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    cachedAccessToken = null;
    onAuthFailure?.();
    return () => {};
  }
  try {
    return onAuthStateChanged(auth, (user: User | null) => {
      if (user) {
        if (cachedAccessToken) {
          onAuthSuccess?.(user, cachedAccessToken);
        } else if (!isSigningIn) {
          cachedAccessToken = null;
          onAuthFailure?.();
        }
      } else {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    });
  } catch {
    cachedAccessToken = null;
    onAuthFailure?.();
    return () => {};
  }
}

export async function signInForGoogleDrive(): Promise<{
  user: User;
  accessToken: string;
}> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Google Drive sign-in is unavailable right now.');
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, getGoogleProvider());
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Drive permission token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  const auth = getFirebaseAuth();
  if (!auth) return;
  try {
    await auth.signOut();
  } catch {
    // Ignore sign-out errors when auth is unavailable
  }
}

export async function listDriveProjectBackups(
  accessToken: string,
): Promise<DriveBackupSummary[]> {
  const params = new URLSearchParams({
    q: "trashed = false and mimeType = 'application/zip' and name contains 'fmge-master-prep'",
    fields: 'files(id,name,size,webViewLink,createdTime)',
    orderBy: 'createdTime desc',
    pageSize: '10',
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    const err = new Error('Google Drive session expired. Please sign in again.');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }
  if (!res.ok) {
    throw new Error(`Unable to list uploaded backups (${res.status}).`);
  }
  const data = (await res.json()) as {
    files?: Array<{
      id?: string;
      name?: string;
      size?: string;
      webViewLink?: string;
      createdTime?: string;
    }>;
  };
  return (data.files ?? [])
    .filter((f): f is { id: string; name?: string; size?: string; webViewLink?: string; createdTime?: string } =>
      Boolean(f.id),
    )
    .map((f) => ({
      id: f.id,
      name: f.name ?? 'fmge-master-prep.zip',
      sizeBytes: Number(f.size ?? 0),
      webViewLink:
        typeof f.webViewLink === 'string' &&
        f.webViewLink.startsWith('https://drive.google.com/')
          ? f.webViewLink
          : `https://drive.google.com/file/d/${encodeURIComponent(f.id)}/view`,
      createdTime: f.createdTime ?? '',
    }));
}

export async function downloadDriveProjectBackup(
  accessToken: string,
  fileId: string,
  fallbackName: string,
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (res.status === 401) {
    const err = new Error('Google Drive session expired. Please sign in again.');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }
  if (!res.ok) {
    throw new Error(`Could not download file from Google Drive (${res.status}).`);
  }

  const blob = await res.blob();
  const safeName = fallbackName.replace(/[/\\:*?"<>|]/g, '_') || 'fmge-master-prep-backup.zip';
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}

export async function deleteDriveProjectBackup(
  accessToken: string,
  fileId: string,
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (res.status === 401) {
    const err = new Error('Google Drive session expired. Please sign in again.');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }
  if (!res.ok && res.status !== 204) {
    throw new Error(`Could not delete file from Google Drive (${res.status}).`);
  }
}
