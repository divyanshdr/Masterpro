import {
  AttemptSubjectStats,
  AttemptTopicStats,
  McqQuestion,
  QuestionDifficulty,
  SessionHistoryEntry,
  StudyProgressState,
  SubjectSummary,
} from '../types/fmge.ts';
import {
  AdaptiveCacheState,
  computeBetaPosterior,
  computeRetrievability,
  normalizeToCoreSubjectId,
} from './adaptiveEngine.ts';

export interface ReadinessMilestone {
  level: number;
  threshold: number;
  nextThreshold: number;
  label: string;
  description: string;
}

export const READINESS_MILESTONES: ReadinessMilestone[] = [
  {
    level: 0,
    threshold: 0,
    nextThreshold: 10,
    label: 'Explorer',
    description: 'Baseline before finished attempts; complete sets to build weighted readiness.',
  },
  {
    level: 1,
    threshold: 10,
    nextThreshold: 20,
    label: 'Novice',
    description: 'Early subject recall established; finish more subject sets to grow exam coverage.',
  },
  {
    level: 2,
    threshold: 20,
    nextThreshold: 35,
    label: 'Beginner',
    description: 'Core habits forming across multiple weighted subjects.',
  },
  {
    level: 3,
    threshold: 35,
    nextThreshold: 50,
    label: 'Developing',
    description: 'Expanding into higher-weightage FMGE subjects with improving accuracy.',
  },
  {
    level: 4,
    threshold: 50,
    nextThreshold: 65,
    label: 'Competent',
    description: 'Consistent passing trajectory across combined Pre-Clinical & Clinical weightage.',
  },
  {
    level: 5,
    threshold: 65,
    nextThreshold: 80,
    label: 'Proficient',
    description: 'Strong multi-subject recall with reliable Hard/Medium accuracy.',
  },
  {
    level: 6,
    threshold: 80,
    nextThreshold: 92,
    label: 'Advanced',
    description: 'High precision across heavy-weightage FMGE subjects and low wrong penalty.',
  },
  {
    level: 7,
    threshold: 92,
    nextThreshold: 100,
    label: 'Exam Master',
    description: 'Peak readiness across the full 300-mark FMGE weightage distribution.',
  },
];

export type ProficiencyTier =
  | 'unstarted'
  | 'needs-focus'
  | 'building'
  | 'proficient'
  | 'strong';

export interface TopicProficiencyCell {
  topic: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  proficiency: number | null;
  accuracyPercent: number;
  tier: ProficiencyTier;
}

export interface SubjectProficiencySummary {
  subject: SubjectSummary;
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  earnedRightWeight: number;
  wrongPenaltyWeight: number;
  netAbilityScore: number | null;
  proficiency: number | null;
  examWeightSharePercent: number;
  maxExamContribution: number;
  overallContribution: number;
  accuracyPercent: number;
  tier: ProficiencyTier;
  topics: TopicProficiencyCell[];
  // Advanced readiness metrics
  bayesianMasteryPercent: number;
  ciLowPercent: number;
  ciHighPercent: number;
  timeDecayedAccuracyPercent: number | null;
  theta: number;
  retentionPercent: number | null;
  expectedMarkGain: number;
  projectedMarks: number;
}

export interface ReadinessRecommendation {
  subjectId: string;
  subjectName: string;
  shortName: string;
  weightageMarks: number;
  masteryPercent: number;
  expectedMarkGain: number;
  reason: string;
  priorityScore: number;
}

export interface ReadinessForecast {
  passMark: number;
  predictedScore: number; // out of 300
  predictedLow: number; // 95% lower bound
  predictedHigh: number; // 95% upper bound
  passProbabilityPercent: number; // Gaussian CDF P(Score >= 150)
  marksGapToPass: number;
  scoreSlopePerSession: number;
  estimatedSessionsToPass: number | null;
  readinessStatus: 'exam-ready' | 'borderline' | 'building' | 'early';
}

export interface ReadinessPoint {
  step: number;
  attemptId: string;
  attemptTitle: string;
  completedAt: number;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracy: number;
  score: number;
  delta: number;
  levelLabel: string;
}

export interface DifficultyAggregateSummary {
  difficulty: QuestionDifficulty;
  weightMultiplier: number;
  attempted: number;
  correct: number;
  wrong: number;
}

export interface OverallReadinessSummary {
  score: number;
  milestone: ReadinessMilestone;
  nextMilestone: ReadinessMilestone | null;
  progressToNextPercent: number;
  pointsToNext: number;
  totalAttemptsFinished: number;
  totalAttempted: number;
  totalCorrect: number;
  totalWrong: number;
  rawAccuracyPercent: number;
  netAbilityPercent: number;
  earnedRightWeight: number;
  wrongPenaltyWeight: number;
  startedSubjects: number;
  totalSubjects: number;
  totalExamMarks: number;
  difficultyBreakdown: DifficultyAggregateSummary[];
  subjectSummaries: SubjectProficiencySummary[];
  trajectoryPoints: ReadinessPoint[];
  // Advanced readiness analytics
  timeDecayedMasteryPercent: number;
  bayesianGlobalMasteryPercent: number;
  bayesianGlobalCiLow: number;
  bayesianGlobalCiHigh: number;
  avgRetentionPercent: number;
  dueForReviewCount: number;
  atRiskCount: number;
  globalTheta: number;
  forecast: ReadinessForecast;
  topRecommendations: ReadinessRecommendation[];
  halfLifeDays: number;
}

export interface AbilityWeightConfig {
  easyWeight: number;
  mediumWeight: number;
  hardWeight: number;
  wrongPenaltyFactor: number;
  weightByExamMarks: boolean;
}

export const DEFAULT_ABILITY_WEIGHTS: AbilityWeightConfig = {
  easyWeight: 1.0,
  mediumWeight: 1.25,
  hardWeight: 1.5,
  wrongPenaltyFactor: 0.55,
  weightByExamMarks: true,
};

export function getQuestionDifficultyWeight(
  diff: QuestionDifficulty,
  weights: AbilityWeightConfig = DEFAULT_ABILITY_WEIGHTS,
): number {
  if (diff === 'Easy') return weights.easyWeight;
  if (diff === 'Hard') return weights.hardWeight;
  return weights.mediumWeight;
}

export function buildAttemptStatsSnapshot(
  questions: McqQuestion[],
  sessionAnswers: Record<string, number>,
  weights: AbilityWeightConfig = DEFAULT_ABILITY_WEIGHTS,
): {
  attempted: number;
  correct: number;
  incorrect: number;
  accuracy: number;
  earnedRightWeight: number;
  wrongPenaltyWeight: number;
  attemptedWeight: number;
  byDifficulty: Record<
    QuestionDifficulty,
    { attempted: number; correct: number; incorrect: number }
  >;
  bySubject: Record<string, AttemptSubjectStats>;
  byTopic: AttemptTopicStats[];
} {
  let attempted = 0;
  let correct = 0;
  let incorrect = 0;
  let earnedRightWeight = 0;
  let wrongPenaltyWeight = 0;
  let attemptedWeight = 0;

  const byDifficulty: Record<
    QuestionDifficulty,
    { attempted: number; correct: number; incorrect: number }
  > = {
    Easy: { attempted: 0, correct: 0, incorrect: 0 },
    Medium: { attempted: 0, correct: 0, incorrect: 0 },
    Hard: { attempted: 0, correct: 0, incorrect: 0 },
  };

  const bySubject: Record<string, AttemptSubjectStats> = {};
  const topicMap = new Map<string, AttemptTopicStats>();

  for (const q of questions) {
    const choice = sessionAnswers[q.id];
    if (choice === undefined) continue;

    const isOk = choice === q.correctIndex;
    const diff: QuestionDifficulty = q.difficulty ?? 'Medium';
    const w = getQuestionDifficultyWeight(diff, weights);
    const penalty = isOk ? 0 : w * weights.wrongPenaltyFactor;

    attempted += 1;
    attemptedWeight += w;
    byDifficulty[diff].attempted += 1;

    if (isOk) {
      correct += 1;
      earnedRightWeight += w;
      byDifficulty[diff].correct += 1;
    } else {
      incorrect += 1;
      wrongPenaltyWeight += penalty;
      byDifficulty[diff].incorrect += 1;
    }

    const subjId = normalizeToCoreSubjectId(q);
    const subBucket = bySubject[subjId] ?? {
      attempted: 0,
      correct: 0,
      incorrect: 0,
      earnedRightWeight: 0,
      wrongPenaltyWeight: 0,
      attemptedWeight: 0,
    };
    subBucket.attempted += 1;
    subBucket.attemptedWeight += w;
    if (isOk) {
      subBucket.correct += 1;
      subBucket.earnedRightWeight += w;
    } else {
      subBucket.incorrect += 1;
      subBucket.wrongPenaltyWeight += penalty;
    }
    bySubject[subjId] = subBucket;

    const topicName = q.topic?.trim() || 'Core Concepts';
    const tKey = `${subjId}::${topicName}`;
    const tBucket = topicMap.get(tKey) ?? {
      subjectId: subjId,
      topic: topicName,
      attempted: 0,
      correct: 0,
      incorrect: 0,
      earnedRightWeight: 0,
      wrongPenaltyWeight: 0,
      attemptedWeight: 0,
    };
    tBucket.attempted += 1;
    tBucket.attemptedWeight += w;
    if (isOk) {
      tBucket.correct += 1;
      tBucket.earnedRightWeight += w;
    } else {
      tBucket.incorrect += 1;
      tBucket.wrongPenaltyWeight += penalty;
    }
    topicMap.set(tKey, tBucket);
  }

  return {
    attempted,
    correct,
    incorrect,
    accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
    earnedRightWeight: round2(earnedRightWeight),
    wrongPenaltyWeight: round2(wrongPenaltyWeight),
    attemptedWeight: round2(attemptedWeight),
    byDifficulty,
    bySubject,
    byTopic: Array.from(topicMap.values()),
  };
}

function clamp(min: number, max: number, value: number): number {
  return Math.max(min, Math.min(max, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Abramowitz & Stegun approximation for error function erf(x) to evaluate Gaussian CDF.
 */
function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const poly = ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t;
  return sign * (1 - poly * Math.exp(-ax * ax));
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function computeLinearSlope(ys: number[]): number {
  const n = ys.length;
  if (n < 2) return 0;
  const meanX = (n - 1) / 2;
  const meanY = ys.reduce((acc, y) => acc + y, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }
  return den > 0 ? num / den : 0;
}

export function getMilestoneForScore(score: number): ReadinessMilestone {
  for (let i = READINESS_MILESTONES.length - 1; i >= 0; i--) {
    if (score >= READINESS_MILESTONES[i].threshold) {
      return READINESS_MILESTONES[i];
    }
  }
  return READINESS_MILESTONES[0];
}

export function getProficiencyTier(proficiency: number | null, attempted: number): ProficiencyTier {
  if (attempted === 0 || proficiency === null) return 'unstarted';
  if (proficiency < 40) return 'needs-focus';
  if (proficiency < 65) return 'building';
  if (proficiency < 80) return 'proficient';
  return 'strong';
}

export function getProficiencyTierLabel(tier: ProficiencyTier): string {
  switch (tier) {
    case 'unstarted':
      return 'Unstarted';
    case 'needs-focus':
      return 'Needs Focus';
    case 'building':
      return 'Building';
    case 'proficient':
      return 'Proficient';
    case 'strong':
      return 'Strong';
  }
}

function computeSubjectTarget(subject: SubjectSummary): number {
  return Math.max(5, Math.round(Math.max(1, subject.weightageMarks) * 0.8));
}

function computeQualityScore(
  earnedRightWeight: number,
  wrongPenaltyWeight: number,
  attemptedWeight: number,
): number {
  if (attemptedWeight <= 0) return 0;
  const weightedAccuracy = clamp(0, 1, earnedRightWeight / attemptedWeight);
  const netAbilityRatio = clamp(
    0,
    1,
    (earnedRightWeight - wrongPenaltyWeight) / attemptedWeight,
  );
  return (0.4 * weightedAccuracy + 0.6 * netAbilityRatio) * 100;
}

function computeSubjectProficiencyValue(
  stats: AttemptSubjectStats,
  subject: SubjectSummary,
): { proficiency: number | null; netAbility: number | null } {
  if (stats.attempted <= 0 || stats.attemptedWeight <= 0) {
    return { proficiency: null, netAbility: null };
  }
  const quality = computeQualityScore(
    stats.earnedRightWeight,
    stats.wrongPenaltyWeight,
    stats.attemptedWeight,
  );
  const target = computeSubjectTarget(subject);
  const confidence = Math.min(1, stats.attempted / target);
  const proficiency = clamp(0, 100, round1(quality * (0.25 + 0.75 * confidence)));
  return { proficiency, netAbility: round1(quality) };
}

/**
 * Resolves a SessionHistoryEntry into per-subject buckets.
 * Modern entries already carry exact `bySubject`; legacy entries match subject by title
 * or distribute proportionally across FMGE weightage marks.
 */
function resolveEntryBySubject(
  entry: SessionHistoryEntry,
  subjects: SubjectSummary[],
  weights: AbilityWeightConfig,
): Record<string, AttemptSubjectStats> {
  if (entry.bySubject && Object.keys(entry.bySubject).length > 0) {
    return entry.bySubject;
  }

  const w = weights.mediumWeight;
  const attempted = Math.max(0, entry.attempted);
  const correct = Math.max(0, Math.min(attempted, entry.correct));
  const incorrect = Math.max(0, attempted - correct);
  const earnedRightWeight = entry.earnedRightWeight ?? correct * w;
  const wrongPenaltyWeight =
    entry.wrongPenaltyWeight ?? incorrect * w * weights.wrongPenaltyFactor;
  const attemptedWeight = entry.attemptedWeight ?? attempted * w;

  const lowerTitle = entry.title.toLowerCase();
  const matchedSubject = subjects.find(
    (s) =>
      lowerTitle.includes(s.name.toLowerCase()) ||
      lowerTitle.includes(s.shortName.toLowerCase()) ||
      lowerTitle.includes(s.id.toLowerCase()),
  );

  if (matchedSubject) {
    return {
      [matchedSubject.id]: {
        attempted,
        correct,
        incorrect,
        earnedRightWeight,
        wrongPenaltyWeight,
        attemptedWeight,
      },
    };
  }

  // Fallback for legacy multi-subject / mock test entries
  const totalMarks = subjects.reduce((sum, s) => sum + Math.max(1, s.weightageMarks), 0);
  const distributed: Record<string, AttemptSubjectStats> = {};
  for (const s of subjects) {
    const share = totalMarks > 0 ? Math.max(1, s.weightageMarks) / totalMarks : 1 / subjects.length;
    distributed[s.id] = {
      attempted: attempted * share,
      correct: correct * share,
      incorrect: incorrect * share,
      earnedRightWeight: earnedRightWeight * share,
      wrongPenaltyWeight: wrongPenaltyWeight * share,
      attemptedWeight: attemptedWeight * share,
    };
  }
  return distributed;
}

export interface ComputeReadinessOptions {
  adaptiveCache?: AdaptiveCacheState;
  halfLifeDays?: number;
  passMark?: number;
  now?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function computeReadinessDashboard(
  subjects: SubjectSummary[],
  allQuestions: McqQuestion[],
  progress: StudyProgressState,
  weights: AbilityWeightConfig = DEFAULT_ABILITY_WEIGHTS,
  options?: ComputeReadinessOptions,
): OverallReadinessSummary {
  const halfLifeDays = options?.halfLifeDays ?? 21;
  const passMark = options?.passMark ?? 150;
  const now = options?.now ?? Date.now();
  const adaptiveCache = options?.adaptiveCache;
  const decayLambda = Math.LN2 / Math.max(1, halfLifeDays);

  const totalExamMarks = subjects.reduce(
    (sum, s) => sum + (weights.weightByExamMarks ? Math.max(1, s.weightageMarks) : 1),
    0,
  );
  const getSubjectMarks = (s: SubjectSummary) =>
    weights.weightByExamMarks ? Math.max(1, s.weightageMarks) : 1;

  // Map topic question counts per normalized core subject from the live merged question bank
  const bankTopicCountsBySubject = new Map<string, Map<string, number>>();
  const bankCountsBySubject = new Map<string, number>();
  for (const q of allQuestions) {
    const coreId = normalizeToCoreSubjectId(q);
    bankCountsBySubject.set(coreId, (bankCountsBySubject.get(coreId) ?? 0) + 1);
    const tName = q.topic?.trim() || 'Core Concepts';
    const subMap = bankTopicCountsBySubject.get(coreId) ?? new Map<string, number>();
    subMap.set(tName, (subMap.get(tName) ?? 0) + 1);
    bankTopicCountsBySubject.set(coreId, subMap);
  }

  // Aggregate ONLY finished session attempts chronologically (NOT single mid-session MCQ clicks)
  const completedAttempts = [...progress.sessionHistory].sort(
    (a, b) => a.completedAt - b.completedAt,
  );

  // Per-subject time-decayed buckets for exponential recency weighting
  const decayedBySubject = new Map<string, { effAttempted: number; effCorrect: number }>();
  for (const s of subjects) {
    decayedBySubject.set(s.id, { effAttempted: 0, effCorrect: 0 });
  }
  let globalDecayedAttempted = 0;
  let globalDecayedCorrect = 0;

  const cumulativeBySubject = new Map<string, AttemptSubjectStats>();
  for (const s of subjects) {
    cumulativeBySubject.set(s.id, {
      attempted: 0,
      correct: 0,
      incorrect: 0,
      earnedRightWeight: 0,
      wrongPenaltyWeight: 0,
      attemptedWeight: 0,
    });
  }

  const cumulativeTopics = new Map<string, AttemptTopicStats>();
  const topicStatsBySubject = new Map<string, Map<string, AttemptTopicStats>>();
  const difficultyAgg: Record<
    QuestionDifficulty,
    { attempted: number; correct: number; wrong: number }
  > = {
    Easy: { attempted: 0, correct: 0, wrong: 0 },
    Medium: { attempted: 0, correct: 0, wrong: 0 },
    Hard: { attempted: 0, correct: 0, wrong: 0 },
  };

  let totalAttempted = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let globalRightWeight = 0;
  let globalWrongPenalty = 0;
  let globalAttemptedWeight = 0;

  const trajectoryPoints: ReadinessPoint[] = [];
  let prevScore = 0;

  for (let i = 0; i < completedAttempts.length; i++) {
    const attempt = completedAttempts[i];
    const resolvedSubjects = resolveEntryBySubject(attempt, subjects, weights);
    const ageDays = Math.max(0, (now - attempt.completedAt) / DAY_MS);
    const timeWeight = Math.exp(-decayLambda * ageDays);

    for (const [rawSubjId, subStats] of Object.entries(resolvedSubjects)) {
      const subjId = normalizeToCoreSubjectId({ id: '', subjectId: rawSubjId });
      const target = cumulativeBySubject.get(subjId);
      if (!target) continue;
      target.attempted += subStats.attempted;
      target.correct += subStats.correct;
      target.incorrect += subStats.incorrect;
      target.earnedRightWeight += subStats.earnedRightWeight;
      target.wrongPenaltyWeight += subStats.wrongPenaltyWeight;
      target.attemptedWeight += subStats.attemptedWeight;

      const dec = decayedBySubject.get(subjId);
      if (dec) {
        dec.effAttempted += subStats.attempted * timeWeight;
        dec.effCorrect += subStats.correct * timeWeight;
      }
    }

    globalDecayedAttempted += attempt.attempted * timeWeight;
    globalDecayedCorrect += attempt.correct * timeWeight;

    if (Array.isArray(attempt.byTopic)) {
      for (const t of attempt.byTopic) {
        const subjectId = normalizeToCoreSubjectId({ id: '', subjectId: t.subjectId });
        const key = `${subjectId}::${t.topic}`;
        const existing = cumulativeTopics.get(key) ?? {
          subjectId,
          topic: t.topic,
          attempted: 0,
          correct: 0,
          incorrect: 0,
          earnedRightWeight: 0,
          wrongPenaltyWeight: 0,
          attemptedWeight: 0,
        };
        existing.attempted += t.attempted;
        existing.correct += t.correct;
        existing.incorrect += t.incorrect;
        existing.earnedRightWeight += t.earnedRightWeight;
        existing.wrongPenaltyWeight += t.wrongPenaltyWeight;
        existing.attemptedWeight += t.attemptedWeight;
        cumulativeTopics.set(key, existing);
      }
    }

    if (attempt.byDifficulty) {
      for (const d of ['Easy', 'Medium', 'Hard'] as const) {
        const row = attempt.byDifficulty[d];
        if (row) {
          difficultyAgg[d].attempted += row.attempted;
          difficultyAgg[d].correct += row.correct;
          difficultyAgg[d].wrong += row.incorrect;
        }
      }
    } else if (attempt.attempted > 0) {
      difficultyAgg.Medium.attempted += attempt.attempted;
      difficultyAgg.Medium.correct += attempt.correct;
      difficultyAgg.Medium.wrong += attempt.incorrect;
    }

    totalAttempted += attempt.attempted;
    totalCorrect += attempt.correct;
    totalWrong += attempt.incorrect;

    const attW = attempt.attemptedWeight ?? attempt.attempted * weights.mediumWeight;
    const rightW = attempt.earnedRightWeight ?? attempt.correct * weights.mediumWeight;
    const wrongP =
      attempt.wrongPenaltyWeight ??
      attempt.incorrect * weights.mediumWeight * weights.wrongPenaltyFactor;

    globalAttemptedWeight += attW;
    globalRightWeight += rightW;
    globalWrongPenalty += wrongP;

    // Recompute exact subject-weighted overall readiness after this finished attempt
    let overallAfterAttempt = 0;
    for (const s of subjects) {
      const stats = cumulativeBySubject.get(s.id)!;
      const { proficiency } = computeSubjectProficiencyValue(stats, s);
      if (proficiency !== null && totalExamMarks > 0) {
        overallAfterAttempt += proficiency * (getSubjectMarks(s) / totalExamMarks);
      }
    }
    const stepScore = clamp(0, 100, round1(overallAfterAttempt));
    const delta = round1(stepScore - prevScore);
    prevScore = stepScore;

    trajectoryPoints.push({
      step: i + 1,
      attemptId: attempt.id,
      attemptTitle: attempt.title,
      completedAt: attempt.completedAt,
      attempted: attempt.attempted,
      correct: attempt.correct,
      incorrect: attempt.incorrect,
      accuracy: attempt.accuracy,
      score: stepScore,
      delta,
      levelLabel: getMilestoneForScore(stepScore).label,
    });
  }

  for (const topic of cumulativeTopics.values()) {
    const topics = topicStatsBySubject.get(topic.subjectId) ?? new Map<string, AttemptTopicStats>();
    topics.set(topic.topic, topic);
    topicStatsBySubject.set(topic.subjectId, topics);
  }

  // Gather per-subject retention stats from adaptive cache (if provided)
  const retentionBySubject = new Map<string, { sumR: number; count: number }>();
  let totalRetentionSum = 0;
  let totalRetentionCount = 0;
  let dueForReviewCount = 0;
  let atRiskCount = 0;
  if (adaptiveCache) {
    for (const mem of Object.values(adaptiveCache.questions)) {
      const r = computeRetrievability(mem, now);
      totalRetentionSum += r;
      totalRetentionCount += 1;
      if (r < 0.78) dueForReviewCount += 1;
      if (r < 0.55) atRiskCount += 1;
      const bucket = retentionBySubject.get(mem.subjectId) ?? { sumR: 0, count: 0 };
      bucket.sumR += r;
      bucket.count += 1;
      retentionBySubject.set(mem.subjectId, bucket);
    }
  }

  // Final per-subject & per-topic summaries with Bayesian CIs, time-decay, Elo θ, and expected mark gain
  let startedSubjects = 0;
  let exactOverallScore = 0;
  let forecastMeanMarks = 0;
  let forecastVarianceMarks = 0;
  let weightedThetaSum = 0;
  let weightedThetaWeight = 0;

  const subjectSummaries: SubjectProficiencySummary[] = subjects.map((subject) => {
    const stats = cumulativeBySubject.get(subject.id)!;
    const totalQuestions = Math.max(
      subject.questionCount,
      bankCountsBySubject.get(subject.id) ?? 0,
    );
    const roundedAttempted = Math.round(stats.attempted);
    const roundedCorrect = Math.round(stats.correct);
    const roundedWrong = Math.round(stats.incorrect);

    const { proficiency, netAbility } = computeSubjectProficiencyValue(stats, subject);
    const marks = getSubjectMarks(subject);
    const examWeightSharePercent =
      totalExamMarks > 0 ? round1((marks / totalExamMarks) * 100) : 0;
    const maxExamContribution = examWeightSharePercent;
    const overallContribution =
      proficiency !== null && totalExamMarks > 0
        ? round1(proficiency * (marks / totalExamMarks))
        : 0;

    if (roundedAttempted > 0) {
      startedSubjects += 1;
    }
    if (proficiency !== null && totalExamMarks > 0) {
      exactOverallScore += proficiency * (marks / totalExamMarks);
    }

    // Time-decayed evidence blended with Beta(2,2) prior (also integrates adaptive cache hits)
    const dec = decayedBySubject.get(subject.id) ?? { effAttempted: 0, effCorrect: 0 };
    const subjMem = adaptiveCache?.subjects[subject.id];
    const effTrials = Math.max(dec.effAttempted, subjMem ? subjMem.attempts * 0.45 : 0);
    const effSucc =
      dec.effAttempted >= (subjMem ? subjMem.attempts * 0.45 : 0)
        ? dec.effCorrect
        : (subjMem?.correctCount ?? 0) * 0.45;
    const bayesian = computeBetaPosterior(effSucc, effTrials, 2, 2);
    const bayesianMasteryPercent = round1(bayesian.mean * 100);
    const ciLowPercent = round1(bayesian.low * 100);
    const ciHighPercent = round1(bayesian.high * 100);
    const timeDecayedAccuracyPercent =
      dec.effAttempted >= 0.5
        ? round1(clamp(0, 100, (dec.effCorrect / dec.effAttempted) * 100))
        : null;

    const theta = subjMem
      ? round2(subjMem.theta)
      : roundedAttempted > 0
        ? round2(Math.log(Math.max(0.05, bayesian.mean) / Math.max(0.05, 1 - bayesian.mean)))
        : 0;

    weightedThetaSum += theta * marks;
    weightedThetaWeight += marks;

    const retBucket = retentionBySubject.get(subject.id);
    const retentionPercent =
      retBucket && retBucket.count > 0
        ? Math.round((retBucket.sumR / retBucket.count) * 100)
        : null;

    // Projected FMGE marks & variance for this subject (scales smoothly to 300 total)
    const subjExamMarks = totalExamMarks > 0 ? (marks / totalExamMarks) * 300 : 0;
    const retentionFactor = retentionPercent !== null ? 0.72 + 0.28 * (retentionPercent / 100) : 0.92;
    const effectiveP = clamp(0.05, 0.98, bayesian.mean * retentionFactor);
    const projectedMarks = round1(subjExamMarks * effectiveP);
    const subjSd = (bayesian.high - bayesian.low) / 3.92;
    forecastMeanMarks += subjExamMarks * effectiveP;
    forecastVarianceMarks += Math.pow(subjExamMarks * Math.max(0.08, subjSd), 2);

    // Expected mark gain prioritizes heavy-weightage weak subjects
    const weaknessBonus = roundedAttempted > 0 && bayesianMasteryPercent < 60 ? 0.35 : 0;
    const expectedMarkGain = round1(subjExamMarks * (1 - effectiveP) * (1 + weaknessBonus));

    // Build topic cells merging bank topics and finished attempt topic stats
    const bankTopicMap = bankTopicCountsBySubject.get(subject.id) ?? new Map<string, number>();
    const subjectTopicStats = topicStatsBySubject.get(subject.id);
    const allTopicNames = new Set<string>(bankTopicMap.keys());
    for (const topicName of subjectTopicStats?.keys() ?? []) {
      allTopicNames.add(topicName);
    }

    const topics: TopicProficiencyCell[] = Array.from(allTopicNames)
      .map((topicName) => {
        const tStats = subjectTopicStats?.get(topicName);
        const bankTotal = bankTopicMap.get(topicName) ?? tStats?.attempted ?? 0;
        let tProf: number | null = null;
        if (tStats && tStats.attempted > 0 && tStats.attemptedWeight > 0) {
          const tQuality = computeQualityScore(
            tStats.earnedRightWeight,
            tStats.wrongPenaltyWeight,
            tStats.attemptedWeight,
          );
          const tTarget = Math.max(3, Math.min(8, bankTotal || 4));
          const tConf = Math.min(1, tStats.attempted / tTarget);
          tProf = clamp(0, 100, round1(tQuality * (0.4 + 0.6 * tConf)));
        }
        return {
          topic: topicName,
          totalQuestions: bankTotal,
          attempted: tStats?.attempted ?? 0,
          correct: tStats?.correct ?? 0,
          wrong: tStats?.incorrect ?? 0,
          proficiency: tProf,
          accuracyPercent:
            tStats && tStats.attempted > 0
              ? Math.round((tStats.correct / tStats.attempted) * 100)
              : 0,
          tier: getProficiencyTier(tProf, tStats?.attempted ?? 0),
        };
      })
      .sort((a, b) => {
        if (a.attempted > 0 && b.attempted === 0) return -1;
        if (a.attempted === 0 && b.attempted > 0) return 1;
        if (a.proficiency !== null && b.proficiency !== null) {
          return a.proficiency - b.proficiency;
        }
        return b.totalQuestions - a.totalQuestions;
      });

    return {
      subject,
      totalQuestions,
      attempted: roundedAttempted,
      correct: roundedCorrect,
      wrong: roundedWrong,
      earnedRightWeight: round1(stats.earnedRightWeight),
      wrongPenaltyWeight: round1(stats.wrongPenaltyWeight),
      netAbilityScore: netAbility,
      proficiency,
      examWeightSharePercent,
      maxExamContribution,
      overallContribution,
      accuracyPercent:
        roundedAttempted > 0 ? Math.round((roundedCorrect / roundedAttempted) * 100) : 0,
      tier: getProficiencyTier(proficiency, roundedAttempted),
      topics,
      bayesianMasteryPercent,
      ciLowPercent,
      ciHighPercent,
      timeDecayedAccuracyPercent,
      theta,
      retentionPercent,
      expectedMarkGain,
      projectedMarks,
    };
  });

  const score = clamp(0, 100, round1(exactOverallScore));
  const netAbilityPercent =
    globalAttemptedWeight > 0
      ? round1(computeQualityScore(globalRightWeight, globalWrongPenalty, globalAttemptedWeight))
      : 0;

  const globalBayesian = computeBetaPosterior(globalDecayedCorrect, globalDecayedAttempted, 4, 4);
  const timeDecayedMasteryPercent =
    globalDecayedAttempted > 0
      ? round1(clamp(0, 100, (globalDecayedCorrect / globalDecayedAttempted) * 100))
      : score;
  const bayesianGlobalMasteryPercent = round1(globalBayesian.mean * 100);
  const bayesianGlobalCiLow = round1(globalBayesian.low * 100);
  const bayesianGlobalCiHigh = round1(globalBayesian.high * 100);
  const avgRetentionPercent =
    totalRetentionCount > 0 ? Math.round((totalRetentionSum / totalRetentionCount) * 100) : 100;
  const globalTheta =
    weightedThetaWeight > 0 ? round2(weightedThetaSum / weightedThetaWeight) : 0;

  // Compute Predicted FMGE Score (/300), 95% band & pass probability P(Score >= 150)
  const totalEvidence = totalAttempted + (adaptiveCache?.totalRecorded ?? 0);
  const hasRealEvidence = totalEvidence >= 5;
  const predictedScore = hasRealEvidence ? Math.round(clamp(0, 300, forecastMeanMarks)) : 0;
  const forecastSd = hasRealEvidence ? Math.max(8, Math.sqrt(forecastVarianceMarks)) : 0;
  const predictedLow = hasRealEvidence ? Math.round(clamp(0, 300, predictedScore - 1.96 * forecastSd)) : 0;
  const predictedHigh = hasRealEvidence ? Math.round(clamp(0, 300, predictedScore + 1.96 * forecastSd)) : 0;
  const passProbabilityPercent = hasRealEvidence
    ? Math.round(clamp(0, 100, normalCdf((predictedScore - passMark) / forecastSd) * 100))
    : 0;
  const marksGapToPass = Math.max(0, passMark - predictedScore);

  const recentScores = trajectoryPoints.slice(-12).map((pt) => pt.score);
  const scoreSlopePerSession = round2(computeLinearSlope(recentScores));
  const estimatedSessionsToPass =
    predictedScore >= passMark
      ? 0
      : scoreSlopePerSession > 0.25
        ? Math.min(200, Math.ceil(((passMark - predictedScore) / 3) / scoreSlopePerSession))
        : null;

  const readinessStatus: ReadinessForecast['readinessStatus'] = !hasRealEvidence
    ? 'early'
    : predictedScore >= 175
      ? 'exam-ready'
      : predictedScore >= 145
        ? 'borderline'
        : 'building';

  const topRecommendations: ReadinessRecommendation[] = [...subjectSummaries]
    .sort((a, b) => b.expectedMarkGain - a.expectedMarkGain)
    .slice(0, 5)
    .map((s) => ({
      subjectId: s.subject.id,
      subjectName: s.subject.name,
      shortName: s.subject.shortName,
      weightageMarks: s.subject.weightageMarks,
      masteryPercent: s.bayesianMasteryPercent,
      expectedMarkGain: s.expectedMarkGain,
      reason:
        s.attempted === 0
          ? `Unstarted · ${s.subject.weightageMarks} exam marks available`
          : s.retentionPercent !== null && s.retentionPercent < 72
            ? `Retention fading (${s.retentionPercent}%) · review now`
            : s.bayesianMasteryPercent < 55
              ? `Low mastery (${s.bayesianMasteryPercent.toFixed(0)}%) on high-weight subject`
              : `Room to push ${s.subject.shortName} toward peak score`,
      priorityScore: s.expectedMarkGain,
    }));

  const milestone = getMilestoneForScore(score);
  const nextIdx = READINESS_MILESTONES.findIndex((m) => m.level === milestone.level) + 1;
  const nextMilestone =
    nextIdx < READINESS_MILESTONES.length ? READINESS_MILESTONES[nextIdx] : null;
  const span = nextMilestone
    ? nextMilestone.threshold - milestone.threshold
    : 100 - milestone.threshold;
  const progressToNextPercent =
    nextMilestone && span > 0
      ? clamp(0, 100, Math.round(((score - milestone.threshold) / span) * 100))
      : 100;
  const pointsToNext = nextMilestone ? round1(Math.max(0, nextMilestone.threshold - score)) : 0;

  const difficultyBreakdown: DifficultyAggregateSummary[] = [
    {
      difficulty: 'Hard',
      weightMultiplier: weights.hardWeight,
      attempted: difficultyAgg.Hard.attempted,
      correct: difficultyAgg.Hard.correct,
      wrong: difficultyAgg.Hard.wrong,
    },
    {
      difficulty: 'Medium',
      weightMultiplier: weights.mediumWeight,
      attempted: difficultyAgg.Medium.attempted,
      correct: difficultyAgg.Medium.correct,
      wrong: difficultyAgg.Medium.wrong,
    },
    {
      difficulty: 'Easy',
      weightMultiplier: weights.easyWeight,
      attempted: difficultyAgg.Easy.attempted,
      correct: difficultyAgg.Easy.correct,
      wrong: difficultyAgg.Easy.wrong,
    },
  ];

  return {
    score,
    milestone,
    nextMilestone,
    progressToNextPercent,
    pointsToNext,
    totalAttemptsFinished: completedAttempts.length,
    totalAttempted,
    totalCorrect,
    totalWrong,
    rawAccuracyPercent: totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0,
    netAbilityPercent,
    earnedRightWeight: round1(globalRightWeight),
    wrongPenaltyWeight: round1(globalWrongPenalty),
    startedSubjects,
    totalSubjects: subjects.length || 19,
    totalExamMarks,
    difficultyBreakdown,
    subjectSummaries,
    trajectoryPoints,
    timeDecayedMasteryPercent,
    bayesianGlobalMasteryPercent,
    bayesianGlobalCiLow,
    bayesianGlobalCiHigh,
    avgRetentionPercent,
    dueForReviewCount,
    atRiskCount,
    globalTheta,
    forecast: {
      passMark,
      predictedScore,
      predictedLow,
      predictedHigh,
      passProbabilityPercent,
      marksGapToPass,
      scoreSlopePerSession,
      estimatedSessionsToPass,
      readinessStatus,
    },
    topRecommendations,
    halfLifeDays,
  };
}
