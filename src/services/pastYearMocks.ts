import { McqQuestion } from '../types/fmge.ts';

export type PastYearMockId =
  | 'fmge-jan-2025-p1'
  | 'fmge-jan-2025-p2'
  | 'fmge-june-2024'
  | 'fmge-jan-2024'
  | 'fmge-jan-2023'
  | 'fmge-june-2022'
  | 'fmge-dec-2021'
  | 'neet-pg-2025'
  | 'neet-pg-2024'
  | 'neet-pg-2018';

export type PastYearExamType = 'FMGE' | 'NEET PG';

export interface PastYearMockMeta {
  id: PastYearMockId;
  idPrefix: string;
  exam: PastYearExamType;
  title: string;
  shortTitle: string;
  year: number;
  category: 'Recall Paper' | 'Past Year Paper';
  description: string;
  durationMinutes: number;
  expectedQuestionLabel: string;
  jsonUrl: string;
  sourceFileName: string;
  hasBundledFile?: boolean;
}

export const PAST_YEAR_MOCKS: PastYearMockMeta[] = [
  {
    id: 'fmge-jan-2025-p1',
    idPrefix: 'fmgejan2025p1-',
    exam: 'FMGE',
    title: 'FMGE Jan 2025 (Part 1)',
    shortTitle: 'FMGE Jan 2025 P1',
    year: 2025,
    category: 'Past Year Paper',
    description:
      '150-MCQ Part 1 paper with detailed explanations and 29 clinical question images extracted cleanly without solution diagrams.',
    durationMinutes: 150,
    expectedQuestionLabel: '150 MCQs · Part 1 · 29 Images',
    jsonUrl: './assets/aistudio/mocks/fmge_jan_2025_part1.json',
    sourceFileName: 'FMGE_Jan_2025_Part_1.pdf',
  },
  {
    id: 'fmge-jan-2025-p2',
    idPrefix: 'fmgejan2025p2-',
    exam: 'FMGE',
    title: 'FMGE Jan 2025 (Part 2)',
    shortTitle: 'FMGE Jan 2025 P2',
    year: 2025,
    category: 'Past Year Paper',
    description:
      '150-MCQ Part 2 paper covering all 19 subjects with explanations and 38 question-stem clinical and imaging spotters.',
    durationMinutes: 150,
    expectedQuestionLabel: '150 MCQs · Part 2 · 38 Images',
    jsonUrl: './assets/aistudio/mocks/fmge_jan_2025_part2.json',
    sourceFileName: 'FMGE_Jan_2025_Part_2.pdf',
  },
  {
    id: 'fmge-june-2024',
    idPrefix: 'fmgejun2024-',
    exam: 'FMGE',
    title: 'FMGE June 2024 PYQs',
    shortTitle: 'FMGE June 2024',
    year: 2024,
    category: 'Past Year Paper',
    description:
      '54 high-yield past-year MCQs across all 19 subjects with concise explanations.',
    durationMinutes: 60,
    expectedQuestionLabel: '54 MCQs · 19 Subjects',
    jsonUrl: './assets/aistudio/mocks/fmge_june_2024_pyqs.json',
    sourceFileName: 'FMGE_June_2024_Question_Paper.pdf',
  },
  {
    id: 'fmge-jan-2024',
    idPrefix: 'fmgejan2024-',
    exam: 'FMGE',
    title: 'FMGE Jan 2024 PYQs',
    shortTitle: 'FMGE Jan 2024',
    year: 2024,
    category: 'Past Year Paper',
    description:
      '61 high-yield past-year MCQs across all 19 subjects with concise explanations.',
    durationMinutes: 65,
    expectedQuestionLabel: '61 MCQs · 19 Subjects',
    jsonUrl: './assets/aistudio/mocks/fmge_jan_2024_pyqs.json',
    sourceFileName: 'FMGE_Jan_2024_Question_paper.pdf',
  },
  {
    id: 'fmge-jan-2023',
    idPrefix: 'fmgejan2023-',
    exam: 'FMGE',
    title: 'FMGE Jan 2023 PYQs',
    shortTitle: 'FMGE Jan 2023',
    year: 2023,
    category: 'Past Year Paper',
    description:
      'Full 299-MCQ past-year paper spanning all 19 subjects with 77 watermark-free clinical, radiology, and histology images.',
    durationMinutes: 300,
    expectedQuestionLabel: '299 MCQs · 19 Subjects · 77 Images',
    jsonUrl: './assets/aistudio/mocks/fmge_jan_2023_pyqs.json',
    sourceFileName: 'fmge-jan-2023-pyq-pdf.pdf',
  },
  {
    id: 'fmge-june-2022',
    idPrefix: 'fmgejun2022-',
    exam: 'FMGE',
    title: 'FMGE June 2022 PYQs',
    shortTitle: 'FMGE June 2022',
    year: 2022,
    category: 'Past Year Paper',
    description:
      'Full 300-MCQ past-year paper across all 19 subjects with 70 image-based clinical and diagnostic items.',
    durationMinutes: 300,
    expectedQuestionLabel: '300 MCQs · 19 Subjects · 70 Images',
    jsonUrl: './assets/aistudio/mocks/fmge_june_2022_pyqs.json',
    sourceFileName: 'fmge-jun-2022-pyq-pdf.pdf',
  },
  {
    id: 'fmge-dec-2021',
    idPrefix: 'fmgedec2021-',
    exam: 'FMGE',
    title: 'FMGE Dec 2021 PYQs',
    shortTitle: 'FMGE Dec 2021',
    year: 2021,
    category: 'Past Year Paper',
    description:
      'Full 300-MCQ past-year paper across all 19 subjects with 74 image-based clinical, X-ray, and pathology items.',
    durationMinutes: 300,
    expectedQuestionLabel: '300 MCQs · 19 Subjects · 74 Images',
    jsonUrl: './assets/aistudio/mocks/fmge_dec_2021_pyqs.json',
    sourceFileName: 'FMGE-dec-2021-pyq-pdf.pdf',
  },
  {
    id: 'neet-pg-2024',
    idPrefix: 'neetpg2024-',
    exam: 'NEET PG',
    title: 'NEET PG 2024 PYQs',
    shortTitle: 'NEET PG 2024',
    year: 2024,
    category: 'Past Year Paper',
    description:
      '40-question past year paper across all 19 subjects with 18 clinical spotters, ECGs, and topic classifications.',
    durationMinutes: 45,
    expectedQuestionLabel: '40 MCQs · 19 Subjects · 18 Images',
    jsonUrl: './assets/aistudio/mocks/neet_pg_2024_pyqs.json',
    sourceFileName: 'NEET-PG-PYQs-2024.pdf',
  },
  {
    id: 'neet-pg-2018',
    idPrefix: 'neetpg2018-',
    exam: 'NEET PG',
    title: 'NEET PG 2018 PYQs',
    shortTitle: 'NEET PG 2018',
    year: 2018,
    category: 'Past Year Paper',
    description:
      'Full 300-MCQ past year exam paper spanning all 19 subjects with 31 image-based clinical and radiology items.',
    durationMinutes: 210,
    expectedQuestionLabel: '300 MCQs · 19 Subjects · 31 Images',
    jsonUrl: './assets/aistudio/mocks/neet_pg_2018_pyqs.json',
    sourceFileName: 'NEET-PG-2018-PYQS.pdf',
  },
  {
    id: 'neet-pg-2025',
    idPrefix: 'neetpg2025-',
    exam: 'NEET PG',
    title: 'NEET PG 2025 Recall',
    shortTitle: 'NEET PG 2025',
    year: 2025,
    category: 'Recall Paper',
    description:
      'Separate recall paper organized across 19 clinical and pre/para-clinical subjects.',
    durationMinutes: 210,
    expectedQuestionLabel: 'Recall Paper · 19 Subjects',
    jsonUrl: './assets/aistudio/mocks/neet_pg_2025_recall.json',
    sourceFileName: 'NEET-PG-Recall-Questions-2025.pdf',
    hasBundledFile: false,
  },
];

export interface PastYearMockDataset {
  meta: PastYearMockMeta;
  available: boolean;
  questions: McqQuestion[];
  subjectCount: number;
  imageQuestionCount: number;
}

const mockCache = new Map<PastYearMockId, PastYearMockDataset>();
const inflightMockLoads = new Map<PastYearMockId, Promise<PastYearMockDataset>>();

export function isLadderQuestion(q: Pick<McqQuestion, 'id' | 'subjectId'>): boolean {
  return (
    q.subjectId === 'ladder-anatomy' ||
    q.subjectId === 'ladder-biochem' ||
    q.subjectId === 'ladder-physiology' ||
    q.subjectId === 'ladder-pharmacology' ||
    q.subjectId === 'ladder-microbiology' ||
    q.subjectId === 'ladder-forensic-medicine' ||
    q.subjectId === 'ladder-psychiatry' ||
    q.subjectId === 'ladder-radiology' ||
    q.subjectId === 'ladder-obg' ||
    q.subjectId === 'ladder-ophthalmology' ||
    q.subjectId === 'ladder-pathology' ||
    q.subjectId === 'ladder-psm' ||
    q.subjectId === 'ladder-medicine' ||
    q.subjectId === 'ladder-pediatrics' ||
    q.subjectId === 'ladder-ent' ||
    q.subjectId === 'ladder-ortho' ||
    q.subjectId === 'ladder-surgery' ||
    q.id.startsWith('anat-') ||
    q.id.startsWith('biochem-') ||
    q.id.startsWith('physio-') ||
    q.id.startsWith('pharma-') ||
    q.id.startsWith('micro-') ||
    q.id.startsWith('fmt-') ||
    q.id.startsWith('psych-') ||
    q.id.startsWith('radio-') ||
    q.id.startsWith('obgyn-') ||
    q.id.startsWith('ophth-') ||
    q.id.startsWith('patho-') ||
    q.id.startsWith('psm-') ||
    q.id.startsWith('lmed-') ||
    q.id.startsWith('lped-') ||
    q.id.startsWith('lent-') ||
    q.id.startsWith('lort-') ||
    q.id.startsWith('lsrg-')
  );
}

export function getPastYearMockIdForQuestion(
  q: Pick<McqQuestion, 'id' | 'subjectId'>,
): PastYearMockId | null {
  for (const meta of PAST_YEAR_MOCKS) {
    if (q.id.startsWith(meta.idPrefix) || q.subjectId === meta.id) {
      return meta.id;
    }
  }
  return null;
}

export function isPastYearMockQuestion(
  q: Pick<McqQuestion, 'id' | 'subjectId'>,
): boolean {
  return getPastYearMockIdForQuestion(q) !== null;
}

interface RawMockPayload {
  questions?: unknown[];
}

function isValidMcqItem(raw: unknown): raw is McqQuestion {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Partial<McqQuestion>;
  return (
    typeof item.id === 'string' &&
    item.id.trim().length > 0 &&
    typeof item.question === 'string' &&
    item.question.trim().length > 0 &&
    Array.isArray(item.options) &&
    item.options.length === 4 &&
    (item.correctIndex === 0 ||
      item.correctIndex === 1 ||
      item.correctIndex === 2 ||
      item.correctIndex === 3)
  );
}

function emptyMockDataset(meta: PastYearMockMeta): PastYearMockDataset {
  return {
    meta,
    available: false,
    questions: [],
    subjectCount: 0,
    imageQuestionCount: 0,
  };
}

const MOCK_RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
let mockRateLimitedUntil = 0;

async function fetchMockWithRetry(
  url: string,
  init?: RequestInit,
  maxRetries = 2,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init);
    if (!MOCK_RETRYABLE_STATUSES.has(res.status) || attempt >= maxRetries) {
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

export async function loadPastYearMockDataset(
  mockId: PastYearMockId,
): Promise<PastYearMockDataset> {
  const cached = mockCache.get(mockId);
  if (cached) return cached;

  const inflight = inflightMockLoads.get(mockId);
  if (inflight) return inflight;

  const meta = PAST_YEAR_MOCKS.find((m) => m.id === mockId);
  if (!meta) {
    throw new Error(`Unknown past year mock test: ${mockId}`);
  }

  if (meta.hasBundledFile === false) {
    const empty = emptyMockDataset(meta);
    mockCache.set(mockId, empty);
    return empty;
  }

  if (Date.now() < mockRateLimitedUntil) {
    return emptyMockDataset(meta);
  }

  const promise = fetchMockWithRetry(meta.jsonUrl, { cache: 'default' })
    .then(async (res) => {
      if (res.status === 429) {
        mockRateLimitedUntil = Date.now() + 15_000;
        return emptyMockDataset(meta);
      }
      if (!res.ok) {
        return emptyMockDataset(meta);
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        return emptyMockDataset(meta);
      }
      const payload = (await res.json()) as RawMockPayload | McqQuestion[];
      const rawList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.questions)
          ? payload.questions
          : [];
      const validQuestions: McqQuestion[] = rawList
        .filter(isValidMcqItem)
        .map((q) => ({
          ...q,
          yearTag: q.yearTag ?? meta.shortTitle,
          explanation:
            q.explanation?.trim() ||
            'No written explanation was included in the source past-year paper.',
        }));

      if (validQuestions.length === 0) {
        return emptyMockDataset(meta);
      }

      const subjectSet = new Set(
        validQuestions.map((q) => q.subject || q.subjectId || 'General'),
      );
      const imageCount = validQuestions.filter(
        (q) => q.hasImage === true || Boolean(q.imageUrl) || (q.imageUrls?.length ?? 0) > 0,
      ).length;

      const dataset: PastYearMockDataset = {
        meta,
        available: true,
        questions: validQuestions,
        subjectCount: subjectSet.size,
        imageQuestionCount: imageCount,
      };
      mockCache.set(mockId, dataset);
      return dataset;
    })
    .catch(() => emptyMockDataset(meta))
    .finally(() => {
      inflightMockLoads.delete(mockId);
    });

  inflightMockLoads.set(mockId, promise);
  return promise;
}

let inflightAllMocksPromise: Promise<PastYearMockDataset[]> | null = null;

export async function loadAllPastYearMocks(): Promise<PastYearMockDataset[]> {
  if (PAST_YEAR_MOCKS.every((meta) => mockCache.has(meta.id))) {
    return PAST_YEAR_MOCKS.map((meta) => mockCache.get(meta.id)!);
  }
  if (inflightAllMocksPromise) {
    return inflightAllMocksPromise;
  }

  const run = (async () => {
    const queue = [...PAST_YEAR_MOCKS];
    const worker = async () => {
      while (queue.length > 0 && Date.now() >= mockRateLimitedUntil) {
        await loadPastYearMockDataset(queue.shift()!.id);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    return PAST_YEAR_MOCKS.map((meta) => mockCache.get(meta.id) ?? emptyMockDataset(meta));
  })();

  inflightAllMocksPromise = run;
  try {
    return await run;
  } finally {
    inflightAllMocksPromise = null;
  }
}
