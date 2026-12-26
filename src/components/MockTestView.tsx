import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Shuffle,
  Square,
} from 'lucide-react';
import {
  StudyMode,
  StudyProgressState,
  SubjectSummary,
} from '../types/fmge.ts';
import { PastYearMockDataset } from '../services/pastYearMocks.ts';
import { isMistakeDue } from '../services/crossBankMistakes.ts';
import { SubjectIcon, getSubjectAccentStyle } from './SubjectIcon.tsx';

export interface ActiveSessionResumeInfo {
  title: string;
  subtitle: string;
  questionCount: number;
}

interface MockTestViewProps {
  subjects: SubjectSummary[];
  lastSubjectId: string | null;
  progress: StudyProgressState;
  pastYearMocks: PastYearMockDataset[];
  loadingPastYearMocks: boolean;
  crossBankActiveMistakes: number;
  activeSession: ActiveSessionResumeInfo | null;
  onResumeActiveSession: () => void;
  onSelectSubject: (subject: SubjectSummary) => void;
  onStartMockTest1: (mode?: StudyMode) => void;
  onStartMockTestFresh: () => void;
  onStartPastYearMock: (
    mock: PastYearMockDataset,
    variant: 'exam' | 'refresher' | 'mistakes',
    options?: { limit?: number | 'all'; shuffle?: boolean },
  ) => void;
  onOpenReadinessRepeat: () => void;
  onStartFinalMix: (options: {
    subjectIds: string[];
    limit: number | 'all';
    mode: StudyMode;
    label: string;
  }) => void;
  loadingSession: boolean;
}

const DRILL_SIZES: Array<{ label: string; value: number | 'all' }> = [
  { label: 'Full Paper', value: 'all' },
  { label: '25', value: 25 },
  { label: '50', value: 50 },
  { label: '100', value: 100 },
];

const MIX_COUNTS: Array<{ label: string; value: number | 'all' }> = [
  { label: '25', value: 25 },
  { label: '50', value: 50 },
  { label: '100', value: 100 },
  { label: '150', value: 150 },
  { label: 'All', value: 'all' },
];

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export const MockTestView: React.FC<MockTestViewProps> = ({
  subjects,
  lastSubjectId,
  progress,
  pastYearMocks,
  loadingPastYearMocks,
  crossBankActiveMistakes,
  activeSession,
  onResumeActiveSession,
  onSelectSubject,
  onStartMockTest1,
  onStartMockTestFresh,
  onStartPastYearMock,
  onOpenReadinessRepeat,
  onStartFinalMix,
  loadingSession,
}) => {
  const availableSubjects = useMemo(
    () => subjects.filter((s) => s.questionCount > 0),
    [subjects],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    availableSubjects.map((s) => s.id),
  );
  const [mixLimit, setMixLimit] = useState<number | 'all'>(100);
  const [mixMode, setMixMode] = useState<StudyMode>('exam');
  const [drillLimit, setDrillLimit] = useState<number | 'all'>('all');
  const [shufflePaper, setShufflePaper] = useState(false);
  const [examFilter, setExamFilter] = useState<'all' | 'FMGE' | 'NEET PG'>('all');
  const [showBlueprint, setShowBlueprint] = useState(false);

  React.useEffect(() => {
    if (availableSubjects.length > 0 && selectedIds.length === 0) {
      setSelectedIds(availableSubjects.map((s) => s.id));
    }
  }, [availableSubjects, selectedIds.length]);

  const lastSubject = useMemo(() => {
    return (
      availableSubjects.find((s) => s.id === lastSubjectId) ??
      availableSubjects[0] ??
      null
    );
  }, [availableSubjects, lastSubjectId]);

  const totalBankCount = useMemo(
    () => availableSubjects.reduce((sum, s) => sum + s.questionCount, 0),
    [availableSubjects],
  );

  const loadedPastYearMocks = useMemo(
    () => pastYearMocks.filter((m) => m.available),
    [pastYearMocks],
  );
  const fmgePaperCount = useMemo(
    () => loadedPastYearMocks.filter((m) => m.meta.exam === 'FMGE').length,
    [loadedPastYearMocks],
  );
  const neetPaperCount = useMemo(
    () => loadedPastYearMocks.filter((m) => m.meta.exam === 'NEET PG').length,
    [loadedPastYearMocks],
  );
  const filteredPastYearMocks = useMemo(
    () =>
      examFilter === 'all'
        ? loadedPastYearMocks
        : loadedPastYearMocks.filter((m) => m.meta.exam === examFilter),
    [loadedPastYearMocks, examFilter],
  );
  const pendingPastYearMocks = useMemo(
    () => pastYearMocks.filter((m) => !m.available),
    [pastYearMocks],
  );
  const totalPastYearQs = useMemo(
    () => loadedPastYearMocks.reduce((sum, m) => sum + m.questions.length, 0),
    [loadedPastYearMocks],
  );

  const selectedQuestionTotal = useMemo(() => {
    const idSet = new Set(selectedIds);
    return availableSubjects
      .filter((s) => idSet.has(s.id))
      .reduce((sum, s) => sum + s.questionCount, 0);
  }, [availableSubjects, selectedIds]);

  const mockBlueprintRows = useMemo(() => {
    const target = Math.min(150, totalBankCount);
    if (target <= 0) return [];
    const small = availableSubjects.filter((s) => s.questionCount <= 6);
    const large = availableSubjects.filter((s) => s.questionCount > 6);
    const rows: Array<{ id: string; name: string; count: number }> = [];
    let used = 0;

    for (const s of small) {
      rows.push({ id: s.id, name: s.name, count: s.questionCount });
      used += s.questionCount;
    }

    const remaining = Math.max(0, target - used);
    const largeTotal = large.reduce((sum, s) => sum + s.questionCount, 0);

    for (let i = 0; i < large.length; i++) {
      const s = large[i];
      const slotsLeft = target - used;
      if (slotsLeft <= 0) break;
      const isLast = i === large.length - 1;
      const share = isLast
        ? Math.min(s.questionCount, slotsLeft)
        : Math.min(
            s.questionCount,
            slotsLeft,
            Math.max(
              Math.min(s.questionCount, 6),
              largeTotal > 0 ? Math.round((remaining * s.questionCount) / largeTotal) : 0,
            ),
          );
      rows.push({ id: s.id, name: s.name, count: share });
      used += share;
    }

    return rows.filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
  }, [availableSubjects, totalBankCount]);

  const allSelected =
    availableSubjects.length > 0 && selectedIds.length === availableSubjects.length;

  const toggleSubjectSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectByPhase = (phase: 'All' | 'Pre-Clinical' | 'Para-Clinical' | 'Clinical') => {
    if (phase === 'All') {
      setSelectedIds(availableSubjects.map((s) => s.id));
      return;
    }
    setSelectedIds(
      availableSubjects.filter((s) => s.phase === phase).map((s) => s.id),
    );
  };

  const handleLaunchMix = () => {
    if (selectedIds.length === 0) return;
    const label = allSelected
      ? 'All-Subjects Final Mix'
      : `${selectedIds.length}-Subject Final Mix`;
    onStartFinalMix({
      subjectIds: selectedIds,
      limit: mixLimit,
      mode: mixMode,
      label,
    });
  };

  return (
    <div className="space-y-8 animate-card-enter">
      {/* Compact Editorial Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-white/10">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Mock Tests & Past Papers
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{totalBankCount.toLocaleString()} main bank MCQs</span>
            <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-600">
              ·
            </span>
            <span>
              {totalPastYearQs.toLocaleString()} past-year PYQs
            </span>
            <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-600">
              ·
            </span>
            <span>{availableSubjects.length} subjects</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeSession && (
            <button
              type="button"
              onClick={onResumeActiveSession}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span className="truncate max-w-[200px]">
                Resume {activeSession.title}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenReadinessRepeat}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#161B22] hover:border-blue-500/60 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-sky-400" />
            <span>
              {crossBankActiveMistakes > 0
                ? `Repeat Wrong (${crossBankActiveMistakes})`
                : 'Readiness Review'}
            </span>
          </button>
        </div>
      </header>

      {/* 1. Primary Focal Anchor: Flagship 150-MCQ Exam Simulation */}
      <section
        aria-label="Flagship mock test"
        className="glass-panel rounded-2xl overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#1E3A8A] via-[#1D4ED8] to-teal-500"
        />

        <div className="p-6 sm:p-7 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-[#1D4ED8] dark:text-sky-400">
                Full-Length Exam Simulation · Timed Drill
              </p>
              <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                FMGE High-Yield Mock Test 1
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                150 balanced high-yield MCQs drawn proportionally across all 19 subjects with clinical vignettes, image spotters, and complete post-test analytics.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onStartMockTest1('exam')}
                disabled={loadingSession || totalBankCount === 0}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Exam (150 MCQs)</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onStartMockTest1('tutor')}
                  disabled={loadingSession || totalBankCount === 0}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white/80 dark:bg-[#11151B] hover:border-blue-500/50 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Refresher</span>
                </button>
                <button
                  type="button"
                  onClick={onStartMockTestFresh}
                  disabled={loadingSession || totalBankCount === 0}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white/80 dark:bg-[#11151B] hover:border-blue-500/50 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Fresh Paper</span>
                </button>
              </div>
            </div>
          </div>

          {/* Paper Specification Strip */}
          <div className="pt-5 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4 items-center">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Questions</p>
              <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {Math.min(150, totalBankCount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Subjects</p>
              <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {availableSubjects.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Duration</p>
              <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-400" />
                <span>2h 30m</span>
              </p>
            </div>
            <div className="flex sm:justify-end">
              <button
                type="button"
                onClick={() => setShowBlueprint((v) => !v)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <span>{showBlueprint ? 'Hide Subject Split' : 'Subject Split'}</span>
                {showBlueprint ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {showBlueprint && (
            <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-2 animate-panel-reveal">
              {mockBlueprintRows.map((row) => (
                <div
                  key={row.id}
                  className="py-1.5 border-b border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    {row.name}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 2. Past Year Exam Papers — Clean Test-Drill Section */}
      <section aria-label="Past year exam papers" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Past Year Exam Papers
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Take official FMGE &amp; NEET PG papers as timed exam drills or instant refreshers. Missed items sync automatically to Readiness.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Filter by exam"
              className="inline-flex items-center gap-0.5 p-1 rounded-xl glass-tray"
            >
              {(
                [
                  { id: 'all', label: `All (${loadedPastYearMocks.length})` },
                  { id: 'FMGE', label: `FMGE (${fmgePaperCount})` },
                  { id: 'NEET PG', label: `NEET PG (${neetPaperCount})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setExamFilter(opt.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums transition-colors ${
                    examFilter === opt.id
                      ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div
              role="group"
              aria-label="Past year drill length"
              className="inline-flex items-center gap-0.5 p-1 rounded-xl glass-tray"
            >
              {DRILL_SIZES.map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setDrillLimit(opt.value)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    drillLimit === opt.value
                      ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShufflePaper((v) => !v)}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                shufflePaper
                  ? 'border-[#1D4ED8]/50 bg-blue-50/70 dark:bg-sky-950/35 text-[#1D4ED8] dark:text-sky-300'
                  : 'border-slate-200 dark:border-white/12 bg-white/70 dark:bg-[#161B22] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>{shufflePaper ? 'Shuffled' : 'Paper Order'}</span>
            </button>
          </div>
        </div>

        {filteredPastYearMocks.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPastYearMocks.map((mock) => {
              const total = mock.questions.length;
              const drillCount =
                drillLimit === 'all' ? total : Math.min(drillLimit, total);
              const drillMinutes =
                drillCount >= total
                  ? mock.meta.durationMinutes
                  : Math.max(
                      15,
                      Math.round((mock.meta.durationMinutes * drillCount) / total),
                    );
              const attemptedCount = mock.questions.reduce(
                (acc, q) => acc + (progress.answersByQuestionId[q.id] ? 1 : 0),
                0,
              );
              const pct = total > 0 ? Math.round((attemptedCount / total) * 100) : 0;
              const wrongCount = mock.questions.reduce((acc, q) => {
                const rec = progress.mistakesByQuestionId[q.id];
                return acc + (rec && isMistakeDue(rec) ? 1 : 0);
              }, 0);
              const attemptsForPaper = progress.sessionHistory.filter((s) =>
                s.title.toLowerCase().includes(mock.meta.shortTitle.toLowerCase()),
              );
              const bestAccuracy =
                attemptsForPaper.length > 0
                  ? Math.max(...attemptsForPaper.map((s) => s.accuracy))
                  : null;

              return (
                <article
                  key={mock.meta.id}
                  className="glass-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors hover:border-[#1D4ED8]/40 dark:hover:border-sky-500/40"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {mock.meta.exam}
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          {mock.meta.category}
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">{mock.meta.year}</span>
                        </p>
                        <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                          {mock.meta.title}
                        </h3>
                      </div>
                      <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                        {total} MCQs
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {mock.meta.description}
                    </p>

                    {/* Clean Unboxed Specs Row */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{mock.subjectCount} subjects</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDuration(drillMinutes)}</span>
                      {mock.imageQuestionCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>{mock.imageQuestionCount} images</span>
                          </span>
                        </>
                      )}
                      {bestAccuracy !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            Best {bestAccuracy}%
                          </span>
                        </>
                      )}
                      {wrongCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-rose-700 dark:text-rose-400">
                            {wrongCount} to repeat
                          </span>
                        </>
                      )}
                    </div>

                    {attemptedCount > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <span>
                            {attemptedCount}/{total} attempted
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#1D4ED8] dark:bg-sky-500 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onStartPastYearMock(mock, 'exam', {
                          limit: drillLimit,
                          shuffle: shufflePaper,
                        })
                      }
                      disabled={loadingSession}
                      className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {drillCount < total
                          ? `Start ${drillCount}-MCQ Drill`
                          : 'Start Full Paper'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onStartPastYearMock(mock, 'refresher', { limit: drillLimit })
                      }
                      disabled={loadingSession}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#11151B] hover:border-blue-500/50 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Refresher</span>
                    </button>

                    {wrongCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onStartPastYearMock(mock, 'mistakes')}
                        disabled={loadingSession}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100/80 dark:hover:bg-rose-950/55 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Repeat {wrongCount} Wrong</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="glass-card rounded-2xl p-6 text-sm text-slate-500 dark:text-slate-400">
            {loadingPastYearMocks
              ? 'Loading past-year exam papers…'
              : 'No past-year exam papers are loaded yet.'}
          </div>
        )}

        {pendingPastYearMocks.length > 0 && !loadingPastYearMocks && (
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            Not yet imported:{' '}
            {pendingPastYearMocks
              .map((m) => `${m.meta.title} (${m.meta.sourceFileName})`)
              .join(', ')}
            . Re-attach the PDF whenever you want to add it.
          </p>
        )}
      </section>

      {/* 3. Custom All-Subjects Mix Builder */}
      <section className="pt-6 border-t border-slate-200/80 dark:border-white/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Custom Subject Mix
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Combine specific subjects or phases into a timed mock or instant revision drill.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Pre-Clinical', 'Para-Clinical', 'Clinical'] as const).map(
              (phase) => (
                <button
                  key={phase}
                  type="button"
                  onClick={() => selectByPhase(phase)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.07] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
                >
                  {phase === 'All' ? 'All 19' : phase}
                </button>
              ),
            )}
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap transition-colors"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 max-h-60 overflow-y-auto pr-1">
            {availableSubjects.map((subject) => {
              const checked = selectedIds.includes(subject.id);
              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => toggleSubjectSelection(subject.id)}
                  className={`min-h-[40px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                    checked
                      ? 'border-[#1D4ED8]/60 dark:border-sky-500/60 bg-blue-50/70 dark:bg-sky-950/35 text-slate-900 dark:text-white'
                      : 'border-slate-200/80 dark:border-white/10 bg-transparent text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    {checked ? (
                      <CheckSquare className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-sky-400 shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className="font-medium truncate">{subject.shortName}</span>
                  </span>
                  <span className="font-mono tabular-nums shrink-0 text-[11px]">
                    {subject.questionCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-0.5 p-1 rounded-xl glass-tray">
                {MIX_COUNTS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setMixLimit(opt.value)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      mixLimit === opt.value
                        ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-0.5 p-1 rounded-xl glass-tray">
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
                    onClick={() => setMixMode(opt.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      mixMode === opt.id
                        ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLaunchMix}
              disabled={loadingSession || selectedIds.length === 0 || selectedQuestionTotal === 0}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors active:scale-[0.98]"
            >
              <Shuffle className="w-4 h-4" />
              <span>
                Start Mix (
                {mixLimit === 'all'
                  ? selectedQuestionTotal
                  : Math.min(mixLimit, selectedQuestionTotal)}{' '}
                MCQs)
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 4. Quick Subject Jump */}
      <section className="pt-6 border-t border-slate-200/80 dark:border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Subject Drills
          </h2>
          {lastSubject && (
            <button
              type="button"
              onClick={() => onSelectSubject(lastSubject)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#161B22] hover:border-blue-500/60 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              <span
                className={`w-5 h-5 rounded-md bg-gradient-to-br ${
                  getSubjectAccentStyle(lastSubject.iconKey, lastSubject.phase).medallion
                } text-white flex items-center justify-center shrink-0`}
              >
                <SubjectIcon iconKey={lastSubject.iconKey} className="w-3 h-3" />
              </span>
              <span>Continue {lastSubject.shortName}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
          {availableSubjects.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectSubject(s)}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-[#161B22] hover:border-[#1D4ED8]/50 dark:hover:border-sky-500/50 text-left flex items-center justify-between gap-2 text-xs transition-colors"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                {s.shortName}
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0 text-[11px]">
                {s.questionCount}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
