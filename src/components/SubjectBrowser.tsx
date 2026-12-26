import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileText,
  Flame,
  History,
  ImageIcon,
  Layers,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  McqQuestion,
  StudyMode,
  StudyProgressState,
  SubjectPhase,
  SubjectSummary,
} from '../types/fmge.ts';
import { SubjectIcon, getSubjectAccentStyle } from './SubjectIcon.tsx';
import { computeWeakTopics } from '../services/priorityEngine.ts';
import {
  buildStudyBackupJson,
  McqUpdateStatus,
  parseStudyBackupJson,
} from '../services/localDataCache.ts';
import { PastYearMockDataset } from '../services/pastYearMocks.ts';
import {
  AdaptiveCacheState,
  getAdaptiveSummary,
  getLadderSubjectIdForCore,
  normalizeToCoreSubjectId,
} from '../services/adaptiveEngine.ts';
import { LadderSubjectId } from '../services/ladderBank.ts';
import {
  computeReadinessDashboard,
  DEFAULT_ABILITY_WEIGHTS,
} from '../services/readinessEngine.ts';
import {
  isMistakeDue,
  mergeStudyProgressForMixedSession,
} from '../services/crossBankMistakes.ts';

interface SubjectBrowserProps {
  subjects: SubjectSummary[];
  allBankQuestions: McqQuestion[];
  ladderQuestions: McqQuestion[];
  pastYearMocks: PastYearMockDataset[];
  loading: boolean;
  loadingCrossBank?: boolean;
  error: string | null;
  progress: StudyProgressState;
  ladderProgress: StudyProgressState;
  adaptiveCache: AdaptiveCacheState;
  streakMetrics: {
    todayCount: number;
    streakDays: number;
    dailyGoal: number;
  };
  studyMode: StudyMode;
  onChangeStudyMode: (mode: StudyMode) => void;
  onSelectSubject: (subject: SubjectSummary) => void;
  onStartMergedPyq: (options: {
    limit: number | 'all';
    adaptive: boolean;
    subjectId?: string;
    label?: string;
  }) => void;
  onStartAdaptiveTraining: (options?: {
    source?: 'all' | 'pyq' | 'main' | 'ladder';
    strategy?: 'adaptive' | 'weak_focus' | 'mistakes_boost';
    limit?: number;
    subjectId?: string;
    label?: string;
  }) => void;
  onStartPastYearMock: (
    mock: PastYearMockDataset,
    variant: 'exam' | 'refresher' | 'mistakes',
    options?: { limit?: number | 'all'; shuffle?: boolean },
  ) => void;
  onOpenLadderSubject: (subjectId: LadderSubjectId) => void;
  onOpenReadiness: () => void;
  onStartDueReview: () => void;
  onStartMistakeRecall: () => void;
  onStartMistakeMix: () => void;
  onStartWeakTopicDrill: (topic?: string) => void;
  onStartImageSpotters: () => void;
  onOpenPriorityBuilder: () => void;
  onOpenSearchModal: () => void;
  onChangeDailyGoal: (goal: number) => void;
  onDeleteSessionRecord: (sessionId: string) => void;
  onClearSessionHistory: () => void;
  onImportBackup: (nextState: StudyProgressState) => void;
  onRetryLoad: () => void;
  mcqUpdate?: McqUpdateStatus | null;
  updatingMcqs?: boolean;
  checkingUpdates?: boolean;
  updateNotice?: string | null;
  onDismissUpdateNotice?: () => void;
  onCheckUpdates?: () => void;
  onApplyMcqUpdate?: () => void;
}

const PHASE_FILTERS: Array<SubjectPhase | 'All'> = [
  'All',
  'Pre-Clinical',
  'Para-Clinical',
  'Clinical',
];

const DAILY_GOALS = [25, 50, 75, 100] as const;
const PYQ_LIMIT_OPTIONS: Array<{ value: number | 'all'; label: string }> = [
  { value: 50, label: '50' },
  { value: 100, label: '100' },
  { value: 150, label: '150' },
  { value: 'all', label: 'All' },
];
const RECORDS_MINIMIZED_KEY = 'fmge_records_minimized_v1';

interface BurstParticle {
  px: string;
  py: string;
  pr: string;
  ps: number;
  color: string;
  shape: 'dot' | 'diamond' | 'bar';
  delay: string;
}

const CELEBRATION_PARTICLES: BurstParticle[] = [
  { px: '-54px', py: '-38px', pr: '-45deg', ps: 1.05, color: '#10B981', shape: 'diamond', delay: '0ms' },
  { px: '-24px', py: '-56px', pr: '30deg', ps: 0.95, color: '#F59E0B', shape: 'dot', delay: '35ms' },
  { px: '12px', py: '-60px', pr: '65deg', ps: 1.1, color: '#0EA5E9', shape: 'bar', delay: '20ms' },
  { px: '48px', py: '-44px', pr: '110deg', ps: 1.0, color: '#10B981', shape: 'diamond', delay: '45ms' },
  { px: '68px', py: '-16px', pr: '40deg', ps: 0.9, color: '#FBBF24', shape: 'dot', delay: '15ms' },
  { px: '62px', py: '22px', pr: '-75deg', ps: 1.05, color: '#1D4ED8', shape: 'bar', delay: '50ms' },
  { px: '34px', py: '42px', pr: '50deg', ps: 0.85, color: '#14B8A6', shape: 'dot', delay: '30ms' },
  { px: '-8px', py: '46px', pr: '-35deg', ps: 1.0, color: '#F59E0B', shape: 'diamond', delay: '40ms' },
  { px: '-46px', py: '36px', pr: '80deg', ps: 0.95, color: '#0EA5E9', shape: 'bar', delay: '25ms' },
  { px: '-68px', py: '6px', pr: '-90deg', ps: 0.9, color: '#34D399', shape: 'dot', delay: '10ms' },
  { px: '-38px', py: '-22px', pr: '25deg', ps: 0.8, color: '#3B82F6', shape: 'dot', delay: '55ms' },
  { px: '30px', py: '-28px', pr: '-55deg', ps: 0.85, color: '#34D399', shape: 'diamond', delay: '60ms' },
];

export const SubjectBrowser: React.FC<SubjectBrowserProps> = ({
  subjects,
  allBankQuestions,
  ladderQuestions,
  pastYearMocks,
  loading,
  loadingCrossBank = false,
  error,
  progress,
  ladderProgress,
  adaptiveCache,
  streakMetrics,
  studyMode,
  onChangeStudyMode,
  onSelectSubject,
  onStartMergedPyq,
  onStartAdaptiveTraining,
  onOpenLadderSubject,
  onOpenReadiness,
  onStartDueReview,
  onStartMistakeRecall,
  onStartMistakeMix,
  onStartWeakTopicDrill,
  onStartImageSpotters,
  onOpenPriorityBuilder,
  onOpenSearchModal,
  onChangeDailyGoal,
  onDeleteSessionRecord,
  onClearSessionHistory,
  onImportBackup,
  onRetryLoad,
  mcqUpdate,
  updatingMcqs = false,
  checkingUpdates = false,
  updateNotice,
  onDismissUpdateNotice,
  onCheckUpdates,
  onApplyMcqUpdate,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<SubjectPhase | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [goalPickerOpen, setGoalPickerOpen] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [pyqLimit, setPyqLimit] = useState<number | 'all'>(100);
  const [pyqAdaptive, setPyqAdaptive] = useState(true);
  const [recordsMinimized, setRecordsMinimized] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(RECORDS_MINIMIZED_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dailyGoalAchieved =
    streakMetrics.dailyGoal > 0 && streakMetrics.todayCount >= streakMetrics.dailyGoal;
  const [burstSeed, setBurstSeed] = useState<number | null>(null);
  const prevAchievedRef = useRef<boolean>(false);
  const [reviewClock, setReviewClock] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setReviewClock(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(RECORDS_MINIMIZED_KEY, String(recordsMinimized));
    } catch {
      // Ignore storage error
    }
  }, [recordsMinimized]);

  useEffect(() => {
    if (!dailyGoalAchieved) {
      prevAchievedRef.current = false;
      return;
    }
    const todayKey = new Date().toLocaleDateString('en-CA');
    const storageKey = `fmge_goal_celebrated_${todayKey}_${streakMetrics.dailyGoal}`;
    let alreadyCelebrated = false;
    try {
      alreadyCelebrated = localStorage.getItem(storageKey) === '1';
    } catch {
      alreadyCelebrated = false;
    }
    if (!alreadyCelebrated || !prevAchievedRef.current) {
      prevAchievedRef.current = true;
      if (!alreadyCelebrated) {
        try {
          localStorage.setItem(storageKey, '1');
        } catch {
          // Ignore storage write error
        }
        setBurstSeed(Date.now());
      }
    }
  }, [dailyGoalAchieved, streakMetrics.dailyGoal]);

  useEffect(() => {
    if (burstSeed === null) return;
    const timer = window.setTimeout(() => setBurstSeed(null), 1150);
    return () => window.clearTimeout(timer);
  }, [burstSeed]);

  const triggerGoalBurst = () => {
    setBurstSeed(Date.now());
  };

  // Merge progress across Core + PYQ + Ladder
  const mergedProgress = useMemo(
    () => mergeStudyProgressForMixedSession(progress, ladderProgress),
    [progress, ladderProgress],
  );

  // Available PYQ Mock papers and deduplicated Merged PYQ pool (Mocks + Ladder isPYQ)
  const availableMocks = useMemo(
    () => pastYearMocks.filter((m) => m.available && m.questions.length > 0),
    [pastYearMocks],
  );

  const mockPaperQuestions = useMemo(
    () => availableMocks.flatMap((m) => m.questions),
    [availableMocks],
  );

  const ladderPyqQuestions = useMemo(
    () => ladderQuestions.filter((q) => q.yearTag === 'PYQ'),
    [ladderQuestions],
  );

  const mergedPyqPool = useMemo(() => {
    const seen = new Set<string>();
    const merged: McqQuestion[] = [];
    for (const q of mockPaperQuestions) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        merged.push(q);
      }
    }
    for (const q of ladderPyqQuestions) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        merged.push(q);
      }
    }
    return merged;
  }, [mockPaperQuestions, ladderPyqQuestions]);

  // Deduplicated grand merged pool (Core + Ladder + PYQ Mock Papers)
  const mergedAllQuestions = useMemo(() => {
    const seen = new Set<string>();
    const out: McqQuestion[] = [];
    for (const q of allBankQuestions) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        out.push(q);
      }
    }
    for (const q of mockPaperQuestions) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        out.push(q);
      }
    }
    for (const q of ladderQuestions) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        out.push(q);
      }
    }
    return out;
  }, [allBankQuestions, mockPaperQuestions, ladderQuestions]);

  const totals = useMemo(() => {
    const coreCount =
      allBankQuestions.length > 0
        ? allBankQuestions.length
        : subjects.reduce((sum, s) => sum + s.questionCount, 0);
    const ladderCount = ladderQuestions.length;
    const pyqMockCount = mockPaperQuestions.length;
    const grandTotal =
      mergedAllQuestions.length > 0
        ? Math.max(mergedAllQuestions.length, coreCount + ladderCount + pyqMockCount)
        : coreCount;

    const answeredEntries = Object.values(mergedProgress.answersByQuestionId);
    const attempted = answeredEntries.length;
    const correct = answeredEntries.filter((a) => a.isCorrect).length;
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

    const mistakeEntries = Object.values(mergedProgress.mistakesByQuestionId);
    const totalRememberedMistakes = mistakeEntries.length;
    const activeDueMistakes = mistakeEntries.filter((m) =>
      isMistakeDue(m, reviewClock),
    ).length;

    let pyqAttempted = 0;
    let pyqCorrect = 0;
    for (const q of mergedPyqPool) {
      const rec = mergedProgress.answersByQuestionId[q.id];
      if (!rec) continue;
      pyqAttempted += 1;
      if (rec.isCorrect) pyqCorrect += 1;
    }

    return {
      coreCount,
      ladderCount,
      pyqMockCount,
      ladderPyqCount: ladderPyqQuestions.length,
      mergedPyqCount: mergedPyqPool.length,
      pyqAttempted,
      pyqCorrect,
      pyqAccuracy: pyqAttempted > 0 ? Math.round((pyqCorrect / pyqAttempted) * 100) : 0,
      grandTotal,
      attempted,
      correct,
      accuracy,
      totalRememberedMistakes,
      activeDueMistakes,
    };
  }, [
    allBankQuestions.length,
    subjects,
    ladderQuestions.length,
    mockPaperQuestions.length,
    ladderPyqQuestions.length,
    mergedAllQuestions.length,
    mergedPyqPool,
    mergedProgress.answersByQuestionId,
    mergedProgress.mistakesByQuestionId,
    reviewClock,
  ]);

  const liveReadiness = useMemo(() => {
    if (subjects.length === 0) return null;
    const mergedHistory = [
      ...progress.sessionHistory,
      ...ladderProgress.sessionHistory,
    ].sort((a, b) => b.completedAt - a.completedAt);
    const combinedForReadiness: StudyProgressState = {
      ...mergedProgress,
      sessionHistory: mergedHistory,
    };
    return computeReadinessDashboard(
      subjects,
      mergedAllQuestions,
      combinedForReadiness,
      DEFAULT_ABILITY_WEIGHTS,
      { adaptiveCache },
    );
  }, [
    subjects,
    mergedAllQuestions,
    mergedProgress,
    progress.sessionHistory,
    ladderProgress.sessionHistory,
    adaptiveCache,
  ]);

  const adaptiveSummary = useMemo(
    () => getAdaptiveSummary(adaptiveCache, mergedAllQuestions, subjects),
    [adaptiveCache, mergedAllQuestions, subjects],
  );

  const historyAvgAccuracy = useMemo(() => {
    if (progress.sessionHistory.length === 0) return 0;
    const sum = progress.sessionHistory.reduce((acc, s) => acc + s.accuracy, 0);
    return Math.round(sum / progress.sessionHistory.length);
  }, [progress.sessionHistory]);

  const topWeakTopic = useMemo(() => {
    const cachedWeak = adaptiveSummary.weakestTopics.find((t) => t.attempts >= 1 && t.wrong > 0);
    if (cachedWeak) {
      return {
        topic: cachedWeak.topic,
        accuracy: cachedWeak.accuracyPercent,
        subjectName: cachedWeak.subjectName,
        bayesianErrorPercent: cachedWeak.bayesianErrorPercent,
      };
    }
    const sourcePool = mergedAllQuestions.length > 0 ? mergedAllQuestions : allBankQuestions;
    if (sourcePool.length === 0) return null;
    const fallback = computeWeakTopics(sourcePool, mergedProgress).find((t) => t.attempted >= 1);
    return fallback
      ? {
          topic: fallback.topic,
          accuracy: fallback.accuracy,
          subjectName: '',
          bayesianErrorPercent: 100 - fallback.accuracy,
        }
      : null;
  }, [adaptiveSummary.weakestTopics, mergedAllQuestions, allBankQuestions, mergedProgress]);

  const filteredSubjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return subjects.filter((subject) => {
      const matchesPhase = phaseFilter === 'All' || subject.phase === phaseFilter;
      if (!matchesPhase) return false;
      if (!query) return true;
      return (
        subject.name.toLowerCase().includes(query) ||
        subject.shortName.toLowerCase().includes(query) ||
        subject.description.toLowerCase().includes(query) ||
        (subject.topics ?? []).some((t) => t.toLowerCase().includes(query))
      );
    });
  }, [subjects, phaseFilter, searchQuery]);

  interface UnifiedSubjectStats {
    coreCount: number;
    ladderCount: number;
    pyqCount: number;
    mergedTotal: number;
    mergedAttempted: number;
    mergedCorrect: number;
    cachedMistakes: number;
  }

  const perSubjectStats = useMemo(() => {
    const map = new Map<string, UnifiedSubjectStats>();
    const ensure = (sid: string): UnifiedSubjectStats => {
      let existing = map.get(sid);
      if (!existing) {
        existing = {
          coreCount: 0,
          ladderCount: 0,
          pyqCount: 0,
          mergedTotal: 0,
          mergedAttempted: 0,
          mergedCorrect: 0,
          cachedMistakes: 0,
        };
        map.set(sid, existing);
      }
      return existing;
    };

    for (const s of subjects) {
      const entry = ensure(s.id);
      if (allBankQuestions.length === 0) {
        entry.coreCount = s.questionCount;
      }
    }

    const coreIds = new Set<string>();
    for (const q of allBankQuestions) {
      coreIds.add(q.id);
      const entry = ensure(normalizeToCoreSubjectId(q));
      entry.coreCount += 1;
    }

    for (const q of ladderQuestions) {
      const entry = ensure(normalizeToCoreSubjectId(q));
      entry.ladderCount += 1;
    }

    const pyqSeenBySubject = new Set<string>();
    for (const q of mergedPyqPool) {
      const sid = normalizeToCoreSubjectId(q);
      const key = `${sid}::${q.id}`;
      if (pyqSeenBySubject.has(key)) continue;
      pyqSeenBySubject.add(key);
      ensure(sid).pyqCount += 1;
    }

    const countedAttemptIds = new Set<string>();
    for (const q of mergedAllQuestions) {
      const sid = normalizeToCoreSubjectId(q);
      const entry = ensure(sid);
      entry.mergedTotal += 1;
      if (!countedAttemptIds.has(q.id)) {
        const rec = mergedProgress.answersByQuestionId[q.id];
        if (rec) {
          countedAttemptIds.add(q.id);
          entry.mergedAttempted += 1;
          if (rec.isCorrect) entry.mergedCorrect += 1;
        }
      }
    }

    // Fallback mergedTotal before cross-bank finishes loading
    for (const s of subjects) {
      const entry = ensure(s.id);
      if (entry.mergedTotal === 0) {
        entry.mergedTotal = entry.coreCount;
      }
    }

    for (const mem of Object.values(adaptiveCache.questions)) {
      if (mem.wrongCount > 0) {
        ensure(mem.subjectId).cachedMistakes += 1;
      }
    }

    return map;
  }, [
    subjects,
    allBankQuestions,
    ladderQuestions,
    mergedPyqPool,
    mergedAllQuestions,
    mergedProgress.answersByQuestionId,
    adaptiveCache.questions,
  ]);

  const dailyPct = Math.min(
    100,
    Math.round((streakMetrics.todayCount / streakMetrics.dailyGoal) * 100),
  );

  const handleExportProgress = () => {
    const json = buildStudyBackupJson(progress);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fmge-master-prep-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBackupMsg('Progress exported.');
  };

  const handleImportProgress = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseStudyBackupJson(text);
      onImportBackup(parsed);
      setBackupMsg('Progress restored.');
    } catch {
      setBackupMsg('Invalid backup JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const forecast = liveReadiness?.forecast;
  const forecastReady = Boolean(liveReadiness && liveReadiness.totalAttempted > 0);
  const dueReviewCount = totals.activeDueMistakes;

  return (
    <div className="space-y-6 animate-card-enter">
      {/* New MCQs Available / Sync Update Banner */}
      {mcqUpdate?.hasUpdate && (
        <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/45 backdrop-blur-xl border border-emerald-200/80 dark:border-emerald-700/50 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm animate-panel-reveal">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <RefreshCw className={`w-4 h-4 ${updatingMcqs ? 'animate-spin' : ''}`} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                {mcqUpdate.cachedCount === 0
                  ? `${mcqUpdate.availableCount} MCQs ready to sync offline`
                  : mcqUpdate.newQuestionCount > 0
                    ? `${mcqUpdate.newQuestionCount} New MCQs Available to Load`
                    : 'Question Bank Update Available'}
              </p>
              <p className="text-xs text-emerald-800/90 dark:text-emerald-300 truncate">
                {mcqUpdate.updatedSubjects.length > 0
                  ? mcqUpdate.updatedSubjects
                      .map((u) => `${u.name} (+${u.addedCount})`)
                      .join(' · ')
                  : `${mcqUpdate.cachedCount} synced · ${mcqUpdate.availableCount} available`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onApplyMcqUpdate}
            disabled={updatingMcqs}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${updatingMcqs ? 'animate-spin' : ''}`} />
            <span>
              {updatingMcqs
                ? 'Loading New MCQs...'
                : mcqUpdate.newQuestionCount > 0
                  ? `Update (+${mcqUpdate.newQuestionCount} MCQs)`
                  : 'Update MCQs'}
            </span>
          </button>
        </div>
      )}

      {updateNotice && !mcqUpdate?.hasUpdate && (
        <div className="rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/60 px-4 py-2.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3 animate-panel-reveal">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{updateNotice}</span>
          </span>
          {onDismissUpdateNotice && (
            <button
              type="button"
              onClick={onDismissUpdateNotice}
              className="text-xs font-semibold hover:underline shrink-0"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Unified Overview Hero Card */}
      <section aria-label="Unified study overview" className="relative rounded-2xl glass-panel overflow-hidden">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#1E3A8A] via-indigo-500 to-teal-500"
        />

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#1D4ED8] dark:text-sky-400">
                Unified FMGE Hub · Core {subjects.length} Subjects · Ladder Qbank · Merged PYQs
              </p>
              <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-stone-900 dark:text-stone-50 text-balance">
                All Questions, PYQs &amp; Adaptive Recall
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onStartAdaptiveTraining({
                    source: 'all',
                    strategy: 'adaptive',
                    limit: 25,
                    label: 'Adaptive Smart Trainer',
                  })
                }
                disabled={totals.grandTotal === 0}
                className="min-h-[42px] px-4.5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>Adaptive Train (25)</span>
              </button>

              <button
                type="button"
                onClick={onOpenSearchModal}
                disabled={totals.grandTotal === 0}
                title="Search all MCQs (/)"
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white/80 dark:bg-[#11151B] hover:border-blue-500/60 text-stone-900 dark:text-stone-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Search className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
                <span>Search</span>
              </button>

              <button
                type="button"
                onClick={onOpenPriorityBuilder}
                disabled={totals.grandTotal === 0}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white/80 dark:bg-[#11151B] hover:border-blue-500/60 text-stone-900 dark:text-stone-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
                <span>Priority Set</span>
              </button>
            </div>
          </div>

          {/* 4-Metric Unified Strip */}
          <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x divide-slate-200/80 dark:divide-white/10 items-stretch">
            <div className="lg:pr-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Merged Bank
                </p>
                {onCheckUpdates && (
                  <button
                    type="button"
                    onClick={onCheckUpdates}
                    disabled={checkingUpdates || updatingMcqs}
                    title="Check for new or unsynced MCQs"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] dark:text-sky-400 hover:underline disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${checkingUpdates ? 'animate-spin' : ''}`}
                    />
                    <span>{checkingUpdates ? 'Checking...' : 'Sync'}</span>
                  </button>
                )}
              </div>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none">
                {totals.grandTotal.toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                {totals.coreCount.toLocaleString()} Core
                {totals.ladderCount > 0 ? ` · ${totals.ladderCount.toLocaleString()} Ladder` : ''}
                {totals.pyqMockCount > 0 ? ` · ${totals.pyqMockCount.toLocaleString()} PYQ` : ''}
                {loadingCrossBank && totals.ladderCount === 0 ? ' · loading...' : ''}
              </p>
            </div>

            <div className="lg:px-5 flex flex-col justify-between">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Attempted · Accuracy
              </p>
              <div className="mt-1 flex items-baseline gap-2.5 leading-none">
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {totals.attempted.toLocaleString()}
                </p>
                <span className="text-sm font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {totals.attempted > 0 ? `${totals.accuracy}%` : '—'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                {dueReviewCount > 0
                  ? `${dueReviewCount} mistake reviews due now`
                  : totals.totalRememberedMistakes > 0
                    ? 'Review queue resting until its next due time'
                    : `${adaptiveSummary.totalMissedCached} missed items remembered`}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenReadiness}
              className="lg:px-5 flex flex-col justify-between text-left group rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400 group-hover:text-[#1D4ED8] dark:group-hover:text-sky-400 transition-colors inline-flex items-center gap-1">
                  <Activity className="w-3.5 h-3.5" />
                  <span>Readiness Forecast</span>
                </p>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#1D4ED8] dark:group-hover:text-sky-400 transition-colors" />
              </div>
              <div className="mt-1 flex items-baseline gap-2 leading-none">
                <p className="text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-sky-300">
                  {forecastReady && forecast ? `${forecast.predictedScore}/300` : '—/300'}
                </p>
                {forecastReady && forecast && (
                  <span
                    className={`text-xs font-mono font-bold tabular-nums ${
                      forecast.passProbabilityPercent >= 65
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : forecast.passProbabilityPercent >= 40
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {forecast.passProbabilityPercent}% pass
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                {forecastReady && liveReadiness
                  ? `R(t) ${liveReadiness.avgRetentionPercent}% · θ ${liveReadiness.globalTheta >= 0 ? '+' : ''}${liveReadiness.globalTheta.toFixed(2)}`
                  : 'Open full readiness tracker'}
              </p>
            </button>

            <div
              className={`relative lg:pl-5 rounded-xl flex flex-col justify-between transition-all duration-300 ${
                dailyGoalAchieved
                  ? 'p-2.5 lg:ml-3 bg-emerald-500/[0.08] dark:bg-emerald-400/[0.08] border border-emerald-400/50 dark:border-emerald-400/35'
                  : ''
              }`}
            >
              {burstSeed !== null && (
                <div
                  key={burstSeed}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 z-20"
                >
                  {CELEBRATION_PARTICLES.map((p, idx) => (
                    <span
                      key={idx}
                      style={
                        {
                          '--px': p.px,
                          '--py': p.py,
                          '--pr': p.pr,
                          '--ps': p.ps,
                          backgroundColor: p.color,
                          animationDelay: p.delay,
                        } as React.CSSProperties
                      }
                      className={`absolute -left-1 -top-1 animate-particle-burst ${
                        p.shape === 'bar'
                          ? 'w-2.5 h-1 rounded-xs'
                          : p.shape === 'diamond'
                            ? 'w-2 h-2 rotate-45 rounded-[2px]'
                            : 'w-2 h-2 rounded-full'
                      }`}
                    />
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-stone-600 dark:text-stone-400 inline-flex items-center gap-1.5 min-w-0">
                  <span className={dailyGoalAchieved ? 'font-semibold text-emerald-700 dark:text-emerald-300' : ''}>
                    Daily Goal
                  </span>

                  {dailyGoalAchieved ? (
                    <button
                      type="button"
                      onClick={triggerGoalBurst}
                      title="Daily goal achieved! Click to celebrate"
                      className="relative inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 dark:bg-emerald-400/20 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold hover:bg-emerald-500/25 transition-colors shrink-0"
                    >
                      <Flame className="w-3 h-3 fill-amber-500 text-amber-500" />
                      <span>
                        {streakMetrics.streakDays > 0 ? `${streakMetrics.streakDays}d` : 'Met'}
                      </span>
                      <Sparkles className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-300" />
                    </button>
                  ) : (
                    streakMetrics.streakDays > 0 && (
                      <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 inline-flex items-center gap-0.5">
                        <Flame className="w-3 h-3 fill-current" />
                        {streakMetrics.streakDays}d
                      </span>
                    )
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setGoalPickerOpen((v) => !v)}
                  aria-expanded={goalPickerOpen}
                  aria-label="Change daily question goal"
                  className={`text-[11px] font-mono font-semibold hover:underline shrink-0 ${
                    dailyGoalAchieved
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-[#1D4ED8] dark:text-sky-400'
                  }`}
                >
                  {streakMetrics.todayCount}/{streakMetrics.dailyGoal}
                </button>
              </div>

              <div
                role="progressbar"
                aria-label="Daily study goal progress"
                aria-valuenow={dailyPct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-2 h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden"
              >
                <div
                  className="h-full w-full origin-left bg-gradient-to-r from-emerald-500 to-teal-500 transition-transform duration-300 ease-out"
                  style={{ transform: `scaleX(${dailyPct / 100})` }}
                />
              </div>

              {goalPickerOpen && (
                <div className="mt-2 flex items-center gap-1 animate-panel-reveal">
                  {DAILY_GOALS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        onChangeDailyGoal(g);
                        setGoalPickerOpen(false);
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono tabular-nums ${
                        streakMetrics.dailyGoal === g
                          ? 'bg-[#1E3A8A] text-white'
                          : 'bg-white/70 dark:bg-white/10 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Grouped Quick Drills Row inside Overview */}
          <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={onStartDueReview}
              disabled={loadingCrossBank || dueReviewCount === 0}
              className="group rounded-xl border border-blue-200/80 dark:border-blue-400/20 bg-blue-50/70 dark:bg-blue-950/25 hover:border-blue-400/70 px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors disabled:opacity-45"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                    Review Due ({dueReviewCount})
                  </p>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                    15-question instant-feedback set
                  </p>
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-stone-400 group-hover:text-blue-600 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onStartMistakeRecall}
              disabled={totals.totalRememberedMistakes === 0}
              className="group rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] hover:border-rose-400/70 px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors disabled:opacity-45"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <BrainCircuit className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                    Recall Missed ({totals.totalRememberedMistakes})
                  </p>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                    Cached across Core, Ladder &amp; PYQ
                  </p>
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-stone-400 group-hover:text-rose-600 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onStartMistakeMix}
              disabled={totals.grandTotal === 0}
              className="group rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] hover:border-blue-400/70 px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors disabled:opacity-45"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#1D4ED8] dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Shuffle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                    Mistakes + Mix (Adaptive)
                  </p>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                    High-risk items + fresh MCQs
                  </p>
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#1D4ED8] shrink-0" />
            </button>

            {topWeakTopic ? (
              <button
                type="button"
                onClick={() => onStartWeakTopicDrill(topWeakTopic.topic)}
                className="group rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] hover:border-amber-400/70 px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Target className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                      Drill: {topWeakTopic.topic} ({topWeakTopic.accuracy}%)
                    </p>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                      {topWeakTopic.subjectName ? `${topWeakTopic.subjectName} · ` : ''}
                      Bayesian risk {topWeakTopic.bayesianErrorPercent}%
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-stone-400 group-hover:text-amber-600 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartImageSpotters}
                disabled={totals.grandTotal === 0}
                className="group rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] hover:border-amber-400/70 px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors disabled:opacity-45"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                      Image Spotters
                    </p>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                      Plates, X-rays &amp; MRIs
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-stone-400 group-hover:text-amber-600 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Compact Merged PYQ Launcher (No mock test cards on main page) */}
      <section aria-label="Merged Past Year Questions" className="glass-panel rounded-2xl border border-indigo-200/70 dark:border-indigo-500/25 p-4 sm:px-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="space-y-0.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Merged PYQs</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                {totals.mergedPyqCount > 0
                  ? `${totals.mergedPyqCount.toLocaleString()} Combined PYQs`
                  : loadingCrossBank
                    ? 'Merging PYQs...'
                    : 'Past Year Questions'}
              </h2>
              {totals.mergedPyqCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  {totals.pyqMockCount.toLocaleString()} PYQ Bank · {totals.ladderPyqCount.toLocaleString()} Ladder PYQs
                  {totals.pyqAttempted > 0
                    ? ` · ${totals.pyqAttempted} solved (${totals.pyqAccuracy}%)`
                    : ''}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="inline-flex items-center gap-0.5 p-1 glass-tray rounded-xl"
              role="group"
              aria-label="Merged PYQ session size"
            >
              {PYQ_LIMIT_OPTIONS.map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setPyqLimit(opt.value)}
                  aria-pressed={pyqLimit === opt.value}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-colors whitespace-nowrap ${
                    pyqLimit === opt.value
                      ? 'bg-white/95 dark:bg-[#11151B]/95 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPyqAdaptive((v) => !v)}
              aria-pressed={pyqAdaptive}
              title="Toggle adaptive equation weighting vs pure random shuffle"
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                pyqAdaptive
                  ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-500/40 text-indigo-800 dark:text-indigo-200'
                  : 'bg-white/75 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              {pyqAdaptive ? <Sparkles className="w-3.5 h-3.5" /> : <Shuffle className="w-3.5 h-3.5" />}
              <span>{pyqAdaptive ? 'Adaptive' : 'Random'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onStartMergedPyq({
                  limit: pyqLimit,
                  adaptive: pyqAdaptive,
                })
              }
              disabled={loadingCrossBank && totals.mergedPyqCount === 0}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98] disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Merged PYQs</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onStartAdaptiveTraining({
                  source: 'pyq',
                  strategy: 'weak_focus',
                  limit: 25,
                  label: 'PYQ Weak-Focus Trainer',
                })
              }
              disabled={loadingCrossBank && totals.mergedPyqCount === 0}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-indigo-300/80 dark:border-indigo-500/40 bg-white/80 dark:bg-[#11151B] hover:border-indigo-500 text-indigo-800 dark:text-indigo-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <Target className="w-3.5 h-3.5" />
              <span>Weak PYQs (25)</span>
            </button>
          </div>
        </div>
      </section>

      {/* Clean Single-Row Filter Toolbar */}
      <section aria-label="Subject filters" className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter subjects by MBBS phase"
          className="flex items-center gap-1 p-1 glass-tray rounded-xl overflow-x-auto"
        >
          {PHASE_FILTERS.map((phase) => {
            const active = phaseFilter === phase;
            return (
              <button
                key={phase}
                type="button"
                onClick={() => setPhaseFilter(phase)}
                aria-pressed={active}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white/95 dark:bg-[#11151B]/95 text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {phase}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px] sm:w-56">
            <Search className="w-4 h-4 text-stone-500 dark:text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter subjects..."
              aria-label="Filter subjects by name or topic"
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl glass-card text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-500 dark:placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
            />
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 glass-tray rounded-xl"
            role="group"
            aria-label="Practice answer mode"
          >
            {(
              [
                { id: 'tutor', label: 'Instant' },
                { id: 'submit', label: 'Submit' },
                { id: 'exam', label: 'Exam' },
              ] as Array<{ id: StudyMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeStudyMode(opt.id)}
                aria-pressed={studyMode === opt.id}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  studyMode === opt.id
                    ? 'bg-white/95 dark:bg-[#11151B]/95 text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Unified High-Contrast Subject Grid (Core + Ladder + PYQ Breakdown) */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-40 rounded-2xl glass-card p-5 animate-pulse"
            >
              <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded mb-3" />
              <div className="h-5 w-44 bg-slate-200 dark:bg-slate-800 rounded mb-2" />
              <div className="h-3 w-full bg-slate-100 dark:bg-slate-800/60 rounded" />
            </div>
          ))}
        </div>
      ) : error && subjects.length === 0 ? (
        <div className="rounded-2xl glass-card border-rose-200 dark:border-rose-900/50 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{error}</p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium"
          >
            Retry Loading Subjects
          </button>
        </div>
      ) : filteredSubjects.length === 0 ? (
        <div className="rounded-2xl glass-card p-8 text-center space-y-2">
          <SlidersHorizontal className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            No matching subjects
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Clear your search or switch the phase filter to view all 19 FMGE subjects.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredSubjects.map((subject) => {
            const accent = getSubjectAccentStyle(subject.iconKey, subject.phase);
            const stats = perSubjectStats.get(subject.id) ?? {
              coreCount: subject.questionCount,
              ladderCount: 0,
              pyqCount: 0,
              mergedTotal: subject.questionCount,
              mergedAttempted: 0,
              mergedCorrect: 0,
              cachedMistakes: 0,
            };
            const ladderSubjectId = getLadderSubjectIdForCore(subject.id);
            const practicedPct =
              stats.mergedTotal > 0
                ? Math.min(100, Math.round((stats.mergedAttempted / stats.mergedTotal) * 100))
                : 0;
            const subjAcc =
              stats.mergedAttempted > 0
                ? Math.round((stats.mergedCorrect / stats.mergedAttempted) * 100)
                : null;
            const breakdownParts: string[] = [];
            if (stats.coreCount > 0) breakdownParts.push(`${stats.coreCount} Core`);
            if (stats.ladderCount > 0) breakdownParts.push(`${stats.ladderCount} Ladder`);
            if (stats.pyqCount > 0) breakdownParts.push(`${stats.pyqCount} PYQ`);

            return (
              <div
                key={subject.id}
                className={`group glass-card rounded-2xl ${accent.hoverRing} hover:shadow-md transition-all duration-150 p-4 flex flex-col justify-between gap-3.5`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accent.softBg}`}
                  >
                    <SubjectIcon iconKey={subject.iconKey} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate">
                      <span>{subject.phase}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{subject.weightageMarks} Marks</span>
                      {stats.cachedMistakes > 0 && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-rose-600 dark:text-rose-400 font-semibold font-mono tabular-nums">
                            {stats.cachedMistakes} missed
                          </span>
                        </>
                      )}
                    </p>
                    <h2 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white truncate">
                      {subject.name}
                    </h2>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                      {stats.mergedTotal.toLocaleString()} total
                      {breakdownParts.length > 0 ? ` · ${breakdownParts.join(' · ')}` : ''}
                    </p>
                  </div>
                </div>

                {stats.mergedAttempted > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      <span>
                        {stats.mergedAttempted.toLocaleString()}/{stats.mergedTotal.toLocaleString()} ({practicedPct}%)
                      </span>
                      {subjAcc !== null && (
                        <span
                          className={`font-semibold ${
                            subjAcc >= 70
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : subjAcc >= 50
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {subjAcc}% accuracy
                        </span>
                      )}
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${subject.name} merged completion`}
                      aria-valuenow={practicedPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden"
                    >
                      <div
                        className={`h-full w-full origin-left bg-gradient-to-r ${accent.medallion} transition-transform duration-300`}
                        style={{ transform: `scaleX(${practicedPct / 100})` }}
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {stats.pyqCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onStartMergedPyq({
                            limit: 'all',
                            adaptive: true,
                            subjectId: subject.id,
                            label: `${subject.shortName} Merged PYQs`,
                          })
                        }
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-800 dark:text-indigo-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <FileText className="w-3 h-3" />
                        <span>PYQ ({stats.pyqCount})</span>
                      </button>
                    )}

                    {ladderSubjectId && (
                      <button
                        type="button"
                        onClick={() => onOpenLadderSubject(ladderSubjectId)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/12 hover:border-indigo-400/60 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <Layers className="w-3 h-3" />
                        <span>Ladder</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectSubject(subject)}
                    disabled={subject.questionCount === 0}
                    aria-label={`Practice ${subject.name}`}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Practice</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Minimizable Frosted Glass Past Records & Backup Strip */}
      <section className="glass-card rounded-2xl p-4 sm:px-5 transition-all">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setRecordsMinimized((v) => !v)}
            className="flex items-center gap-2.5 text-left group min-h-[38px]"
            aria-expanded={!recordsMinimized}
          >
            <div className="w-8 h-8 rounded-lg glass-inset text-[#1D4ED8] dark:text-sky-400 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-stone-900 dark:text-white inline-flex items-center gap-1.5">
                <span>Past Records</span>
                <span className="text-xs font-mono font-normal text-stone-500 dark:text-stone-400 tabular-nums">
                  {progress.sessionHistory.length > 0
                    ? `· ${progress.sessionHistory.length} ${
                        progress.sessionHistory.length === 1 ? 'session' : 'sessions'
                      } · ${historyAvgAccuracy}% avg`
                    : '· None recorded yet'}
                </span>
              </p>
              {backupMsg && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  {backupMsg}
                </p>
              )}
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportProgress}
              title="Export study progress JSON"
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Restore study progress JSON"
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restore</span>
            </button>

            <button
              type="button"
              onClick={() => setRecordsMinimized((v) => !v)}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.08] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 transition-colors"
            >
              <span>{recordsMinimized ? 'Expand' : 'Minimize'}</span>
              {recordsMinimized ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportProgress(e)}
              className="hidden"
            />
          </div>
        </div>

        {!recordsMinimized && (
          <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-2 animate-panel-reveal">
            {progress.sessionHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                Completed MCQ sessions will appear here automatically.
              </p>
            ) : (
              <>
                <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                  {progress.sessionHistory.slice(0, 10).map((sess) => (
                    <div
                      key={sess.id}
                      className="py-2 flex items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-stone-900 dark:text-stone-100 truncate">
                          {sess.title}
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                          {new Date(sess.completedAt).toLocaleDateString()} ·{' '}
                          {sess.correct}/{sess.attempted} correct
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold tabular-nums text-[#1D4ED8] dark:text-sky-400">
                          {sess.accuracy}%
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteSessionRecord(sess.id)}
                          aria-label={`Remove session ${sess.title}`}
                          title="Remove record"
                          className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={onClearSessionHistory}
                    className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear All Records</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
