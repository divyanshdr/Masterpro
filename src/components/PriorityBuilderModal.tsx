import React, { useEffect, useMemo, useState } from 'react';
import {
  BrainCircuit,
  ImageIcon,
  Layers,
  Play,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  McqQuestion,
  PriorityBuilderConfig,
  PriorityFocusMode,
  QuestionDifficulty,
  StudyProgressState,
  SubjectSummary,
} from '../types/fmge.ts';
import { buildPriorityQuestionSet } from '../services/priorityEngine.ts';
import { AdaptiveCacheState } from '../services/adaptiveEngine.ts';

interface PriorityBuilderModalProps {
  open: boolean;
  onClose: () => void;
  subjects: SubjectSummary[];
  allQuestions: McqQuestion[];
  loadingBank: boolean;
  progress: StudyProgressState;
  adaptiveCache?: AdaptiveCacheState;
  onLaunchSet: (title: string, subtitle: string, questions: McqQuestion[]) => void;
}

const FOCUS_OPTIONS: Array<{
  id: PriorityFocusMode;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'adaptive_smart',
    label: 'Adaptive Smart (Equations)',
    desc: 'Weighted by forgetting curve, Bayesian topic weakness, lapses & exam marks',
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    id: 'mistakes_only',
    label: 'Remembered Mistakes',
    desc: 'Re-test questions you missed earlier in fresh random order',
    icon: <BrainCircuit className="w-4 h-4" />,
  },
  {
    id: 'mistakes_random_mix',
    label: 'Mistakes + Random Mix',
    desc: '55% past mistakes mixed randomly with fresh high-yield MCQs',
    icon: <Shuffle className="w-4 h-4" />,
  },
  {
    id: 'weak_topics_first',
    label: 'Weak Topics First',
    desc: 'Ranks systems by lowest accuracy & most errors first',
    icon: <SlidersHorizontal className="w-4 h-4" />,
  },
  {
    id: 'unseen_first',
    label: 'Unseen Priority',
    desc: 'Fresh questions you have never attempted before',
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    id: 'top_rated',
    label: 'Top Rated Yield',
    desc: 'Highest-rated MCQs across selected systems',
    icon: <Star className="w-4 h-4" />,
  },
  {
    id: 'custom_priority',
    label: 'Custom System & Difficulty',
    desc: 'Exact combination of body system, difficulty, and image filter',
    icon: <Layers className="w-4 h-4" />,
  },
];

const DIFFICULTIES: QuestionDifficulty[] = ['Easy', 'Medium', 'Hard'];
const COUNT_PRESETS = [10, 15, 25, 50, 100, 0] as const;

export const PriorityBuilderModal: React.FC<PriorityBuilderModalProps> = ({
  open,
  onClose,
  subjects,
  allQuestions,
  loadingBank,
  progress,
  adaptiveCache,
  onLaunchSet,
}) => {
  const [focusMode, setFocusMode] = useState<PriorityFocusMode>('adaptive_smart');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState<QuestionDifficulty[]>([]);
  const [imageOnly, setImageOnly] = useState(false);
  const [includeReworkedMistakes, setIncludeReworkedMistakes] = useState(true);
  const [shuffle, setShuffle] = useState(true);
  const [questionLimit, setQuestionLimit] = useState<number>(20);

  const availableTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of allQuestions) {
      if (selectedSubjects.length > 0 && !selectedSubjects.includes(q.subjectId)) {
        continue;
      }
      if (q.topic) {
        counts.set(q.topic, (counts.get(q.topic) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([topic, count]) => ({ topic, count }));
  }, [allQuestions, selectedSubjects]);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => s.questionCount > 0),
    [subjects],
  );

  const config: PriorityBuilderConfig = useMemo(
    () => ({
      focusMode,
      subjectIds: selectedSubjects,
      topics: selectedTopics,
      difficulties: selectedDifficulties,
      imageOnly,
      includeReworkedMistakes,
      shuffle,
      questionLimit,
    }),
    [
      focusMode,
      selectedSubjects,
      selectedTopics,
      selectedDifficulties,
      imageOnly,
      includeReworkedMistakes,
      shuffle,
      questionLimit,
    ],
  );

  const previewResult = useMemo(
    () => buildPriorityQuestionSet(allQuestions, progress, config, adaptiveCache),
    [allQuestions, progress, config, adaptiveCache],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleItem = <T extends string>(list: T[], value: T, setter: (v: T[]) => void) => {
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  };

  const handleLaunch = () => {
    if (previewResult.questions.length === 0) return;
    onLaunchSet(previewResult.label, previewResult.rationale, previewResult.questions);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Priority MCQ Set Builder"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl glass-modal overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#ECEAE2] dark:border-[#262C36] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
              Priority MCQ Set Builder
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Generate tailored question sets by mistake memory, body system, difficulty, and image spotters.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close priority builder"
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl flex items-center justify-center text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loadingBank ? (
            <div className="py-12 text-center text-sm text-stone-500 dark:text-stone-400">
              Loading full question bank index...
            </div>
          ) : (
            <>
              {/* Step 1: Priority Logic */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  1. Priority Strategy
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FOCUS_OPTIONS.map((opt) => {
                    const active = focusMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFocusMode(opt.id)}
                        className={`min-h-[56px] p-3 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                          active
                            ? 'border-[#1D4ED8] dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 text-stone-900 dark:text-white'
                            : 'border-[#E4E2DA] dark:border-[#262C36] hover:border-stone-400 dark:hover:border-stone-600 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 shrink-0 ${
                            active
                              ? 'text-[#1D4ED8] dark:text-blue-400'
                              : 'text-stone-400 dark:text-stone-500'
                          }`}
                        >
                          {opt.icon}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold">{opt.label}</p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug mt-0.5">
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Difficulty Filter */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                    2. Difficulty Level
                  </p>
                  {selectedDifficulties.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedDifficulties([])}
                      className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400"
                    >
                      All levels
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {DIFFICULTIES.map((diff) => {
                    const active = selectedDifficulties.includes(diff);
                    return (
                      <button
                        key={diff}
                        type="button"
                        onClick={() =>
                          toggleItem(selectedDifficulties, diff, setSelectedDifficulties)
                        }
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                          active
                            ? 'border-[#1D4ED8] dark:border-blue-500 bg-[#1E3A8A] dark:bg-blue-600 text-white'
                            : 'border-[#E4E2DA] dark:border-[#262C36] bg-[#FAF9F5] dark:bg-[#1B212B] text-stone-700 dark:text-stone-200 hover:border-stone-400'
                        }`}
                      >
                        {diff}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Subject Scope */}
              {activeSubjects.length > 1 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                      3. Subjects ({selectedSubjects.length === 0 ? 'All' : selectedSubjects.length})
                    </p>
                    {selectedSubjects.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedSubjects([])}
                        className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto pr-1">
                    {activeSubjects.map((s) => {
                      const active = selectedSubjects.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            toggleItem(selectedSubjects, s.id, setSelectedSubjects)
                          }
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#1D4ED8] dark:border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-blue-300'
                              : 'border-[#E4E2DA] dark:border-[#262C36] text-stone-700 dark:text-stone-300 hover:border-stone-400'
                          }`}
                        >
                          {s.shortName} ({s.questionCount})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 4: Body System / Topic Priority */}
              {availableTopics.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                      4. System / Topic Priority ({selectedTopics.length === 0 ? 'All' : selectedTopics.length})
                    </p>
                    {selectedTopics.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTopics([])}
                        className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
                    {availableTopics.map(({ topic, count }) => {
                      const active = selectedTopics.includes(topic);
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => toggleItem(selectedTopics, topic, setSelectedTopics)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#1D4ED8] dark:border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-blue-300'
                              : 'border-[#E4E2DA] dark:border-[#262C36] text-stone-700 dark:text-stone-300 hover:border-stone-400'
                          }`}
                        >
                          <span>{topic}</span>
                          <span className="ml-1.5 font-mono tabular-nums opacity-70">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 5: Options & Set Length */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#ECEAE2] dark:border-[#262C36]">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                    Question Count
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {COUNT_PRESETS.map((count) => {
                      const active = questionLimit === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setQuestionLimit(count)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold tabular-nums transition-colors ${
                            active
                              ? 'border-[#1D4ED8] dark:border-blue-500 bg-[#1E3A8A] dark:bg-blue-600 text-white'
                              : 'border-[#E4E2DA] dark:border-[#262C36] text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {count === 0 ? 'All' : count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                    Modifiers
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setImageOnly((v) => !v)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        imageOnly
                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300'
                          : 'border-[#E4E2DA] dark:border-[#262C36] text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Image Spotters Only</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShuffle((v) => !v)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        shuffle
                          ? 'border-[#1D4ED8] dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-blue-300'
                          : 'border-[#E4E2DA] dark:border-[#262C36] text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Randomize</span>
                    </button>

                    {focusMode === 'mistakes_only' && (
                      <button
                        type="button"
                        onClick={() => setIncludeReworkedMistakes((v) => !v)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                          includeReworkedMistakes
                            ? 'border-[#1D4ED8] dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-blue-300'
                            : 'border-[#E4E2DA] dark:border-[#262C36] text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        <BrainCircuit className="w-3.5 h-3.5" />
                        <span>Include Re-Worked Mistakes</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Launch Bar */}
        <div className="px-5 py-4 border-t border-[#ECEAE2] dark:border-[#262C36] bg-[#FAF9F5] dark:bg-[#11151B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-stone-600 dark:text-stone-300">
            <span className="font-semibold text-stone-900 dark:text-white font-mono tabular-nums">
              {previewResult.questions.length} MCQs
            </span>
            <span aria-hidden="true"> · </span>
            <span>{previewResult.rationale}</span>
          </div>

          <button
            type="button"
            onClick={handleLaunch}
            disabled={loadingBank || previewResult.questions.length === 0}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40 transition-colors shrink-0"
          >
            <Play className="w-4 h-4" />
            <span>Start Priority Set</span>
          </button>
        </div>
      </div>
    </div>
  );
};
