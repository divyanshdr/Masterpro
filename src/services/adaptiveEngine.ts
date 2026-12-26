import {
  McqQuestion,
  QuestionDifficulty,
  StudyProgressState,
  SubjectSummary,
} from '../types/fmge.ts';
import type { LadderSubjectId } from './ladderBank.ts';

export const ADAPTIVE_CACHE_STORAGE_KEY = 'fmge_adaptive_cache_v1';
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const MAX_CACHED_QUESTIONS = 14000;

export interface AdaptiveQuestionMemory {
  questionId: string;
  subjectId: string; // normalized core 19 subject id
  topic: string;
  difficulty: QuestionDifficulty;
  attempts: number;
  correctCount: number;
  wrongCount: number;
  lapseCount: number; // correct -> wrong regressions (or repeated misses)
  consecutiveCorrect: number;
  consecutiveWrong: number;
  lastAnsweredAt: number;
  lastWrongAt: number;
  lastWasCorrect: boolean;
  stabilityDays: number; // FSRS-inspired memory stability S (days)
  difficultyRating: number; // Rasch/Elo item difficulty b_q
  ewmaAccuracy: number; // Exponentially weighted accuracy [0,1]
}

export interface AdaptiveTopicMemory {
  topicKey: string; // `${coreSubjectId}::${topic}`
  subjectId: string;
  topic: string;
  attempts: number;
  correctCount: number;
  wrongCount: number;
  ewmaAccuracy: number;
  lastPracticedAt: number;
}

export interface AdaptiveSubjectAbility {
  subjectId: string;
  theta: number; // latent logistic ability in [-2.6, +2.6]
  attempts: number;
  correctCount: number;
  wrongCount: number;
  lastPracticedAt: number;
}

export interface AdaptiveCacheState {
  version: 1;
  questions: Record<string, AdaptiveQuestionMemory>;
  topics: Record<string, AdaptiveTopicMemory>;
  subjects: Record<string, AdaptiveSubjectAbility>;
  totalRecorded: number;
  seededFromProgressAt: number | null;
  updatedAt: number;
}

export interface AdaptiveEquationSpec {
  id: string;
  label: string;
  formula: string;
  meaning: string;
}

export const ADAPTIVE_EQUATIONS: AdaptiveEquationSpec[] = [
  {
    id: 'retrievability',
    label: 'Forgetting Curve',
    formula: 'R(t) = e^(−Δt / S)',
    meaning:
      'Estimates current recall probability from days elapsed Δt and item memory stability S. Lower R(t) raises review urgency.',
  },
  {
    id: 'stability',
    label: 'Stability Update',
    formula: 'S⁺ = S·(1 + 0.9·(1−R) + 0.35·min(streak,4))  |  S⁻ = max(0.15, 0.42·S)',
    meaning:
      'Correct answers after decay strengthen memory stability steeply; misses collapse stability so the question resurfaces rapidly.',
  },
  {
    id: 'bayesian',
    label: 'Bayesian Weakness',
    formula: 'p_err(T) = (W + α) / (N + α + β),  α=β=2',
    meaning:
      'Beta-Binomial posterior smooths small sample sizes so a 1/2 miss is not over-penalized compared to a persistent 12/20 weak topic.',
  },
  {
    id: 'logistic',
    label: 'Logistic Error Prob.',
    formula: 'P_err(q) = 1 / (1 + e^(θ_s − b_q))',
    meaning:
      'Rasch-style probability of missing question q given subject ability θ_s and calibrated item difficulty b_q.',
  },
  {
    id: 'priority',
    label: 'Adaptive Priority',
    formula:
      'W(q) = (0.34·P_err + 0.24·(1−R) + 0.22·p_T + 0.12·L + 0.08·M)·B_streak·C_cool',
    meaning:
      'Combines error risk, forgetting urgency, topic weakness, lapse count L, exam marks M, miss-streak boost, and short-term cooldown.',
  },
];

export const CORE_TO_LADDER_SUBJECT: Record<string, LadderSubjectId> = {
  anatomy: 'ladder-anatomy',
  physiology: 'ladder-physiology',
  biochemistry: 'ladder-biochem',
  pathology: 'ladder-pathology',
  pharmacology: 'ladder-pharmacology',
  microbiology: 'ladder-microbiology',
  'forensic-medicine': 'ladder-forensic-medicine',
  'community-medicine': 'ladder-psm',
  ophthalmology: 'ladder-ophthalmology',
  ent: 'ladder-ent',
  medicine: 'ladder-medicine',
  surgery: 'ladder-surgery',
  obg: 'ladder-obg',
  pediatrics: 'ladder-pediatrics',
  orthopedics: 'ladder-ortho',
  psychiatry: 'ladder-psychiatry',
  radiology: 'ladder-radiology',
};

const LADDER_TO_CORE_MAP: Record<string, string> = {
  'ladder-anatomy': 'anatomy',
  'ladder-physiology': 'physiology',
  'ladder-biochem': 'biochemistry',
  'ladder-pathology': 'pathology',
  'ladder-pharmacology': 'pharmacology',
  'ladder-microbiology': 'microbiology',
  'ladder-forensic-medicine': 'forensic-medicine',
  'ladder-psm': 'community-medicine',
  'ladder-ophthalmology': 'ophthalmology',
  'ladder-ent': 'ent',
  'ladder-medicine': 'medicine',
  'ladder-surgery': 'surgery',
  'ladder-obg': 'obg',
  'ladder-pediatrics': 'pediatrics',
  'ladder-ortho': 'orthopedics',
  'ladder-psychiatry': 'psychiatry',
  'ladder-radiology': 'radiology',
};

const CORE_SUBJECT_ID_SET = new Set([
  'anatomy',
  'physiology',
  'biochemistry',
  'pathology',
  'pharmacology',
  'microbiology',
  'forensic-medicine',
  'community-medicine',
  'ophthalmology',
  'ent',
  'medicine',
  'surgery',
  'obg',
  'pediatrics',
  'orthopedics',
  'dermatology',
  'psychiatry',
  'radiology',
  'anesthesiology',
]);

const SUBJECT_NAME_MATCHERS: Array<{ coreId: string; terms: string[] }> = [
  { coreId: 'anatomy', terms: ['anatomy', 'neuroanatomy', 'embryology', 'histology'] },
  { coreId: 'physiology', terms: ['physiology'] },
  { coreId: 'biochemistry', terms: ['biochemistry', 'biochem'] },
  { coreId: 'pathology', terms: ['pathology', 'hematology'] },
  { coreId: 'pharmacology', terms: ['pharmacology', 'pharma'] },
  { coreId: 'microbiology', terms: ['microbiology', 'micro'] },
  { coreId: 'forensic-medicine', terms: ['forensic', 'fmt', 'toxicology'] },
  { coreId: 'community-medicine', terms: ['community medicine', 'preventive', 'social medicine', 'psm'] },
  { coreId: 'ophthalmology', terms: ['ophthalmology', 'ophthalm', 'ophth'] },
  { coreId: 'ent', terms: ['ent', 'otorhinolaryngology', 'otolaryngology'] },
  { coreId: 'pediatrics', terms: ['pediatrics', 'paediatrics', 'peds'] },
  { coreId: 'orthopedics', terms: ['orthopedics', 'orthopaedics', 'ortho'] },
  { coreId: 'dermatology', terms: ['dermatology', 'derma', 'venereology'] },
  { coreId: 'psychiatry', terms: ['psychiatry', 'psych'] },
  { coreId: 'radiology', terms: ['radiology', 'radiodiagnosis', 'radio'] },
  { coreId: 'anesthesiology', terms: ['anesthesiology', 'anaesthesiology', 'anesthesia', 'anaesthesia'] },
  { coreId: 'obg', terms: ['obstetrics', 'gynecology', 'gynaecology', 'obg', 'obgyn', 'ob-gyn'] },
  { coreId: 'surgery', terms: ['surgery', 'surgical'] },
  { coreId: 'medicine', terms: ['medicine', 'internal medicine'] },
];

const CORE_SUBJECT_MARKS: Record<string, number> = {
  medicine: 33,
  surgery: 32,
  'community-medicine': 30,
  obg: 30,
  anatomy: 17,
  physiology: 17,
  biochemistry: 17,
  pathology: 17,
  pharmacology: 17,
  microbiology: 17,
  ophthalmology: 15,
  ent: 15,
  pediatrics: 15,
  'forensic-medicine': 10,
  orthopedics: 5,
  dermatology: 5,
  psychiatry: 5,
  radiology: 5,
  anesthesiology: 5,
};

export function getLadderSubjectIdForCore(coreSubjectId: string): LadderSubjectId | null {
  return CORE_TO_LADDER_SUBJECT[coreSubjectId] ?? null;
}

export function normalizeToCoreSubjectId(
  q: Pick<McqQuestion, 'id' | 'subjectId' | 'subject'>,
): string {
  const sid = (q.subjectId ?? '').trim().toLowerCase();
  if (CORE_SUBJECT_ID_SET.has(sid)) return sid;
  if (LADDER_TO_CORE_MAP[sid]) return LADDER_TO_CORE_MAP[sid];

  // Handle common ID prefixes for ladder questions
  const id = (q.id ?? '').toLowerCase();
  if (id.startsWith('anat-')) return 'anatomy';
  if (id.startsWith('biochem-')) return 'biochemistry';
  if (id.startsWith('physio-')) return 'physiology';
  if (id.startsWith('patho-')) return 'pathology';
  if (id.startsWith('pharma-')) return 'pharmacology';
  if (id.startsWith('micro-')) return 'microbiology';
  if (id.startsWith('fmt-')) return 'forensic-medicine';
  if (id.startsWith('psm-')) return 'community-medicine';
  if (id.startsWith('ophth-')) return 'ophthalmology';
  if (id.startsWith('lent-')) return 'ent';
  if (id.startsWith('lmed-')) return 'medicine';
  if (id.startsWith('lsrg-')) return 'surgery';
  if (id.startsWith('obgyn-')) return 'obg';
  if (id.startsWith('lped-')) return 'pediatrics';
  if (id.startsWith('lort-')) return 'orthopedics';
  if (id.startsWith('psych-')) return 'psychiatry';
  if (id.startsWith('radio-')) return 'radiology';

  const combined = `${q.subject ?? ''} ${sid}`.toLowerCase();
  for (const matcher of SUBJECT_NAME_MATCHERS) {
    if (matcher.terms.some((term) => combined.includes(term))) {
      return matcher.coreId;
    }
  }
  return sid || 'medicine';
}

export function getCanonicalTopic(q: Pick<McqQuestion, 'topic' | 'subject'>): string {
  const raw = (q.topic ?? '').trim();
  if (!raw) return (q.subject ?? 'Core Concepts').trim() || 'Core Concepts';
  // Collapse Ladder "Region · L12" style labels into the broader region for topic clustering
  const dotIdx = raw.indexOf(' · L');
  if (dotIdx > 0) return raw.slice(0, dotIdx).trim();
  return raw;
}

export function makeTopicKey(coreSubjectId: string, topic: string): string {
  return `${coreSubjectId}::${topic.trim().toLowerCase()}`;
}

export function baseDifficultyToElo(diff: QuestionDifficulty): number {
  if (diff === 'Easy') return -0.6;
  if (diff === 'Hard') return 0.65;
  return 0.0;
}

export function createEmptyAdaptiveCache(): AdaptiveCacheState {
  return {
    version: 1,
    questions: {},
    topics: {},
    subjects: {},
    totalRecorded: 0,
    seededFromProgressAt: null,
    updatedAt: Date.now(),
  };
}

let memoryCache: AdaptiveCacheState | null = null;

function sanitizeAdaptiveCache(raw: unknown): AdaptiveCacheState {
  if (!raw || typeof raw !== 'object') return createEmptyAdaptiveCache();
  const obj = raw as Partial<AdaptiveCacheState>;
  return {
    version: 1,
    questions: obj.questions && typeof obj.questions === 'object' ? obj.questions : {},
    topics: obj.topics && typeof obj.topics === 'object' ? obj.topics : {},
    subjects: obj.subjects && typeof obj.subjects === 'object' ? obj.subjects : {},
    totalRecorded: typeof obj.totalRecorded === 'number' ? obj.totalRecorded : 0,
    seededFromProgressAt:
      typeof obj.seededFromProgressAt === 'number' ? obj.seededFromProgressAt : null,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
  };
}

export function loadAdaptiveCache(): AdaptiveCacheState {
  if (memoryCache) return memoryCache;
  try {
    const raw = localStorage.getItem(ADAPTIVE_CACHE_STORAGE_KEY);
    if (!raw) {
      memoryCache = createEmptyAdaptiveCache();
      return memoryCache;
    }
    memoryCache = sanitizeAdaptiveCache(JSON.parse(raw));
    return memoryCache;
  } catch {
    memoryCache = createEmptyAdaptiveCache();
    return memoryCache;
  }
}

export function saveAdaptiveCache(state: AdaptiveCacheState): void {
  let toSave = state;
  const keys = Object.keys(state.questions);
  if (keys.length > MAX_CACHED_QUESTIONS) {
    // Keep all questions with wrongCount > 0 or lapseCount > 0, prune oldest easy mastered ones
    const sorted = keys
      .map((k) => state.questions[k])
      .sort((a, b) => {
        const aRisk = a.wrongCount + a.lapseCount * 2;
        const bRisk = b.wrongCount + b.lapseCount * 2;
        if (aRisk !== bRisk) return bRisk - aRisk;
        return b.lastAnsweredAt - a.lastAnsweredAt;
      })
      .slice(0, MAX_CACHED_QUESTIONS - 500);
    const trimmedQuestions: Record<string, AdaptiveQuestionMemory> = {};
    for (const item of sorted) trimmedQuestions[item.questionId] = item;
    toSave = { ...state, questions: trimmedQuestions };
  }

  memoryCache = toSave;
  try {
    localStorage.setItem(ADAPTIVE_CACHE_STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    // Ignore quota errors gracefully; in-memory cache remains active
  }
}

export function clearAdaptiveCache(): AdaptiveCacheState {
  const empty = createEmptyAdaptiveCache();
  memoryCache = empty;
  try {
    localStorage.removeItem(ADAPTIVE_CACHE_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
  return empty;
}

export function clamp(min: number, max: number, value: number): number {
  return Math.max(min, Math.min(max, value));
}

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-clamp(-18, 18, x)));
}

/**
 * Computes current retrievability R(t) = exp(-elapsedDays / S) for an item.
 */
export function computeRetrievability(
  mem: Pick<AdaptiveQuestionMemory, 'lastAnsweredAt' | 'stabilityDays'>,
  now = Date.now(),
): number {
  if (!mem.lastAnsweredAt || mem.stabilityDays <= 0) return 0.5;
  const elapsedDays = Math.max(0, (now - mem.lastAnsweredAt) / DAY_MS);
  return Math.exp(-elapsedDays / Math.max(0.15, mem.stabilityDays));
}

/**
 * Bayesian Beta-Binomial posterior mean and 95% credible interval (Beta(alpha, beta) prior).
 */
export function computeBetaPosterior(
  successes: number,
  trials: number,
  priorAlpha = 2,
  priorBeta = 2,
): { mean: number; low: number; high: number } {
  const a = priorAlpha + Math.max(0, successes);
  const b = priorBeta + Math.max(0, trials - successes);
  const sum = a + b;
  const mean = a / sum;
  const variance = (a * b) / (sum * sum * (sum + 1));
  const sd = Math.sqrt(Math.max(0, variance));
  return {
    mean,
    low: clamp(0, 1, mean - 1.96 * sd),
    high: clamp(0, 1, mean + 1.96 * sd),
  };
}

function applyAnswerToState(
  state: AdaptiveCacheState,
  question: McqQuestion,
  isCorrect: boolean,
  answeredAt: number,
): void {
  const coreSubjectId = normalizeToCoreSubjectId(question);
  const topic = getCanonicalTopic(question);
  const topicKey = makeTopicKey(coreSubjectId, topic);
  const diff: QuestionDifficulty = question.difficulty ?? 'Medium';
  const baseB = baseDifficultyToElo(diff);

  // 1) Update subject latent ability θ (online Elo / Rasch logistic gradient step)
  const prevSubj: AdaptiveSubjectAbility = state.subjects[coreSubjectId] ?? {
    subjectId: coreSubjectId,
    theta: 0,
    attempts: 0,
    correctCount: 0,
    wrongCount: 0,
    lastPracticedAt: answeredAt,
  };
  const prevItem = state.questions[question.id];
  const itemB = prevItem ? prevItem.difficultyRating : baseB;
  const expectedCorrect = sigmoid(prevSubj.theta - itemB);
  const lr = prevSubj.attempts < 20 ? 0.24 : prevSubj.attempts < 80 ? 0.14 : 0.08;
  const nextTheta = clamp(-2.6, 2.6, prevSubj.theta + lr * ((isCorrect ? 1 : 0) - expectedCorrect));

  state.subjects[coreSubjectId] = {
    subjectId: coreSubjectId,
    theta: Math.round(nextTheta * 1000) / 1000,
    attempts: prevSubj.attempts + 1,
    correctCount: prevSubj.correctCount + (isCorrect ? 1 : 0),
    wrongCount: prevSubj.wrongCount + (isCorrect ? 0 : 1),
    lastPracticedAt: Math.max(prevSubj.lastPracticedAt, answeredAt),
  };

  // 2) Update topic memory
  const prevTopic: AdaptiveTopicMemory = state.topics[topicKey] ?? {
    topicKey,
    subjectId: coreSubjectId,
    topic,
    attempts: 0,
    correctCount: 0,
    wrongCount: 0,
    ewmaAccuracy: isCorrect ? 0.72 : 0.28,
    lastPracticedAt: answeredAt,
  };
  const ewmaAlphaTopic = 0.28;
  state.topics[topicKey] = {
    ...prevTopic,
    attempts: prevTopic.attempts + 1,
    correctCount: prevTopic.correctCount + (isCorrect ? 1 : 0),
    wrongCount: prevTopic.wrongCount + (isCorrect ? 0 : 1),
    ewmaAccuracy:
      prevTopic.attempts === 0
        ? isCorrect
          ? 0.75
          : 0.25
        : prevTopic.ewmaAccuracy * (1 - ewmaAlphaTopic) + (isCorrect ? 1 : 0) * ewmaAlphaTopic,
    lastPracticedAt: Math.max(prevTopic.lastPracticedAt, answeredAt),
  };

  // 3) Update per-question memory (stability, retrievability, lapses, Rasch b_q)
  if (!prevItem) {
    const initialWrong = isCorrect ? 0 : 1;
    state.questions[question.id] = {
      questionId: question.id,
      subjectId: coreSubjectId,
      topic,
      difficulty: diff,
      attempts: 1,
      correctCount: isCorrect ? 1 : 0,
      wrongCount: initialWrong,
      lapseCount: initialWrong,
      consecutiveCorrect: isCorrect ? 1 : 0,
      consecutiveWrong: isCorrect ? 0 : 1,
      lastAnsweredAt: answeredAt,
      lastWrongAt: isCorrect ? 0 : answeredAt,
      lastWasCorrect: isCorrect,
      stabilityDays: isCorrect ? 4.5 : 0.45,
      difficultyRating: clamp(-2.0, 2.2, baseB + (isCorrect ? -0.18 : 0.35)),
      ewmaAccuracy: isCorrect ? 0.78 : 0.22,
    };
  } else {
    const rNow = computeRetrievability(prevItem, answeredAt);
    const nextStreakCorrect = isCorrect ? prevItem.consecutiveCorrect + 1 : 0;
    const nextStreakWrong = isCorrect ? 0 : prevItem.consecutiveWrong + 1;
    const wasLapse = !isCorrect && (prevItem.lastWasCorrect || prevItem.wrongCount > 0);
    const nextStability = isCorrect
      ? Math.min(180, prevItem.stabilityDays * (1 + 0.9 * (1 - rNow) + 0.35 * Math.min(nextStreakCorrect, 4)))
      : Math.max(0.15, prevItem.stabilityDays * 0.42);
    const nextDifficulty = clamp(
      -2.0,
      2.2,
      prevItem.difficultyRating + (isCorrect ? -0.1 : 0.24),
    );
    const ewmaAlpha = 0.38;

    state.questions[question.id] = {
      ...prevItem,
      subjectId: coreSubjectId,
      topic,
      difficulty: diff,
      attempts: prevItem.attempts + 1,
      correctCount: prevItem.correctCount + (isCorrect ? 1 : 0),
      wrongCount: prevItem.wrongCount + (isCorrect ? 0 : 1),
      lapseCount: prevItem.lapseCount + (isCorrect ? 0 : wasLapse ? 1 : 0),
      consecutiveCorrect: nextStreakCorrect,
      consecutiveWrong: nextStreakWrong,
      lastAnsweredAt: Math.max(prevItem.lastAnsweredAt, answeredAt),
      lastWrongAt: isCorrect ? prevItem.lastWrongAt : Math.max(prevItem.lastWrongAt, answeredAt),
      lastWasCorrect: isCorrect,
      stabilityDays: Math.round(nextStability * 1000) / 1000,
      difficultyRating: Math.round(nextDifficulty * 1000) / 1000,
      ewmaAccuracy:
        prevItem.ewmaAccuracy * (1 - ewmaAlpha) + (isCorrect ? 1 : 0) * ewmaAlpha,
    };
  }

  state.totalRecorded += 1;
  state.updatedAt = Date.now();
}

export function recordAdaptiveAnswer(
  question: McqQuestion,
  isCorrect: boolean,
  answeredAt = Date.now(),
): AdaptiveCacheState {
  const prev = loadAdaptiveCache();
  const next: AdaptiveCacheState = {
    version: 1,
    questions: { ...prev.questions },
    topics: { ...prev.topics },
    subjects: { ...prev.subjects },
    totalRecorded: prev.totalRecorded,
    seededFromProgressAt: prev.seededFromProgressAt,
    updatedAt: answeredAt,
  };
  applyAnswerToState(next, question, isCorrect, answeredAt);
  saveAdaptiveCache(next);
  return next;
}

/**
 * Seeds any historical answers & mistakes from Main + Ladder progress into the adaptive cache
 * so existing missed questions immediately benefit from equation-based priority scheduling.
 */
export function seedAdaptiveCacheFromProgress(
  mainProgress: StudyProgressState,
  ladderProgress: StudyProgressState,
  allQuestions: McqQuestion[],
): AdaptiveCacheState {
  const current = loadAdaptiveCache();
  if (allQuestions.length === 0) return current;

  let changed = false;
  const next: AdaptiveCacheState = {
    version: 1,
    questions: { ...current.questions },
    topics: { ...current.topics },
    subjects: { ...current.subjects },
    totalRecorded: current.totalRecorded,
    seededFromProgressAt: current.seededFromProgressAt,
    updatedAt: current.updatedAt,
  };

  for (const q of allQuestions) {
    if (next.questions[q.id]) continue;
    const ans =
      mainProgress.answersByQuestionId[q.id] ??
      ladderProgress.answersByQuestionId[q.id];
    const mistake =
      mainProgress.mistakesByQuestionId[q.id] ??
      ladderProgress.mistakesByQuestionId[q.id];
    if (!ans && !mistake) continue;

    if (ans) {
      applyAnswerToState(next, q, ans.isCorrect, ans.answeredAt || Date.now() - 2 * DAY_MS);
    }
    if (mistake) {
      const mem = next.questions[q.id];
      if (mem) {
        const extraMisses = Math.max(0, mistake.missCount - mem.wrongCount);
        if (extraMisses > 0) {
          mem.wrongCount += extraMisses;
          mem.attempts += extraMisses;
          mem.lapseCount += extraMisses;
          mem.lastWrongAt = Math.max(mem.lastWrongAt, mistake.lastMissedAt || 0);
          mem.stabilityDays = mistake.mastered
            ? Math.max(mem.stabilityDays, 5.0)
            : Math.max(0.25, Math.min(mem.stabilityDays, 0.8));
          mem.difficultyRating = clamp(-2.0, 2.2, mem.difficultyRating + 0.16 * Math.min(extraMisses, 3));
        }
      } else {
        applyAnswerToState(next, q, false, mistake.lastMissedAt || Date.now() - DAY_MS);
        const created = next.questions[q.id];
        if (created && mistake.missCount > 1) {
          created.wrongCount = mistake.missCount;
          created.attempts = mistake.missCount + mistake.reworkSuccessCount;
          created.correctCount = mistake.reworkSuccessCount;
          created.lapseCount = mistake.missCount;
          created.stabilityDays = mistake.mastered ? 5.0 : 0.4;
        }
      }
    }
    changed = true;
  }

  if (changed || next.seededFromProgressAt === null) {
    next.seededFromProgressAt = Date.now();
    saveAdaptiveCache(next);
    return next;
  }
  return current;
}

export interface AdaptiveScoreBreakdown {
  questionId: string;
  priority: number;
  errorProb: number;
  forgettingUrgency: number;
  topicWeakness: number;
  retrievability: number;
  lapseBoost: number;
  examWeight: number;
  isSeen: boolean;
  isMistake: boolean;
}

/** A miss stays open until the question is answered correctly twice in a row. */
function isOpenMiss(mem: { wrongCount: number; consecutiveCorrect: number }): boolean {
  return mem.wrongCount > 0 && mem.consecutiveCorrect < 2;
}

export function scoreQuestionAdaptivePriority(
  question: McqQuestion,
  cache: AdaptiveCacheState,
  now = Date.now(),
  strategy: 'adaptive' | 'weak_focus' | 'pyq_adaptive' | 'mistakes_boost' | 'balanced' = 'adaptive',
): AdaptiveScoreBreakdown {
  const coreId = normalizeToCoreSubjectId(question);
  const topic = getCanonicalTopic(question);
  const topicKey = makeTopicKey(coreId, topic);
  const mem = cache.questions[question.id];
  const topicMem = cache.topics[topicKey];
  const subjMem = cache.subjects[coreId];

  const marks = CORE_SUBJECT_MARKS[coreId] ?? 10;
  const examWeight = clamp(0.15, 1, marks / 33);

  // Bayesian Beta(2,2) topic error probability
  const topicWeakness = topicMem
    ? (topicMem.wrongCount + 2) / (topicMem.attempts + 4)
    : 0.46;

  if (!mem) {
    // Unseen question: balanced exploration weighted by topic weakness & exam marks
    const baseUnseen = strategy === 'mistakes_boost' ? 0.22 : strategy === 'weak_focus' ? 0.3 : 0.42;
    const pyqBonus = question.yearTag ? 0.06 : 0;
    const priority = baseUnseen + 0.24 * topicWeakness + 0.1 * examWeight + pyqBonus;
    return {
      questionId: question.id,
      priority: Math.max(0.05, priority),
      errorProb: 0.5,
      forgettingUrgency: 0.5,
      topicWeakness,
      retrievability: 1,
      lapseBoost: 0,
      examWeight,
      isSeen: false,
      isMistake: false,
    };
  }

  const retrievability = computeRetrievability(mem, now);
  const forgettingUrgency = 1 - retrievability;

  const theta = subjMem?.theta ?? 0;
  const itemErrorPosterior = (mem.wrongCount + 1.5) / (mem.attempts + 3);
  const effectiveB = mem.difficultyRating + 0.9 * (itemErrorPosterior - 0.5);
  const errorProb = 1 - sigmoid(theta - effectiveB);

  const lapseBoost = Math.min(1, 0.35 * Math.log(1 + mem.lapseCount));
  const streakBoost = 1 + 0.28 * Math.min(mem.consecutiveWrong, 3);
  const elapsedMin = Math.max(0, (now - mem.lastAnsweredAt) / MINUTE_MS);
  const cooldown = 1 - 0.82 * Math.exp(-elapsedMin / 8);

  const isMistake = isOpenMiss(mem);
  const mistakeBonus =
    strategy === 'mistakes_boost'
      ? isMistake
        ? 0.42
        : 0
      : strategy === 'weak_focus'
        ? isMistake
          ? 0.28
          : 0
        : isMistake && !mem.lastWasCorrect
          ? 0.22
          : 0;

  const rawWeight =
    0.34 * errorProb +
    0.24 * forgettingUrgency +
    0.22 * topicWeakness +
    0.12 * lapseBoost +
    0.08 * examWeight +
    mistakeBonus;

  const priority = Math.max(0.04, rawWeight * streakBoost * cooldown);

  return {
    questionId: question.id,
    priority,
    errorProb,
    forgettingUrgency,
    topicWeakness,
    retrievability,
    lapseBoost,
    examWeight,
    isSeen: true,
    isMistake,
  };
}

export interface AdaptiveSelectOptions {
  limit: number | 'all';
  strategy?: 'adaptive' | 'weak_focus' | 'pyq_adaptive' | 'mistakes_boost' | 'balanced';
  cache?: AdaptiveCacheState;
  deterministicTopFraction?: number; // fraction guaranteed from highest-priority items
  now?: number;
}

export interface AdaptiveSelectResult {
  questions: McqQuestion[];
  stats: {
    totalPool: number;
    missedIncluded: number;
    dueIncluded: number;
    freshIncluded: number;
    avgPriority: number;
    avgErrorProb: number;
  };
}

/**
 * Efraimidis-Spirakis weighted sampling without replacement using adaptive priority equations,
 * guaranteeing high-priority weak/missed questions appear frequently without rigid repetition.
 */
export function selectAdaptiveQuestions(
  pool: McqQuestion[],
  options: AdaptiveSelectOptions,
): AdaptiveSelectResult {
  if (pool.length === 0) {
    return {
      questions: [],
      stats: {
        totalPool: 0,
        missedIncluded: 0,
        dueIncluded: 0,
        freshIncluded: 0,
        avgPriority: 0,
        avgErrorProb: 0,
      },
    };
  }

  const cache = options.cache ?? loadAdaptiveCache();
  const strategy = options.strategy ?? 'adaptive';
  const now = options.now ?? Date.now();
  const targetCount =
    options.limit === 'all' ? pool.length : Math.min(pool.length, Math.max(1, options.limit));

  const scored = pool.map((q) => ({
    q,
    b: scoreQuestionAdaptivePriority(q, cache, now, strategy),
  }));

  const detFrac =
    options.deterministicTopFraction ??
    (strategy === 'mistakes_boost' ? 0.65 : strategy === 'weak_focus' ? 0.55 : 0.35);

  // Sort once by priority for deterministic weak-question anchor
  const byPriority = [...scored].sort((a, b) => b.b.priority - a.b.priority);
  const topAnchorCount = Math.min(
    targetCount,
    Math.floor(targetCount * detFrac),
    byPriority.filter((x) => x.b.isSeen && (x.b.isMistake || x.b.forgettingUrgency > 0.25)).length,
  );

  const chosen: Array<{ q: McqQuestion; b: AdaptiveScoreBreakdown }> = byPriority.slice(0, topAnchorCount);
  const chosenIds = new Set(chosen.map((c) => c.q.id));

  // Weighted sampling without replacement for the remaining slots using temperature-sharpened priority
  const temp = strategy === 'weak_focus' ? 1.8 : strategy === 'mistakes_boost' ? 2.1 : 1.45;
  const remaining = scored
    .filter((x) => !chosenIds.has(x.q.id))
    .map((x) => {
      const w = Math.pow(Math.max(0.02, x.b.priority), temp);
      const u = Math.max(1e-6, Math.random());
      const key = Math.pow(u, 1 / w);
      return { ...x, key };
    })
    .sort((a, b) => b.key - a.key);

  const needed = Math.max(0, targetCount - chosen.length);
  const picked = [...chosen, ...remaining.slice(0, needed)];

  // Light interleave shuffle inside deck so weak questions aren't all clumped on Q1-Q3
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }

  let missedIncluded = 0;
  let dueIncluded = 0;
  let freshIncluded = 0;
  let sumPriority = 0;
  let sumErr = 0;
  for (const item of picked) {
    if (item.b.isMistake) missedIncluded += 1;
    if (item.b.isSeen && item.b.retrievability < 0.78) dueIncluded += 1;
    if (!item.b.isSeen) freshIncluded += 1;
    sumPriority += item.b.priority;
    sumErr += item.b.errorProb;
  }

  return {
    questions: picked.map((p) => p.q),
    stats: {
      totalPool: pool.length,
      missedIncluded,
      dueIncluded,
      freshIncluded,
      avgPriority: Math.round((sumPriority / picked.length) * 100) / 100,
      avgErrorProb: Math.round((sumErr / picked.length) * 100),
    },
  };
}

export interface AdaptiveWeakQuestionRow {
  question: McqQuestion;
  memory: AdaptiveQuestionMemory;
  priority: number;
  errorProbPercent: number;
  retrievabilityPercent: number;
  topicWeaknessPercent: number;
}

export interface AdaptiveWeakTopicRow {
  topicKey: string;
  subjectId: string;
  subjectName: string;
  topic: string;
  attempts: number;
  wrong: number;
  accuracyPercent: number;
  bayesianErrorPercent: number;
  ciLowPercent: number;
  ciHighPercent: number;
  ewmaPercent: number;
}

export interface AdaptiveSummary {
  cachedQuestionCount: number;
  cachedTopicCount: number;
  totalMissedCached: number;
  dueForReviewCount: number;
  atRiskCount: number;
  avgRetrievabilityPercent: number;
  globalTheta: number;
  weakestQuestions: AdaptiveWeakQuestionRow[];
  weakestTopics: AdaptiveWeakTopicRow[];
}

export function getAdaptiveSummary(
  cache: AdaptiveCacheState,
  allQuestions: McqQuestion[],
  subjects: SubjectSummary[],
  now = Date.now(),
): AdaptiveSummary {
  const subjectNameMap = new Map(subjects.map((s) => [s.id, s.shortName]));
  const questionMap = new Map<string, McqQuestion>();
  for (const q of allQuestions) {
    if (!questionMap.has(q.id)) questionMap.set(q.id, q);
  }

  const memories = Object.values(cache.questions);
  let totalMissedCached = 0;
  let dueForReviewCount = 0;
  let atRiskCount = 0;
  let sumRetrievability = 0;

  const weakestQuestions: AdaptiveWeakQuestionRow[] = [];

  for (const mem of memories) {
    const r = computeRetrievability(mem, now);
    sumRetrievability += r;
    if (isOpenMiss(mem)) totalMissedCached += 1;
    if (r < 0.78) dueForReviewCount += 1;
    if (r < 0.55) atRiskCount += 1;

    const q = questionMap.get(mem.questionId);
    if (q && (isOpenMiss(mem) || r < 0.72)) {
      const b = scoreQuestionAdaptivePriority(q, cache, now, 'weak_focus');
      weakestQuestions.push({
        question: q,
        memory: mem,
        priority: Math.round(b.priority * 100) / 100,
        errorProbPercent: Math.round(b.errorProb * 100),
        retrievabilityPercent: Math.round(r * 100),
        topicWeaknessPercent: Math.round(b.topicWeakness * 100),
      });
    }
  }

  weakestQuestions.sort(
    (a, b) =>
      b.memory.wrongCount - a.memory.wrongCount ||
      b.priority - a.priority,
  );

  const weakestTopics: AdaptiveWeakTopicRow[] = Object.values(cache.topics)
    .filter((t) => t.attempts >= 1)
    .map((t) => {
      const post = computeBetaPosterior(t.wrongCount, t.attempts, 2, 2);
      return {
        topicKey: t.topicKey,
        subjectId: t.subjectId,
        subjectName: subjectNameMap.get(t.subjectId) ?? t.subjectId,
        topic: t.topic,
        attempts: t.attempts,
        wrong: t.wrongCount,
        accuracyPercent: Math.round((t.correctCount / t.attempts) * 100),
        bayesianErrorPercent: Math.round(post.mean * 100),
        ciLowPercent: Math.round(post.low * 100),
        ciHighPercent: Math.round(post.high * 100),
        ewmaPercent: Math.round(t.ewmaAccuracy * 100),
      };
    })
    .sort((a, b) => b.bayesianErrorPercent - a.bayesianErrorPercent || b.wrong - a.wrong);

  const subjAbilities = Object.values(cache.subjects);
  const globalTheta =
    subjAbilities.length > 0
      ? Math.round(
          (subjAbilities.reduce((acc, s) => acc + s.theta * s.attempts, 0) /
            Math.max(
              1,
              subjAbilities.reduce((acc, s) => acc + s.attempts, 0),
            )) *
            100,
        ) / 100
      : 0;

  return {
    cachedQuestionCount: memories.length,
    cachedTopicCount: Object.keys(cache.topics).length,
    totalMissedCached,
    dueForReviewCount,
    atRiskCount,
    avgRetrievabilityPercent:
      memories.length > 0 ? Math.round((sumRetrievability / memories.length) * 100) : 100,
    globalTheta,
    weakestQuestions: weakestQuestions.slice(0, 12),
    weakestTopics: weakestTopics.slice(0, 12),
  };
}
