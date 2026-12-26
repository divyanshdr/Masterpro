import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Award,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Grid2x2,
  Layers,
  LayoutDashboard,
  Play,
  RotateCcw,
  Shuffle,
  Sigma,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  McqQuestion,
  StudyMode,
  StudyProgressState,
  SubjectPhase,
  SubjectSummary,
} from '../types/fmge.ts';
import {
  computeReadinessDashboard,
  DEFAULT_ABILITY_WEIGHTS,
  ProficiencyTier,
  READINESS_MILESTONES,
  SubjectProficiencySummary,
} from '../services/readinessEngine.ts';
import {
  computeCrossBankMistakeCounts,
  CrossBankSource,
  mergeStudyProgressForMixedSession,
} from '../services/crossBankMistakes.ts';
import { PastYearMockDataset } from '../services/pastYearMocks.ts';
import {
  ADAPTIVE_EQUATIONS,
  AdaptiveCacheState,
  getAdaptiveSummary,
} from '../services/adaptiveEngine.ts';

interface ReadinessViewProps {
  subjects: SubjectSummary[];
  allBankQuestions: McqQuestion[];
  ladderQuestions: McqQuestion[];
  pastYearMocks: PastYearMockDataset[];
  loadingBank: boolean;
  loadingCrossBank: boolean;
  progress: StudyProgressState;
  ladderProgress: StudyProgressState;
  adaptiveCache: AdaptiveCacheState;
  onSelectSubject: (subject: SubjectSummary) => void;
  onStartWeakTopicDrill: (topic?: string) => void;
  onStartAdaptiveTraining: (options?: {
    source?: 'all' | 'pyq' | 'main' | 'ladder';
    strategy?: 'adaptive' | 'weak_focus' | 'mistakes_boost';
    limit?: number;
    subjectId?: string;
    label?: string;
  }) => void;
  onStartCrossBankRepeat: (options: {
    source: CrossBankSource;
    kind: 'mistakes' | 'refresher';
    includeMastered: boolean;
    limit: number | 'all';
    mode: StudyMode;
  }) => void;
  onGoToSubjects: () => void;
}

type PhaseFilter = 'All' | SubjectPhase;
type SortMode = 'weightage' | 'weakest' | 'strongest';
type HeatmapLayout = 'proportional' | 'matrix';

function getHeatSurfaceClass(
  tier: ProficiencyTier,
  proficiency: number | null,
  selected: boolean,
): string {
  const ring = selected
    ? 'ring-2 ring-[#1D4ED8] dark:ring-sky-400 border-[#1D4ED8] dark:border-sky-400'
    : 'hover:border-stone-500/60 dark:hover:border-stone-400/50';

  if (tier === 'unstarted' || proficiency === null) {
    return `bg-slate-100/80 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 ${ring}`;
  }
  if (tier === 'needs-focus') {
    return proficiency < 22
      ? `bg-rose-500/18 dark:bg-rose-500/26 border-rose-400/75 dark:border-rose-500/60 text-rose-950 dark:text-rose-100 ${ring}`
      : `bg-rose-500/12 dark:bg-rose-500/18 border-rose-300/90 dark:border-rose-600/60 text-rose-900 dark:text-rose-100 ${ring}`;
  }
  if (tier === 'building') {
    return proficiency >= 52
      ? `bg-amber-500/20 dark:bg-amber-500/26 border-amber-400/80 dark:border-amber-500/60 text-amber-950 dark:text-amber-100 ${ring}`
      : `bg-amber-400/14 dark:bg-amber-500/18 border-amber-300/90 dark:border-amber-600/60 text-amber-900 dark:text-amber-100 ${ring}`;
  }
  if (tier === 'proficient') {
    return `bg-sky-500/16 dark:bg-sky-500/24 border-sky-400/75 dark:border-sky-500/60 text-sky-950 dark:text-sky-100 ${ring}`;
  }
  return proficiency >= 90
    ? `bg-emerald-500/22 dark:bg-emerald-500/30 border-emerald-500/75 dark:border-emerald-400/70 text-emerald-950 dark:text-emerald-50 ${ring}`
    : `bg-emerald-500/15 dark:bg-emerald-500/22 border-emerald-400/75 dark:border-emerald-500/60 text-emerald-950 dark:text-emerald-100 ${ring}`;
}

export function ReadinessView({
  subjects,
  allBankQuestions,
  ladderQuestions,
  pastYearMocks,
  loadingBank,
  loadingCrossBank,
  progress,
  ladderProgress,
  adaptiveCache,
  onSelectSubject,
  onStartWeakTopicDrill,
  onStartAdaptiveTraining,
  onStartCrossBankRepeat,
  onGoToSubjects,
}: ReadinessViewProps) {
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('All');
  const [sortMode, setSortMode] = useState<SortMode>('weightage');
  const [heatmapLayout, setHeatmapLayout] = useState<HeatmapLayout>('proportional');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);
  const [focusedMilestone, setFocusedMilestone] = useState<number | null>(null);
  const [repeatSource, setRepeatSource] = useState<CrossBankSource>('all');
  const [repeatLimit, setRepeatLimit] = useState<number | 'all'>(25);
  const [repeatMode, setRepeatMode] = useState<StudyMode>('tutor');
  const [includeMastered, setIncludeMastered] = useState(true);
  const [showEquations, setShowEquations] = useState(false);
  const [reviewClock, setReviewClock] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setReviewClock(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Merge Core + Ladder + PYQ questions & progress so readiness tracks EVERYTHING
  const mergedQuestions = useMemo(() => {
    const seen = new Set<string>();
    const out: McqQuestion[] = [];
    for (const list of [
      allBankQuestions,
      ladderQuestions,
      pastYearMocks.flatMap((m) => m.questions),
    ]) {
      for (const q of list) {
        if (seen.has(q.id)) continue;
        seen.add(q.id);
        out.push(q);
      }
    }
    return out;
  }, [allBankQuestions, ladderQuestions, pastYearMocks]);

  const unifiedProgress = useMemo<StudyProgressState>(() => {
    const base = mergeStudyProgressForMixedSession(progress, ladderProgress);
    const seenHist = new Set<string>();
    const mergedHistory = [...progress.sessionHistory, ...ladderProgress.sessionHistory]
      .filter((h) => {
        if (seenHist.has(h.id)) return false;
        seenHist.add(h.id);
        return true;
      })
      .sort((a, b) => b.completedAt - a.completedAt);
    return { ...base, sessionHistory: mergedHistory };
  }, [progress, ladderProgress]);

  const dashboard = useMemo(
    () =>
      computeReadinessDashboard(
        subjects,
        mergedQuestions,
        unifiedProgress,
        DEFAULT_ABILITY_WEIGHTS,
        { adaptiveCache },
      ),
    [subjects, mergedQuestions, unifiedProgress, adaptiveCache],
  );

  const adaptiveSummary = useMemo(
    () => getAdaptiveSummary(adaptiveCache, mergedQuestions, subjects),
    [adaptiveCache, mergedQuestions, subjects],
  );

  const crossCounts = useMemo(
    () =>
      computeCrossBankMistakeCounts(
        progress,
        ladderProgress,
        allBankQuestions,
        ladderQuestions,
        pastYearMocks,
      ),
    [progress, ladderProgress, allBankQuestions, ladderQuestions, pastYearMocks, reviewClock],
  );

  const selectedSourceMistakes = useMemo(() => {
    if (repeatSource === 'main') {
      return {
        active: crossCounts.mainActive,
        scheduled: crossCounts.mainScheduled,
        mastered: crossCounts.mainMastered,
        label: 'Main Subjects',
      };
    }
    if (repeatSource === 'ladder') {
      return {
        active: crossCounts.ladderActive,
        scheduled: crossCounts.ladderScheduled,
        mastered: crossCounts.ladderMastered,
        label: 'Ladder Qbank',
      };
    }
    if (repeatSource === 'mock') {
      return {
        active: crossCounts.mockActive,
        scheduled: crossCounts.mockScheduled,
        mastered: crossCounts.mockMastered,
        label: 'Past Year Mocks',
      };
    }
    return {
      active: crossCounts.totalActive,
      scheduled: crossCounts.totalScheduled,
      mastered: crossCounts.totalMastered,
      label: 'All Banks',
    };
  }, [repeatSource, crossCounts]);

  const repeatCandidateCount = includeMastered
    ? selectedSourceMistakes.active +
      selectedSourceMistakes.scheduled +
      selectedSourceMistakes.mastered
    : selectedSourceMistakes.active;

  const maxWeightage = useMemo(
    () => Math.max(1, ...subjects.map((s) => s.weightageMarks)),
    [subjects],
  );

  const filteredHeatmapSubjects = useMemo(() => {
    const base =
      phaseFilter === 'All'
        ? dashboard.subjectSummaries
        : dashboard.subjectSummaries.filter((item) => item.subject.phase === phaseFilter);

    const copy = [...base];
    if (sortMode === 'weightage') {
      copy.sort((a, b) => b.subject.weightageMarks - a.subject.weightageMarks);
    } else if (sortMode === 'weakest') {
      copy.sort((a, b) => {
        if (a.proficiency !== null && b.proficiency === null) return -1;
        if (a.proficiency === null && b.proficiency !== null) return 1;
        if (a.proficiency !== null && b.proficiency !== null) {
          return a.proficiency - b.proficiency;
        }
        return b.subject.weightageMarks - a.subject.weightageMarks;
      });
    } else {
      copy.sort((a, b) => {
        if (a.proficiency !== null && b.proficiency === null) return -1;
        if (a.proficiency === null && b.proficiency !== null) return 1;
        if (a.proficiency !== null && b.proficiency !== null) {
          return b.proficiency - a.proficiency;
        }
        return b.subject.weightageMarks - a.subject.weightageMarks;
      });
    }
    return copy;
  }, [dashboard.subjectSummaries, phaseFilter, sortMode]);

  const activeSubjectSummary: SubjectProficiencySummary | null = useMemo(() => {
    if (selectedSubjectId) {
      const found = dashboard.subjectSummaries.find((s) => s.subject.id === selectedSubjectId);
      if (found) return found;
    }
    const firstAttempted = dashboard.subjectSummaries.find((s) => s.attempted > 0);
    return firstAttempted ?? dashboard.subjectSummaries[0] ?? null;
  }, [dashboard.subjectSummaries, selectedSubjectId]);

  const trajectory = dashboard.trajectoryPoints;
  const activePoint = useMemo(() => {
    if (trajectory.length === 0) return null;
    if (hoveredStep !== null) {
      const found = trajectory.find((pt) => pt.step === hoveredStep);
      if (found) return found;
    }
    return trajectory[trajectory.length - 1];
  }, [trajectory, hoveredStep]);

  // Semi-circular SVG Arc Gauge geometry
  const gaugeRadius = 86;
  const gaugeCx = 120;
  const gaugeCy = 104;
  const gaugeCircumference = Math.PI * gaugeRadius;
  const gaugeOffset = gaugeCircumference * (1 - dashboard.score / 100);

  // SVG Line Chart geometry
  const chartW = 760;
  const chartH = 248;
  const padL = 38;
  const padR = 106;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const pointsCoords = useMemo(() => {
    if (trajectory.length === 0) return [];
    return trajectory.map((pt, idx) => {
      const x =
        trajectory.length === 1
          ? padL + plotW * 0.5
          : padL + (idx / (trajectory.length - 1)) * plotW;
      const y = padT + plotH - (pt.score / 100) * plotH;
      return { ...pt, x, y };
    });
  }, [trajectory, padL, padT, plotW, plotH]);

  const linePointsStr = useMemo(
    () => pointsCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    [pointsCoords],
  );

  const areaPathStr = useMemo(() => {
    if (pointsCoords.length === 0) return '';
    const first = pointsCoords[0];
    const last = pointsCoords[pointsCoords.length - 1];
    const lineSegs = pointsCoords
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    return `${lineSegs} L ${last.x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${first.x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  }, [pointsCoords, padT, plotH]);

  const rightRatioPct =
    dashboard.totalAttempted > 0
      ? Math.round((dashboard.totalCorrect / dashboard.totalAttempted) * 100)
      : 0;
  const wrongRatioPct =
    dashboard.totalAttempted > 0 ? 100 - rightRatioPct : 0;

  const activeMilestoneMeta =
    READINESS_MILESTONES.find((m) => m.level === focusedMilestone) ?? dashboard.milestone;

  const diffBarMeta: Record<string, { barColor: string; barPct: number }> = {
    Hard: { barColor: 'bg-indigo-600 dark:bg-indigo-400', barPct: 100 },
    Medium: { barColor: 'bg-[#1D4ED8] dark:bg-sky-400', barPct: 83 },
    Easy: { barColor: 'bg-emerald-600 dark:bg-emerald-400', barPct: 67 },
  };

  const forecastBandLeftPct = Math.max(0, Math.min(100, (dashboard.forecast.predictedLow / 300) * 100));
  const forecastBandWidthPct = Math.max(
    1,
    Math.min(100 - forecastBandLeftPct, ((dashboard.forecast.predictedHigh - dashboard.forecast.predictedLow) / 300) * 100),
  );
  const forecastMeanPct = Math.max(0, Math.min(100, (dashboard.forecast.predictedScore / 300) * 100));
  const passLinePct = (dashboard.forecast.passMark / 300) * 100;

  return (
    <div className="space-y-5 animate-panel-reveal readiness-stagger">
      {/* Advanced FMGE Score Forecast & Retention Banner */}
      <section className="relative glass-panel rounded-2xl overflow-hidden">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#1E3A8A] via-indigo-500 to-emerald-500"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 right-0 h-56 w-56 rounded-full bg-sky-400/15 blur-3xl animate-readiness-glow"
        />
        <div className="relative z-10 p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1D4ED8] dark:text-sky-400">
                <Activity className="w-4 h-4" />
                <span>Advanced Readiness Forecast · Core + Ladder + PYQs</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-white font-mono tabular-nums animate-readiness-score">
                  {dashboard.forecast.predictedScore > 0
                    ? `${dashboard.forecast.predictedScore}`
                    : '—'}
                  <span className="text-base font-semibold text-stone-500 dark:text-stone-400">
                    {' '}
                    / 300
                  </span>
                </h1>
                {dashboard.forecast.predictedScore > 0 ? (
                  <span className="text-xs font-mono tabular-nums text-stone-600 dark:text-stone-300">
                    95% CI: {dashboard.forecast.predictedLow}–{dashboard.forecast.predictedHigh} ·{' '}
                    <strong
                      className={
                        dashboard.forecast.passProbabilityPercent >= 70
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : dashboard.forecast.passProbabilityPercent >= 40
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                      }
                    >
                      {dashboard.forecast.passProbabilityPercent}% pass chance
                    </strong>
                  </span>
                ) : (
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    Answer at least 5 MCQs across any bank to calibrate your score projection.
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onStartAdaptiveTraining({
                    source: 'all',
                    strategy: 'weak_focus',
                    limit: 25,
                    label: 'Adaptive Weak-Focus Drill',
                  })
                }
                disabled={mergedQuestions.length === 0}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-indigo-600 hover:from-[#1E40AF] hover:to-indigo-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-all button-press disabled:opacity-45 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>Train Weakest (25)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowEquations((v) => !v)}
                aria-expanded={showEquations}
                className="min-h-[42px] px-3.5 py-2 rounded-xl glass-inset text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-[#1D4ED8]/60 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Sigma className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
                <span>Equations</span>
                {showEquations ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* 300-Mark Visual Confidence Band vs 150 Pass Mark */}
          <div className="space-y-1.5">
            <div className="relative h-5 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-visible">
              {/* Confidence Interval band */}
              {dashboard.forecast.predictedScore > 0 && (
                <>
                  <div
                    className="absolute top-1 bottom-1 rounded-full bg-[#1D4ED8]/28 dark:bg-sky-400/28 border border-[#1D4ED8]/50 dark:border-sky-400/50 transition-all duration-300"
                    style={{ left: `${forecastBandLeftPct}%`, width: `${forecastBandWidthPct}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-1.5 -ml-[3px] rounded-full bg-[#1D4ED8] dark:bg-sky-400 shadow-sm transition-all duration-300"
                    style={{ left: `${forecastMeanPct}%` }}
                    title={`Projected ${dashboard.forecast.predictedScore}/300`}
                  />
                </>
              )}
              {/* FMGE Pass Mark 150 */}
              <div
                className="absolute -top-1 -bottom-1 w-0.5 bg-emerald-600 dark:bg-emerald-400 z-10"
                style={{ left: `${passLinePct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
              <span>0</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                Pass Mark: {dashboard.forecast.passMark} / 300
                {dashboard.forecast.predictedScore > 0 && dashboard.forecast.marksGapToPass > 0
                  ? ` (−${dashboard.forecast.marksGapToPass} marks)`
                  : dashboard.forecast.predictedScore >= dashboard.forecast.passMark
                    ? ' (Above pass line)'
                    : ''}
              </span>
              <span>300</span>
            </div>
          </div>

          {/* 4-KPI Statistical Strip */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="glass-inset rounded-xl p-3">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Time-Decayed Mastery ({dashboard.halfLifeDays}d ½-life)
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-stone-900 dark:text-white">
                {dashboard.timeDecayedMasteryPercent.toFixed(1)}%
              </p>
              <p className="mt-0.5 text-[10.5px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                Bayes CI {dashboard.bayesianGlobalCiLow.toFixed(0)}–{dashboard.bayesianGlobalCiHigh.toFixed(0)}%
              </p>
            </div>

            <div className="glass-inset rounded-xl p-3">
              <p className="text-[11px] text-stone-500 dark:text-stone-400 inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-indigo-500" />
                <span>Memory Retention R(t)</span>
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300">
                {adaptiveSummary.cachedQuestionCount > 0
                  ? `${adaptiveSummary.avgRetrievabilityPercent}%`
                  : '—'}
              </p>
              <p className="mt-0.5 text-[10.5px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                {adaptiveSummary.dueForReviewCount} due · {adaptiveSummary.atRiskCount} at risk
              </p>
            </div>

            <div className="glass-inset rounded-xl p-3">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Latent Ability (θ · Rasch)
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-[#1D4ED8] dark:text-sky-400">
                {adaptiveSummary.cachedQuestionCount > 0
                  ? `${dashboard.globalTheta >= 0 ? '+' : ''}${dashboard.globalTheta.toFixed(2)}`
                  : '0.00'}
              </p>
              <p className="mt-0.5 text-[10.5px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                {adaptiveSummary.cachedQuestionCount.toLocaleString()} items cached
              </p>
            </div>

            <div className="glass-inset rounded-xl p-3">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Trajectory Velocity
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                {dashboard.totalAttemptsFinished >= 2
                  ? `${dashboard.forecast.scoreSlopePerSession >= 0 ? '+' : ''}${dashboard.forecast.scoreSlopePerSession.toFixed(2)}`
                  : '—'}
              </p>
              <p className="mt-0.5 text-[10.5px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                {dashboard.forecast.estimatedSessionsToPass === 0
                  ? 'Pass pace achieved'
                  : dashboard.forecast.estimatedSessionsToPass !== null
                    ? `~${dashboard.forecast.estimatedSessionsToPass} sets to pass`
                    : 'pts / finished session'}
              </p>
            </div>
          </div>

          {/* Collapsible Equation Transparency Panel */}
          {showEquations && (
            <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 animate-panel-reveal">
              {ADAPTIVE_EQUATIONS.map((eq) => (
                <div key={eq.id} className="glass-inset rounded-xl p-3 space-y-1">
                  <p className="text-xs font-bold text-stone-900 dark:text-white">{eq.label}</p>
                  <p className="text-[11px] font-mono text-[#1D4ED8] dark:text-sky-300 break-words">
                    {eq.formula}
                  </p>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-snug">
                    {eq.meaning}
                  </p>
                </div>
              ))}
              <div className="glass-inset rounded-xl p-3 space-y-1">
                <p className="text-xs font-bold text-stone-900 dark:text-white">
                  FMGE Score Forecast
                </p>
                <p className="text-[11px] font-mono text-[#1D4ED8] dark:text-sky-300 break-words">
                  Score = Σ M_s · p_s · (0.72 + 0.28·R_s)
                </p>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-snug">
                  Combines 21-day time-decayed Beta posteriors p_s weighted by exam marks M_s and forgetting-curve retention R_s. Pass probability uses Φ((Score−150)/σ).
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Top Visual Gauge + Locked System Weight Breakdown & Milestone Ladder */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Visual Readiness Arc Gauge */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#1D4ED8] dark:text-sky-400">
              FMGE Readiness Index
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {dashboard.totalAttemptsFinished} finished · {dashboard.startedSubjects}/
              {dashboard.totalSubjects} subjects
            </span>
          </div>

          {/* Semicircular SVG Gauge */}
          <div className="flex flex-col items-center">
            <svg
              viewBox="0 0 240 128"
              className="w-full max-w-[280px] h-auto overflow-visible"
              aria-label={`Readiness score ${dashboard.score.toFixed(1)}, Level ${dashboard.milestone.level} ${dashboard.milestone.label}`}
            >
              <defs>
                <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#E11D48" />
                  <stop offset="35%" stopColor="#D97706" />
                  <stop offset="68%" stopColor="#1D4ED8" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>

              <path
                d={`M ${gaugeCx - gaugeRadius} ${gaugeCy} A ${gaugeRadius} ${gaugeRadius} 0 0 1 ${gaugeCx + gaugeRadius} ${gaugeCy}`}
                fill="none"
                stroke="currentColor"
                className="text-stone-200 dark:text-stone-800"
                strokeWidth="14"
                strokeLinecap="round"
              />

              <path
                d={`M ${gaugeCx - gaugeRadius} ${gaugeCy} A ${gaugeRadius} ${gaugeRadius} 0 0 1 ${gaugeCx + gaugeRadius} ${gaugeCy}`}
                fill="none"
                stroke="url(#gaugeGrad)"
                strokeWidth="14"
                strokeLinecap="round"
                className="animate-readiness-gauge"
                style={{
                  strokeDasharray: gaugeCircumference,
                  strokeDashoffset: gaugeOffset,
                  '--readiness-gauge-empty': `${gaugeCircumference}`,
                  '--readiness-gauge-offset': `${gaugeOffset}`,
                } as React.CSSProperties}
              />

              {READINESS_MILESTONES.slice(1).map((m) => {
                const angle = Math.PI * (1 - m.threshold / 100);
                const rInner = gaugeRadius - 10;
                const rOuter = gaugeRadius + 11;
                const x1 = gaugeCx + rInner * Math.cos(angle);
                const y1 = gaugeCy - rInner * Math.sin(angle);
                const x2 = gaugeCx + rOuter * Math.cos(angle);
                const y2 = gaugeCy - rOuter * Math.sin(angle);
                const lx = gaugeCx + (gaugeRadius + 20) * Math.cos(angle);
                const ly = gaugeCy - (gaugeRadius + 20) * Math.sin(angle);
                const reached = dashboard.score >= m.threshold;
                return (
                  <g
                    key={m.level}
                    className="cursor-pointer"
                    onClick={() =>
                      setFocusedMilestone((prev) => (prev === m.level ? null : m.level))
                    }
                  >
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="currentColor"
                      className={
                        reached
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-stone-400 dark:text-stone-600'
                      }
                      strokeWidth="1.5"
                    />
                    <text
                      x={lx}
                      y={ly + 3}
                      textAnchor="middle"
                      className={`text-[9px] font-mono ${
                        reached
                          ? 'fill-stone-800 dark:fill-stone-200 font-bold'
                          : 'fill-stone-400 dark:fill-stone-500'
                      }`}
                    >
                      {m.threshold}
                    </text>
                  </g>
                );
              })}

              <text
                x={gaugeCx}
                y={gaugeCy - 18}
                textAnchor="middle"
                className="fill-stone-900 dark:fill-white font-mono text-[32px] font-extrabold"
              >
                {dashboard.score.toFixed(1)}
              </text>
              <text
                x={gaugeCx}
                y={gaugeCy + 2}
                textAnchor="middle"
                className="fill-[#1D4ED8] dark:fill-sky-400 text-[13px] font-bold"
              >
                L{dashboard.milestone.level} · {dashboard.milestone.label}
              </text>
            </svg>

            {/* Visual Right / Wrong Ability Balance Bar */}
            <div className="w-full space-y-1.5 mt-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                  {dashboard.totalCorrect}✓ (+{dashboard.earnedRightWeight.toFixed(1)})
                </span>
                <span className="text-stone-500 dark:text-stone-400">
                  Net {dashboard.netAbilityPercent.toFixed(1)}%
                </span>
                <span className="text-rose-700 dark:text-rose-300 font-semibold">
                  {dashboard.totalWrong}✗ (-{dashboard.wrongPenaltyWeight.toFixed(1)})
                </span>
              </div>
              <div className="h-2.5 rounded-md bg-stone-200 dark:bg-stone-800 overflow-hidden flex">
                {dashboard.totalAttempted > 0 && (
                  <>
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${rightRatioPct}%` }}
                    />
                    <div
                      className="h-full bg-rose-500 transition-all duration-300"
                      style={{ width: `${wrongRatioPct}%` }}
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Next Milestone Progress Strip */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-slate-600 dark:text-slate-400">
                {dashboard.nextMilestone
                  ? `Next: L${dashboard.nextMilestone.level} ${dashboard.nextMilestone.label} (${dashboard.nextMilestone.threshold})`
                  : 'Peak Level Reached'}
              </span>
              <span className="font-bold text-[#1D4ED8] dark:text-sky-400">
                {dashboard.nextMilestone
                  ? `+${dashboard.pointsToNext.toFixed(1)} pts`
                  : '100%'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1D4ED8] dark:bg-sky-400 transition-all duration-300"
                style={{ width: `${dashboard.progressToNextPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Right: Visual System Weight Breakdown + Milestone Scale */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
              <h2 className="font-display text-base font-bold text-stone-900 dark:text-white">
                Attempt-Aggregated Weight System
              </h2>
            </div>
            <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
              {dashboard.totalExamMarks} FMGE Marks · -55% Wrong
            </span>
          </div>

          {/* Graphical Fixed Difficulty Weight Bars (Aggregated From Finished Attempts Only) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {dashboard.difficultyBreakdown.map((tier) => {
              const total = tier.correct + tier.wrong;
              const rPct = total > 0 ? Math.round((tier.correct / total) * 100) : 0;
              const wPct = total > 0 ? 100 - rPct : 0;
              const meta = diffBarMeta[tier.difficulty];
              return (
                <div
                  key={tier.difficulty}
                  className="glass-inset rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-stone-900 dark:text-white">
                      {tier.difficulty}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#1D4ED8] dark:text-sky-300">
                      {tier.weightMultiplier}x
                    </span>
                  </div>

                  <div className="h-1.5 rounded-sm bg-stone-200 dark:bg-stone-800 overflow-hidden">
                    <div
                      className={`h-full ${meta.barColor}`}
                      style={{ width: `${meta.barPct}%` }}
                    />
                  </div>

                  <div className="space-y-1 pt-0.5">
                    <div className="h-1.5 rounded-sm bg-stone-200/80 dark:bg-stone-800 overflow-hidden flex">
                      {total > 0 && (
                        <>
                          <div className="h-full bg-emerald-500" style={{ width: `${rPct}%` }} />
                          <div className="h-full bg-rose-500" style={{ width: `${wPct}%` }} />
                        </>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                      <span className="text-emerald-700 dark:text-emerald-300">
                        {tier.correct}✓
                      </span>
                      <span className="text-rose-700 dark:text-rose-300">
                        {tier.wrong}✗
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Milestone Ruler Bar */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
              {READINESS_MILESTONES.map((m) => {
                const reached = dashboard.score >= m.threshold;
                const isCurrent = dashboard.milestone.level === m.level;
                const isFocused = focusedMilestone === m.level;
                return (
                  <button
                    key={m.level}
                    type="button"
                    onClick={() =>
                      setFocusedMilestone((prev) => (prev === m.level ? null : m.level))
                    }
                    className={`text-left rounded-lg border px-2 py-1.5 transition-all ${
                      isCurrent
                        ? 'bg-blue-50 dark:bg-sky-950/50 border-[#1D4ED8] dark:border-sky-400 shadow-xs'
                        : isFocused
                          ? 'bg-slate-200/80 dark:bg-slate-800 border-slate-500'
                          : reached
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300/80 dark:border-emerald-800/60'
                            : 'bg-slate-50/90 dark:bg-white/[0.04] border-slate-200 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                      <span
                        className={
                          isCurrent
                            ? 'font-bold text-[#1D4ED8] dark:text-sky-300'
                            : reached
                              ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                              : 'text-stone-400 dark:text-stone-500'
                        }
                      >
                        {m.threshold}
                      </span>
                      <span className="text-stone-400 dark:text-stone-500">L{m.level}</span>
                    </div>
                    <p className="text-[11px] font-semibold truncate text-stone-900 dark:text-white">
                      {m.label}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
              <span>
                L{activeMilestoneMeta.level} ({activeMilestoneMeta.threshold}+):{' '}
                {activeMilestoneMeta.label}
              </span>
              <span>
                {dashboard.totalAttemptsFinished} Attempt Totals · {dashboard.rawAccuracyPercent}% Raw
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Cross-Bank Wrong-Answer Repeat & Refresher */}
      <section className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/12 dark:bg-rose-500/20 flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-white">
                Wrong Questions Repeat &amp; Refresher
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Review timing follows your rework schedule: a question leaves your missed list after you answer it correctly twice in a row.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400 shrink-0">
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-indigo-500" />
              <span>
                Ladder: {crossCounts.ladderSessionsFinished} sets
                {crossCounts.ladderAttempted > 0 ? ` (${crossCounts.ladderAccuracy}%)` : ''}
              </span>
            </span>
            <span>Mocks: {crossCounts.mockSessionsFinished}</span>
          </div>
        </div>

        {/* Source Breakdown Selector Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(
            [
              {
                id: 'all' as const,
                title: 'All Banks',
                subtitle: 'Combined queue',
                active: crossCounts.totalActive,
                scheduled: crossCounts.totalScheduled,
                mastered: crossCounts.totalMastered,
                accent: 'text-[#1D4ED8] dark:text-sky-400',
              },
              {
                id: 'main' as const,
                title: 'Main Subjects',
                subtitle: '19-subject bank',
                active: crossCounts.mainActive,
                scheduled: crossCounts.mainScheduled,
                mastered: crossCounts.mainMastered,
                accent: 'text-emerald-700 dark:text-emerald-400',
              },
              {
                id: 'ladder' as const,
                title: 'Ladder Qbank',
                subtitle: 'All 17 subjects',
                active: crossCounts.ladderActive,
                scheduled: crossCounts.ladderScheduled,
                mastered: crossCounts.ladderMastered,
                accent: 'text-indigo-700 dark:text-indigo-400',
              },
              {
                id: 'mock' as const,
                title: 'Past Year Mocks',
                subtitle: 'FMGE & NEET PG papers',
                active: crossCounts.mockActive,
                scheduled: crossCounts.mockScheduled,
                mastered: crossCounts.mockMastered,
                accent: 'text-amber-700 dark:text-amber-400',
              },
            ]
          ).map((card) => {
            const selected = repeatSource === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setRepeatSource(card.id)}
                className={`text-left rounded-xl border p-3 transition-all ${
                  selected
                    ? 'bg-blue-50/80 dark:bg-sky-950/35 border-[#1D4ED8] dark:border-sky-400 shadow-xs'
                    : 'glass-inset border-slate-200/80 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 dark:text-white truncate">
                      {card.title}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                      {card.subtitle}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-xl font-extrabold tabular-nums leading-none shrink-0 ${
                      card.active > 0 ? 'text-rose-600 dark:text-rose-400' : card.accent
                    }`}
                  >
                    {card.active}
                  </span>
                </div>
                <p className="mt-2 text-[10.5px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                  {card.active} due · {card.scheduled} scheduled
                </p>
              </button>
            );
          })}
        </div>

        {/* Drill Controls + Launch Actions */}
        <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl glass-tray p-1">
              {([15, 25, 50, 100, 'all'] as const).map((sz) => (
                <button
                  key={String(sz)}
                  type="button"
                  onClick={() => setRepeatLimit(sz)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    repeatLimit === sz
                      ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sz === 'all' ? 'All' : sz}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl glass-tray p-1">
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
                  onClick={() => setRepeatMode(opt.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    repeatMode === opt.id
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
              onClick={() => setIncludeMastered((v) => !v)}
              className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                includeMastered
                  ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/80 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-200'
                  : 'border-slate-200 dark:border-white/10 bg-transparent text-slate-600 dark:text-slate-400'
              }`}
            >
              {includeMastered ? 'All Mistakes Included' : 'Due Only'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingCrossBank || repeatCandidateCount === 0}
              onClick={() =>
                onStartCrossBankRepeat({
                  source: repeatSource,
                  kind: 'mistakes',
                  includeMastered,
                  limit: repeatLimit,
                  mode: repeatMode,
                })
              }
              className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                Repeat Wrong ({repeatCandidateCount})
              </span>
            </button>

            <button
              type="button"
              disabled={loadingCrossBank}
              onClick={() =>
                onStartCrossBankRepeat({
                  source: repeatSource,
                  kind: 'refresher',
                  includeMastered: true,
                  limit: repeatLimit,
                  mode: repeatMode,
                })
              }
              className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] hover:from-[#1E40AF] hover:to-[#2563EB] dark:from-blue-600 dark:to-cyan-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" />
              <span>Refresher Drill</span>
            </button>

            <button
              type="button"
              disabled={loadingCrossBank || mergedQuestions.length === 0}
              onClick={() =>
                onStartAdaptiveTraining({
                  source: repeatSource === 'mock' ? 'pyq' : repeatSource,
                  strategy: 'mistakes_boost',
                  limit: repeatLimit === 'all' ? 50 : repeatLimit,
                  label: 'Adaptive Most-Missed Drill',
                })
              }
              className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <BrainCircuit className="w-4 h-4" />
              <span>Adaptive Weighted</span>
            </button>
          </div>
        </div>
      </section>

      {/* Adaptive Memory Cache: Highest-ROI Subjects, Weakest Topics & Most-Missed Items */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Expected Mark Gain Priority */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Highest Mark-Gain Targets</span>
            </h2>
            <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
              ROI / 300
            </span>
          </div>
          <div className="space-y-2">
            {dashboard.topRecommendations.map((rec) => {
              const subjObj = subjects.find((s) => s.id === rec.subjectId);
              return (
                <div
                  key={rec.subjectId}
                  className="glass-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-white truncate">
                        {rec.shortName}
                      </p>
                      <span className="text-[10.5px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        +{rec.expectedMarkGain.toFixed(1)} marks
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                      {rec.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onStartAdaptiveTraining({
                        source: 'all',
                        strategy: 'weak_focus',
                        limit: 20,
                        subjectId: rec.subjectId,
                        label: `Adaptive · ${rec.shortName}`,
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold shrink-0 transition-colors"
                    title={subjObj ? `Adaptive drill for ${subjObj.name}` : 'Start adaptive drill'}
                  >
                    Drill
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Cached Weak Topics & Most-Missed Question Queue */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>Cached Mistake Memory</span>
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
              {adaptiveSummary.totalMissedCached} missed · {adaptiveSummary.cachedTopicCount} topics tracked
            </span>
          </div>

          {adaptiveSummary.weakestTopics.length === 0 &&
          adaptiveSummary.weakestQuestions.length === 0 ? (
            <div className="glass-inset rounded-xl p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Adaptive cache is warming up
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
                As you answer MCQs in Core Subjects, Ladder Qbank, or PYQ papers, every miss, lapse, and topic accuracy rate is cached locally so the MCQ giver trains you harder on your weak spots.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Bayesian Weak Topics */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Weakest Topics (Bayesian p_err)
                </p>
                <div className="space-y-1.5">
                  {adaptiveSummary.weakestTopics.slice(0, 5).map((t) => (
                    <button
                      key={t.topicKey}
                      type="button"
                      onClick={() => onStartWeakTopicDrill(t.topic)}
                      className="w-full text-left glass-inset rounded-xl px-3 py-2 hover:border-rose-400/60 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-stone-900 dark:text-white truncate">
                          {t.topic}
                        </span>
                        <span className="text-[11px] font-mono font-bold tabular-nums text-rose-700 dark:text-rose-400 shrink-0">
                          {t.bayesianErrorPercent}% risk
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                        <span className="truncate">{t.subjectName}</span>
                        <span>
                          {t.wrong}/{t.attempts} missed · CI {t.ciLowPercent}–{t.ciHighPercent}%
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Most-Missed Cached Questions */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  Top Priority Missed Items
                </p>
                <div className="space-y-1.5">
                  {adaptiveSummary.weakestQuestions.slice(0, 4).map((row) => (
                    <div
                      key={row.question.id}
                      className="glass-inset rounded-xl px-3 py-2 space-y-1"
                    >
                      <p className="text-xs font-medium text-stone-900 dark:text-stone-100 line-clamp-2 leading-snug">
                        {row.question.question}
                      </p>
                      <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                        <span className="text-rose-700 dark:text-rose-400 font-semibold">
                          {row.memory.wrongCount}✗ · {row.memory.lapseCount} lapses
                        </span>
                        <span>
                          P_err {row.errorProbPercent}% · R {row.retrievabilityPercent}%
                        </span>
                      </div>
                    </div>
                  ))}
                  {adaptiveSummary.weakestQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartAdaptiveTraining({
                          source: 'all',
                          strategy: 'mistakes_boost',
                          limit: 20,
                          label: 'Top Priority Missed Drill',
                        })
                      }
                      className="w-full min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Drill Top Missed Questions</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Attempt-Based Progression Graph */}
      <section className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
            <span>Attempt Trajectory</span>
            <span className="text-xs font-mono font-normal text-stone-500 dark:text-stone-400">
              · {dashboard.totalAttemptsFinished} Finished Attempts
            </span>
          </h2>

          {activePoint && (
            <div className="rounded-lg glass-inset px-3 py-1.5 text-xs flex items-center gap-2 font-mono tabular-nums">
              {activePoint.delta >= 0 ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              )}
              <span className="font-bold text-slate-900 dark:text-white">
                Attempt #{activePoint.step} · {activePoint.score.toFixed(1)} (
                {activePoint.levelLabel})
              </span>
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                · {activePoint.correct}✓/{activePoint.incorrect}✗ (
                {activePoint.delta >= 0 ? `+${activePoint.delta.toFixed(1)}` : activePoint.delta.toFixed(1)}
                )
              </span>
            </div>
          )}
        </div>

        {trajectory.length === 0 ? (
          <div className="rounded-xl glass-inset border-dashed p-7 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-500/12 dark:bg-sky-400/15 flex items-center justify-center shrink-0">
                <Target className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  No finished attempts recorded yet
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 max-w-xl">
                  Readiness updates from completed practice sessions and mock tests (not single mid-session clicks). Finish a session to plot Attempt #1.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToSubjects}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 shadow-xs button-press"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Session</span>
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full min-w-[520px] h-auto select-none"
              role="img"
              aria-label="FMGE readiness progression across finished attempts"
              onMouseLeave={() => setHoveredStep(null)}
            >
              <defs>
                <linearGradient id="readinessCurveArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[10, 20, 35, 50, 65, 80, 92].map((val) => {
                const m = READINESS_MILESTONES.find((item) => item.threshold === val)!;
                const y = padT + plotH - (val / 100) * plotH;
                const reached = dashboard.score >= val;
                const isSelectedMilestone = focusedMilestone === m.level;
                return (
                  <g
                    key={val}
                    className="cursor-pointer"
                    onClick={() =>
                      setFocusedMilestone((prev) => (prev === m.level ? null : m.level))
                    }
                  >
                    <line
                      x1={padL}
                      y1={y}
                      x2={padL + plotW}
                      y2={y}
                      stroke="currentColor"
                      className={
                        isSelectedMilestone
                          ? 'text-[#1D4ED8] dark:text-sky-400'
                          : reached
                            ? 'text-emerald-500/40 dark:text-emerald-400/30'
                            : 'text-stone-300 dark:text-stone-700'
                      }
                      strokeWidth={isSelectedMilestone ? '1.8' : '1'}
                      strokeDasharray={isSelectedMilestone ? undefined : '4 4'}
                    />
                    <text
                      x={padL - 7}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-stone-500 dark:fill-stone-400 text-[10px] font-mono"
                    >
                      {val}
                    </text>
                    <text
                      x={padL + plotW + 8}
                      y={y + 3.5}
                      className={`text-[10px] font-medium ${
                        isSelectedMilestone
                          ? 'fill-[#1D4ED8] dark:fill-sky-300 font-bold'
                          : reached
                            ? 'fill-emerald-700 dark:fill-emerald-300'
                            : 'fill-stone-500 dark:fill-stone-400'
                      }`}
                    >
                      {val} {m.label}
                    </text>
                  </g>
                );
              })}

              <line
                x1={padL}
                y1={padT + plotH}
                x2={padL + plotW}
                y2={padT + plotH}
                stroke="currentColor"
                className="text-stone-300 dark:text-stone-700"
                strokeWidth="1"
              />

              {areaPathStr && <path d={areaPathStr} fill="url(#readinessCurveArea)" />}
              {linePointsStr && (
                <polyline
                  fill="none"
                  stroke="#1D4ED8"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={linePointsStr}
                  className="readiness-curve-enter"
                />
              )}

              {pointsCoords.map((pt, idx) => {
                const isLast = idx === pointsCoords.length - 1;
                const isHovered = hoveredStep === pt.step;
                return (
                  <g key={pt.step}>
                    {isHovered && (
                      <line
                        x1={pt.x}
                        y1={padT}
                        x2={pt.x}
                        y2={padT + plotH}
                        stroke="#1D4ED8"
                        strokeOpacity="0.35"
                        strokeWidth="1.2"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isLast || isHovered ? 5.5 : 3.5}
                      className={
                        pt.delta >= 0
                          ? 'fill-emerald-500 stroke-white dark:stroke-[#111721]'
                          : 'fill-rose-500 stroke-white dark:stroke-[#111721]'
                      }
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="12"
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredStep(pt.step)}
                      onClick={() => setHoveredStep(pt.step)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

      {/* Visual Subject Proficiency & Exam Weightage Heatmap */}
      <section className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-white">
              Subject Weight &amp; Proficiency Heatmap
            </h2>
            {loadingBank && (
              <span className="text-[11px] font-mono text-[#1D4ED8] dark:text-sky-400">
                Syncing…
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Heatmap Visual Mode Toggle */}
            <div className="inline-flex rounded-xl glass-tray p-1">
              <button
                type="button"
                onClick={() => setHeatmapLayout('proportional')}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  heatmapLayout === 'proportional'
                    ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Weight Map</span>
              </button>
              <button
                type="button"
                onClick={() => setHeatmapLayout('matrix')}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  heatmapLayout === 'matrix'
                    ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                <span>Matrix</span>
              </button>
            </div>

            {/* Phase Filter */}
            <div className="inline-flex rounded-xl glass-tray p-1">
              {(['All', 'Pre-Clinical', 'Para-Clinical', 'Clinical'] as PhaseFilter[]).map(
                (phase) => (
                  <button
                    key={phase}
                    type="button"
                    onClick={() => setPhaseFilter(phase)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      phaseFilter === phase
                        ? 'bg-white dark:bg-[#111721] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {phase === 'All' ? 'All' : phase.replace('-Clinical', '')}
                  </button>
                ),
              )}
            </div>

            {/* Sort */}
            <div className="inline-flex rounded-xl glass-tray p-1">
              {(
                [
                  { id: 'weightage', label: 'Marks' },
                  { id: 'weakest', label: 'Weakest' },
                  { id: 'strongest', label: 'Strongest' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortMode(opt.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    sortMode === opt.id
                      ? 'bg-white dark:bg-[#111721] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Labeled Proficiency Heat Scale Legend */}
        <div className="grid grid-cols-5 gap-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-400">
          {[
            { label: 'Unstarted', color: 'bg-slate-300 dark:bg-slate-700' },
            { label: '<40 Focus', color: 'bg-rose-500' },
            { label: '40–64 Build', color: 'bg-amber-500' },
            { label: '65–79 Good', color: 'bg-[#1D4ED8] dark:bg-sky-400' },
            { label: '80+ Master', color: 'bg-emerald-500' },
          ].map((item) => (
            <div key={item.label} className="space-y-1">
              <div className={`h-2 rounded-sm ${item.color}`} />
              <span className="block text-center truncate">{item.label}</span>
            </div>
          ))}
        </div>

        {/* Visual Heatmap Cells (Proportional Weight Map OR Uniform Matrix) */}
        <div
          className={
            heatmapLayout === 'proportional'
              ? 'flex flex-wrap gap-2'
              : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2'
          }
        >
          {filteredHeatmapSubjects.map((item) => {
            const isSelected = activeSubjectSummary?.subject.id === item.subject.id;
            const weightRatio = item.subject.weightageMarks / maxWeightage;
            const rightPct =
              item.attempted > 0 ? Math.round((item.correct / item.attempted) * 100) : 0;
            const wrongPct = item.attempted > 0 ? 100 - rightPct : 0;
            const weightFillPct = Math.round(weightRatio * 100);

            return (
              <button
                key={item.subject.id}
                type="button"
                onClick={() => setSelectedSubjectId(item.subject.id)}
                style={
                  heatmapLayout === 'proportional'
                    ? {
                        flexGrow: Math.max(1, Math.round(item.subject.weightageMarks / 5)),
                        flexBasis: `${Math.max(125, Math.round(112 + weightRatio * 135))}px`,
                      }
                    : undefined
                }
                className={`text-left rounded-xl border p-3 transition-all flex flex-col justify-between gap-2.5 min-h-[96px] ${getHeatSurfaceClass(
                  item.tier,
                  item.proficiency,
                  isSelected,
                )}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{item.subject.shortName}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <div className="w-10 h-1 rounded-xs bg-stone-400/25 overflow-hidden">
                        <div
                          className="h-full bg-current opacity-60"
                          style={{ width: `${weightFillPct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-mono opacity-80">
                        {item.examWeightSharePercent.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-lg font-extrabold font-mono tabular-nums leading-none block">
                      {item.proficiency !== null ? item.proficiency.toFixed(0) : '—'}
                    </span>
                    <span className="text-[9px] font-mono tabular-nums opacity-75">
                      +{item.overallContribution.toFixed(1)}/{item.maxExamContribution.toFixed(1)}
                    </span>
                  </div>
                </div>

                {/* Graphical Right/Wrong Ratio Strip + Count */}
                <div className="space-y-1">
                  <div className="h-1.5 rounded-xs bg-stone-900/10 dark:bg-white/10 overflow-hidden flex">
                    {item.attempted > 0 && (
                      <>
                        <div className="h-full bg-emerald-500" style={{ width: `${rightPct}%` }} />
                        <div className="h-full bg-rose-500" style={{ width: `${wrongPct}%` }} />
                      </>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums opacity-80">
                    <span>
                      {item.correct}✓/{item.wrong}✗
                    </span>
                    <span>{item.attempted} Qs</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Subject Topic Visual Mosaic */}
        {activeSubjectSummary && (
          <div className="glass-inset rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-white">
                  {activeSubjectSummary.subject.name}
                </span>
                <span className="font-mono text-xs font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
                  +{activeSubjectSummary.overallContribution.toFixed(1)}/
                  {activeSubjectSummary.maxExamContribution.toFixed(1)} overall ·{' '}
                  {activeSubjectSummary.correct}✓/{activeSubjectSummary.wrong}✗
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartWeakTopicDrill()}
                  className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#141A25] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[#1D4ED8] inline-flex items-center gap-1.5 transition-colors"
                >
                  <Target className="w-3.5 h-3.5 text-amber-600" />
                  <span>Weak Topics</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSubject(activeSubjectSummary.subject)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <span>Practice</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activeSubjectSummary.topics.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeSubjectSummary.topics.slice(0, 14).map((topic) => {
                  const tRight =
                    topic.attempted > 0 ? Math.round((topic.correct / topic.attempted) * 100) : 0;
                  const tWrong = topic.attempted > 0 ? 100 - tRight : 0;
                  return (
                    <button
                      key={topic.topic}
                      type="button"
                      onClick={() => onStartWeakTopicDrill(topic.topic)}
                      style={{
                        flexGrow: Math.max(1, Math.min(4, Math.ceil(topic.totalQuestions / 8))),
                        flexBasis: '140px',
                      }}
                      className={`text-left rounded-lg border px-2.5 py-2 transition-colors ${getHeatSurfaceClass(
                        topic.tier,
                        topic.proficiency,
                        false,
                      )}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold truncate">{topic.topic}</span>
                        <span className="text-xs font-mono font-bold tabular-nums shrink-0">
                          {topic.proficiency !== null ? topic.proficiency.toFixed(0) : '—'}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 rounded-xs bg-stone-900/10 dark:bg-white/10 overflow-hidden flex">
                        {topic.attempted > 0 && (
                          <>
                            <div className="h-full bg-emerald-500" style={{ width: `${tRight}%` }} />
                            <div className="h-full bg-rose-500" style={{ width: `${tWrong}%` }} />
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
