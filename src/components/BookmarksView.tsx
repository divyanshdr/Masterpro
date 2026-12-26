import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  ImageIcon,
  NotebookPen,
  Play,
  Search,
  Star,
  Stethoscope,
  Trash2,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import {
  McqQuestion,
  SubjectSummary,
  UserAnswerRecord,
} from '../types/fmge.ts';

interface BookmarksViewProps {
  bookmarkedQuestions: McqQuestion[];
  notedQuestions: McqQuestion[];
  flaggedQuestions: McqQuestion[];
  subjects: SubjectSummary[];
  loading: boolean;
  notesByQuestionId: Record<string, string>;
  answersByQuestionId?: Record<string, UserAnswerRecord>;
  onPracticeDeck: (title: string, filtered: McqQuestion[]) => void;
  onRemoveBookmark: (questionId: string) => void;
  onRemoveFlag: (questionId: string) => void;
  onClearNote: (questionId: string) => void;
  onGoToSubjects: () => void;
}

type SavedSectionTab = 'bookmarked' | 'notes' | 'flagged';
type BookmarkSubFilter = 'all' | 'notes' | 'images';

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;

function resolveAssetUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/assets/') || url.startsWith('/src/assets/')) {
    return `.${url}`;
  }
  return url;
}

export const BookmarksView: React.FC<BookmarksViewProps> = ({
  bookmarkedQuestions,
  notedQuestions,
  flaggedQuestions,
  subjects,
  loading,
  notesByQuestionId,
  answersByQuestionId = {},
  onPracticeDeck,
  onRemoveBookmark,
  onRemoveFlag,
  onClearNote,
  onGoToSubjects,
}) => {
  const [sectionTab, setSectionTab] = useState<SavedSectionTab>('bookmarked');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BookmarkSubFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [showAllExplanations, setShowAllExplanations] = useState(true);
  const [toggledIds, setToggledIds] = useState<Record<string, boolean>>({});
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const subjectNameById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s.name])),
    [subjects],
  );

  const sourceList = useMemo(() => {
    if (sectionTab === 'notes') return notedQuestions;
    if (sectionTab === 'flagged') return flaggedQuestions;
    return bookmarkedQuestions;
  }, [sectionTab, bookmarkedQuestions, notedQuestions, flaggedQuestions]);

  const availableSubjectIds = useMemo(() => {
    const ids = new Set<string>();
    for (const q of sourceList) {
      ids.add(q.subjectId);
    }
    return Array.from(ids);
  }, [sourceList]);

  const filteredQuestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sourceList.filter((q) => {
      if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) {
        return false;
      }
      if (sectionTab === 'bookmarked') {
        if (filter === 'notes' && !notesByQuestionId[q.id]) return false;
        if (filter === 'images' && q.hasImage !== true) return false;
      }
      if (!query) return true;
      const subj = (subjectNameById.get(q.subjectId) ?? '').toLowerCase();
      const topic = (q.topic ?? '').toLowerCase();
      const note = (notesByQuestionId[q.id] ?? '').toLowerCase();
      const explanation = (q.explanation ?? '').toLowerCase();
      const correlation = (q.clinicalCorrelation ?? '').toLowerCase();
      const optionsText = q.options.join(' ').toLowerCase();
      return (
        q.question.toLowerCase().includes(query) ||
        subj.includes(query) ||
        topic.includes(query) ||
        note.includes(query) ||
        explanation.includes(query) ||
        correlation.includes(query) ||
        optionsText.includes(query)
      );
    });
  }, [
    sourceList,
    subjectFilter,
    sectionTab,
    filter,
    notesByQuestionId,
    search,
    subjectNameById,
  ]);

  const deckTitle =
    sectionTab === 'notes'
      ? 'My Study Notes Deck'
      : sectionTab === 'flagged'
        ? 'Flagged Review Deck'
        : 'Bookmarked MCQs';

  const handleRemoveItem = (qId: string) => {
    if (sectionTab === 'flagged') {
      onRemoveFlag(qId);
    } else if (sectionTab === 'notes') {
      onClearNote(qId);
    } else {
      onRemoveBookmark(qId);
    }
  };

  const handleToggleAllExplanations = () => {
    setShowAllExplanations((prev) => !prev);
    setToggledIds({});
  };

  const handleToggleSingleCard = (qId: string) => {
    setToggledIds((prev) => ({
      ...prev,
      [qId]: prev[qId] === undefined ? !showAllExplanations : !prev[qId],
    }));
  };

  return (
    <div className="space-y-5 animate-card-enter">
      <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
              Saved Pearls, Notes & Revision Deck
            </h1>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
              Revise every bookmarked question, option breakdown, explanation, and clinical correlation directly below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {filteredQuestions.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleToggleAllExplanations}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] bg-[#FAF9F5] dark:bg-[#11151B] hover:border-blue-500 text-xs font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {showAllExplanations ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      <span>Compact View</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      <span>Show All Explanations</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onPracticeDeck(deckTitle, filteredQuestions)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] hover:from-[#1E40AF] hover:to-[#2563EB] dark:from-blue-600 dark:to-cyan-600 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shadow-sm"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Practice Deck ({filteredQuestions.length})</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Primary Section Tabs: Bookmarked | My Notes | Flagged */}
        <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-tray">
              {(
                [
                  {
                    id: 'bookmarked',
                    label: `Bookmarked (${bookmarkedQuestions.length})`,
                  },
                  {
                    id: 'notes',
                    label: `My Notes (${notedQuestions.length})`,
                  },
                  {
                    id: 'flagged',
                    label: `Flagged (${flaggedQuestions.length})`,
                  },
                ] as Array<{ id: SavedSectionTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSectionTab(tab.id);
                    setSubjectFilter('all');
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    sectionTab === tab.id
                      ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {sectionTab === 'bookmarked' && bookmarkedQuestions.length > 0 && (
              <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-tray">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'notes', label: 'With Notes' },
                    { id: 'images', label: 'Images' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setFilter(sub.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      filter === sub.id
                        ? 'bg-white dark:bg-[#111721] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            )}

            {availableSubjectIds.length > 1 && (
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter saved questions by subject"
                className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
              >
                <option value="all">All Subjects</option>
                {availableSubjectIds.map((id) => (
                  <option key={id} value={id}>
                    {subjectNameById.get(id) ?? id}
                  </option>
                ))}
              </select>
            )}
          </div>

          {sourceList.length > 0 && (
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search questions, explanations, notes..."
                aria-label="Filter saved questions"
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#E4E2DA] dark:border-[#262C36] text-xs sm:text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
              />
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] p-8 text-center text-sm text-stone-500">
          Loading saved questions...
        </div>
      ) : sourceList.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] p-8 text-center space-y-3">
          {sectionTab === 'notes' ? (
            <NotebookPen className="w-7 h-7 text-stone-400 mx-auto" />
          ) : sectionTab === 'flagged' ? (
            <Flag className="w-7 h-7 text-stone-400 mx-auto" />
          ) : (
            <Bookmark className="w-7 h-7 text-stone-400 mx-auto" />
          )}
          <p className="font-display text-base font-bold text-stone-900 dark:text-white">
            {sectionTab === 'notes'
              ? 'No Personal Study Notes Yet'
              : sectionTab === 'flagged'
                ? 'No Flagged Questions Yet'
                : 'No Bookmarked Questions Yet'}
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            {sectionTab === 'notes'
              ? 'Tap Add Note on any MCQ during practice to save custom mnemonics and pearls here.'
              : sectionTab === 'flagged'
                ? 'Tap Flag (or press F) during practice to mark tricky questions for focused re-review.'
                : 'Tap the bookmark icon on any MCQ during practice to revise full questions and explanations here.'}
          </p>
          <button
            type="button"
            onClick={onGoToSubjects}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-sm font-semibold"
          >
            Browse Subjects
          </button>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] p-8 text-center space-y-2">
          <p className="font-display text-base font-bold text-stone-900 dark:text-white">
            No Matching Items
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter('all');
              setSubjectFilter('all');
            }}
            className="text-xs font-semibold text-[#1D4ED8] dark:text-sky-400 hover:underline"
          >
            Reset saved filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((q, index) => {
            const personalNote = notesByQuestionId[q.id];
            const prevAnswer = answersByQuestionId[q.id];
            const isExpanded =
              toggledIds[q.id] !== undefined ? toggledIds[q.id] : showAllExplanations;
            const resolvedImg = resolveAssetUrl(q.imageUrl);
            const reasonLines = (q.explanation || '')
              .split(/\n+/)
              .map((line) => line.trim())
              .filter(Boolean);
            const otherEntries = q.otherOptionsExplained
              ? Object.entries(q.otherOptionsExplained)
              : [];

            return (
              <article
                key={q.id}
                className="glass-card rounded-2xl p-5 sm:p-6 space-y-4"
              >
                {/* Header Metadata & Quick Actions */}
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-[#1D4ED8] dark:text-blue-400 tabular-nums">
                      #{index + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      {subjectNameById.get(q.subjectId) ?? q.subjectId}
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
                        <span
                          className={
                            q.difficulty === 'Easy'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : q.difficulty === 'Hard'
                                ? 'text-rose-700 dark:text-rose-400 font-medium'
                                : 'text-amber-700 dark:text-amber-400 font-medium'
                          }
                        >
                          {q.difficulty}
                        </span>
                      </>
                    )}
                    {q.hasImage && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                          <ImageIcon className="w-3 h-3" />
                          <span>Image</span>
                        </span>
                      </>
                    )}
                    {typeof q.rating === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-700 dark:text-amber-400">
                          <Star className="w-3 h-3 fill-current" />
                          {q.rating.toFixed(1)}
                        </span>
                      </>
                    )}
                    {prevAnswer && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            prevAnswer.isCorrect
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {prevAnswer.isCorrect ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          <span>
                            {prevAnswer.isCorrect ? 'Previously Correct' : 'Previously Missed'}
                          </span>
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0 -mt-1 -mr-1">
                    <button
                      type="button"
                      onClick={() => handleToggleSingleCard(q.id)}
                      className="min-h-[38px] px-2.5 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-1 transition-colors"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Hide Details</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Show Explanation</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(q.id)}
                      aria-label={
                        sectionTab === 'flagged'
                          ? 'Unflag question'
                          : sectionTab === 'notes'
                            ? 'Delete note'
                            : 'Remove bookmark'
                      }
                      className="min-h-[38px] min-w-[38px] rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Clinical Image if Present */}
                {isExpanded && resolvedImg && !failedImages[q.id] && (
                  <figure className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/70 p-2 sm:p-3">
                    <img
                      src={resolvedImg}
                      alt={`Clinical diagram for ${subjectNameById.get(q.subjectId) ?? q.subjectId}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onClick={() => setZoomImageUrl(resolvedImg)}
                      onError={() =>
                        setFailedImages((prev) => ({
                          ...prev,
                          [q.id]: true,
                        }))
                      }
                      className="w-full max-h-72 object-contain mx-auto rounded-lg cursor-zoom-in"
                    />
                    <button
                      type="button"
                      onClick={() => setZoomImageUrl(resolvedImg)}
                      aria-label="Zoom clinical image"
                      className="absolute bottom-3.5 right-3.5 min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs font-medium inline-flex items-center gap-1.5 backdrop-blur-xs hover:bg-slate-900 transition-colors"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>Zoom</span>
                    </button>
                  </figure>
                )}

                {/* Question Stem */}
                <p className="text-sm sm:text-base font-semibold text-stone-900 dark:text-stone-50 leading-relaxed">
                  {q.question}
                </p>

                {/* Options List */}
                {isExpanded ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((optText, optIdx) => {
                      const isCorrect = optIdx === q.correctIndex;
                      const wasWrongPick =
                        prevAnswer !== undefined &&
                        !prevAnswer.isCorrect &&
                        prevAnswer.selectedIndex === optIdx;

                      return (
                        <div
                          key={optIdx}
                          className={`rounded-xl border px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs sm:text-sm ${
                            isCorrect
                              ? 'border-emerald-500/80 bg-emerald-50/75 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
                              : wasWrongPick
                                ? 'border-rose-400/80 bg-rose-50/75 dark:bg-rose-950/30 text-rose-950 dark:text-rose-100'
                                : 'border-[#E4E2DA] dark:border-[#262C36] bg-[#FAF9F5] dark:bg-[#11151B] text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-md text-[11px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                                isCorrect
                                  ? 'bg-emerald-600 text-white'
                                  : wasWrongPick
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-[#ECEAE2] dark:bg-[#1F2530] text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              {OPTION_LABELS[optIdx]}
                            </span>
                            <span className="leading-snug">{optText}</span>
                          </div>
                          {isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          )}
                          {wasWrongPick && (
                            <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                    Answer ({OPTION_LABELS[q.correctIndex]}):{' '}
                    {q.correctAnswerText ?? q.options[q.correctIndex]}
                  </p>
                )}

                {/* Personal Study Note (always visible if set) */}
                {personalNote && (
                  <div className="rounded-xl bg-blue-50/60 dark:bg-blue-950/25 border border-blue-200/80 dark:border-blue-900/50 px-3.5 py-2.5 text-xs sm:text-sm text-stone-800 dark:text-stone-200 flex items-start gap-2">
                    <NotebookPen className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[#1D4ED8] dark:text-sky-400">
                        My Study Note:{' '}
                      </span>
                      <span className="whitespace-pre-line">{personalNote}</span>
                    </div>
                  </div>
                )}

                {/* Full Explanation & Correlations for Revision */}
                {isExpanded && (
                  <div className="pt-3.5 border-t border-[#ECEAE2] dark:border-[#262C36] space-y-3.5">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          Explanation · Correct Answer: {OPTION_LABELS[q.correctIndex]} (
                          {q.correctAnswerText ?? q.options[q.correctIndex]})
                        </span>
                      </p>
                      <div className="space-y-1.5 text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                        {reasonLines.map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                      </div>
                    </div>

                    {q.clinicalCorrelation && (
                      <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/50 p-3.5 space-y-1">
                        <p className="text-xs font-semibold text-[#B45309] dark:text-amber-400 inline-flex items-center gap-1.5">
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>Clinical Correlation</span>
                        </p>
                        <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 leading-relaxed whitespace-pre-line">
                          {q.clinicalCorrelation}
                        </p>
                      </div>
                    )}

                    {q.correlationTable && (
                      <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#1B2029] border border-[#E4E2DA] dark:border-[#262C36] p-3.5 space-y-1">
                        <p className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                          High-Yield Correlation
                        </p>
                        <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                          {q.correlationTable}
                        </p>
                      </div>
                    )}

                    {otherEntries.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Why Other Options Are Incorrect
                        </p>
                        <div className="divide-y divide-slate-200/75 dark:divide-white/10 rounded-xl glass-inset overflow-hidden">
                          {otherEntries.map(([optKey, text]) => (
                            <div
                              key={optKey}
                              className="px-3 py-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed grid grid-cols-[1.5rem_1fr] gap-2 items-start"
                            >
                              <span className="w-5 h-5 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-800 dark:text-slate-200 font-mono font-bold text-[10px] uppercase flex items-center justify-center mt-0.5">
                                {optKey}
                              </span>
                              <span>{text}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(q.reference || q.note) && (
                      <div className="pt-2 border-t border-[#ECEAE2] dark:border-[#262C36] space-y-1 text-xs text-stone-500 dark:text-stone-400">
                        {q.reference && (
                          <p className="inline-flex items-center gap-1.5 font-mono">
                            <BookOpenCheck className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400 shrink-0" />
                            <span>{q.reference}</span>
                          </p>
                        )}
                        {q.note && (
                          <p className="italic text-stone-500 dark:text-stone-400">
                            Note: {q.note}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox for Clinical Images */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Clinical image zoom"
          onClick={() => setZoomImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImageUrl(null)}
            aria-label="Close image zoom"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImageUrl}
            alt="Zoomed clinical diagram"
            decoding="async"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] object-contain rounded-xl bg-white p-2 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
