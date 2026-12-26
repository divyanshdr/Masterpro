import {
  McqQuestion,
  QuestionDifficulty,
  StudyProgressState,
  SubjectSummary,
} from '../types/fmge.ts';
import { FMGE_SUBJECTS } from '../../server/subjectCatalog.ts';

const BASE_SUBJECT_SUMMARIES: SubjectSummary[] = FMGE_SUBJECTS.map((s) => ({
  ...s,
  questionCount: 0,
  difficultyCounts: { Easy: 0, Medium: 0, Hard: 0 },
  topics: [],
}));

type StaticFallbackModule = typeof import('../data/staticFallbackBank.ts');
let staticFallbackPromise: Promise<StaticFallbackModule> | null = null;

export async function loadStaticFallbackBank(): Promise<{
  subjects: SubjectSummary[];
  questions: McqQuestion[];
}> {
  if (!staticFallbackPromise) {
    staticFallbackPromise = import('../data/staticFallbackBank.ts');
  }
  const mod = await staticFallbackPromise;
  return {
    subjects: mod.STATIC_FALLBACK_SUBJECTS,
    questions: mod.STATIC_FALLBACK_QUESTIONS,
  };
}

// IndexedDB is strictly dedicated to persisting USER STUDY PROGRESS (never MCQ content).
const PROGRESS_DB_NAME = 'fmge_master_prep_progress_db_v1';
const PROGRESS_DB_VERSION = 1;
const PROGRESS_STORE = 'progress_kv';
const PROGRESS_IDB_KEY = 'study_progress_v1';
let progressDatabasePromise: Promise<IDBDatabase | null> | null = null;

// Legacy content-cache database & localStorage keys from older builds (purged on boot).
const LEGACY_CONTENT_DB_NAME = 'cortiq_fmge_offline_db_v1';
const LS_LEGACY_SUBJECTS_KEY = 'cortiq_cache_subjects_v1';
const LS_LEGACY_META_KEY = 'cortiq_cache_meta_v1';
const LS_LEGACY_SUBJECT_PREFIX = 'cortiq_cache_q_';

const IMAGE_CACHE_NAME = 'fmge-master-prep-images-v1';

export interface LocalCacheStats {
  cachedSubjectCount: number;
  cachedQuestionCount: number;
  lastSyncedAt: number | null;
  estimatedSizeKb: number;
  storageEngine: 'IndexedDB' | 'localStorage';
  subjectCounts: Record<string, number>;
  progressRecordCount: number;
}

export interface McqUpdateStatus {
  hasUpdate: boolean;
  newQuestionCount: number;
  cachedCount: number;
  availableCount: number;
  updatedSubjects: Array<{
    id: string;
    name: string;
    addedCount: number;
    totalCount: number;
  }>;
  source: 'server' | 'static';
  lastSyncedAt: number | null;
}

function openProgressDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (progressDatabasePromise) return progressDatabasePromise;

  const openingPromise = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) {
        db?.close();
        return;
      }
      settled = true;
      resolve(db);
    };

    try {
      const request = window.indexedDB.open(PROGRESS_DB_NAME, PROGRESS_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
          db.createObjectStore(PROGRESS_STORE);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          if (progressDatabasePromise === openingPromise) {
            progressDatabasePromise = null;
          }
        };
        finish(db);
      };
      request.onerror = () => finish(null);
      request.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
  progressDatabasePromise = openingPromise;
  void openingPromise.then((db) => {
    if (!db && progressDatabasePromise === openingPromise) {
      progressDatabasePromise = null;
    }
  });
  return openingPromise;
}

export async function saveStudyProgressToIdb(
  progress: StudyProgressState,
): Promise<boolean> {
  const db = await openProgressDatabase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PROGRESS_STORE, 'readwrite');
      const store = tx.objectStore(PROGRESS_STORE);
      store.put(progress, PROGRESS_IDB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadStudyProgressFromIdb(): Promise<StudyProgressState | null> {
  const db = await openProgressDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PROGRESS_STORE, 'readonly');
      const store = tx.objectStore(PROGRESS_STORE);
      const req = store.get(PROGRESS_IDB_KEY);
      let result: StudyProgressState | null = null;
      req.onsuccess = () => {
        result = (req.result as StudyProgressState | undefined) ?? null;
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearStudyProgressFromIdb(): Promise<void> {
  const db = await openProgressDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PROGRESS_STORE, 'readwrite');
      const store = tx.objectStore(PROGRESS_STORE);
      store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Deletes any legacy IndexedDB or localStorage MCQ content caches from earlier versions
 * so newly published MCQs are never masked by stale cached questions.
 * User study progress (stored in fmge_master_prep_progress_db_v1 and fmge_master_prep_progress_v1) is untouched.
 */
export async function purgeLegacyContentCaches(): Promise<void> {
  if (typeof window !== 'undefined' && 'indexedDB' in window) {
    try {
      await new Promise<void>((resolve) => {
        const req = window.indexedDB.deleteDatabase(LEGACY_CONTENT_DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    } catch {
      // Ignore deletion errors
    }
  }

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k === LS_LEGACY_SUBJECTS_KEY ||
          k === LS_LEGACY_META_KEY ||
          k.startsWith(LS_LEGACY_SUBJECT_PREFIX))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore localStorage cleanup errors
  }
}

const INDEX_TO_LETTER = ['a', 'b', 'c', 'd'] as const;

function normalizeStaticJsonItems(
  rawList: unknown[],
  subjectId: string,
  subjectName: string,
): McqQuestion[] {
  const valid: McqQuestion[] = [];

  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
    const item = entry as Record<string, unknown>;

    const stem =
      (typeof item.question === 'string' && item.question.trim()) ||
      (typeof item.stem === 'string' && item.stem.trim()) ||
      '';
    if (!stem) return;

    let options: string[] = [];
    if (Array.isArray(item.options) && item.options.length === 4) {
      options = item.options.map((o) => String(o ?? '').trim());
    } else if (item.options && typeof item.options === 'object') {
      const optObj = item.options as Record<string, unknown>;
      const a = optObj.a ?? optObj.A;
      const b = optObj.b ?? optObj.B;
      const c = optObj.c ?? optObj.C;
      const d = optObj.d ?? optObj.D;
      if (a !== undefined && b !== undefined && c !== undefined && d !== undefined) {
        options = [String(a).trim(), String(b).trim(), String(c).trim(), String(d).trim()];
      }
    }
    if (options.length !== 4 || options.some((o) => !o)) return;

    let correctIndex: 0 | 1 | 2 | 3 | null = null;
    const candidate =
      item.correctIndex ??
      item.correct_index ??
      item.correct_answer ??
      item.answer;
    if (typeof candidate === 'number' && Number.isInteger(candidate)) {
      if (candidate >= 0 && candidate <= 3) correctIndex = candidate as 0 | 1 | 2 | 3;
      else if (candidate >= 1 && candidate <= 4) correctIndex = (candidate - 1) as 0 | 1 | 2 | 3;
    } else if (typeof candidate === 'string') {
      const upper = candidate.trim().toUpperCase();
      if (upper === 'A' || upper === '0') correctIndex = 0;
      else if (upper === 'B' || upper === '1') correctIndex = 1;
      else if (upper === 'C' || upper === '2') correctIndex = 2;
      else if (upper === 'D' || upper === '3') correctIndex = 3;
    }
    if (correctIndex === null) return;

    let otherOptionsExplained: Record<string, string> | undefined;
    const rawOther = item.other_options_explained ?? item.otherOptionsExplained;
    if (rawOther && typeof rawOther === 'object' && !Array.isArray(rawOther)) {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawOther as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim()) {
          cleaned[k.trim()] = v.trim();
        }
      }
      if (Object.keys(cleaned).length > 0) otherOptionsExplained = cleaned;
    }

    const explanation =
      (typeof item.reason === 'string' && item.reason.trim()) ||
      (typeof item.explanation === 'string' && item.explanation.trim()) ||
      'No explanation provided for this question.';

    const clinicalCorrelation =
      (typeof item.clinical_correlation === 'string' && item.clinical_correlation.trim()) ||
      (typeof item.clinicalCorrelation === 'string' && item.clinicalCorrelation.trim()) ||
      undefined;

    const correlationTable =
      (typeof item.correlation_table === 'string' && item.correlation_table.trim()) ||
      (typeof item.correlationTable === 'string' && item.correlationTable.trim()) ||
      undefined;

    const reference =
      typeof item.reference === 'string' && item.reference.trim()
        ? item.reference.trim()
        : undefined;

    const hasImage =
      typeof item.has_image === 'boolean'
        ? item.has_image
        : typeof item.hasImage === 'boolean'
          ? item.hasImage
          : undefined;

    const rawImageUrl =
      (typeof item.image_url === 'string' && item.image_url.trim()) ||
      (typeof item.imageUrl === 'string' && item.imageUrl.trim()) ||
      undefined;
    const imageUrl =
      rawImageUrl &&
      (rawImageUrl.startsWith('/src/assets/') ||
        rawImageUrl.startsWith('./src/assets/') ||
        rawImageUrl.startsWith('/assets/') ||
        rawImageUrl.startsWith('./assets/'))
        ? rawImageUrl
        : undefined;

    const difficultyRaw = String(item.difficulty ?? 'Medium').trim().toLowerCase();
    const difficulty: QuestionDifficulty =
      difficultyRaw === 'easy'
        ? 'Easy'
        : difficultyRaw === 'hard'
          ? 'Hard'
          : 'Medium';

    let rawId = '';
    if (typeof item.id === 'number' && Number.isFinite(item.id)) {
      rawId = `${subjectId}-${item.id}`;
    } else if (typeof item.id === 'string' && item.id.trim()) {
      const sanitized = item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '');
      rawId = sanitized.includes('-') ? sanitized : `${subjectId}-${sanitized}`;
    } else {
      rawId = `${subjectId}-${idx + 1}`;
    }

    valid.push({
      id: rawId,
      subjectId,
      subject:
        typeof item.subject === 'string' && item.subject.trim()
          ? item.subject.trim()
          : subjectName,
      question: stem,
      options: options as [string, string, string, string],
      correctIndex,
      correctAnswerLetter: INDEX_TO_LETTER[correctIndex],
      correctAnswerText:
        (typeof item.correct_answer_text === 'string' && item.correct_answer_text.trim()) ||
        (typeof item.correctAnswerText === 'string' && item.correctAnswerText.trim()) ||
        options[correctIndex],
      explanation,
      otherOptionsExplained,
      clinicalCorrelation,
      correlationTable,
      reference,
      hasImage,
      imageUrl,
      note: typeof item.note === 'string' && item.note.trim() ? item.note.trim() : undefined,
      topic:
        typeof item.topic === 'string' && item.topic.trim()
          ? item.topic.trim().slice(0, 80)
          : undefined,
      difficulty,
      rating:
        typeof item.rating === 'number' && Number.isFinite(item.rating)
          ? Math.min(5, Math.max(1, Number(item.rating.toFixed(2))))
          : undefined,
      ratingCount:
        typeof item.rating_count === 'number' && Number.isFinite(item.rating_count)
          ? Math.max(0, Math.round(item.rating_count))
          : typeof item.ratingCount === 'number' && Number.isFinite(item.ratingCount)
            ? Math.max(0, Math.round(item.ratingCount))
            : undefined,
    });
  });

  return valid;
}

function summarizeStaticBank(
  questions: McqQuestion[],
  baseSubjects: SubjectSummary[],
): { subjects: SubjectSummary[]; questions: McqQuestion[] } {
  const grouped = new Map<string, McqQuestion[]>();
  for (const q of questions) {
    const arr = grouped.get(q.subjectId);
    if (arr) arr.push(q);
    else grouped.set(q.subjectId, [q]);
  }

  const subjects: SubjectSummary[] = baseSubjects.map((subj) => {
    const list = grouped.get(subj.id) ?? [];
    const counts = { Easy: 0, Medium: 0, Hard: 0 };
    const topicSet = new Set<string>();
    for (const q of list) {
      counts[q.difficulty ?? 'Medium'] += 1;
      if (q.topic) topicSet.add(q.topic);
    }
    return {
      ...subj,
      questionCount: list.length,
      difficultyCounts: counts,
      topics: Array.from(topicSet).sort(),
    };
  });

  return { subjects, questions };
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 502, 503, 504]);
const STATIC_FETCH_CONCURRENCY = 4;

export async function fetchWithBackoff(
  url: string,
  init?: RequestInit,
  maxRetries = 2,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init);
    if (!RETRYABLE_HTTP_STATUSES.has(res.status) || attempt >= maxRetries) {
      return res;
    }
    const retryAfter = Number(res.headers.get('retry-after') ?? '');
    const waitMs =
      Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(8000, Math.max(1000, Math.round(retryAfter * 1000)))
        : 1000 * Math.pow(2, attempt);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}

let inflightStaticBankPromise: Promise<{
  subjects: SubjectSummary[];
  questions: McqQuestion[];
}> | null = null;

/** Downloads only the named subjects, so small sessions do not wait for the whole bank. */
export async function fetchStaticSubjects(subjectIds: string[]): Promise<McqQuestion[]> {
  if (subjectIds.length === 0) return [];
  try {
    const manifestRes = await fetch('./assets/aistudio/bank-manifest.json', { cache: 'no-cache' });
    if (!manifestRes.ok) return [];
    const manifest = (await manifestRes.json()) as {
      updatedAt?: string;
      sources?: Array<{ subjectId: string; name?: string; path: string }>;
    };
    const version = encodeURIComponent(manifest.updatedAt ?? '');
    const wanted = new Set(subjectIds);
    const lists = await Promise.all(
      (manifest.sources ?? [])
        .filter((s) => wanted.has(s.subjectId))
        .map(async (s) => {
          try {
            const res = await fetchWithBackoff(`${s.path}?v=${version}`, { cache: 'default' }, 2);
            const raw = res.ok ? ((await res.json()) as unknown) : [];
            return Array.isArray(raw)
              ? normalizeStaticJsonItems(raw, s.subjectId, s.name ?? s.subjectId)
              : [];
          } catch {
            return [];
          }
        }),
    );
    return lists.flat();
  } catch {
    return [];
  }
}

/**
 * Fetches latest static JSON assets from `./assets/aistudio/*.json` with bounded concurrency
 * and rate-limit retry when running on static hosting (e.g. GitHub Pages).
 * Falls back cleanly to the bundled `STATIC_FALLBACK_QUESTIONS` if network fails or rate-limits.
 */
export async function fetchLiveStaticBank(): Promise<{
  subjects: SubjectSummary[];
  questions: McqQuestion[];
}> {
  if (inflightStaticBankPromise) {
    return inflightStaticBankPromise;
  }

  const run = async (): Promise<{
    subjects: SubjectSummary[];
    questions: McqQuestion[];
  }> => {
  const bust = `t=${Date.now()}`;
  let staticSources: Array<{ subjectId: string; name: string; path: string }> = [
    {
      subjectId: 'anatomy',
      name: 'Anatomy',
      path: `./assets/aistudio/anatomy_mcq_a8b08da3.json?${bust}`,
    },
    {
      subjectId: 'physiology',
      name: 'Physiology',
      path: `./assets/aistudio/physiology_mcq.json?${bust}`,
    },
    {
      subjectId: 'biochemistry',
      name: 'Biochemistry',
      path: `./assets/aistudio/biochemistry_mcq.json?${bust}`,
    },
    {
      subjectId: 'pathology',
      name: 'Pathology',
      path: `./assets/aistudio/pathology_mcq.json?${bust}`,
    },
    {
      subjectId: 'pharmacology',
      name: 'Pharmacology',
      path: `./assets/aistudio/pharmacology_mcq.json?${bust}`,
    },
    {
      subjectId: 'microbiology',
      name: 'Microbiology',
      path: `./assets/aistudio/microbiology_mcq.json?${bust}`,
    },
    {
      subjectId: 'forensic-medicine',
      name: 'Forensic Medicine',
      path: `./assets/aistudio/forensic_medicine_mcq.json?${bust}`,
    },
    {
      subjectId: 'ophthalmology',
      name: 'Ophthalmology',
      path: `./assets/aistudio/ophthalmology_mcq.json?${bust}`,
    },
    {
      subjectId: 'orthopedics',
      name: 'Orthopedics',
      path: `./assets/aistudio/orthopedics_mcq.json?${bust}`,
    },
    {
      subjectId: 'dermatology',
      name: 'Dermatology',
      path: `./assets/aistudio/dermatology_mcq.json?${bust}`,
    },
    {
      subjectId: 'psychiatry',
      name: 'Psychiatry',
      path: `./assets/aistudio/psychiatry_mcq.json?${bust}`,
    },
    {
      subjectId: 'ent',
      name: 'ENT',
      path: `./assets/aistudio/ent_mcq.json?${bust}`,
    },
    {
      subjectId: 'anesthesiology',
      name: 'Anesthesiology',
      path: `./assets/aistudio/anesthesiology_mcq.json?${bust}`,
    },
    {
      subjectId: 'radiology',
      name: 'Radiology',
      path: `./assets/aistudio/radiology_mcq.json?${bust}`,
    },
    {
      subjectId: 'pediatrics',
      name: 'Pediatrics',
      path: `./assets/aistudio/pediatrics_mcq.json?${bust}`,
    },
    {
      subjectId: 'community-medicine',
      name: 'Community Medicine',
      path: `./assets/aistudio/community_medicine_mcq.json?${bust}`,
    },
    {
      subjectId: 'medicine',
      name: 'General Medicine',
      path: `./assets/aistudio/medicine_mcq.json?${bust}`,
    },
    {
      subjectId: 'surgery',
      name: 'General Surgery',
      path: `./assets/aistudio/surgery_mcq.json?${bust}`,
    },
    {
      subjectId: 'obg',
      name: 'Obstetrics & Gynecology',
      path: `./assets/aistudio/obg_mcq.json?${bust}`,
    },
  ];

  let manifestVersion = '';
  try {
    const manifestRes = await fetch(`./assets/aistudio/bank-manifest.json`, {
      cache: 'no-cache',
    });
    if (manifestRes.ok) {
      const manifestData = (await manifestRes.json()) as {
        updatedAt?: string;
        sources?: Array<{ subjectId?: string; name?: string; path?: string }>;
      };
      if (typeof manifestData.updatedAt === 'string' && manifestData.updatedAt.trim()) {
        manifestVersion = encodeURIComponent(manifestData.updatedAt.trim());
      }
      if (Array.isArray(manifestData.sources) && manifestData.sources.length > 0) {
        const versionQuery = manifestVersion ? `v=${manifestVersion}` : bust;
        const dynamicSources = manifestData.sources
          .filter((s) => typeof s.subjectId === 'string' && typeof s.path === 'string')
          .map((s) => ({
            subjectId: s.subjectId as string,
            name: typeof s.name === 'string' ? s.name : (s.subjectId as string),
            path: `${s.path}?${versionQuery}`,
          }));
        if (dynamicSources.length > 0) {
          staticSources = dynamicSources;
        }
      }
    }
  } catch {
    // Use default staticSources list if manifest is unreachable
  }

  const replacedBySubject = new Map<string, McqQuestion[]>();
  const fetchCacheMode: RequestCache = manifestVersion ? 'default' : 'no-cache';

  const queue = [...staticSources];
  let rateLimited = false;

  const worker = async () => {
    while (queue.length > 0 && !rateLimited) {
      const src = queue.shift();
      if (!src) break;
      try {
        const res = await fetchWithBackoff(src.path, { cache: fetchCacheMode }, 2);
        if (res.status === 429) {
          rateLimited = true;
          return;
        }
        if (!res.ok) continue;
        const raw = (await res.json()) as unknown;
        if (Array.isArray(raw)) {
          const normalized = normalizeStaticJsonItems(raw, src.subjectId, src.name);
          if (normalized.length > 0) {
            replacedBySubject.set(src.subjectId, normalized);
          }
        }
      } catch {
        // Offline or unreachable — keep bundled fallback for this subject
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(STATIC_FETCH_CONCURRENCY, queue.length) }, () => worker()),
  );

  // Fast path: all subjects fetched cleanly — skip downloading the ~1.5 MB fallback bundle
  if (replacedBySubject.size >= BASE_SUBJECT_SUMMARIES.length) {
    const allLive: McqQuestion[] = [];
    for (const subj of BASE_SUBJECT_SUMMARIES) {
      const liveOverride = replacedBySubject.get(subj.id);
      if (liveOverride) {
        allLive.push(...liveOverride);
      }
    }
    return summarizeStaticBank(allLive, BASE_SUBJECT_SUMMARIES);
  }

  const fallback = await loadStaticFallbackBank();

  if (replacedBySubject.size === 0) {
    return fallback;
  }

  const merged: McqQuestion[] = [];
  for (const subj of fallback.subjects) {
    const liveOverride = replacedBySubject.get(subj.id);
    if (liveOverride) {
      merged.push(...liveOverride);
    } else {
      merged.push(...fallback.questions.filter((q) => q.subjectId === subj.id));
    }
  }

  return summarizeStaticBank(merged, fallback.subjects);
  };

  inflightStaticBankPromise = run();
  try {
    return await inflightStaticBankPromise;
  } finally {
    inflightStaticBankPromise = null;
  }
}

/**
 * Fetches live subjects + full question bank straight from `/api/*` (or fresh static JSON fallback).
 * Never stores MCQ content into IndexedDB or localStorage.
 */
export async function syncMcqBankWithFallback(
  onProgress?: (percent: number, stage: string) => void,
): Promise<{
  subjects: SubjectSummary[];
  questions: McqQuestion[];
  cachedImages: number;
  source: 'server' | 'static';
}> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.update())
      .catch(() => {});
  }

  await purgeLegacyContentCaches();

  onProgress?.(20, 'Fetching latest live MCQ bank...');
  let subjects: SubjectSummary[];
  let questions: McqQuestion[];
  let source: 'server' | 'static' = 'server';

  try {
    const subjectsRes = await fetchWithBackoff('/api/subjects', { cache: 'no-cache' }, 2);
    if (subjectsRes.status === 429) {
      throw new Error('RATE_LIMITED');
    }
    const allRes = await fetchWithBackoff('/api/questions/all', { cache: 'no-cache' }, 2);
    if (allRes.status === 429) {
      throw new Error('RATE_LIMITED');
    }
    if (!subjectsRes.ok || !allRes.ok) {
      throw new Error('Server API unavailable');
    }
    const subjectsPayload = (await subjectsRes.json()) as { subjects: SubjectSummary[] };
    const allPayload = (await allRes.json()) as { questions: McqQuestion[] };
    subjects = subjectsPayload.subjects ?? [];
    questions = allPayload.questions ?? [];
  } catch (err) {
    source = 'static';
    if (err instanceof Error && err.message === 'RATE_LIMITED') {
      const fallback = await loadStaticFallbackBank();
      subjects = fallback.subjects;
      questions = fallback.questions;
    } else {
      const liveStatic = await fetchLiveStaticBank();
      subjects = liveStatic.subjects;
      questions = liveStatic.questions;
    }
  }

  const cachedImages = await getCachedImageCount();
  onProgress?.(100, `Loaded ${questions.length} live MCQs across ${subjects.length} subjects.`);
  return { subjects, questions, cachedImages, source };
}

export async function computeMcqUpdateStatus(
  availableSubjects: SubjectSummary[],
  loadedSubjects: SubjectSummary[],
  source: 'server' | 'static',
): Promise<McqUpdateStatus> {
  const availableCount = availableSubjects.reduce((sum, s) => sum + s.questionCount, 0);
  const loadedCount = loadedSubjects.reduce((sum, s) => sum + s.questionCount, 0);
  const loadedMap = new Map(loadedSubjects.map((s) => [s.id, s.questionCount]));

  const updatedSubjects: McqUpdateStatus['updatedSubjects'] = [];
  let deltaSum = 0;

  for (const subj of availableSubjects) {
    const prevCount = loadedMap.get(subj.id) ?? 0;
    if (subj.questionCount > prevCount) {
      const addedCount = subj.questionCount - prevCount;
      deltaSum += addedCount;
      updatedSubjects.push({
        id: subj.id,
        name: subj.name,
        addedCount,
        totalCount: subj.questionCount,
      });
    }
  }

  const newQuestionCount =
    deltaSum > 0 ? deltaSum : Math.max(0, availableCount - loadedCount);
  const hasUpdate =
    loadedCount > 0 && (updatedSubjects.length > 0 || loadedCount < availableCount);

  return {
    hasUpdate,
    newQuestionCount,
    cachedCount: loadedCount,
    availableCount,
    updatedSubjects,
    source,
    lastSyncedAt: Date.now(),
  };
}

export async function cacheOfflineImagesAndBank(
  onProgress?: (percent: number, stage: string) => void,
): Promise<{
  cachedQuestions: number;
  cachedSubjects: number;
  cachedImages: number;
}> {
  onProgress?.(15, 'Fetching latest live MCQs (without caching content in IndexedDB)...');
  const { subjects, questions, source } = await syncMcqBankWithFallback();

  onProgress?.(45, 'Checking clinical image assets...');
  let imageUrls: string[] = [];
  if (source === 'server') {
    try {
      const manifestRes = await fetch(`/api/offline/manifest?t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (manifestRes.ok) {
        const manifest = (await manifestRes.json()) as { imageUrls?: string[] };
        imageUrls = Array.isArray(manifest.imageUrls) ? manifest.imageUrls : [];
      }
    } catch {
      // Fallback below
    }
  }

  if (imageUrls.length === 0) {
    const urlSet = new Set<string>();
    for (const q of questions) {
      if (q.imageUrl) urlSet.add(q.imageUrl);
    }
    imageUrls = Array.from(urlSet);
  }

  let cachedImages = 0;
  if (typeof window !== 'undefined' && 'caches' in window && imageUrls.length > 0) {
    try {
      const cache = await window.caches.open(IMAGE_CACHE_NAME);
      for (let i = 0; i < imageUrls.length; i++) {
        const rawUrl = imageUrls[i];
        const url =
          rawUrl.startsWith('/assets/') || rawUrl.startsWith('/src/assets/')
            ? `.${rawUrl}`
            : rawUrl;
        try {
          const resp = await fetch(url);
          if (resp.ok) {
            await cache.put(url, resp.clone());
            cachedImages++;
          }
        } catch {
          // Ignore individual offline fetch failure
        }
        const pct = 50 + Math.round(((i + 1) / imageUrls.length) * 45);
        onProgress?.(pct, `Caching clinical diagram ${i + 1} of ${imageUrls.length}...`);
      }
    } catch {
      // Cache API unavailable
    }
  }

  onProgress?.(100, 'Offline question bank and diagrams ready.');
  return {
    cachedQuestions: questions.length,
    cachedSubjects: subjects.length,
    cachedImages,
  };
}

export async function getCachedImageCount(): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const cache = await window.caches.open(IMAGE_CACHE_NAME);
    const keys = await cache.keys();
    return keys.length;
  } catch {
    return 0;
  }
}

export async function getCacheStats(
  progress?: StudyProgressState,
): Promise<LocalCacheStats & { cachedImageCount: number }> {
  const db = await openProgressDatabase();
  const cachedImageCount = await getCachedImageCount();
  const idbProgress = progress ?? (await loadStudyProgressFromIdb());
  const progressRecordCount = idbProgress
    ? Object.keys(idbProgress.answersByQuestionId).length +
      idbProgress.bookmarkedIds.length +
      idbProgress.flaggedIds.length +
      Object.keys(idbProgress.notesByQuestionId).length
    : 0;

  let estimatedSizeKb = 0;
  if (idbProgress) {
    estimatedSizeKb = Math.max(
      1,
      Math.round((JSON.stringify(idbProgress).length * 2) / 1024),
    );
  }
  if (db) db.close();

  return {
    cachedSubjectCount: 0,
    cachedQuestionCount: 0,
    cachedImageCount,
    lastSyncedAt: null,
    estimatedSizeKb,
    storageEngine: db ? 'IndexedDB' : 'localStorage',
    subjectCounts: {},
    progressRecordCount,
  };
}

export async function clearLocalQuestionCache(): Promise<void> {
  await purgeLegacyContentCaches();
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      await window.caches.delete(IMAGE_CACHE_NAME);
    } catch {
      // Ignore cache delete errors
    }
  }
}

export interface StudyBackupPayload {
  app: 'FMGE Master Prep';
  version: 1;
  exportedAt: string;
  progress: StudyProgressState;
}

export function buildStudyBackupJson(
  progress: StudyProgressState,
  customModules: unknown[] = [],
): string {
  const payload: StudyBackupPayload & { customModules: unknown[] } = {
    customModules,
    app: 'FMGE Master Prep',
    version: 1,
    exportedAt: new Date().toISOString(),
    progress,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseStudyBackupJson(rawText: string): StudyProgressState {
  const parsed = JSON.parse(rawText) as Partial<StudyBackupPayload> & Partial<StudyProgressState>;
  const source =
    parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : parsed;

  if (!source || typeof source !== 'object') {
    throw new Error('Invalid backup JSON file.');
  }

  return {
    answersByQuestionId:
      source.answersByQuestionId && typeof source.answersByQuestionId === 'object'
        ? source.answersByQuestionId
        : {},
    bookmarkedIds: Array.isArray(source.bookmarkedIds) ? source.bookmarkedIds : [],
    flaggedIds: Array.isArray(source.flaggedIds) ? source.flaggedIds : [],
    lastSubjectId: typeof source.lastSubjectId === 'string' ? source.lastSubjectId : null,
    ratingsByQuestionId:
      source.ratingsByQuestionId && typeof source.ratingsByQuestionId === 'object'
        ? source.ratingsByQuestionId
        : {},
    mistakesByQuestionId:
      source.mistakesByQuestionId && typeof source.mistakesByQuestionId === 'object'
        ? source.mistakesByQuestionId
        : {},
    notesByQuestionId:
      source.notesByQuestionId && typeof source.notesByQuestionId === 'object'
        ? source.notesByQuestionId
        : {},
    sessionHistory: Array.isArray(source.sessionHistory) ? source.sessionHistory : [],
    dailyActivityByDate:
      source.dailyActivityByDate && typeof source.dailyActivityByDate === 'object'
        ? source.dailyActivityByDate
        : {},
    dailyGoal:
      typeof source.dailyGoal === 'number' && source.dailyGoal >= 10 ? source.dailyGoal : 50,
  };
}
