import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  McqQuestion,
  MistakeRecord,
  SessionHistoryEntry,
  StudyProgressState,
} from '../types/fmge.ts';
import { dropClearedMistakes } from '../services/crossBankMistakes.ts';
import {
  clearStudyProgressFromIdb,
  loadStudyProgressFromIdb,
  saveStudyProgressToIdb,
} from '../services/localDataCache.ts';

const STORAGE_KEY = 'fmge_master_prep_progress_v1';
const LEGACY_KEYS = ['cortiq_fmge_progress_v1', 'synapseq_fmge_progress_v1'];

const DEFAULT_STATE: StudyProgressState = {
  answersByQuestionId: {},
  bookmarkedIds: [],
  flaggedIds: [],
  lastSubjectId: null,
  ratingsByQuestionId: {},
  mistakesByQuestionId: {},
  notesByQuestionId: {},
  sessionHistory: [],
  dailyActivityByDate: {},
  dailyGoal: 50,
};

function getDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeState(parsed: Partial<StudyProgressState>): StudyProgressState {
  return {
    answersByQuestionId:
      parsed.answersByQuestionId && typeof parsed.answersByQuestionId === 'object'
        ? parsed.answersByQuestionId
        : {},
    bookmarkedIds: Array.isArray(parsed.bookmarkedIds) ? parsed.bookmarkedIds : [],
    flaggedIds: Array.isArray(parsed.flaggedIds) ? parsed.flaggedIds : [],
    lastSubjectId: typeof parsed.lastSubjectId === 'string' ? parsed.lastSubjectId : null,
    ratingsByQuestionId:
      parsed.ratingsByQuestionId && typeof parsed.ratingsByQuestionId === 'object'
        ? parsed.ratingsByQuestionId
        : {},
    mistakesByQuestionId:
      parsed.mistakesByQuestionId && typeof parsed.mistakesByQuestionId === 'object'
        ? dropClearedMistakes(parsed.mistakesByQuestionId)
        : {},
    notesByQuestionId:
      parsed.notesByQuestionId && typeof parsed.notesByQuestionId === 'object'
        ? parsed.notesByQuestionId
        : {},
    sessionHistory: Array.isArray(parsed.sessionHistory)
      ? parsed.sessionHistory.slice(0, 200)
      : [],
    dailyActivityByDate:
      parsed.dailyActivityByDate && typeof parsed.dailyActivityByDate === 'object'
        ? parsed.dailyActivityByDate
        : {},
    dailyGoal:
      typeof parsed.dailyGoal === 'number' && parsed.dailyGoal >= 10 && parsed.dailyGoal <= 300
        ? Math.round(parsed.dailyGoal)
        : 50,
  };
}

function loadProgress(): StudyProgressState {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const oldKey of LEGACY_KEYS) {
        const candidate = localStorage.getItem(oldKey);
        if (candidate) {
          raw = candidate;
          break;
        }
      }
    }
    if (!raw) return DEFAULT_STATE;
    const rawParsed = JSON.parse(raw) as unknown;
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      return DEFAULT_STATE;
    }
    return sanitizeState(rawParsed as Partial<StudyProgressState>);
  } catch {
    return DEFAULT_STATE;
  }
}

function hasMeaningfulProgress(state: StudyProgressState): boolean {
  return (
    Object.keys(state.answersByQuestionId).length > 0 ||
    state.bookmarkedIds.length > 0 ||
    state.flaggedIds.length > 0 ||
    Object.keys(state.notesByQuestionId).length > 0 ||
    Object.keys(state.mistakesByQuestionId).length > 0 ||
    state.sessionHistory.length > 0 ||
    Object.keys(state.ratingsByQuestionId).length > 0 ||
    Object.keys(state.dailyActivityByDate).length > 0 ||
    state.lastSubjectId !== null ||
    state.dailyGoal !== 50
  );
}

export function useStudyProgress() {
  const [progress, setProgress] = useState<StudyProgressState>(loadProgress);
  const [isHydrated, setIsHydrated] = useState(false);
  const mutatedBeforeHydrationRef = useRef(false);
  const updateProgress = useCallback(
    (updater: (prev: StudyProgressState) => StudyProgressState) => {
      mutatedBeforeHydrationRef.current = true;
      setProgress(updater);
    },
    [],
  );

  // Hydrate from IndexedDB if localStorage was empty or cleared
  useEffect(() => {
    let active = true;
    void loadStudyProgressFromIdb()
      .then((idbProgress) => {
        if (active && idbProgress && !mutatedBeforeHydrationRef.current) {
          const sanitized = sanitizeState(idbProgress);
          if (hasMeaningfulProgress(sanitized)) {
            setProgress((prev) =>
              mutatedBeforeHydrationRef.current || hasMeaningfulProgress(prev) ? prev : sanitized,
            );
          }
        }
      })
      .finally(() => {
        if (active) setIsHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist user progress ONLY to both localStorage and IndexedDB
  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors gracefully
    }
    void saveStudyProgressToIdb(progress);
  }, [isHydrated, progress]);

  const recordAnswer = useCallback(
    (question: McqQuestion, selectedIndex: number, isCorrect: boolean) => {
      const now = Date.now();
      const todayKey = getDateKey(new Date(now));
      updateProgress((prev) => {
        const nextMistakes: Record<string, MistakeRecord> = {
          ...prev.mistakesByQuestionId,
        };
        const existingMistake = nextMistakes[question.id];

        if (!isCorrect) {
          nextMistakes[question.id] = {
            questionId: question.id,
            subjectId: question.subjectId,
            topic: question.topic,
            difficulty: question.difficulty,
            missCount: (existingMistake?.missCount ?? 0) + 1,
            reworkSuccessCount: 0,
            mastered: false,
            lastMissedAt: now,
            lastReviewedAt: now,
            nextReviewAt: now,
          };
        } else if (existingMistake) {
          const nextPasses = existingMistake.reworkSuccessCount + 1;
          const intervalMs = 12 * 60 * 60 * 1000;
          if (nextPasses >= 2) {
            delete nextMistakes[question.id];
          } else {
            nextMistakes[question.id] = {
              ...existingMistake,
              topic: question.topic ?? existingMistake.topic,
              difficulty: question.difficulty ?? existingMistake.difficulty,
              reworkSuccessCount: nextPasses,
              mastered: false,
              lastReviewedAt: now,
              nextReviewAt: now + intervalMs,
            };
          }
        }

        const nextDaily = {
          ...prev.dailyActivityByDate,
          [todayKey]: (prev.dailyActivityByDate[todayKey] ?? 0) + 1,
        };

        return {
          ...prev,
          answersByQuestionId: {
            ...prev.answersByQuestionId,
            [question.id]: {
              selectedIndex,
              isCorrect,
              answeredAt: now,
            },
          },
          mistakesByQuestionId: nextMistakes,
          dailyActivityByDate: nextDaily,
        };
      });
    },
    [updateProgress],
  );

  const toggleBookmark = useCallback((questionId: string) => {
    updateProgress((prev) => {
      const exists = prev.bookmarkedIds.includes(questionId);
      return {
        ...prev,
        bookmarkedIds: exists
          ? prev.bookmarkedIds.filter((id) => id !== questionId)
          : [questionId, ...prev.bookmarkedIds],
      };
    });
  }, [updateProgress]);

  const toggleFlagQuestion = useCallback((questionId: string) => {
    updateProgress((prev) => {
      const exists = prev.flaggedIds.includes(questionId);
      return {
        ...prev,
        flaggedIds: exists
          ? prev.flaggedIds.filter((id) => id !== questionId)
          : [questionId, ...prev.flaggedIds],
      };
    });
  }, [updateProgress]);

  const setLastSubject = useCallback((subjectId: string) => {
    updateProgress((prev) => ({
      ...prev,
      lastSubjectId: subjectId,
    }));
  }, [updateProgress]);

  const rateQuestionLocal = useCallback((questionId: string, stars: number) => {
    updateProgress((prev) => ({
      ...prev,
      ratingsByQuestionId: {
        ...prev.ratingsByQuestionId,
        [questionId]: stars,
      },
    }));
  }, [updateProgress]);

  const saveQuestionNote = useCallback((questionId: string, note: string) => {
    updateProgress((prev) => {
      const nextNotes = { ...prev.notesByQuestionId };
      const trimmed = note.trim();
      if (trimmed) {
        nextNotes[questionId] = trimmed;
      } else {
        delete nextNotes[questionId];
      }
      return {
        ...prev,
        notesByQuestionId: nextNotes,
      };
    });
  }, [updateProgress]);

  const recordCompletedSession = useCallback((entry: SessionHistoryEntry) => {
    updateProgress((prev) => ({
      ...prev,
      sessionHistory: [entry, ...prev.sessionHistory].slice(0, 200),
    }));
  }, [updateProgress]);

  const deleteSessionHistoryEntry = useCallback((sessionId: string) => {
    updateProgress((prev) => ({
      ...prev,
      sessionHistory: prev.sessionHistory.filter((s) => s.id !== sessionId),
    }));
  }, [updateProgress]);

  const clearSessionHistory = useCallback(() => {
    updateProgress((prev) => ({
      ...prev,
      sessionHistory: [],
    }));
  }, [updateProgress]);

  const setDailyGoal = useCallback((goal: number) => {
    const clean = Math.min(300, Math.max(10, Math.round(goal)));
    updateProgress((prev) => ({
      ...prev,
      dailyGoal: clean,
    }));
  }, [updateProgress]);

  const clearSubjectProgress = useCallback((questionIds: string[]) => {
    const idSet = new Set(questionIds);
    updateProgress((prev) => {
      const nextAnswers = { ...prev.answersByQuestionId };
      for (const id of Object.keys(nextAnswers)) {
        if (idSet.has(id)) {
          delete nextAnswers[id];
        }
      }
      return {
        ...prev,
        answersByQuestionId: nextAnswers,
      };
    });
  }, [updateProgress]);

  const removeQuestionData = useCallback((questionIds: string[]) => {
    const ids = new Set(questionIds);
    const omit = <T,>(map: Record<string, T>): Record<string, T> =>
      Object.fromEntries(Object.entries(map).filter(([id]) => !ids.has(id)));
    updateProgress((prev) => ({
      ...prev,
      answersByQuestionId: omit(prev.answersByQuestionId),
      mistakesByQuestionId: omit(prev.mistakesByQuestionId),
      notesByQuestionId: omit(prev.notesByQuestionId),
      bookmarkedIds: prev.bookmarkedIds.filter((id) => !ids.has(id)),
      flaggedIds: prev.flaggedIds.filter((id) => !ids.has(id)),
    }));
  }, [updateProgress]);

  const clearMistakesBank = useCallback(() => {
    updateProgress((prev) => ({
      ...prev,
      mistakesByQuestionId: {},
    }));
  }, [updateProgress]);

  const importProgressBackup = useCallback((nextState: StudyProgressState) => {
    updateProgress(() => sanitizeState(nextState));
  }, [updateProgress]);

  const resetAllProgress = useCallback(() => {
    updateProgress(() => DEFAULT_STATE);
    void clearStudyProgressFromIdb();
  }, [updateProgress]);

  const streakMetrics = useMemo(() => {
    const today = new Date();
    const todayKey = getDateKey(today);
    const todayCount = progress.dailyActivityByDate[todayKey] ?? 0;

    let streakDays = 0;
    const cursor = new Date(today);
    if (todayCount === 0) {
      // Allow active streak if yesterday was practiced
      cursor.setDate(cursor.getDate() - 1);
    }
    for (let i = 0; i < 365; i++) {
      const key = getDateKey(cursor);
      if ((progress.dailyActivityByDate[key] ?? 0) > 0) {
        streakDays += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    return {
      todayCount,
      streakDays,
      dailyGoal: progress.dailyGoal,
    };
  }, [progress.dailyActivityByDate, progress.dailyGoal]);

  return {
    progress,
    streakMetrics,
    recordAnswer,
    toggleBookmark,
    toggleFlagQuestion,
    setLastSubject,
    rateQuestionLocal,
    saveQuestionNote,
    recordCompletedSession,
    deleteSessionHistoryEntry,
    clearSessionHistory,
    setDailyGoal,
    clearSubjectProgress,
    clearMistakesBank,
    removeQuestionData,
    importProgressBackup,
    resetAllProgress,
  };
}
