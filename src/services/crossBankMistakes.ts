import { McqQuestion, MistakeRecord, StudyProgressState } from '../types/fmge.ts';
import { isLadderQuestion, isPastYearMockQuestion, PastYearMockDataset } from './pastYearMocks.ts';

export type CrossBankSource = 'all' | 'main' | 'ladder' | 'mock';

export interface CrossBankMistakeCounts {
  mainActive: number;
  mainScheduled: number;
  mainMastered: number;
  ladderActive: number;
  ladderScheduled: number;
  ladderMastered: number;
  mockActive: number;
  mockScheduled: number;
  mockMastered: number;
  totalActive: number;
  totalScheduled: number;
  totalMastered: number;
  ladderAttempted: number;
  ladderSessionsFinished: number;
  ladderAccuracy: number;
  mockSessionsFinished: number;
}

export interface CrossBankDeckResult {
  questions: McqQuestion[];
  title: string;
  subtitle: string;
  sourceCounts: { main: number; ladder: number; mock: number };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isMockSessionTitle(title: string): boolean {
  const lower = title.toLowerCase();
  return (
    lower.includes('mock') ||
    lower.includes('neet pg') ||
    lower.includes('fmge jan') ||
    lower.includes('fmge june') ||
    lower.includes('fmge jun') ||
    lower.includes('fmge dec') ||
    lower.includes('fmge 20') ||
    lower.includes('final mix') ||
    lower.includes('pyq')
  );
}

/** Removes records already answered correctly twice (saved by earlier app versions). */
export function dropClearedMistakes(
  records: Record<string, MistakeRecord>,
): Record<string, MistakeRecord> {
  return Object.fromEntries(
    Object.entries(records).filter(
      ([, r]) => r && !r.mastered && !(r.reworkSuccessCount >= 2),
    ),
  );
}

export function getCombinedMistakeRecord(
  question: McqQuestion,
  mainProgress: StudyProgressState,
  ladderProgress: StudyProgressState,
): MistakeRecord | undefined {
  if (isLadderQuestion(question)) {
    return ladderProgress.mistakesByQuestionId[question.id];
  }
  return mainProgress.mistakesByQuestionId[question.id];
}

export function isMistakeDue(mistake: MistakeRecord, now = Date.now()): boolean {
  return !Number.isFinite(mistake.nextReviewAt) || mistake.nextReviewAt <= now;
}

export function mergeStudyProgressForMixedSession(
  mainProgress: StudyProgressState,
  ladderProgress: StudyProgressState,
): StudyProgressState {
  const mergedBookmarked = Array.from(
    new Set([...mainProgress.bookmarkedIds, ...ladderProgress.bookmarkedIds]),
  );
  const mergedFlagged = Array.from(
    new Set([...mainProgress.flaggedIds, ...ladderProgress.flaggedIds]),
  );

  return {
    ...mainProgress,
    answersByQuestionId: {
      ...mainProgress.answersByQuestionId,
      ...ladderProgress.answersByQuestionId,
    },
    mistakesByQuestionId: {
      ...mainProgress.mistakesByQuestionId,
      ...ladderProgress.mistakesByQuestionId,
    },
    notesByQuestionId: {
      ...mainProgress.notesByQuestionId,
      ...ladderProgress.notesByQuestionId,
    },
    ratingsByQuestionId: {
      ...mainProgress.ratingsByQuestionId,
      ...ladderProgress.ratingsByQuestionId,
    },
    bookmarkedIds: mergedBookmarked,
    flaggedIds: mergedFlagged,
  };
}

export function computeCrossBankMistakeCounts(
  mainProgress: StudyProgressState,
  ladderProgress: StudyProgressState,
  allBankQuestions: McqQuestion[],
  ladderQuestions: McqQuestion[],
  pastYearMocks: PastYearMockDataset[],
): CrossBankMistakeCounts {
  const now = Date.now();
  const seenMain = new Set<string>();
  const seenLadder = new Set<string>();
  const seenMock = new Set<string>();

  let mainActive = 0;
  let mainScheduled = 0;
  let mainMastered = 0;
  let ladderActive = 0;
  let ladderScheduled = 0;
  let ladderMastered = 0;
  let mockActive = 0;
  let mockScheduled = 0;
  let mockMastered = 0;

  const tally = (rec: MistakeRecord, bucket: 'main' | 'ladder' | 'mock') => {
    const isDue = isMistakeDue(rec, now);
    if (bucket === 'main') {
      if (isDue) mainActive += 1;
      else if (rec.mastered) mainMastered += 1;
      else mainScheduled += 1;
    } else if (bucket === 'ladder') {
      if (isDue) ladderActive += 1;
      else if (rec.mastered) ladderMastered += 1;
      else ladderScheduled += 1;
    } else {
      if (isDue) mockActive += 1;
      else if (rec.mastered) mockMastered += 1;
      else mockScheduled += 1;
    }
  };

  // Use loaded questions if available so counts always match launchable decks
  if (allBankQuestions.length > 0) {
    for (const q of allBankQuestions) {
      if (seenMain.has(q.id)) continue;
      const rec = mainProgress.mistakesByQuestionId[q.id];
      if (!rec) continue;
      seenMain.add(q.id);
      tally(rec, 'main');
    }
  } else {
    for (const rec of Object.values(mainProgress.mistakesByQuestionId)) {
      if (isPastYearMockQuestion({ id: rec.questionId, subjectId: rec.subjectId })) continue;
      if (isLadderQuestion({ id: rec.questionId, subjectId: rec.subjectId })) continue;
      seenMain.add(rec.questionId);
      tally(rec, 'main');
    }
  }

  if (ladderQuestions.length > 0) {
    for (const q of ladderQuestions) {
      if (seenLadder.has(q.id)) continue;
      const rec = ladderProgress.mistakesByQuestionId[q.id];
      if (!rec) continue;
      seenLadder.add(q.id);
      tally(rec, 'ladder');
    }
  } else {
    for (const rec of Object.values(ladderProgress.mistakesByQuestionId)) {
      seenLadder.add(rec.questionId);
      tally(rec, 'ladder');
    }
  }

  const allMockQuestions = pastYearMocks.flatMap((m) => m.questions);
  if (allMockQuestions.length > 0) {
    for (const q of allMockQuestions) {
      if (seenMock.has(q.id)) continue;
      const rec = mainProgress.mistakesByQuestionId[q.id];
      if (!rec) continue;
      seenMock.add(q.id);
      tally(rec, 'mock');
    }
  } else {
    for (const rec of Object.values(mainProgress.mistakesByQuestionId)) {
      if (!isPastYearMockQuestion({ id: rec.questionId, subjectId: rec.subjectId })) continue;
      seenMock.add(rec.questionId);
      tally(rec, 'mock');
    }
  }

  const ladderAnswers = Object.values(ladderProgress.answersByQuestionId);
  const ladderAttempted = ladderAnswers.length;
  const ladderCorrect = ladderAnswers.filter((a) => a.isCorrect).length;
  const ladderAccuracy =
    ladderAttempted > 0 ? Math.round((ladderCorrect / ladderAttempted) * 100) : 0;

  const mockSessionsFinished = mainProgress.sessionHistory.filter((s) =>
    isMockSessionTitle(s.title),
  ).length;

  return {
    mainActive,
    mainScheduled,
    mainMastered,
    ladderActive,
    ladderScheduled,
    ladderMastered,
    mockActive,
    mockScheduled,
    mockMastered,
    totalActive: mainActive + ladderActive + mockActive,
    totalScheduled: mainScheduled + ladderScheduled + mockScheduled,
    totalMastered: mainMastered + ladderMastered + mockMastered,
    ladderAttempted,
    ladderSessionsFinished: ladderProgress.sessionHistory.length,
    ladderAccuracy,
    mockSessionsFinished,
  };
}

export function buildCrossBankRepeatDeck(params: {
  source: CrossBankSource;
  kind: 'due' | 'mistakes' | 'refresher';
  includeMastered: boolean;
  limit: number | 'all';
  mainProgress: StudyProgressState;
  ladderProgress: StudyProgressState;
  allBankQuestions: McqQuestion[];
  ladderQuestions: McqQuestion[];
  pastYearMocks: PastYearMockDataset[];
}): CrossBankDeckResult {
  const {
    source,
    kind,
    includeMastered,
    limit,
    mainProgress,
    ladderProgress,
    allBankQuestions,
    ladderQuestions,
    pastYearMocks,
  } = params;
  const now = Date.now();

  const mockQuestions = pastYearMocks.flatMap((m) => m.questions);

  const candidates: Array<{ q: McqQuestion; bucket: 'main' | 'ladder' | 'mock' }> = [];
  const seenIds = new Set<string>();

  const pushUnique = (list: McqQuestion[], bucket: 'main' | 'ladder' | 'mock') => {
    for (const q of list) {
      if (seenIds.has(q.id)) continue;
      seenIds.add(q.id);
      candidates.push({ q, bucket });
    }
  };

  if (source === 'all' || source === 'main') {
    pushUnique(allBankQuestions, 'main');
  }
  if (source === 'all' || source === 'ladder') {
    pushUnique(ladderQuestions, 'ladder');
  }
  if (source === 'all' || source === 'mock') {
    pushUnique(mockQuestions, 'mock');
  }

  const dueMistakes: Array<{ q: McqQuestion; bucket: 'main' | 'ladder' | 'mock' }> = [];
  const scheduledMistakes: Array<{ q: McqQuestion; bucket: 'main' | 'ladder' | 'mock' }> = [];
  const masteredMistakes: Array<{ q: McqQuestion; bucket: 'main' | 'ladder' | 'mock' }> = [];
  const otherAttempted: Array<{ q: McqQuestion; bucket: 'main' | 'ladder' | 'mock' }> = [];
  const unseen: Array<{ q: McqQuestion; bucket: 'main' | 'ladder' | 'mock' }> = [];

  for (const item of candidates) {
    const prog = item.bucket === 'ladder' ? ladderProgress : mainProgress;
    const mistake = prog.mistakesByQuestionId[item.q.id];
    const answered = prog.answersByQuestionId[item.q.id];

    if (mistake) {
      if (isMistakeDue(mistake, now)) {
        dueMistakes.push(item);
      } else if (!mistake.mastered) {
        scheduledMistakes.push(item);
      } else {
        masteredMistakes.push(item);
      }
    } else if (answered) {
      otherAttempted.push(item);
    } else {
      unseen.push(item);
    }
  }

  let ordered: Array<{ q: McqQuestion; bucket: 'main' | 'ladder' | 'mock' }> = [];
  if (kind === 'due') {
    ordered = shuffleArray(dueMistakes);
  } else if (kind === 'mistakes') {
    ordered = [
      ...shuffleArray(dueMistakes),
      ...(includeMastered
        ? [...shuffleArray(scheduledMistakes), ...shuffleArray(masteredMistakes)]
        : []),
    ];
  } else {
    // Refresher: due -> scheduled -> mastered -> previously attempted -> fresh spot check
    ordered = [
      ...shuffleArray(dueMistakes),
      ...shuffleArray(scheduledMistakes),
      ...(includeMastered ? shuffleArray(masteredMistakes) : []),
      ...shuffleArray(otherAttempted),
      ...shuffleArray(unseen),
    ];
  }

  const sliced = limit === 'all' ? ordered : ordered.slice(0, limit);
  const sourceCounts = { main: 0, ladder: 0, mock: 0 };
  for (const item of sliced) {
    sourceCounts[item.bucket] += 1;
  }

  const sourceLabel =
    source === 'all'
      ? 'All Banks'
      : source === 'main'
        ? 'Main Subjects'
        : source === 'ladder'
          ? 'Ladder Qbank'
          : 'Past Year Mocks';

  const title =
    kind === 'due'
      ? `Spaced Review · Due Now · ${sourceLabel}`
      : kind === 'mistakes'
        ? `Wrong Questions Repeat · ${sourceLabel}`
        : `Refresher Drill · ${sourceLabel}`;

  const parts: string[] = [];
  if (sourceCounts.main > 0) parts.push(`${sourceCounts.main} Main`);
  if (sourceCounts.ladder > 0) parts.push(`${sourceCounts.ladder} Ladder`);
  if (sourceCounts.mock > 0) parts.push(`${sourceCounts.mock} Mock`);
  const breakdown = parts.length > 0 ? parts.join(' · ') : '0 Questions';

  return {
    questions: sliced.map((i) => i.q),
    title,
    subtitle:
      kind === 'due'
        ? `${sliced.length} due for review (${breakdown})`
        : `${sliced.length} MCQs (${breakdown})`,
    sourceCounts,
  };
}
