import {
  McqQuestion,
  PriorityBuilderConfig,
  StudyProgressState,
} from '../types/fmge.ts';
import {
  AdaptiveCacheState,
  loadAdaptiveCache,
  selectAdaptiveQuestions,
} from './adaptiveEngine.ts';
import { isMistakeDue } from './crossBankMistakes.ts';

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface TopicWeaknessSummary {
  topic: string;
  attempted: number;
  correct: number;
  mistakeCount: number;
  accuracy: number;
}

export function computeWeakTopics(
  allQuestions: McqQuestion[],
  progress: StudyProgressState,
): TopicWeaknessSummary[] {
  const byTopic = new Map<
    string,
    { attempted: number; correct: number; mistakeCount: number }
  >();

  for (const q of allQuestions) {
    const topic = q.topic ?? q.subject ?? 'General';
    const ans = progress.answersByQuestionId[q.id];
    const mistake = progress.mistakesByQuestionId[q.id];
    if (!ans && !mistake) continue;

    const current = byTopic.get(topic) ?? {
      attempted: 0,
      correct: 0,
      mistakeCount: 0,
    };
    if (ans) {
      current.attempted += 1;
      if (ans.isCorrect) current.correct += 1;
    }
    if (mistake) {
      current.mistakeCount += mistake.missCount;
    }
    byTopic.set(topic, current);
  }

  return Array.from(byTopic.entries())
    .map(([topic, stats]) => ({
      topic,
      attempted: stats.attempted,
      correct: stats.correct,
      mistakeCount: stats.mistakeCount,
      accuracy:
        stats.attempted > 0
          ? Math.round((stats.correct / stats.attempted) * 100)
          : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || b.mistakeCount - a.mistakeCount);
}

export function buildPriorityQuestionSet(
  allQuestions: McqQuestion[],
  progress: StudyProgressState,
  config: PriorityBuilderConfig,
  adaptiveCache?: AdaptiveCacheState,
): { questions: McqQuestion[]; label: string; rationale: string } {
  const now = Date.now();
  const limit = config.questionLimit > 0 ? config.questionLimit : allQuestions.length;

  // Apply base attribute filters (subject, topic, difficulty, image)
  let pool = allQuestions.filter((q) => {
    if (config.subjectIds.length > 0 && !config.subjectIds.includes(q.subjectId)) {
      return false;
    }
    if (config.topics.length > 0) {
      const qTopic = q.topic ?? '';
      if (!config.topics.includes(qTopic)) return false;
    }
    if (config.difficulties.length > 0) {
      const qDiff = q.difficulty ?? 'Medium';
      if (!config.difficulties.includes(qDiff)) return false;
    }
    if (config.imageOnly && q.hasImage !== true) {
      return false;
    }
    return true;
  });

  if (pool.length === 0) {
    return {
      questions: [],
      label: 'Priority Set',
      rationale: 'No questions matched your active filters.',
    };
  }

  const mistakesMap = progress.mistakesByQuestionId;
  const answersMap = progress.answersByQuestionId;

  if (config.focusMode === 'adaptive_smart') {
    const cache = adaptiveCache ?? loadAdaptiveCache();
    const res = selectAdaptiveQuestions(pool, {
      limit,
      strategy: 'adaptive',
      cache,
    });
    return {
      questions: res.questions,
      label: 'Adaptive Smart Training',
      rationale: `${res.stats.missedIncluded} missed · ${res.stats.dueIncluded} due · ${res.stats.freshIncluded} fresh (avg miss risk ${res.stats.avgErrorProb}%)`,
    };
  }

  if (config.focusMode === 'mistakes_only') {
    const dueMistakes: McqQuestion[] = [];
    const reworkedMistakes: McqQuestion[] = [];

    for (const q of pool) {
      const rec = mistakesMap[q.id];
      if (!rec) continue;
      if (isMistakeDue(rec, now)) {
        dueMistakes.push(q);
      } else if (config.includeReworkedMistakes) {
        reworkedMistakes.push(q);
      }
    }

    const orderedDue = shuffleArray(dueMistakes);
    const orderedReworked = shuffleArray(reworkedMistakes);
    const combined = [...orderedDue, ...orderedReworked].slice(0, limit);

    return {
      questions: combined,
      label: 'Mistake Recall Deck',
      rationale: `${orderedDue.length} active + ${orderedReworked.length} reworked mistakes queued in random order`,
    };
  }

  if (config.focusMode === 'mistakes_random_mix') {
    const mistakeQuestions = shuffleArray(
      pool.filter((q) => Boolean(mistakesMap[q.id])),
    );
    const mistakeIds = new Set(mistakeQuestions.map((q) => q.id));
    const otherQuestions = shuffleArray(pool.filter((q) => !mistakeIds.has(q.id)));

    const targetMistakeCount = Math.min(
      mistakeQuestions.length,
      Math.max(1, Math.ceil(limit * 0.55)),
    );
    const chosenMistakes = mistakeQuestions.slice(0, targetMistakeCount);
    const remainingSlots = Math.max(0, limit - chosenMistakes.length);
    const chosenOthers = otherQuestions.slice(0, remainingSlots);
    const mixed = shuffleArray([...chosenMistakes, ...chosenOthers]);

    return {
      questions: mixed,
      label: 'Mistakes + Random High-Yield Mix',
      rationale: `${chosenMistakes.length} remembered mistakes mixed randomly with ${chosenOthers.length} fresh MCQs`,
    };
  }

  if (config.focusMode === 'weak_topics_first') {
    const cache = adaptiveCache ?? loadAdaptiveCache();
    const res = selectAdaptiveQuestions(pool, {
      limit,
      strategy: 'weak_focus',
      cache,
    });
    return {
      questions: res.questions,
      label: 'Weak-Topic Adaptive Set',
      rationale: `${res.stats.missedIncluded} missed + ${res.stats.dueIncluded} forgetting-curve due items prioritized by Bayesian topic weakness`,
    };
  }

  if (config.focusMode === 'unseen_first') {
    const unseen = shuffleArray(pool.filter((q) => !answersMap[q.id]));
    const seen = shuffleArray(pool.filter((q) => Boolean(answersMap[q.id])));
    return {
      questions: [...unseen, ...seen].slice(0, limit),
      label: 'Unseen Questions Priority',
      rationale: `${Math.min(unseen.length, limit)} fresh unseen questions prioritized first`,
    };
  }

  if (config.focusMode === 'top_rated') {
    const sorted = [...pool].sort((a, b) => {
      const rDiff = (b.rating ?? 4.5) - (a.rating ?? 4.5);
      if (Math.abs(rDiff) > 0.05) return rDiff;
      return (b.ratingCount ?? 0) - (a.ratingCount ?? 0);
    });
    const topSlice = config.shuffle
      ? shuffleArray(sorted.slice(0, Math.min(sorted.length, limit * 2))).slice(0, limit)
      : sorted.slice(0, limit);
    return {
      questions: topSlice,
      label: 'Top Rated High-Yield Set',
      rationale: 'Selected from highest-rated clinical MCQs matching your filters',
    };
  }

  // custom_priority: prioritize active mistakes -> unseen -> rest, optionally shuffled
  const due = pool.filter((q) => mistakesMap[q.id] && !mistakesMap[q.id].mastered);
  const unseen = pool.filter((q) => !answersMap[q.id] && !mistakesMap[q.id]);
  const others = pool.filter((q) => answersMap[q.id] && (!mistakesMap[q.id] || mistakesMap[q.id].mastered));

  if (config.shuffle) {
    pool = [...shuffleArray(due), ...shuffleArray(unseen), ...shuffleArray(others)];
  } else {
    pool = [...due, ...unseen, ...others];
  }

  const parts: string[] = [];
  if (config.topics.length > 0) parts.push(config.topics.slice(0, 2).join(', '));
  if (config.difficulties.length > 0 && config.difficulties.length < 3) {
    parts.push(config.difficulties.join('/'));
  }
  if (config.imageOnly) parts.push('Image Spotters');

  return {
    questions: pool.slice(0, limit),
    label: parts.length > 0 ? `Priority: ${parts.join(' · ')}` : 'Custom Priority Set',
    rationale: `${Math.min(pool.length, limit)} tailored MCQs ready`,
  };
}
