import { useCallback, useEffect, useState } from 'react';
import {
  McqQuestion,
  MistakeRecord,
  SessionHistoryEntry,
  StudyProgressState,
} from '../types/fmge.ts';
import { dropClearedMistakes } from '../services/crossBankMistakes.ts';

const LADDER_PROGRESS_STORAGE_KEY = 'fmge_ladder_progress_v1';

const DEFAULT_LADDER_STATE: StudyProgressState = {
  answersByQuestionId: {},
  bookmarkedIds: [],
  flaggedIds: [],
  lastSubjectId: 'ladder-anatomy',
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

function sanitizeLadderState(parsed: Partial<StudyProgressState>): StudyProgressState {
  return {
    answersByQuestionId:
      parsed.answersByQuestionId && typeof parsed.answersByQuestionId === 'object'
        ? parsed.answersByQuestionId
        : {},
    bookmarkedIds: Array.isArray(parsed.bookmarkedIds) ? parsed.bookmarkedIds : [],
    flaggedIds: Array.isArray(parsed.flaggedIds) ? parsed.flaggedIds : [],
    lastSubjectId: 'ladder-anatomy',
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
      ? parsed.sessionHistory.slice(0, 100)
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

function loadLadderProgress(): StudyProgressState {
  try {
    const raw = localStorage.getItem(LADDER_PROGRESS_STORAGE_KEY);
    if (!raw) return DEFAULT_LADDER_STATE;
    const rawParsed = JSON.parse(raw) as unknown;
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      return DEFAULT_LADDER_STATE;
    }
    return sanitizeLadderState(rawParsed as Partial<StudyProgressState>);
  } catch {
    return DEFAULT_LADDER_STATE;
  }
}

export function useLadderProgress() {
  const [progress, setProgress] = useState<StudyProgressState>(loadLadderProgress);

  useEffect(() => {
    try {
      localStorage.setItem(LADDER_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [progress]);

  const recordAnswer = useCallback(
    (question: McqQuestion, selectedIndex: number, isCorrect: boolean) => {
      const now = Date.now();
      const todayKey = getDateKey(new Date(now));
      setProgress((prev) => {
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
          dailyActivityByDate: {
            ...prev.dailyActivityByDate,
            [todayKey]: (prev.dailyActivityByDate[todayKey] ?? 0) + 1,
          },
        };
      });
    },
    [],
  );

  const toggleBookmark = useCallback((questionId: string) => {
    setProgress((prev) => {
      const exists = prev.bookmarkedIds.includes(questionId);
      return {
        ...prev,
        bookmarkedIds: exists
          ? prev.bookmarkedIds.filter((id) => id !== questionId)
          : [questionId, ...prev.bookmarkedIds],
      };
    });
  }, []);

  const toggleFlagQuestion = useCallback((questionId: string) => {
    setProgress((prev) => {
      const exists = prev.flaggedIds.includes(questionId);
      return {
        ...prev,
        flaggedIds: exists
          ? prev.flaggedIds.filter((id) => id !== questionId)
          : [questionId, ...prev.flaggedIds],
      };
    });
  }, []);

  const rateQuestionLocal = useCallback((questionId: string, stars: number) => {
    setProgress((prev) => ({
      ...prev,
      ratingsByQuestionId: {
        ...prev.ratingsByQuestionId,
        [questionId]: stars,
      },
    }));
  }, []);

  const saveQuestionNote = useCallback((questionId: string, note: string) => {
    setProgress((prev) => {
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
  }, []);

  const recordCompletedSession = useCallback((entry: SessionHistoryEntry) => {
    setProgress((prev) => ({
      ...prev,
      sessionHistory: [entry, ...prev.sessionHistory].slice(0, 100),
    }));
  }, []);

  const clearMistakes = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      mistakesByQuestionId: {},
    }));
  }, []);

  const resetLadderSubjectProgress = useCallback((subjectId: string) => {
    const idPrefix =
      subjectId === 'ladder-biochem'
        ? 'biochem-'
        : subjectId === 'ladder-physiology'
          ? 'physio-'
          : subjectId === 'ladder-pharmacology'
            ? 'pharma-'
            : subjectId === 'ladder-microbiology'
              ? 'micro-'
              : subjectId === 'ladder-forensic-medicine'
                ? 'fmt-'
                : subjectId === 'ladder-psychiatry'
                  ? 'psych-'
                  : subjectId === 'ladder-radiology'
                    ? 'radio-'
                    : subjectId === 'ladder-obg'
                      ? 'obgyn-'
                      : subjectId === 'ladder-ophthalmology'
                        ? 'ophth-'
                        : subjectId === 'ladder-pathology'
                          ? 'patho-'
                          : subjectId === 'ladder-psm'
                            ? 'psm-'
                            : subjectId === 'ladder-medicine'
                              ? 'lmed-'
                              : subjectId === 'ladder-pediatrics'
                                ? 'lped-'
                                : subjectId === 'ladder-ent'
                                  ? 'lent-'
                                  : subjectId === 'ladder-ortho'
                                    ? 'lort-'
                                    : subjectId === 'ladder-surgery'
                                      ? 'lsrg-'
                                      : 'anat-';
    setProgress((prev) => {
      const nextAnswers = Object.fromEntries(
        Object.entries(prev.answersByQuestionId).filter(([id]) => !id.startsWith(idPrefix)),
      );
      const nextMistakes = Object.fromEntries(
        Object.entries(prev.mistakesByQuestionId).filter(([id]) => !id.startsWith(idPrefix)),
      );
      const nextNotes = Object.fromEntries(
        Object.entries(prev.notesByQuestionId).filter(([id]) => !id.startsWith(idPrefix)),
      );
      const nextRatings = Object.fromEntries(
        Object.entries(prev.ratingsByQuestionId).filter(([id]) => !id.startsWith(idPrefix)),
      );
      return {
        ...prev,
        answersByQuestionId: nextAnswers,
        mistakesByQuestionId: nextMistakes,
        notesByQuestionId: nextNotes,
        ratingsByQuestionId: nextRatings,
        bookmarkedIds: prev.bookmarkedIds.filter((id) => !id.startsWith(idPrefix)),
        flaggedIds: prev.flaggedIds.filter((id) => !id.startsWith(idPrefix)),
      };
    });
  }, []);

  const resetLadderProgress = useCallback(() => {
    setProgress(DEFAULT_LADDER_STATE);
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith('fmge_draft_ladder_')) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    progress,
    recordAnswer,
    toggleBookmark,
    toggleFlagQuestion,
    rateQuestionLocal,
    saveQuestionNote,
    recordCompletedSession,
    clearMistakes,
    resetLadderSubjectProgress,
    resetLadderProgress,
  };
}
