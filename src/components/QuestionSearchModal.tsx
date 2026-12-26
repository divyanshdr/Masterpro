import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ImageIcon,
  Play,
  Search,
  X,
} from 'lucide-react';
import {
  McqQuestion,
  QuestionDifficulty,
  SubjectSummary,
} from '../types/fmge.ts';

interface QuestionSearchModalProps {
  open: boolean;
  onClose: () => void;
  subjects: SubjectSummary[];
  allQuestions: McqQuestion[];
  loadingBank: boolean;
  onLaunchQuestions: (title: string, subtitle: string, questions: McqQuestion[]) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuestionSearchModal: React.FC<QuestionSearchModalProps> = ({
  open,
  onClose,
  subjects,
  allQuestions,
  loadingBank,
  onLaunchQuestions,
}) => {
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | QuestionDifficulty>('All');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const subjectNameById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s.name])),
    [subjects],
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allQuestions.filter((item) => {
      if (subjectFilter !== 'all' && item.subjectId !== subjectFilter) return false;
      if (
        difficultyFilter !== 'All' &&
        (item.difficulty ?? 'Medium') !== difficultyFilter
      ) {
        return false;
      }
      if (!q) return true;
      const subj = (subjectNameById.get(item.subjectId) ?? item.subject ?? '').toLowerCase();
      return (
        item.question.toLowerCase().includes(q) ||
        (item.topic ?? '').toLowerCase().includes(q) ||
        subj.includes(q) ||
        (item.explanation ?? '').toLowerCase().includes(q) ||
        (item.clinicalCorrelation ?? '').toLowerCase().includes(q) ||
        (item.reference ?? '').toLowerCase().includes(q)
      );
    });
  }, [allQuestions, query, subjectFilter, difficultyFilter, subjectNameById]);

  if (!open) return null;

  const displayed = matches.slice(0, 40);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Search Question Bank"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl glass-modal overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#ECEAE2] dark:border-[#262C36] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-stone-900 dark:text-white inline-flex items-center gap-2">
              <Search className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
              <span>Search All High-Yield MCQs</span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 font-mono tabular-nums">
              {loadingBank
                ? 'Loading full question bank...'
                : `${allQuestions.length} MCQs indexed across 19 subjects`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close MCQ search"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-[#F4F2EA] dark:hover:bg-[#1F2530]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="p-4 border-b border-[#ECEAE2] dark:border-[#262C36] bg-[#FAF9F5] dark:bg-[#11151B] space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search clinical keywords, nerves, reflexes, pathology, references..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#2E3542] text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter search by subject"
                className="min-h-[36px] px-3 py-1 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-medium text-stone-800 dark:text-stone-200 focus:outline-none"
              >
                <option value="all">All Subjects</option>
                {subjects
                  .filter((s) => s.questionCount > 0)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.questionCount})
                    </option>
                  ))}
              </select>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEAE2] dark:bg-[#1B212B]">
                {(['All', 'Easy', 'Medium', 'Hard'] as const).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setDifficultyFilter(diff)}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium transition-colors ${
                      difficultyFilter === diff
                        ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>

            {matches.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const deck = matches.slice(0, 50);
                  onLaunchQuestions(
                    query.trim() ? `Search: "${query.trim()}"` : 'Filtered MCQ Set',
                    `${deck.length} Matching MCQs`,
                    deck,
                  );
                  onClose();
                }}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Practice Matches ({Math.min(matches.length, 50)})</span>
              </button>
            )}
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loadingBank ? (
            <p className="py-10 text-center text-sm text-stone-500">
              Indexing full MCQ bank...
            </p>
          ) : matches.length === 0 ? (
            <p className="py-10 text-center text-sm text-stone-500 dark:text-stone-400">
              No MCQs matched your query. Try another clinical term or clear filters.
            </p>
          ) : (
            <>
              <p className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400 px-1">
                Showing {displayed.length} of {matches.length} matching MCQs
              </p>
              {displayed.map((q) => {
                const isRevealed = Boolean(revealedIds[q.id]);
                const subjLabel = subjectNameById.get(q.subjectId) ?? q.subject ?? q.subjectId;
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#E4E2DA] dark:border-[#262C36] bg-white dark:bg-[#11151B] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#1D4ED8] dark:text-sky-400">
                          {subjLabel}
                        </span>
                        {q.topic && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{q.topic}</span>
                          </>
                        )}
                        {q.difficulty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{q.difficulty}</span>
                          </>
                        )}
                        {q.hasImage && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                              <ImageIcon className="w-3 h-3" />
                              <span>Image</span>
                            </span>
                          </>
                        )}
                      </p>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => ({
                              ...prev,
                              [q.id]: !prev[q.id],
                            }))
                          }
                          className="min-h-[30px] px-2.5 rounded-lg border border-[#E4E2DA] dark:border-[#2E3542] text-[11px] font-medium text-stone-700 dark:text-stone-300 inline-flex items-center gap-1 hover:bg-[#FAF9F5] dark:hover:bg-[#1D232C]"
                        >
                          {isRevealed ? (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" />
                              <span>Answer</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onLaunchQuestions(
                              `${subjLabel} · Focused Q`,
                              q.topic ?? 'Focused Question Drill',
                              [q, ...matches.filter((m) => m.id !== q.id).slice(0, 19)],
                            );
                            onClose();
                          }}
                          className="min-h-[30px] px-2.5 rounded-lg bg-[#F4F2EA] dark:bg-[#1F2530] hover:bg-[#EAE7DC] dark:hover:bg-[#28303E] text-[11px] font-semibold text-[#1D4ED8] dark:text-sky-400 inline-flex items-center gap-1"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Practice</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-sm font-medium text-stone-900 dark:text-stone-100 leading-snug">
                      {q.question}
                    </p>

                    {isRevealed && (
                      <div className="pt-2 border-t border-[#ECEAE2] dark:border-[#262C36] space-y-1.5 text-xs animate-panel-reveal">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {OPTION_LETTERS[q.correctIndex]}.{' '}
                            {q.correctAnswerText ?? q.options[q.correctIndex]}
                          </span>
                        </p>
                        {q.explanation && (
                          <p className="text-stone-600 dark:text-stone-400 leading-relaxed">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
