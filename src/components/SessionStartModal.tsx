import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Layers,
  Lock,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { QuestionDifficulty, SubjectSummary } from '../types/fmge.ts';
import { SubjectIcon, getSubjectAccentStyle } from './SubjectIcon.tsx';

export interface SessionLaunchConfig {
  mode: 'auto' | 'locked';
  difficulty: 'All' | QuestionDifficulty;
  topic: string;
  questionType: 'all' | 'text' | 'image';
  order: 'random' | 'sequential';
  limit: number | 'all';
}

interface SessionStartModalProps {
  subject: SubjectSummary | null;
  onClose: () => void;
  onStart: (subject: SubjectSummary, config: SessionLaunchConfig) => void;
}

const DIFFICULTIES: Array<'All' | QuestionDifficulty> = ['All', 'Easy', 'Medium', 'Hard'];

export const SessionStartModal: React.FC<SessionStartModalProps> = ({
  subject,
  onClose,
  onStart,
}) => {
  const [difficulty, setDifficulty] = useState<'All' | QuestionDifficulty>('All');
  const [topic, setTopic] = useState<string>('All');
  const [questionType, setQuestionType] = useState<'all' | 'text' | 'image'>('all');
  const [order, setOrder] = useState<'random' | 'sequential'>('random');
  const [limit, setLimit] = useState<number | 'all'>('all');
  const [showCustomFilters, setShowCustomFilters] = useState(false);

  useEffect(() => {
    if (!subject) return;
    setDifficulty('All');
    setTopic('All');
    setQuestionType('all');
    setOrder('random');
    setLimit(subject.questionCount > 80 ? 50 : 'all');
    setShowCustomFilters(false);
  }, [subject]);

  useEffect(() => {
    if (!subject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subject, onClose]);

  if (!subject) return null;

  const hasExplicitFilter =
    difficulty !== 'All' ||
    topic !== 'All' ||
    questionType !== 'all' ||
    order === 'sequential';

  const mode: 'auto' | 'locked' = hasExplicitFilter ? 'locked' : 'auto';
  const accent = getSubjectAccentStyle(subject.iconKey, subject.phase);
  const dc = subject.difficultyCounts ?? { Easy: 0, Medium: 0, Hard: 0 };
  const topics = subject.topics ?? [];
  const hasImages = true;

  const sizeOptions: Array<{ label: string; value: number | 'all' }> = [
    ...(subject.questionCount > 15 ? [{ label: '15', value: 15 }] : []),
    ...(subject.questionCount > 25 ? [{ label: '25', value: 25 }] : []),
    ...(subject.questionCount > 50 ? [{ label: '50', value: 50 }] : []),
    ...(subject.questionCount > 100 ? [{ label: '100', value: 100 }] : []),
    { label: `All (${subject.questionCount})`, value: 'all' },
  ];

  const handleLaunch = () => {
    onStart(subject, {
      mode,
      difficulty,
      topic,
      questionType,
      order,
      limit,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Configure ${subject.name} practice session`}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl glass-modal overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Colored Top Accent Strip */}
        <div className={`h-1.5 w-full bg-gradient-to-r ${accent.barGradient}`} />

        <div className="p-5 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 bg-gradient-to-br ${accent.medallion}`}
              >
                <SubjectIcon iconKey={subject.iconKey} className="w-6 h-6 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  {subject.phase} · {subject.weightageMarks} Marks
                </p>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-stone-900 dark:text-white truncate">
                  {subject.name}
                </h2>
                <p className="text-xs font-mono tabular-nums text-stone-600 dark:text-stone-400">
                  {subject.questionCount} MCQs · {dc.Easy} Easy · {dc.Medium} Med · {dc.Hard} Hard
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close session filter dialog"
              className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 rounded-xl flex items-center justify-center text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Question Set Size Selector (Supports Full Set) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                <span>Set Size</span>
              </span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400">
                Load subset or entire bank
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {sizeOptions.map((opt) => {
                const active = limit === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setLimit(opt.value)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-mono font-semibold tabular-nums transition-all duration-150 ${
                      active
                        ? 'bg-[#1E3A8A] dark:bg-blue-600 text-white shadow-sm'
                        : 'bg-[#F4F2EA] dark:bg-[#1F2530] text-stone-700 dark:text-stone-300 hover:bg-[#EAE7DC] dark:hover:bg-[#272F3C]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter Mode Toggle: Default Auto Random vs Custom Locked Filter */}
          <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {hasExplicitFilter ? (
                  <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                ) : (
                  <Shuffle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-white">
                    {hasExplicitFilter
                      ? 'Locked Custom Filter Active'
                      : 'Random Mode (Default)'}
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {hasExplicitFilter
                      ? 'Only questions matching your selected criteria will load.'
                      : 'Starts randomized so question flow stays fresh and unpredictable.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowCustomFilters((v) => !v)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E4E2DA] dark:border-[#2E3542] bg-white dark:bg-[#161B22] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-[#1D4ED8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showCustomFilters ? 'Hide Filters' : 'Lock Filter'}</span>
              </button>
            </div>

            {showCustomFilters && (
              <div className="pt-3 border-t border-[#E4E2DA] dark:border-[#262C36] space-y-3.5 animate-panel-reveal">
                {/* Difficulty */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                    Difficulty Level
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DIFFICULTIES.map((diff) => {
                      const active = difficulty === diff;
                      const count = diff === 'All' ? subject.questionCount : dc[diff];
                      return (
                        <button
                          key={diff}
                          type="button"
                          disabled={diff !== 'All' && count === 0}
                          onClick={() => setDifficulty(diff)}
                          className={`min-h-[36px] px-2 rounded-lg text-xs font-medium transition-colors disabled:opacity-35 ${
                            active
                              ? 'bg-[#1E3A8A] dark:bg-blue-600 text-white'
                              : 'bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#2E3542] text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {diff}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* System / Topic */}
                {topics.length > 0 && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="session-topic-select"
                      className="text-[11px] font-semibold text-stone-600 dark:text-stone-400"
                    >
                      System / Topic Focus
                    </label>
                    <select
                      id="session-topic-select"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#2E3542] text-xs sm:text-sm text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
                    >
                      <option value="All">All Systems & Topics</option>
                      {topics.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Order + Type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                      Question Order
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOrder('random')}
                        className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors ${
                          order === 'random'
                            ? 'bg-[#1E3A8A] dark:bg-blue-600 text-white'
                            : 'bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#2E3542] text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        Random
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrder('sequential')}
                        className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors ${
                          order === 'sequential'
                            ? 'bg-[#1E3A8A] dark:bg-blue-600 text-white'
                            : 'bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#2E3542] text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        Sequential
                      </button>
                    </div>
                  </div>

                  {hasImages && (
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                        Format Filter
                      </label>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'text', label: 'Text' },
                            { id: 'image', label: 'Image' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setQuestionType(t.id)}
                            className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors ${
                              questionType === t.id
                                ? 'bg-[#1E3A8A] dark:bg-blue-600 text-white'
                                : 'bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#2E3542] text-stone-700 dark:text-stone-300'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {hasExplicitFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setDifficulty('All');
                      setTopic('All');
                      setQuestionType('all');
                      setOrder('random');
                    }}
                    className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline"
                  >
                    Reset to Default Random Mode
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Primary Launch Button */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-sm font-medium text-stone-700 dark:text-stone-300 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleLaunch}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] hover:from-[#1E40AF] hover:to-[#2563EB] dark:from-blue-600 dark:to-cyan-600 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-md shadow-blue-900/15 transition-all button-press"
            >
              <span>
                {limit === 'all'
                  ? hasExplicitFilter
                    ? 'Start All Matching'
                    : `Start Full Set (${subject.questionCount})`
                  : hasExplicitFilter
                    ? `Start up to ${limit} Matching`
                    : `Start ${limit} MCQs`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
