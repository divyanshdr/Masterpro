import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bookmark,
  BookOpenCheck,
  BrainCircuit,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Flag,
  Grid2x2,
  ImageIcon,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Stethoscope,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import {
  McqQuestion,
  QuestionDifficulty,
  SessionHistoryEntry,
  StudyMode,
  StudyProgressState,
} from '../types/fmge.ts';
import { FontScaleOption } from '../hooks/useAppSettings.ts';
import { playFeedbackTone } from '../services/soundEffects.ts';
import { buildAttemptStatsSnapshot } from '../services/readinessEngine.ts';

function resolveAssetUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/assets/') || url.startsWith('/src/assets/')) {
    return `.${url}`;
  }
  return url;
}

interface McqPracticeViewProps {
  sessionId?: string;
  title: string;
  subtitle: string;
  questions: McqQuestion[];
  studyMode: StudyMode;
  onChangeStudyMode: (mode: StudyMode) => void;
  progress: StudyProgressState;
  fontScale?: FontScaleOption;
  soundEnabled?: boolean;
  autoAdvance?: boolean;
  showTimer?: boolean;
  targetDurationMinutes?: number;
  exitLabel?: string;
  onSessionFinished?: () => void;
  onRecordAnswer: (
    question: McqQuestion,
    selectedIndex: number,
    isCorrect: boolean,
  ) => void;
  onToggleBookmark: (questionId: string) => void;
  onToggleFlag: (questionId: string) => void;
  onRateQuestion: (question: McqQuestion, stars: number) => void;
  onSaveNote: (questionId: string, note: string) => void;
  onRecordCompletedSession: (entry: SessionHistoryEntry) => void;
  onStartMissedReview: (missedQuestions: McqQuestion[]) => void;
  onResetSession: () => void;
  onExit: (clearSession?: boolean) => void;
}

function formatImageSlotLabel(rawUrl: string): string {
  return rawUrl
    .replace(/^\.?\/?assets\/aistudio\/ladder-microbiology-images\//i, '')
    .replace(/^\.?\/?(?:src\/)?assets\/(?:aistudio\/)?/i, '');
}

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;

const MODE_OPTIONS: Array<{ id: StudyMode; label: string; hint: string }> = [
  { id: 'tutor', label: 'Instant', hint: 'Auto-check on tap' },
  { id: 'submit', label: 'Submit', hint: 'Tap -> Submit Answer' },
  { id: 'exam', label: 'Exam', hint: 'Grade all at end' },
];

function getModeLabel(mode: StudyMode): string {
  if (mode === 'tutor') return 'Instant Mode';
  if (mode === 'submit') return 'Submit Mode';
  return 'Exam Mode';
}

type QuestionFilter = 'all' | 'text' | 'image';
type DifficultyFilter = 'All' | QuestionDifficulty;
type PaletteStatusFilter = 'all' | 'unseen' | 'flagged' | 'mistakes';

interface PersistedDraftState {
  currentIndex: number;
  sessionAnswers: Record<string, number>;
  submittedByQ: Record<string, boolean>;
  eliminatedByQ: Record<string, number[]>;
  fiftyFiftyUsedByQ: Record<string, boolean>;
  elapsedSeconds: number;
}

function readDraft(sessionId?: string): PersistedDraftState | null {
  if (!sessionId) return null;
  try {
    const raw = localStorage.getItem(`fmge_draft_${sessionId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDraftState>;
    return {
      currentIndex: typeof parsed.currentIndex === 'number' ? parsed.currentIndex : 0,
      sessionAnswers:
        parsed.sessionAnswers && typeof parsed.sessionAnswers === 'object'
          ? parsed.sessionAnswers
          : {},
      submittedByQ:
        parsed.submittedByQ && typeof parsed.submittedByQ === 'object'
          ? parsed.submittedByQ
          : {},
      eliminatedByQ:
        parsed.eliminatedByQ && typeof parsed.eliminatedByQ === 'object'
          ? parsed.eliminatedByQ
          : {},
      fiftyFiftyUsedByQ:
        parsed.fiftyFiftyUsedByQ && typeof parsed.fiftyFiftyUsedByQ === 'object'
          ? parsed.fiftyFiftyUsedByQ
          : {},
      elapsedSeconds: typeof parsed.elapsedSeconds === 'number' ? parsed.elapsedSeconds : 0,
    };
  } catch {
    return null;
  }
}

function clearDraft(sessionId?: string): void {
  if (!sessionId) return;
  try {
    localStorage.removeItem(`fmge_draft_${sessionId}`);
  } catch {
    // Ignore storage cleanup failure
  }
}

const PALETTE_MINIMIZED_STORAGE_KEY = 'fmge_mcq_palette_minimized_v1';

function readPaletteMinimized(): boolean {
  try {
    return localStorage.getItem(PALETTE_MINIMIZED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export const McqPracticeView: React.FC<McqPracticeViewProps> = ({
  sessionId,
  title,
  subtitle,
  questions,
  studyMode,
  onChangeStudyMode,
  progress,
  fontScale = 'standard',
  soundEnabled = true,
  autoAdvance = false,
  showTimer = true,
  targetDurationMinutes,
  exitLabel = 'Back to Subjects',
  onSessionFinished,
  onRecordAnswer,
  onToggleBookmark,
  onToggleFlag,
  onRateQuestion,
  onSaveNote,
  onRecordCompletedSession,
  onStartMissedReview,
  onResetSession,
  onExit,
}) => {
  const initialDraft = useMemo(() => readDraft(sessionId), [sessionId]);
  const [questionFilter, setQuestionFilter] = useState<QuestionFilter>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('All');
  const [statusFilter, setStatusFilter] = useState<PaletteStatusFilter>('all');
  const [currentIndex, setCurrentIndex] = useState(() => initialDraft?.currentIndex ?? 0);
  const [sessionAnswers, setSessionAnswers] = useState<Record<string, number>>(
    () => initialDraft?.sessionAnswers ?? {},
  );
  const [submittedByQ, setSubmittedByQ] = useState<Record<string, boolean>>(
    () => initialDraft?.submittedByQ ?? {},
  );
  const [eliminatedByQ, setEliminatedByQ] = useState<Record<string, number[]>>(
    () => initialDraft?.eliminatedByQ ?? {},
  );
  const [fiftyFiftyUsedByQ, setFiftyFiftyUsedByQ] = useState<Record<string, boolean>>(
    () => initialDraft?.fiftyFiftyUsedByQ ?? {},
  );
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [sessionLogged, setSessionLogged] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMinimized, setPaletteMinimized] = useState<boolean>(() => readPaletteMinimized());
  const [elapsedSeconds, setElapsedSeconds] = useState(
    () => initialDraft?.elapsedSeconds ?? 0,
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const recordedIdsRef = useRef<Set<string>>(new Set());
  const questionScrollRef = useRef<HTMLDivElement | null>(null);

  const clearPendingAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const recordOnce = useCallback(
    (question: McqQuestion, choiceIndex: number) => {
      if (recordedIdsRef.current.has(question.id)) return;
      recordedIdsRef.current.add(question.id);
      onRecordAnswer(question, choiceIndex, choiceIndex === question.correctIndex);
    },
    [onRecordAnswer],
  );

  const hasImageQuestions = useMemo(
    () => questions.some((q) => q.hasImage === true),
    [questions],
  );

  const difficultyCounts = useMemo(() => {
    const counts = { Easy: 0, Medium: 0, Hard: 0 };
    for (const q of questions) {
      const diff = q.difficulty ?? 'Medium';
      counts[diff] += 1;
    }
    return counts;
  }, [questions]);

  const missedShownRef = useRef(new Set<string>());
  const visibleQuestions = useMemo(() => {
    if (statusFilter !== 'mistakes') missedShownRef.current.clear();
    return questions.filter((q) => {
      if (questionFilter === 'image' && q.hasImage !== true) return false;
      if (questionFilter === 'text' && q.hasImage === true) return false;
      if (difficultyFilter !== 'All' && (q.difficulty ?? 'Medium') !== difficultyFilter) {
        return false;
      }
      if (statusFilter === 'unseen' && sessionAnswers[q.id] !== undefined) return false;
      if (statusFilter === 'flagged' && !progress.flaggedIds.includes(q.id)) return false;
      if (statusFilter === 'mistakes') {
        // Keep a question on screen after it is cleared mid-session
        if (progress.mistakesByQuestionId[q.id]) missedShownRef.current.add(q.id);
        if (!missedShownRef.current.has(q.id)) return false;
      }
      return true;
    });
  }, [
    questions,
    questionFilter,
    difficultyFilter,
    statusFilter,
    sessionAnswers,
    progress.flaggedIds,
    progress.mistakesByQuestionId,
  ]);

  useEffect(() => {
    clearPendingAutoAdvance();
    const saved = readDraft(sessionId);
    const restoredSubmitted = saved?.submittedByQ ?? {};
    const restoredAnswers = saved?.sessionAnswers ?? {};
    const initialRecorded = new Set<string>(Object.keys(restoredSubmitted));
    if (studyMode === 'tutor') {
      Object.keys(restoredAnswers).forEach((id) => initialRecorded.add(id));
    }
    recordedIdsRef.current = initialRecorded;

    setQuestionFilter('all');
    setDifficultyFilter('All');
    setStatusFilter('all');
    setCurrentIndex(saved?.currentIndex ?? 0);
    setSessionAnswers(restoredAnswers);
    setSubmittedByQ(restoredSubmitted);
    setEliminatedByQ(saved?.eliminatedByQ ?? {});
    setFiftyFiftyUsedByQ(saved?.fiftyFiftyUsedByQ ?? {});
    setExamSubmitted(false);
    setSessionFinished(false);
    setSessionLogged(false);
    setElapsedSeconds(saved?.elapsedSeconds ?? 0);
    setNoteOpen(false);
    setZoomImageUrl(null);
    setConfirmFinishOpen(false);
  }, [sessionId, title, questions, clearPendingAutoAdvance]);

  useEffect(() => {
    try {
      localStorage.setItem(PALETTE_MINIMIZED_STORAGE_KEY, String(paletteMinimized));
    } catch {
      // Ignore storage write error
    }
  }, [paletteMinimized]);

  useEffect(() => {
    if (!sessionId || sessionFinished) return;
    try {
      const payload: PersistedDraftState = {
        currentIndex,
        sessionAnswers,
        submittedByQ,
        eliminatedByQ,
        fiftyFiftyUsedByQ,
        elapsedSeconds,
      };
      localStorage.setItem(`fmge_draft_${sessionId}`, JSON.stringify(payload));
    } catch {
      // Ignore draft storage overflow
    }
  }, [
    sessionId,
    sessionFinished,
    currentIndex,
    sessionAnswers,
    submittedByQ,
    eliminatedByQ,
    fiftyFiftyUsedByQ,
    elapsedSeconds,
  ]);

  useEffect(() => () => clearPendingAutoAdvance(), [clearPendingAutoAdvance]);

  useEffect(() => {
    clearPendingAutoAdvance();
    questionScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [currentIndex, clearPendingAutoAdvance]);

  useEffect(() => {
    setCurrentIndex(0);
  }, [questionFilter, difficultyFilter, statusFilter]);

  useEffect(() => {
    if (visibleQuestions.length === 0 || examSubmitted || sessionFinished) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [visibleQuestions.length, examSubmitted, sessionFinished]);

  const currentQuestion = visibleQuestions[currentIndex];

  useEffect(() => {
    if (!currentQuestion) return;
    setNoteDraft(progress.notesByQuestionId[currentQuestion.id] ?? '');
    setNoteOpen(Boolean(progress.notesByQuestionId[currentQuestion.id]));
  }, [currentQuestion?.id, progress.notesByQuestionId]);

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    let incorrect = 0;
    const missedQuestions: McqQuestion[] = [];
    const byDifficulty: Record<
      QuestionDifficulty,
      { attempted: number; correct: number }
    > = {
      Easy: { attempted: 0, correct: 0 },
      Medium: { attempted: 0, correct: 0 },
      Hard: { attempted: 0, correct: 0 },
    };
    const byTopic = new Map<string, { attempted: number; correct: number }>();
    const bySubject = new Map<string, { attempted: number; correct: number }>();

    for (const q of questions) {
      const choice = sessionAnswers[q.id];
      if (choice === undefined) continue;
      answered += 1;
      const isOk = choice === q.correctIndex;
      const diff = q.difficulty ?? 'Medium';
      byDifficulty[diff].attempted += 1;
      if (isOk) {
        correct += 1;
        byDifficulty[diff].correct += 1;
      } else {
        incorrect += 1;
        missedQuestions.push(q);
      }

      const topicKey = q.topic ?? q.subject ?? 'General';
      const topicRow = byTopic.get(topicKey) ?? { attempted: 0, correct: 0 };
      topicRow.attempted += 1;
      if (isOk) topicRow.correct += 1;
      byTopic.set(topicKey, topicRow);

      const subjKey = q.subject ?? q.subjectId;
      const subjRow = bySubject.get(subjKey) ?? { attempted: 0, correct: 0 };
      subjRow.attempted += 1;
      if (isOk) subjRow.correct += 1;
      bySubject.set(subjKey, subjRow);
    }

    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    const skipped = Math.max(0, questions.length - answered);
    const avgPaceSec = answered > 0 ? Math.round(elapsedSeconds / answered) : 0;
    const topicBreakdown = Array.from(byTopic.entries())
      .map(([topic, row]) => ({
        topic,
        attempted: row.attempted,
        correct: row.correct,
        accuracy: Math.round((row.correct / row.attempted) * 100),
      }))
      .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);
    const subjectBreakdown = Array.from(bySubject.entries())
      .map(([subject, row]) => ({
        subject,
        attempted: row.attempted,
        correct: row.correct,
        accuracy: Math.round((row.correct / row.attempted) * 100),
      }))
      .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);

    return {
      answered,
      correct,
      incorrect,
      skipped,
      accuracy,
      avgPaceSec,
      missedQuestions,
      byDifficulty,
      topicBreakdown,
      subjectBreakdown,
    };
  }, [questions, sessionAnswers, elapsedSeconds]);

  const visibleStats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    for (const q of visibleQuestions) {
      const choice = sessionAnswers[q.id];
      if (choice !== undefined) {
        answered += 1;
        if (choice === q.correctIndex) correct += 1;
      }
    }
    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    return { answered, correct, accuracy };
  }, [visibleQuestions, sessionAnswers]);

  const formattedTime = useMemo(() => {
    const formatClock = (totalSeconds: number) => {
      const hrs = Math.floor(totalSeconds / 3600);
      const mins = Math.floor((totalSeconds % 3600) / 60);
      const secs = totalSeconds % 60;
      if (hrs > 0) {
        return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      }
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };
    if (targetDurationMinutes && studyMode === 'exam') {
      const remaining = Math.max(0, targetDurationMinutes * 60 - elapsedSeconds);
      return `${formatClock(remaining)} left`;
    }
    return formatClock(elapsedSeconds);
  }, [elapsedSeconds, targetDurationMinutes, studyMode]);

  const isLowCountdown =
    Boolean(targetDurationMinutes) &&
    studyMode === 'exam' &&
    Math.max(0, (targetDurationMinutes ?? 0) * 60 - elapsedSeconds) <= 15 * 60;

  const scheduleAutoAdvance = useCallback(
    (expectedId: string) => {
      if (!autoAdvance || currentIndex >= visibleQuestions.length - 1) return;
      clearPendingAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        autoAdvanceTimerRef.current = null;
        setCurrentIndex((prev) => {
          const curr = visibleQuestions[prev];
          if (curr?.id !== expectedId) return prev;
          return Math.min(visibleQuestions.length - 1, prev + 1);
        });
      }, 950);
    },
    [autoAdvance, currentIndex, visibleQuestions, clearPendingAutoAdvance],
  );

  const handleSelectOption = useCallback(
    (optionIndex: number) => {
      if (!currentQuestion) return;
      const eliminated = eliminatedByQ[currentQuestion.id] ?? [];
      if (eliminated.includes(optionIndex)) return;
      if (examSubmitted || sessionFinished) return;
      if (submittedByQ[currentQuestion.id]) return;
      if (studyMode === 'tutor' && sessionAnswers[currentQuestion.id] !== undefined) {
        return;
      }

      setSessionAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: optionIndex,
      }));

      if (studyMode === 'tutor') {
        const isCorrect = optionIndex === currentQuestion.correctIndex;
        setSubmittedByQ((prev) => ({
          ...prev,
          [currentQuestion.id]: true,
        }));
        recordOnce(currentQuestion, optionIndex);
        if (soundEnabled) {
          playFeedbackTone(isCorrect);
        }
        if (isCorrect) {
          scheduleAutoAdvance(currentQuestion.id);
        }
      }
    },
    [
      currentQuestion,
      eliminatedByQ,
      examSubmitted,
      sessionFinished,
      submittedByQ,
      studyMode,
      sessionAnswers,
      recordOnce,
      soundEnabled,
      scheduleAutoAdvance,
    ],
  );

  const handleSubmitCurrentQuestion = useCallback(() => {
    if (!currentQuestion) return;
    const choice = sessionAnswers[currentQuestion.id];
    if (choice === undefined) return;
    if (submittedByQ[currentQuestion.id] || examSubmitted || sessionFinished) return;

    const isCorrect = choice === currentQuestion.correctIndex;
    setSubmittedByQ((prev) => ({
      ...prev,
      [currentQuestion.id]: true,
    }));
    recordOnce(currentQuestion, choice);
    if (soundEnabled) {
      playFeedbackTone(isCorrect);
    }
    if (isCorrect) {
      scheduleAutoAdvance(currentQuestion.id);
    }
  }, [
    currentQuestion,
    sessionAnswers,
    submittedByQ,
    examSubmitted,
    sessionFinished,
    recordOnce,
    soundEnabled,
    scheduleAutoAdvance,
  ]);

  const handleClearSelection = useCallback(() => {
    if (!currentQuestion) return;
    if (
      submittedByQ[currentQuestion.id] ||
      examSubmitted ||
      sessionFinished ||
      studyMode === 'tutor'
    ) {
      return;
    }
    setSessionAnswers((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  }, [currentQuestion, submittedByQ, examSubmitted, sessionFinished, studyMode]);

  const handleSwitchMode = useCallback(
    (nextMode: StudyMode) => {
      if (nextMode === studyMode) return;
      if (nextMode === 'tutor') {
        const updates: Record<string, boolean> = {};
        for (const q of questions) {
          const choice = sessionAnswers[q.id];
          if (choice !== undefined && !submittedByQ[q.id]) {
            recordOnce(q, choice);
            updates[q.id] = true;
          }
        }
        if (Object.keys(updates).length > 0) {
          setSubmittedByQ((prev) => ({ ...prev, ...updates }));
        }
      }
      onChangeStudyMode(nextMode);
    },
    [studyMode, questions, sessionAnswers, submittedByQ, recordOnce, onChangeStudyMode],
  );

  const toggleEliminateOption = useCallback(
    (optionIndex: number) => {
      if (!currentQuestion) return;
      const isRevealed =
        Boolean(submittedByQ[currentQuestion.id]) ||
        (studyMode === 'tutor' && sessionAnswers[currentQuestion.id] !== undefined) ||
        examSubmitted ||
        sessionFinished;
      if (isRevealed) {
        return;
      }

      setEliminatedByQ((prev) => {
        const current = prev[currentQuestion.id] ?? [];
        const next = current.includes(optionIndex)
          ? current.filter((i) => i !== optionIndex)
          : [...current, optionIndex];
        return {
          ...prev,
          [currentQuestion.id]: next,
        };
      });

      if (sessionAnswers[currentQuestion.id] === optionIndex) {
        setSessionAnswers((prev) => {
          const copy = { ...prev };
          delete copy[currentQuestion.id];
          return copy;
        });
      }
    },
    [
      currentQuestion,
      submittedByQ,
      sessionAnswers,
      studyMode,
      examSubmitted,
      sessionFinished,
    ],
  );

  const handleFiftyFifty = useCallback(() => {
    if (!currentQuestion) return;
    const isRevealed =
      Boolean(submittedByQ[currentQuestion.id]) ||
      (studyMode === 'tutor' && sessionAnswers[currentQuestion.id] !== undefined) ||
      examSubmitted ||
      fiftyFiftyUsedByQ[currentQuestion.id];
    if (isRevealed) {
      return;
    }

    const wrongIndices = currentQuestion.options
      .map((_, i) => i)
      .filter((idx) => idx !== currentQuestion.correctIndex);
    for (let i = wrongIndices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
    }
    const toEliminate = wrongIndices.slice(0, 2);

    setEliminatedByQ((prev) => {
      const merged = new Set([...(prev[currentQuestion.id] ?? []), ...toEliminate]);
      return {
        ...prev,
        [currentQuestion.id]: Array.from(merged),
      };
    });
    if (
      sessionAnswers[currentQuestion.id] !== undefined &&
      toEliminate.includes(sessionAnswers[currentQuestion.id])
    ) {
      setSessionAnswers((prev) => {
        const copy = { ...prev };
        delete copy[currentQuestion.id];
        return copy;
      });
    }
    setFiftyFiftyUsedByQ((prev) => ({
      ...prev,
      [currentQuestion.id]: true,
    }));
  }, [
    currentQuestion,
    submittedByQ,
    sessionAnswers,
    studyMode,
    examSubmitted,
    fiftyFiftyUsedByQ,
  ]);

  const commitAllPendingAnswers = useCallback(() => {
    const newSubmitted: Record<string, boolean> = {};
    for (const q of questions) {
      const choice = sessionAnswers[q.id];
      if (choice !== undefined) {
        recordOnce(q, choice);
        newSubmitted[q.id] = true;
      }
    }
    if (Object.keys(newSubmitted).length > 0) {
      setSubmittedByQ((prev) => ({ ...prev, ...newSubmitted }));
    }
    setExamSubmitted(true);
  }, [questions, sessionAnswers, recordOnce]);

  const handleFinishAndShowStats = useCallback(() => {
    clearPendingAutoAdvance();
    clearDraft(sessionId);
    commitAllPendingAnswers();
    setPaletteOpen(false);
    setSessionFinished(true);
    onSessionFinished?.();

    const snapshot = buildAttemptStatsSnapshot(questions, sessionAnswers);
    if (!sessionLogged && snapshot.attempted > 0) {
      setSessionLogged(true);
      onRecordCompletedSession({
        id: `sess-${Date.now()}`,
        title,
        completedAt: Date.now(),
        attempted: snapshot.attempted,
        correct: snapshot.correct,
        incorrect: snapshot.incorrect,
        totalInSet: questions.length,
        elapsedSeconds,
        accuracy: snapshot.accuracy,
        earnedRightWeight: snapshot.earnedRightWeight,
        wrongPenaltyWeight: snapshot.wrongPenaltyWeight,
        attemptedWeight: snapshot.attemptedWeight,
        byDifficulty: snapshot.byDifficulty,
        bySubject: snapshot.bySubject,
        byTopic: snapshot.byTopic,
      });
    }
  }, [
    clearPendingAutoAdvance,
    sessionId,
    commitAllPendingAnswers,
    onSessionFinished,
    sessionLogged,
    questions,
    sessionAnswers,
    onRecordCompletedSession,
    title,
    elapsedSeconds,
  ]);

  const handleRequestFinish = () => {
    if (sessionFinished) {
      onExit(true);
      return;
    }
    setConfirmFinishOpen(true);
  };

  const handleConfirmFinish = () => {
    clearPendingAutoAdvance();
    setConfirmFinishOpen(false);
    if (stats.answered > 0) {
      handleFinishAndShowStats();
    } else {
      clearDraft(sessionId);
      onExit(true);
    }
  };

  const handleLeaveAndResumeLater = () => {
    clearPendingAutoAdvance();
    setConfirmFinishOpen(false);
    onExit(false);
  };

  const handleSubmitExam = () => {
    handleFinishAndShowStats();
  };

  const handleRestart = () => {
    clearPendingAutoAdvance();
    clearDraft(sessionId);
    recordedIdsRef.current = new Set();
    setSessionAnswers({});
    setSubmittedByQ({});
    setEliminatedByQ({});
    setFiftyFiftyUsedByQ({});
    setExamSubmitted(false);
    setSessionFinished(false);
    setSessionLogged(false);
    setConfirmFinishOpen(false);
    setCurrentIndex(0);
    setElapsedSeconds(0);
    onResetSession();
  };

  useEffect(() => {
    if (sessionFinished || zoomImageUrl || confirmFinishOpen || paletteOpen) {
      const escHandler = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          if (zoomImageUrl) setZoomImageUrl(null);
          if (confirmFinishOpen) setConfirmFinishOpen(false);
          if (paletteOpen) setPaletteOpen(false);
        }
      };
      window.addEventListener('keydown', escHandler);
      return () => window.removeEventListener('keydown', escHandler);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toLowerCase();
      if (key === 'arrowleft') {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      } else if (key === 'arrowright') {
        setCurrentIndex((prev) => Math.min(visibleQuestions.length - 1, prev + 1));
      } else if (key === 'enter' && currentQuestion) {
        const hasChoice = sessionAnswers[currentQuestion.id] !== undefined;
        const alreadySubmitted = Boolean(submittedByQ[currentQuestion.id]);
        if (studyMode === 'submit' && hasChoice && !alreadySubmitted && !examSubmitted) {
          e.preventDefault();
          handleSubmitCurrentQuestion();
        } else if (alreadySubmitted || (studyMode === 'tutor' && hasChoice)) {
          e.preventDefault();
          if (currentIndex < visibleQuestions.length - 1) {
            setCurrentIndex((prev) => Math.min(visibleQuestions.length - 1, prev + 1));
          } else {
            handleFinishAndShowStats();
          }
        }
      } else if (key === 'b' && currentQuestion) {
        onToggleBookmark(currentQuestion.id);
      } else if (key === 'f' && currentQuestion) {
        onToggleFlag(currentQuestion.id);
      } else if (key === '1') {
        handleSelectOption(0);
      } else if (key === '2') {
        handleSelectOption(1);
      } else if (key === '3') {
        handleSelectOption(2);
      } else if (key === '4') {
        handleSelectOption(3);
      } else if (key === '5' && currentQuestion && currentQuestion.options.length > 4) {
        handleSelectOption(4);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    sessionFinished,
    zoomImageUrl,
    confirmFinishOpen,
    paletteOpen,
    visibleQuestions.length,
    currentIndex,
    currentQuestion,
    sessionAnswers,
    submittedByQ,
    studyMode,
    examSubmitted,
    handleSubmitCurrentQuestion,
    handleFinishAndShowStats,
    onToggleBookmark,
    onToggleFlag,
    handleSelectOption,
  ]);

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] p-8 text-center space-y-4 animate-card-enter">
        <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white">
          No Questions in {title} Yet
        </h2>
        <p className="text-sm text-stone-600 dark:text-stone-400 max-w-md mx-auto">
          Questions for this set are currently empty. Choose another subject or adjust your priority filters.
        </p>
        <button
          type="button"
          onClick={() => onExit(true)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-sm font-semibold"
        >
          {exitLabel}
        </button>
      </div>
    );
  }

  // Dedicated Mid-Session Finish / Completion Stats View
  if (sessionFinished) {
    return (
      <div className="max-w-3xl mx-auto space-y-5 pb-10 animate-card-enter">
        <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#ECEAE2] dark:border-[#262C36] pb-5">
            <div>
              <p className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 inline-flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4" />
                <span>Session Completed · {getModeLabel(studyMode)}</span>
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold text-stone-900 dark:text-white">
                {title}
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                {subtitle}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-stone-500 dark:text-stone-400">Session Accuracy</p>
              <p className="font-display text-3xl font-extrabold font-mono tabular-nums text-[#1D4ED8] dark:text-blue-400">
                {stats.answered > 0 ? `${stats.accuracy}%` : '—'}
              </p>
            </div>
          </div>

          {/* Primary Scoreboard */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] p-3.5">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Attempted</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-stone-900 dark:text-white">
                {stats.answered}/{questions.length}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3.5">
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Correct</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                {stats.correct}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 p-3.5">
              <p className="text-[11px] text-rose-700 dark:text-rose-400">Incorrect</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-rose-800 dark:text-rose-300">
                {stats.incorrect}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] p-3.5">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Skipped</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-stone-700 dark:text-stone-300">
                {stats.skipped}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] p-3.5">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Time</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-stone-900 dark:text-white">
                {formattedTime}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] p-3.5">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Avg Pace</p>
              <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-stone-900 dark:text-white">
                {stats.avgPaceSec > 0 ? `${stats.avgPaceSec}s/Q` : '—'}
              </p>
            </div>
          </div>

          {/* Difficulty Breakdown */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Performance by Difficulty
            </h2>
            <div className="grid grid-cols-3 gap-3">
              {(['Easy', 'Medium', 'Hard'] as QuestionDifficulty[]).map((level) => {
                const row = stats.byDifficulty[level];
                const pct =
                  row.attempted > 0 ? Math.round((row.correct / row.attempted) * 100) : null;
                return (
                  <div
                    key={level}
                    className="rounded-xl glass-inset p-3.5"
                  >
                    <p
                      className={`text-xs font-semibold ${
                        level === 'Easy'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : level === 'Hard'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {level}
                    </p>
                    <p className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {row.attempted > 0 ? `${row.correct}/${row.attempted}` : '—'}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {pct !== null ? `${pct}% accuracy` : 'Not attempted'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* FMGE Pass Benchmark Banner (50% Qualification Threshold) */}
          {stats.answered > 0 && (
            <div
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                stats.accuracy >= 50
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60'
                  : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60'
              }`}
            >
              <div className="flex items-start gap-3">
                <Award
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    stats.accuracy >= 50
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                />
                <div>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    {stats.accuracy >= 50
                      ? 'FMGE Passing Standard Met (50%+ Qualified)'
                      : 'Below 50% FMGE Passing Mark — Focus Weak Subjects Below'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-mono tabular-nums">
                    Scaled 300-Mark Projection: {Math.round((stats.accuracy / 100) * 300)} / 300 (No negative marking)
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Subject-Wise Breakdown (for multi-subject Mock Tests & Final Mixes) */}
          {stats.subjectBreakdown.length > 1 && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Subject-Wise Performance
              </h2>
              <div className="divide-y divide-slate-200/80 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10">
                {stats.subjectBreakdown.map((item) => (
                  <div
                    key={item.subject}
                    className="px-4 py-2.5 flex items-center justify-between text-xs sm:text-sm"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {item.subject}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {item.correct}/{item.attempted} ·{' '}
                      <strong
                        className={
                          item.accuracy >= 70
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.accuracy >= 50
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                        }
                      >
                        {item.accuracy}%
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Topic Breakdown */}
          {stats.topicBreakdown.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                System & Topic Breakdown
              </h2>
              <div className="divide-y divide-slate-200/80 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10">
                {stats.topicBreakdown.map((item) => (
                  <div
                    key={item.topic}
                    className="px-4 py-2.5 flex items-center justify-between text-xs sm:text-sm"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {item.topic}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {item.correct}/{item.attempted} ·{' '}
                      <strong
                        className={
                          item.accuracy >= 70
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.accuracy >= 45
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                        }
                      >
                        {item.accuracy}%
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mistake Recall Notice */}
          {stats.missedQuestions.length > 0 && (
            <div className="rounded-xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <BrainCircuit className="w-5 h-5 text-[#B45309] dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-white">
                    {stats.missedQuestions.length}{' '}
                    {stats.missedQuestions.length === 1 ? 'question' : 'questions'} saved to Mistake Recall Memory
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                    FMGE Master Prep remembers missed items and resurfaces them randomly even after you re-work them.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onStartMissedReview(stats.missedQuestions)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#B45309] hover:bg-[#92400E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Re-Work Missed ({stats.missedQuestions.length})</span>
              </button>
            </div>
          )}

          {/* Bottom Navigation Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECEAE2] dark:border-[#262C36]">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSessionFinished(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1D232C]"
              >
                Review Answers
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1D232C] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retake Set</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onExit(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{exitLabel}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selectedIndex = currentQuestion ? sessionAnswers[currentQuestion.id] : undefined;
  const eliminatedOptions = currentQuestion ? eliminatedByQ[currentQuestion.id] ?? [] : [];
  const hasAnsweredCurrent = selectedIndex !== undefined;
  const isSubmittedCurrent = currentQuestion
    ? Boolean(submittedByQ[currentQuestion.id])
    : false;
  const showFeedback =
    (studyMode === 'tutor' && hasAnsweredCurrent) ||
    (studyMode === 'submit' && isSubmittedCurrent) ||
    (studyMode === 'exam' && (examSubmitted || isSubmittedCurrent));
  const awaitingSubmitAction =
    studyMode === 'submit' && hasAnsweredCurrent && !isSubmittedCurrent && !examSubmitted;
  const isBookmarked = currentQuestion
    ? progress.bookmarkedIds.includes(currentQuestion.id)
    : false;
  const isFlagged = currentQuestion
    ? progress.flaggedIds.includes(currentQuestion.id)
    : false;
  const userRating = currentQuestion
    ? progress.ratingsByQuestionId[currentQuestion.id] ?? 0
    : 0;
  const mistakeInfo = currentQuestion
    ? progress.mistakesByQuestionId[currentQuestion.id]
    : undefined;
  const fiftyUsed = currentQuestion
    ? Boolean(fiftyFiftyUsedByQ[currentQuestion.id])
    : false;

  const progressRatio =
    visibleQuestions.length > 0
      ? Math.min(1, Math.max(0, (currentIndex + 1) / visibleQuestions.length))
      : 0;

  const reasonLines = currentQuestion
    ? currentQuestion.explanation
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  const otherExplainedEntries = currentQuestion?.otherOptionsExplained
    ? Object.entries(currentQuestion.otherOptionsExplained)
    : [];

  const paletteContent = (
    <div className="flex flex-col h-full min-h-0 gap-3">
      <div className="flex items-center justify-between shrink-0 gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-stone-900 dark:text-white">
            Question Palette
          </h3>
          <p className="text-xs text-stone-600 dark:text-stone-400 font-mono tabular-nums">
            {visibleStats.answered}/{visibleQuestions.length} answered
            {showFeedback && visibleStats.answered > 0 ? ` · ${visibleStats.accuracy}%` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleRestart}
            className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
          <button
            type="button"
            onClick={() => setPaletteMinimized(true)}
            title="Hide MCQ control panel"
            aria-label="Hide MCQ control panel"
            className="hidden lg:inline-flex min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530] items-center gap-1 transition-colors"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
            <span>Hide</span>
          </button>
        </div>
      </div>

      {/* Status Filter (All / Unseen / Flagged / Missed) */}
      <div
        role="group"
        aria-label="Filter questions by status"
        className="shrink-0 grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#ECEAE2] dark:bg-[#1F2530]"
      >
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'unseen', label: 'Unseen' },
            { id: 'flagged', label: 'Flagged' },
            { id: 'mistakes', label: 'Missed' },
          ] as Array<{ id: PaletteStatusFilter; label: string }>
        ).map((item) => {
          const active = statusFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setStatusFilter(item.id)}
              className={`min-h-[34px] rounded-lg text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-white dark:bg-[#11151B] text-stone-900 dark:text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Compact 1-Row Secondary Filters (Difficulty & Format) */}
      <div
        className={`shrink-0 grid gap-2 ${
          hasImageQuestions ? 'grid-cols-2' : 'grid-cols-1'
        }`}
      >
        <div>
          <label htmlFor="palette-difficulty-filter" className="sr-only">
            Filter by difficulty
          </label>
          <select
            id="palette-difficulty-filter"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as DifficultyFilter)}
            className="w-full min-h-[36px] px-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
          >
            <option value="All">All Levels</option>
            {(['Easy', 'Medium', 'Hard'] as QuestionDifficulty[]).map((diff) => (
              <option key={diff} value={diff} disabled={difficultyCounts[diff] === 0}>
                {diff} ({difficultyCounts[diff]})
              </option>
            ))}
          </select>
        </div>

        {hasImageQuestions && (
          <div>
            <label htmlFor="palette-type-filter" className="sr-only">
              Filter by question format
            </label>
            <select
              id="palette-type-filter"
              value={questionFilter}
              onChange={(e) => setQuestionFilter(e.target.value as QuestionFilter)}
              className="w-full min-h-[36px] px-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
            >
              <option value="all">All ({questions.length})</option>
              <option value="text">Text Only</option>
              <option value="image">Image-Based</option>
            </select>
          </div>
        )}
      </div>

      {/* Compact Palette Status Legend */}
      <div className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 px-0.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 dark:bg-slate-700 border border-slate-300 dark:border-slate-600" />
          Unseen
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
          Right
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
          Wrong
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
          Saved
        </span>
      </div>

      {/* Numbered Palette Grid */}
      <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2 max-h-56 lg:max-h-none lg:flex-1 lg:min-h-0 overflow-y-auto app-scroll pr-1">
        {visibleQuestions.map((q, index) => {
          const choice = sessionAnswers[q.id];
          const isCurrent = index === currentIndex;
          const isSaved = progress.bookmarkedIds.includes(q.id);
          const isItemFlagged = progress.flaggedIds.includes(q.id);
          const canReveal =
            studyMode === 'tutor' || Boolean(submittedByQ[q.id]) || examSubmitted;

          let cellStyle =
            'bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-white/25';
          if (choice !== undefined) {
            if (!canReveal) {
              cellStyle =
                'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-800 dark:text-blue-300';
            } else if (choice === q.correctIndex) {
              cellStyle =
                'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300';
            } else {
              cellStyle =
                'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-300';
            }
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => {
                setCurrentIndex(index);
                setPaletteOpen(false);
              }}
              aria-label={`Question ${index + 1}`}
              aria-current={isCurrent ? 'step' : undefined}
              className={`relative min-h-[44px] rounded-xl border text-xs font-mono font-semibold tabular-nums flex items-center justify-center transition-transform duration-150 active:scale-95 ${cellStyle} ${
                isCurrent
                  ? 'ring-2 ring-[#1D4ED8] dark:ring-blue-400 ring-offset-1 dark:ring-offset-[#161B22]'
                  : ''
              }`}
            >
              {index + 1}
              {isSaved && (
                <Bookmark className="w-2.5 h-2.5 fill-amber-500 text-amber-500 absolute top-1 right-1" />
              )}
              {isItemFlagged && (
                <Flag className="w-2.5 h-2.5 fill-orange-500 text-orange-500 absolute bottom-1 right-1" />
              )}
            </button>
          );
        })}
      </div>

      {studyMode === 'exam' && !examSubmitted && (
        <button
          type="button"
          onClick={handleSubmitExam}
          className="shrink-0 w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
        >
          Submit Exam ({stats.answered}/{questions.length})
        </button>
      )}
    </div>
  );

  return (
    <div className="flex-1 min-h-0 h-full flex flex-col gap-3 overflow-hidden">
      {/* Static Non-Scrollable Session Header + Live Gradient Progress Strip */}
      <div className="shrink-0 rounded-2xl glass-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleRequestFinish}
              className="min-h-[44px] px-2.5 -ml-1 rounded-xl hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530] flex items-center justify-center gap-1.5 text-stone-700 dark:text-stone-200 transition-colors shrink-0"
              aria-label="Back to subjects or finish MCQ"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="text-xs font-semibold hidden sm:inline">Back</span>
            </button>
            <button
              type="button"
              onClick={() => setPaletteMinimized((prev) => !prev)}
              aria-expanded={!paletteMinimized}
              aria-label={paletteMinimized ? 'Show MCQ control panel' : 'Hide MCQ control panel'}
              title={paletteMinimized ? 'Show MCQ control panel' : 'Hide MCQ control panel'}
              className={`hidden lg:inline-flex min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold items-center gap-1.5 transition-colors shrink-0 ${
                paletteMinimized
                  ? 'border-[#1D4ED8]/35 bg-blue-50/80 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-950/60'
                  : 'border-[#E4E2DA] dark:border-[#2E3542] bg-[#FAF9F5] dark:bg-[#11151B] text-stone-700 dark:text-stone-200 hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530]'
              }`}
            >
              {paletteMinimized ? (
                <>
                  <PanelLeftOpen className="w-4 h-4" />
                  <span>Controls</span>
                </>
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4" />
                  <span>Hide Panel</span>
                </>
              )}
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-white truncate">
                {title}
              </h1>
              <p className="text-xs text-stone-600 dark:text-stone-400 truncate">
                {subtitle} · {getModeLabel(studyMode)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Visible 3-Mode Quick Switcher */}
            <div
              className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-[#ECEAE2] dark:bg-[#1F2530]"
              role="group"
              aria-label="Practice answer mode"
            >
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={studyMode === opt.id}
                  onClick={() => handleSwitchMode(opt.id)}
                  title={opt.hint}
                  className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    studyMode === opt.id
                      ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {showTimer && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-mono tabular-nums ${
                  isLowCountdown
                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                    : 'text-stone-600 dark:text-stone-300'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                {formattedTime}
              </span>
            )}
            <span className="text-xs font-mono tabular-nums font-semibold text-stone-900 dark:text-stone-100">
              Q {visibleQuestions.length > 0 ? currentIndex + 1 : 0}/{visibleQuestions.length}
            </span>
            <button
              type="button"
              onClick={handleRequestFinish}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] hover:from-[#1E40AF] hover:to-[#2563EB] dark:from-blue-600 dark:to-cyan-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98]"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{studyMode === 'exam' && !examSubmitted ? 'Submit / Finish' : 'Finish'}</span>
            </button>
          </div>
        </div>
        {/* Animated Gradient Progress Bar */}
        <div
          role="progressbar"
          aria-label="Session question progress"
          aria-valuenow={Math.round(progressRatio * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-full bg-[#ECEAE2] dark:bg-[#222834] overflow-hidden"
        >
          <div
            className="h-full w-full origin-left bg-gradient-to-r from-[#1E3A8A] via-blue-500 to-teal-400 progress-gradient-animated transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>
      </div>

      {/* Locked Split App Workspace: Static Left Control Panel + Scrollable Question Area */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden">
        {!paletteMinimized && (
          <aside
            aria-label="MCQ control panel"
            className="hidden lg:flex lg:flex-col w-80 shrink-0 h-full min-h-0 rounded-2xl glass-panel p-4 overflow-hidden animate-panel-reveal"
          >
            {paletteContent}
          </aside>
        )}

        <div
          ref={questionScrollRef}
          className="w-full flex-1 min-h-0 overflow-y-auto app-scroll pr-0.5 space-y-4 pb-2"
        >
          {visibleQuestions.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] p-8 text-center space-y-3 animate-card-enter">
              <p className="font-display text-base font-bold text-stone-900 dark:text-white">
                No questions match the current palette filter
              </p>
              <button
                type="button"
                onClick={() => {
                  setDifficultyFilter('All');
                  setQuestionFilter('all');
                  setStatusFilter('all');
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold"
              >
                Reset Question Filters
              </button>
            </div>
          ) : (
            currentQuestion && (
              <article
                key={currentQuestion.id}
                className="rounded-2xl glass-panel p-5 sm:p-7 space-y-5 animate-card-enter"
              >
                <div className="sr-only" aria-live="polite" aria-atomic="true">
                  {showFeedback && selectedIndex !== undefined
                    ? `${
                        selectedIndex === currentQuestion.correctIndex
                          ? 'Correct.'
                          : 'Incorrect.'
                      } Correct answer is ${OPTION_LABELS[currentQuestion.correctIndex]}: ${
                        currentQuestion.correctAnswerText ??
                        currentQuestion.options[currentQuestion.correctIndex]
                      }`
                    : ''}
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs text-stone-600 dark:text-stone-400 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-[#1D4ED8] dark:text-blue-400 tabular-nums">
                      Question {currentIndex + 1}
                    </span>
                    {currentQuestion.topic && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-stone-700 dark:text-stone-300 font-medium">
                          {currentQuestion.topic}
                        </span>
                      </>
                    )}
                    {currentQuestion.difficulty && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            currentQuestion.difficulty === 'Easy'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : currentQuestion.difficulty === 'Hard'
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {currentQuestion.difficulty}
                        </span>
                      </>
                    )}
                    {typeof currentQuestion.rating === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-700 dark:text-amber-400">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          <span>{currentQuestion.rating.toFixed(1)}</span>
                          {typeof currentQuestion.ratingCount === 'number' && (
                            <span className="text-stone-500 dark:text-stone-400">
                              ({currentQuestion.ratingCount})
                            </span>
                          )}
                        </span>
                      </>
                    )}
                    {currentQuestion.hasImage && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-[#B45309] dark:text-amber-400">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Image Spotter</span>
                        </span>
                      </>
                    )}
                    {mistakeInfo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400">
                          <BrainCircuit className="w-3.5 h-3.5" />
                          <span>
                            Missed {mistakeInfo.missCount}×
                            {mistakeInfo.reworkSuccessCount > 0
                              ? ` · Re-work ${mistakeInfo.reworkSuccessCount}/2`
                              : ''}
                          </span>
                        </span>
                      </>
                    )}
                  </div>

                  {/* Quick Question Controls: Check Q + 50:50 Eliminate + Flag + Bookmark */}
                  <div className="flex items-center gap-1 -mt-2 -mr-2 shrink-0">
                    {!showFeedback && studyMode === 'exam' && hasAnsweredCurrent && (
                      <button
                        type="button"
                        onClick={handleSubmitCurrentQuestion}
                        title="Check answer for this question now"
                        className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 inline-flex items-center gap-1 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Check Q</span>
                      </button>
                    )}

                    {!showFeedback && (
                      <button
                        type="button"
                        onClick={handleFiftyFifty}
                        disabled={fiftyUsed}
                        title="Eliminate 2 wrong options (50:50)"
                        className="min-h-[40px] px-2.5 rounded-xl text-xs font-mono font-semibold border border-[#E4E2DA] dark:border-[#2E3542] text-stone-700 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                        <span>50:50</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleFlag(currentQuestion.id)}
                      aria-pressed={isFlagged}
                      aria-label={isFlagged ? 'Unflag review question' : 'Flag question for review'}
                      title={isFlagged ? 'Flagged for Review' : 'Flag for Review (F)'}
                      className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                        isFlagged
                          ? 'text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/50'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530]'
                      }`}
                    >
                      <Flag className={`w-4 h-4 ${isFlagged ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleBookmark(currentQuestion.id)}
                      aria-pressed={isBookmarked}
                      aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark question'}
                      title={isBookmarked ? 'Bookmarked' : 'Bookmark (B)'}
                      className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                        isBookmarked
                          ? 'text-[#B45309] dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530]'
                      }`}
                    >
                      <Bookmark className={`w-5 h-5 ${isBookmarked ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Clinical Image Figure(s) & Reserved Placeholders */}
                {(() => {
                  const rawUrls =
                    currentQuestion.imageUrls && currentQuestion.imageUrls.length > 0
                      ? currentQuestion.imageUrls
                      : currentQuestion.imageUrl
                        ? [currentQuestion.imageUrl]
                        : [];
                  if (rawUrls.length > 0) {
                    const isMulti = rawUrls.length > 1;
                    return (
                      <div
                        className={
                          isMulti
                            ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                            : 'block'
                        }
                      >
                        {rawUrls.map((rawUrl, idx) => {
                          const resolved = resolveAssetUrl(rawUrl);
                          if (!resolved) return null;
                          const slotKey = `${currentQuestion.id}:q:${idx}`;
                          const isMissing = Boolean(failedImages[slotKey]);
                          const imageTag = isMulti
                            ? `Image ${String.fromCharCode(65 + idx)}`
                            : 'Question Image';
                          if (isMissing) {
                            return (
                              <div
                                key={slotKey}
                                className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 p-5 min-h-[168px] flex flex-col items-center justify-center text-center gap-2"
                              >
                                <div className="w-10 h-10 rounded-xl bg-amber-500/12 dark:bg-amber-400/15 border border-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                                  <ImageIcon className="w-5 h-5" />
                                </div>
                                <div className="space-y-0.5">
                                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                    {imageTag} Placeholder
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Space reserved — add image later to display here
                                  </p>
                                </div>
                                <code className="px-2.5 py-1 rounded-md bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-[11px] font-mono text-slate-600 dark:text-slate-300 break-all">
                                  {formatImageSlotLabel(rawUrl)}
                                </code>
                              </div>
                            );
                          }
                          return (
                            <figure
                              key={slotKey}
                              className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950/90 p-2 sm:p-3"
                            >
                              {isMulti && (
                                <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[11px] font-semibold backdrop-blur-xs">
                                  Image {String.fromCharCode(65 + idx)}
                                </span>
                              )}
                              <img
                                src={resolved}
                                alt={`Clinical illustration ${isMulti ? String.fromCharCode(65 + idx) + ' ' : ''}for ${currentQuestion.subject ?? title} question`}
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onClick={() => setZoomImageUrl(resolved)}
                                onError={() =>
                                  setFailedImages((prev) => ({
                                    ...prev,
                                    [slotKey]: true,
                                  }))
                                }
                                className="w-full max-h-80 object-contain mx-auto rounded-lg cursor-zoom-in transition-transform duration-200 group-hover:scale-[1.01]"
                              />
                              <button
                                type="button"
                                onClick={() => setZoomImageUrl(resolved)}
                                aria-label={`Zoom clinical image${isMulti ? ` ${String.fromCharCode(65 + idx)}` : ''}`}
                                className="absolute bottom-3 right-3 min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs font-medium inline-flex items-center gap-1.5 backdrop-blur-xs hover:bg-slate-900 transition-colors shadow-sm"
                              >
                                <ZoomIn className="w-3.5 h-3.5" />
                                <span>Zoom</span>
                              </button>
                            </figure>
                          );
                        })}
                      </div>
                    );
                  }
                  if (currentQuestion.hasImage) {
                    return (
                      <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 px-4 py-3.5 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                        <ImageIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>
                          Image-based option/reference question. Review the vignette and key explanation below.
                        </span>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Question Stem */}
                <p
                  className={`font-semibold text-slate-900 dark:text-slate-50 leading-[1.65] max-w-[74ch] ${
                    fontScale === 'compact'
                      ? 'text-sm sm:text-base'
                      : fontScale === 'large'
                        ? 'text-lg sm:text-xl'
                        : 'text-base sm:text-[17px]'
                  }`}
                >
                  {currentQuestion.question}
                </p>

                {/* 4 Touch-Friendly Option Rows with Elimination Tool */}
                <div className="space-y-2.5">
                  {currentQuestion.options.map((optionText, idx) => {
                    const isSelected = selectedIndex === idx;
                    const isCorrectOption = currentQuestion.correctIndex === idx;
                    const isEliminated = eliminatedOptions.includes(idx);

                    let containerClasses =
                      'border-[#E4E2DA] dark:border-[#262C36] bg-white dark:bg-[#161B22] hover:border-[#1D4ED8]/50 dark:hover:border-blue-500/50 text-stone-800 dark:text-stone-100';
                    let badgeClasses =
                      'bg-[#F4F2EA] dark:bg-[#1F2530] text-stone-700 dark:text-stone-300';
                    let statusLabel: 'Correct' | 'Incorrect' | 'Selected' | null = null;
                    let feedbackAnimClass = '';

                    if (showFeedback) {
                      if (isCorrectOption) {
                        containerClasses =
                          'border-emerald-500 bg-emerald-50/75 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100';
                        badgeClasses = 'bg-emerald-600 text-white';
                        statusLabel = 'Correct';
                        if (isSelected) feedbackAnimClass = 'animate-correct-pop';
                      } else if (isSelected) {
                        containerClasses =
                          'border-rose-500 bg-rose-50/75 dark:bg-rose-950/35 text-rose-950 dark:text-rose-100';
                        badgeClasses = 'bg-rose-600 text-white';
                        statusLabel = 'Incorrect';
                        feedbackAnimClass = 'animate-shake-x';
                      } else if (isEliminated) {
                        containerClasses =
                          'border-[#E4E2DA] dark:border-[#262C36] bg-[#FAF9F5] dark:bg-[#11151B] opacity-55 text-stone-500 dark:text-stone-500';
                      }
                    } else if (isEliminated) {
                      containerClasses =
                        'border-dashed border-stone-300 dark:border-stone-700 bg-[#FAF9F5] dark:bg-[#11151B] text-stone-500 dark:text-stone-500';
                      badgeClasses =
                        'bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-400';
                    } else if (isSelected) {
                      containerClasses =
                        'border-[#1D4ED8] dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 text-stone-900 dark:text-white';
                      badgeClasses = 'bg-[#1E3A8A] dark:bg-blue-600 text-white';
                      statusLabel = 'Selected';
                    }

                    return (
                      <div
                        key={idx}
                        onContextMenu={(e) => {
                          if (!showFeedback) {
                            e.preventDefault();
                            toggleEliminateOption(idx);
                          }
                        }}
                        className={`w-full rounded-xl border flex items-center justify-between gap-2 transition-all duration-150 ${containerClasses} ${feedbackAnimClass}`}
                      >
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelectOption(idx)}
                          disabled={isEliminated && !showFeedback}
                          className="flex-1 min-h-[56px] px-4 py-3.5 text-left flex items-center justify-between gap-3 active:scale-[0.99] disabled:cursor-not-allowed"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${badgeClasses}`}
                            >
                              {OPTION_LABELS[idx]}
                            </span>
                            <span
                              className={`leading-snug ${
                                fontScale === 'compact'
                                  ? 'text-xs sm:text-sm'
                                  : fontScale === 'large'
                                    ? 'text-base sm:text-lg'
                                    : 'text-sm sm:text-base'
                              } ${
                                isEliminated ? 'line-through opacity-70' : ''
                              }`}
                            >
                              {optionText}
                            </span>
                          </div>

                          {statusLabel === 'Correct' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                              <CheckCircle2 className="w-4 h-4" />
                              <span className="hidden sm:inline">Correct</span>
                            </span>
                          )}
                          {statusLabel === 'Incorrect' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400 shrink-0">
                              <XCircle className="w-4 h-4" />
                              <span className="hidden sm:inline">Incorrect</span>
                            </span>
                          )}
                        </button>

                        {!showFeedback && (
                          <button
                            type="button"
                            onClick={() => toggleEliminateOption(idx)}
                            aria-label={
                              isEliminated
                                ? `Restore option ${OPTION_LABELS[idx]}`
                                : `Eliminate option ${OPTION_LABELS[idx]}`
                            }
                            title={
                              isEliminated
                                ? `Restore ${OPTION_LABELS[idx]}`
                                : `Eliminate ${OPTION_LABELS[idx]}`
                            }
                            className={`min-h-[44px] min-w-[44px] mr-1.5 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                              isEliminated
                                ? 'text-[#1D4ED8] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50'
                                : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530]'
                            }`}
                          >
                            {isEliminated ? (
                              <RotateCcw className="w-4 h-4" />
                            ) : (
                              <EyeOff className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {/* Smooth Submit Answer Bar when in Submit Mode */}
                  {awaitingSubmitAction && (
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5 animate-panel-reveal">
                      <button
                        type="button"
                        onClick={handleClearSelection}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530]"
                      >
                        Clear Selection
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmitCurrentQuestion}
                        className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] hover:from-[#1E40AF] hover:to-[#2563EB] dark:from-blue-600 dark:to-cyan-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-all active:scale-[0.98]"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Submit Answer</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Rating System + Personal Study Note Row */}
                <div className="pt-3 border-t border-[#ECEAE2] dark:border-[#262C36] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-stone-600 dark:text-stone-400">
                      Rate Question:
                    </span>
                    <div
                      className="inline-flex items-center gap-0.5"
                      role="group"
                      aria-label="Rate question 1 to 5 stars"
                    >
                      {[1, 2, 3, 4, 5].map((starVal) => {
                        const active = starVal <= userRating;
                        return (
                          <button
                            key={starVal}
                            type="button"
                            onClick={() => onRateQuestion(currentQuestion, starVal)}
                            aria-label={`Rate ${starVal} star${starVal > 1 ? 's' : ''}`}
                            className="min-h-[38px] min-w-[34px] rounded-lg flex items-center justify-center transition-transform duration-150 hover:scale-110 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                active
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-stone-300 dark:text-stone-600'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                    {userRating > 0 && (
                      <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                        You: {userRating}/5
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setNoteOpen((v) => !v)}
                    className="min-h-[38px] px-3 py-1 rounded-lg border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-1.5"
                  >
                    <NotebookPen className="w-3.5 h-3.5" />
                    <span>
                      {progress.notesByQuestionId[currentQuestion.id]
                        ? 'Edit Note'
                        : 'Add Note'}
                    </span>
                  </button>
                </div>

                {noteOpen && (
                  <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] p-3.5 space-y-2 animate-panel-reveal">
                    <textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      rows={2}
                      placeholder="Write a personal mnemonic, high-yield pearl, or reminder for this question..."
                      className="w-full rounded-lg bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#2E3542] px-3 py-2 text-xs sm:text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSaveNote(currentQuestion.id, noteDraft);
                          setNoteOpen(false);
                        }}
                        className="min-h-[36px] px-3.5 py-1 rounded-lg bg-[#1E3A8A] dark:bg-blue-600 text-white text-xs font-semibold"
                      >
                        Save Note
                      </button>
                    </div>
                  </div>
                )}

                {/* Rich Structured Explanation Panel */}
                {showFeedback && (
                  <div className="pt-5 border-t border-[#ECEAE2] dark:border-[#262C36] space-y-4 animate-panel-reveal">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            selectedIndex === currentQuestion.correctIndex
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-[#1D4ED8] dark:text-blue-400'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            Answer: {OPTION_LABELS[currentQuestion.correctIndex]} —{' '}
                            {currentQuestion.correctAnswerText ??
                              currentQuestion.options[currentQuestion.correctIndex]}
                          </span>
                        </span>
                      </div>

                      <div className="space-y-1.5 text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                        {reasonLines.map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                      </div>

                      {currentQuestion.explanationImageUrls &&
                        currentQuestion.explanationImageUrls.length > 0 && (
                          <div className="pt-2 space-y-2">
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                              <span>
                                Explanation {currentQuestion.explanationImageUrls.length > 1 ? 'Figures' : 'Figure'}
                              </span>
                            </p>
                            <div
                              className={
                                currentQuestion.explanationImageUrls.length > 1
                                  ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                                  : 'block'
                              }
                            >
                              {currentQuestion.explanationImageUrls.map((rawUrl, idx) => {
                                const resolved = resolveAssetUrl(rawUrl);
                                if (!resolved) return null;
                                const slotKey = `${currentQuestion.id}:e:${idx}`;
                                const isMissing = Boolean(failedImages[slotKey]);
                                const isMulti =
                                  (currentQuestion.explanationImageUrls?.length ?? 0) > 1;
                                const figTag = isMulti
                                  ? `Explanation Figure ${idx + 1}`
                                  : 'Explanation Figure';
                                if (isMissing) {
                                  return (
                                    <div
                                      key={slotKey}
                                      className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 p-4 min-h-[140px] flex flex-col items-center justify-center text-center gap-1.5"
                                    >
                                      <ImageIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                        {figTag} Placeholder
                                      </p>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Space reserved — add image later to display here
                                      </p>
                                      <code className="px-2 py-0.5 rounded bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-[11px] font-mono text-slate-600 dark:text-slate-300 break-all">
                                        {formatImageSlotLabel(rawUrl)}
                                      </code>
                                    </div>
                                  );
                                }
                                return (
                                  <figure
                                    key={slotKey}
                                    className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950/90 p-2 sm:p-3"
                                  >
                                    {isMulti && (
                                      <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[11px] font-semibold backdrop-blur-xs">
                                        Figure {idx + 1}
                                      </span>
                                    )}
                                    <img
                                      src={resolved}
                                      alt={`${figTag} for ${currentQuestion.subject ?? title}`}
                                      decoding="async"
                                      referrerPolicy="no-referrer"
                                      onClick={() => setZoomImageUrl(resolved)}
                                      onError={() =>
                                        setFailedImages((prev) => ({
                                          ...prev,
                                          [slotKey]: true,
                                        }))
                                      }
                                      className="w-full max-h-72 object-contain mx-auto rounded-lg cursor-zoom-in"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setZoomImageUrl(resolved)}
                                      aria-label={`Zoom ${figTag.toLowerCase()}`}
                                      className="absolute bottom-3 right-3 min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs font-medium inline-flex items-center gap-1.5 backdrop-blur-xs hover:bg-slate-900 transition-colors shadow-sm"
                                    >
                                      <ZoomIn className="w-3.5 h-3.5" />
                                      <span>Zoom</span>
                                    </button>
                                  </figure>
                                );
                              })}
                            </div>
                          </div>
                        )}
                    </div>

                    {currentQuestion.clinicalCorrelation && (
                      <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/50 p-3.5 space-y-1">
                        <p className="text-xs font-semibold text-[#B45309] dark:text-amber-400 inline-flex items-center gap-1.5">
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>Clinical Correlation</span>
                        </p>
                        <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed whitespace-pre-line">
                          {currentQuestion.clinicalCorrelation}
                        </p>
                      </div>
                    )}

                    {currentQuestion.correlationTable && (
                      <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#1B2029] border border-[#E4E2DA] dark:border-[#262C36] p-3.5 space-y-1">
                        <p className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                          High-Yield Correlation
                        </p>
                        <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                          {currentQuestion.correlationTable}
                        </p>
                      </div>
                    )}

                    {otherExplainedEntries.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Why Other Options Are Incorrect
                        </p>
                        <div className="divide-y divide-slate-200/75 dark:divide-white/10 rounded-xl glass-inset overflow-hidden">
                          {otherExplainedEntries.map(([optKey, text]) => (
                            <div
                              key={optKey}
                              className="px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed grid grid-cols-[1.75rem_1fr] gap-2.5 items-start"
                            >
                              <span className="w-6 h-6 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-800 dark:text-slate-200 font-mono font-bold text-[11px] uppercase flex items-center justify-center mt-0.5">
                                {optKey}
                              </span>
                              <span>{text}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(currentQuestion.reference || currentQuestion.note) && (
                      <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                        {currentQuestion.reference && (
                          <p className="inline-flex items-center gap-1.5 font-mono">
                            <BookOpenCheck className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-sky-400 shrink-0" />
                            <span>{currentQuestion.reference}</span>
                          </p>
                        )}
                        {currentQuestion.note && (
                          <p className="italic text-slate-600 dark:text-slate-400">
                            Note: {currentQuestion.note}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            )
          )}

        </div>
      </div>

      {/* Static Non-Scrollable Bottom Navigation Dock (Always Visible on Phone, Tablet, & Desktop) */}
      {visibleQuestions.length > 0 && (
        <div className="shrink-0 rounded-2xl glass-panel px-3 sm:px-4 py-2.5 pb-safe">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            {/* Left: Show Controls (when minimized on desktop) + Previous Question */}
            <div className="flex items-center gap-2 shrink-0">
              {paletteMinimized && (
                <button
                  type="button"
                  onClick={() => setPaletteMinimized(false)}
                  title="Show MCQ control panel"
                  aria-label="Show MCQ control panel"
                  className="hidden lg:inline-flex min-h-[44px] px-3 rounded-xl border border-[#1D4ED8]/35 bg-blue-50/80 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-950/60 text-xs font-semibold items-center gap-1.5 transition-colors shrink-0"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                  <span>Controls</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentIndex === 0}
                className="min-h-[44px] px-3.5 sm:px-4 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] bg-[#FAF9F5] dark:bg-[#11151B] hover:bg-[#F2EFE6] dark:hover:bg-[#1D232C] text-xs sm:text-sm font-medium text-stone-700 dark:text-stone-200 inline-flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Previous</span>
                <span className="sm:hidden">Prev</span>
              </button>
            </div>

            {/* Center: Palette Drawer Trigger on Phone/Portrait Tablet + Quick Status/Actions on Tablet Landscape & Desktop */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="lg:hidden min-h-[44px] px-3.5 rounded-xl bg-[#ECEAE2] dark:bg-[#1F2530] text-xs sm:text-sm font-mono font-semibold tabular-nums text-stone-800 dark:text-stone-100 inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <Grid2x2 className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
                <span>
                  {currentIndex + 1}/{visibleQuestions.length}
                </span>
              </button>

              <span className="hidden lg:inline-flex items-center gap-2 text-xs font-mono tabular-nums text-stone-600 dark:text-stone-400 whitespace-nowrap">
                <span>
                  Q {currentIndex + 1}/{visibleQuestions.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>{visibleStats.answered} answered</span>
              </span>

              {studyMode === 'exam' && !examSubmitted && (
                <button
                  type="button"
                  onClick={handleSubmitExam}
                  className="hidden sm:inline-flex min-h-[42px] px-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 text-xs sm:text-sm font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>
                    Submit Exam ({stats.answered}/{questions.length})
                  </span>
                </button>
              )}
            </div>

            {/* Right: Instant Submit / Always-Accessible Next Question / Finish Stats */}
            <div className="flex items-center gap-2 shrink-0">
              {awaitingSubmitAction && (
                <button
                  type="button"
                  onClick={handleSubmitCurrentQuestion}
                  className="min-h-[44px] px-3.5 sm:px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Submit Answer</span>
                  <span className="sm:hidden">Submit</span>
                </button>
              )}

              {currentIndex >= visibleQuestions.length - 1 ? (
                (!awaitingSubmitAction || studyMode !== 'submit') && (
                  <button
                    type="button"
                    onClick={handleFinishAndShowStats}
                    className="min-h-[44px] px-3.5 sm:px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <BarChart3 className="w-4 h-4" />
                    <span className="hidden sm:inline">
                      {studyMode === 'exam' && !examSubmitted
                        ? 'Submit & Show Stats'
                        : 'Finish & Show Stats'}
                    </span>
                    <span className="sm:hidden">
                      {studyMode === 'exam' && !examSubmitted ? 'Submit' : 'Stats'}
                    </span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((prev) =>
                      Math.min(visibleQuestions.length - 1, prev + 1),
                    )
                  }
                  className={`min-h-[44px] px-3.5 sm:px-5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    awaitingSubmitAction
                      ? 'border border-[#E4E2DA] dark:border-[#2E3542] bg-[#FAF9F5] dark:bg-[#11151B] text-stone-700 dark:text-stone-200 hover:bg-[#F2EFE6] dark:hover:bg-[#1D232C]'
                      : 'bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white shadow-sm'
                  }`}
                >
                  <span className="hidden sm:inline">
                    {awaitingSubmitAction ? 'Skip to Next' : 'Next Question'}
                  </span>
                  <span className="sm:hidden">Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Lightbox Modal */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed clinical diagram"
          onClick={() => setZoomImageUrl(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl bg-white dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] p-3 sm:p-4 animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              aria-label="Close zoomed image"
              className="absolute top-3 right-3 z-10 min-h-[40px] min-w-[40px] rounded-xl bg-black/75 text-white flex items-center justify-center hover:bg-black"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={zoomImageUrl}
              alt="Enlarged clinical anatomical reference"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full max-h-[82vh] object-contain mx-auto rounded-lg"
            />
          </div>
        </div>
      )}

      {/* Android Bottom Sheet Drawer for Question Palette */}
      {paletteOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-t-3xl bg-white dark:bg-[#161B22] border-t border-[#E4E2DA] dark:border-[#262C36] p-5 pb-8 shadow-2xl animate-modal-in"
            role="dialog"
            aria-modal="true"
            aria-label="Question Palette"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-stone-300 dark:bg-stone-700 rounded-full mx-auto mb-4" />
            <div className="flex justify-end mb-1">
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                aria-label="Close palette"
                className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 rounded-xl flex items-center justify-center text-stone-500 hover:text-stone-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {paletteContent}
          </div>
        </div>
      )}

      {/* Mid-MCQ Finish Confirmation Popup */}
      {confirmFinishOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Finish MCQ confirmation"
          onClick={() => setConfirmFinishOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] shadow-2xl overflow-hidden animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#1E3A8A] via-blue-500 to-teal-400" />
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-extrabold text-stone-900 dark:text-white">
                    Are you sure you want to finish MCQ?
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                    {stats.answered > 0
                      ? `You have answered ${stats.answered} of ${questions.length} questions (${formattedTime}). Finish now to save your record, or leave and resume this set later.`
                      : `You haven't answered any questions in this session yet (${questions.length} in set). You can leave now and resume it later.`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmFinishOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] transition-colors"
                >
                  Continue Practice
                </button>
                <button
                  type="button"
                  onClick={handleLeaveAndResumeLater}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-xs sm:text-sm font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors button-press"
                >
                  Leave &amp; Resume Later
                </button>
                <button
                  type="button"
                  onClick={handleConfirmFinish}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] hover:from-[#1E40AF] hover:to-[#2563EB] dark:from-blue-600 dark:to-cyan-600 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all button-press"
                >
                  {stats.answered > 0 ? 'Yes, Finish & Show Stats' : 'Yes, Exit Session'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
