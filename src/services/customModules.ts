import { McqQuestion, QuestionDifficulty } from '../types/fmge.ts';

/**
 * User-imported MCQ modules. Each question's original JSON object is stored untouched
 * in IndexedDB, so nothing is lost on export. Kept in its own database so that cache
 * clearing and progress resets never delete it.
 */
export interface CustomModule {
  id: string;
  subjectName: string;
  moduleName: string;
  description: string;
  meta: Record<string, unknown>;
  items: Array<{ id: string; original: Record<string, unknown> }>;
  createdAt: number;
  updatedAt: number;
}

export interface CustomImportResult {
  modules: CustomModule[];
  added: number;
  updated: number;
  problems: string[];
}

export const CUSTOM_TEMPLATE_JSON = JSON.stringify(
  {
    subjectName: 'Anatomy',
    moduleName: 'Upper limb revision',
    description: 'My own notes',
    questions: [
      {
        question: 'Wrist drop is caused by injury to which nerve?',
        options: ['Median', 'Ulnar', 'Radial', 'Axillary'],
        answer: 'C',
        explanation: 'The radial nerve supplies the wrist extensors.',
        topic: 'Upper limb',
        difficulty: 'Easy',
      },
    ],
  },
  null,
  2,
);

const DB_NAME = 'fmge_custom_modules_v1';
const STORE = 'modules';
const LETTERS = ['a', 'b', 'c', 'd', 'e'] as const;

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): string =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';

function hash(value: string): string {
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = ((h << 5) + h + value.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function slug(value: string): string {
  const s = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  // The hash keeps names apart that slug to the same text (e.g. non-Latin scripts)
  return `${s || 'module'}-${hash(value.toLowerCase())}`;
}

export function isCustomQuestionId(id: string): boolean {
  return id.startsWith('custom-');
}

function parseOptions(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(text);
  if (isObject(raw)) {
    const out: string[] = [];
    for (const letter of LETTERS) {
      const value = raw[letter] ?? raw[letter.toUpperCase()];
      if (value === undefined) break;
      out.push(text(value));
    }
    return out;
  }
  return [];
}

/** `correctIndex` is 0-based; `answer` is a letter or the exact option text. */
function parseCorrectIndex(item: Raw, options: string[]): number | null {
  const index = item.correctIndex ?? item.correct_index;
  if (index !== undefined) {
    const n = Number(index);
    return Number.isInteger(n) && n >= 0 && n < options.length ? n : null;
  }
  const answer = text(item.answer ?? item.correct_answer ?? item.correctAnswer);
  if (!answer) return null;
  const exact = options.findIndex((o) => o.toLowerCase() === answer.toLowerCase());
  if (exact >= 0) return exact;
  const letter = LETTERS.indexOf(answer.toLowerCase() as (typeof LETTERS)[number]);
  return letter >= 0 && letter < options.length ? letter : null;
}

function toQuestion(module: CustomModule, id: string, item: Raw): McqQuestion | null {
  const question = text(item.question ?? item.stem);
  const options = parseOptions(item.options);
  if (!question || options.length < 2 || options.length > 5 || options.some((o) => !o)) return null;
  const correctIndex = parseCorrectIndex(item, options);
  if (correctIndex === null) return null;

  const rawDifficulty = text(item.difficulty).toLowerCase();
  const difficulty: QuestionDifficulty =
    rawDifficulty === 'easy' ? 'Easy' : rawDifficulty === 'hard' ? 'Hard' : 'Medium';
  const imageList = [item.imageUrls ?? item.images ?? []].flat().map(text).filter(Boolean);
  const imageUrl = imageList[0] || text(item.imageUrl ?? item.image_url ?? item.image) || undefined;

  return {
    id,
    subjectId: `custom:${module.id}`,
    subject: module.subjectName,
    question,
    options,
    correctIndex,
    correctAnswerLetter: LETTERS[correctIndex],
    correctAnswerText: options[correctIndex],
    explanation: text(item.explanation ?? item.reason) || 'No explanation provided for this question.',
    clinicalCorrelation: text(item.clinicalCorrelation ?? item.clinical_correlation) || undefined,
    correlationTable: text(item.correlationTable ?? item.correlation_table) || undefined,
    reference: text(item.reference) || undefined,
    topic: text(item.topic) || module.moduleName || module.subjectName,
    difficulty,
    imageUrl,
    imageUrls: imageList.length > 1 ? imageList : undefined,
    hasImage: Boolean(imageUrl),
  };
}

export function getModuleQuestions(module: CustomModule): McqQuestion[] {
  return module.items
    .map((entry) => toQuestion(module, entry.id, entry.original))
    .filter((q): q is McqQuestion => q !== null);
}

/**
 * Accepts one module, an array of modules, or `{ modules: [...] }`.
 * A module with the same subject + module name is merged: matching questions are
 * updated and new ones appended, so earlier questions are never dropped.
 */
export function parseCustomModules(
  rawText: string,
  existing: CustomModule[],
  fallbackName = '',
): CustomImportResult {
  let data: unknown;
  try {
    data = JSON.parse(rawText.replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new Error(`This is not valid JSON. ${err instanceof Error ? err.message : ''}`);
  }

  const list: unknown[] = Array.isArray(data)
    ? data.some((d) => isObject(d) && Array.isArray(d.questions))
      ? data
      : [{ questions: data }]
    : isObject(data) && Array.isArray(data.modules)
      ? data.modules
      : [data];

  const byId = new Map(existing.map((m) => [m.id, m]));
  const changed = new Map<string, CustomModule>();
  const problems: string[] = [];
  let added = 0;
  let updated = 0;
  const now = Date.now();

  for (const entry of list) {
    if (!isObject(entry) || !Array.isArray(entry.questions)) {
      problems.push('Skipped an entry with no "questions" array.');
      continue;
    }
    const { questions, ...meta } = entry;
    const first = isObject(questions[0]) ? questions[0] : {};
    const subjectName = text(
      meta.subjectName ?? meta.subject_name ?? meta.subject ?? first.subjectName ?? first.subject,
    ) || fallbackName;
    if (!subjectName) {
      problems.push('Skipped a module with no "subjectName".');
      continue;
    }
    const moduleName = text(meta.moduleName ?? meta.module_name ?? meta.title ?? meta.name);
    const id = slug(`${subjectName} ${moduleName}`);
    const previous = byId.get(id);
    const items = new Map((previous?.items ?? []).map((i) => [i.id, i.original]));
    const module: CustomModule = {
      id,
      subjectName,
      moduleName,
      description: text(meta.description) || previous?.description || '',
      meta: { ...previous?.meta, ...meta },
      items: [],
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };

    let valid = 0;
    questions.forEach((raw, index) => {
      const item = isObject(raw) ? raw : {};
      const key = text(item.id) || hash(text(item.question ?? item.stem));
      const questionId = `custom-${id}-${key}`;
      if (!toQuestion(module, questionId, item)) {
        problems.push(
          `${subjectName}, question ${index + 1}: needs a question, 2 to 5 options, and "answer" (letter or option text) or "correctIndex" (starting at 0).`,
        );
        return;
      }
      if (items.has(questionId)) updated += 1;
      else added += 1;
      items.set(questionId, item);
      valid += 1;
    });

    if (valid === 0) continue;
    module.items = [...items].map(([itemId, original]) => ({ id: itemId, original }));
    byId.set(id, module);
    changed.set(id, module);
  }

  return { modules: [...changed.values()], added, updated, problems };
}

export function exportModuleJson(module: CustomModule): string {
  return JSON.stringify(
    {
      ...module.meta,
      subjectName: module.subjectName,
      ...(module.moduleName ? { moduleName: module.moduleName } : {}),
      // Keep the stable id so progress still matches if this file is imported again
      questions: module.items.map((i) => ({
        ...i.original,
        id: text(i.original.id) || i.id.slice(`custom-${module.id}-`.length),
      })),
    },
    null,
    2,
  );
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function listCustomModules(): Promise<CustomModule[]> {
  const all = ((await run('readonly', (s) => s.getAll())) ?? []) as CustomModule[];
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveCustomModules(modules: CustomModule[]): Promise<void> {
  // Ask the browser not to evict this data under storage pressure
  void navigator.storage?.persist?.().catch(() => {});
  await run('readwrite', (store) => {
    modules.forEach((m) => store.put(m));
  });
}

export async function deleteCustomModule(id: string): Promise<void> {
  await run('readwrite', (store) => {
    store.delete(id);
  });
}
