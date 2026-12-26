import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Baby,
  Bone,
  Bookmark,
  BookOpen,
  Brain,
  BrainCircuit,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Ear,
  Eye,
  FlaskConical,
  ImageIcon,
  Layers,
  Microscope,
  Pill,
  Play,
  RotateCcw,
  Scale,
  Scan,
  Scissors,
  Search,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Smile,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { McqQuestion, StudyMode, StudyProgressState } from '../types/fmge.ts';
import {
  LADDER_SUBJECTS,
  LadderDataset,
  LadderLessonSummary,
  LadderRegionSummary,
  LadderSubjectId,
  getCachedLadderDatasets,
  loadAllLadderDatasets,
  loadLadderSubjectDataset,
} from '../services/ladderBank.ts';

interface LadderQbankViewProps {
  progress: StudyProgressState;
  studyMode: StudyMode;
  onChangeStudyMode: (mode: StudyMode) => void;
  activeSession: {
    title: string;
    subtitle: string;
    subjectId: string;
    questionCount: number;
  } | null;
  onResumeActiveSession: () => void;
  onLaunchSession: (config: {
    subjectId: LadderSubjectId;
    title: string;
    subtitle: string;
    questions: McqQuestion[];
    mode: StudyMode;
    targetDurationMinutes?: number;
  }) => void;
  onResetSubjectProgress: (subjectId: LadderSubjectId) => void;
  onResetProgress: () => void;
  initialSubjectId?: LadderSubjectId | null;
  onConsumeInitialSubjectId?: () => void;
}

type LessonTypeFilter = 'all' | 'concept' | 'pyq';
type QuestionTypeFilter = 'all' | 'text' | 'image';
type SessionLimit = 15 | 25 | 50 | 100 | 'all';

const SESSION_LIMITS: Array<{ value: SessionLimit; label: string }> = [
  { value: 15, label: '15' },
  { value: 25, label: '25' },
  { value: 50, label: '50' },
  { value: 100, label: '100' },
  { value: 'all', label: 'All' },
];

const MODE_OPTIONS: Array<{ id: StudyMode; label: string }> = [
  { id: 'tutor', label: 'Instant' },
  { id: 'submit', label: 'Submit' },
  { id: 'exam', label: 'Exam' },
];

function shuffleQuestions(list: McqQuestion[]): McqQuestion[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function finalizeDeck(
  pool: McqQuestion[],
  limit: SessionLimit,
  shuffle: boolean,
): McqQuestion[] {
  const ordered = shuffle ? shuffleQuestions(pool) : [...pool];
  return limit === 'all' ? ordered : ordered.slice(0, limit);
}

function SubjectIcon({ subjectId, className }: { subjectId: LadderSubjectId; className?: string }) {
  if (subjectId === 'ladder-biochem') {
    return <FlaskConical className={className} />;
  }
  if (subjectId === 'ladder-physiology') {
    return <Activity className={className} />;
  }
  if (subjectId === 'ladder-pharmacology') {
    return <Pill className={className} />;
  }
  if (subjectId === 'ladder-microbiology') {
    return <Bug className={className} />;
  }
  if (subjectId === 'ladder-forensic-medicine') {
    return <Scale className={className} />;
  }
  if (subjectId === 'ladder-psychiatry') {
    return <Brain className={className} />;
  }
  if (subjectId === 'ladder-radiology') {
    return <Scan className={className} />;
  }
  if (subjectId === 'ladder-obg') {
    return <Baby className={className} />;
  }
  if (subjectId === 'ladder-ophthalmology') {
    return <Eye className={className} />;
  }
  if (subjectId === 'ladder-pathology') {
    return <Microscope className={className} />;
  }
  if (subjectId === 'ladder-psm') {
    return <ShieldCheck className={className} />;
  }
  if (subjectId === 'ladder-medicine') {
    return <Stethoscope className={className} />;
  }
  if (subjectId === 'ladder-pediatrics') {
    return <Smile className={className} />;
  }
  if (subjectId === 'ladder-ent') {
    return <Ear className={className} />;
  }
  if (subjectId === 'ladder-ortho') {
    return <Bone className={className} />;
  }
  if (subjectId === 'ladder-surgery') {
    return <Scissors className={className} />;
  }
  return <Stethoscope className={className} />;
}

export function LadderQbankView({
  progress,
  studyMode,
  onChangeStudyMode,
  activeSession,
  onResumeActiveSession,
  onLaunchSession,
  onResetSubjectProgress,
  onResetProgress,
  initialSubjectId,
  onConsumeInitialSubjectId,
}: LadderQbankViewProps) {
  const [datasets, setDatasets] = useState<LadderDataset[]>(() => getCachedLadderDatasets());
  const [loading, setLoading] = useState(false);
  const [loadingSubjectId, setLoadingSubjectId] = useState<LadderSubjectId | null>(null);
  const [loadingAllProgress, setLoadingAllProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Main hierarchy: Subject (null = Main Subjects overview) -> Topic sub-sections -> Lessons
  const [selectedSubjectId, setSelectedSubjectId] = useState<LadderSubjectId | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<string>('All');
  const [collapsedTopics, setCollapsedTopics] = useState<Record<string, boolean>>({});
  const [lessonFilter, setLessonFilter] = useState<LessonTypeFilter>('all');
  const [questionTypeFilter, setQuestionTypeFilter] = useState<QuestionTypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionLimit, setSessionLimit] = useState<SessionLimit>('all');
  const [shuffleOrder, setShuffleOrder] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const upsertDataset = (loaded: LadderDataset) => {
    setDatasets((prev) => {
      const idx = prev.findIndex((d) => d.subjectId === loaded.subjectId);
      if (idx === -1) {
        const orderIndex = new Map(LADDER_SUBJECTS.map((s, i) => [s.id, i]));
        return [...prev, loaded].sort(
          (a, b) => (orderIndex.get(a.subjectId) ?? 0) - (orderIndex.get(b.subjectId) ?? 0),
        );
      }
      const next = [...prev];
      next[idx] = loaded;
      return next;
    });
  };

  const ensureSubjectLoaded = async (
    id: LadderSubjectId,
  ): Promise<LadderDataset | null> => {
    const existing = datasets.find((d) => d.subjectId === id);
    if (existing) return existing;
    setLoadingSubjectId(id);
    setError(null);
    try {
      const loaded = await loadLadderSubjectDataset(id);
      upsertDataset(loaded);
      return loaded;
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load the selected Ladder Qbank subject.',
      );
      return null;
    } finally {
      setLoadingSubjectId(null);
    }
  };

  const handleLoadAllSequential = () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    setLoadingAllProgress({ loaded: 0, total: LADDER_SUBJECTS.length });
    void loadAllLadderDatasets((loaded, total) => {
      setLoadingAllProgress({ loaded, total });
      setDatasets(getCachedLadderDatasets());
    })
      .then((all) => {
        setDatasets(all);
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load all Ladder Qbank subject files.',
        );
      })
      .finally(() => {
        setLoading(false);
        setLoadingAllProgress(null);
      });
  };

  useEffect(() => {
    if (initialSubjectId) {
      setSelectedSubjectId(initialSubjectId);
      setSelectedTopic('All');
      setSearchQuery('');
      onConsumeInitialSubjectId?.();
      void ensureSubjectLoaded(initialSubjectId);
    }
  }, [initialSubjectId, onConsumeInitialSubjectId]);

  const datasetBySubject = useMemo(() => {
    const map = new Map<LadderSubjectId, LadderDataset>();
    for (const ds of datasets) {
      map.set(ds.subjectId, ds);
    }
    return map;
  }, [datasets]);

  const activeDataset = selectedSubjectId ? (datasetBySubject.get(selectedSubjectId) ?? null) : null;

  const getProgressCounts = (ids: string[]) => {
    let attempted = 0;
    let correct = 0;
    for (const id of ids) {
      const ans = progress.answersByQuestionId[id];
      if (ans) {
        attempted += 1;
        if (ans.isCorrect) correct += 1;
      }
    }
    return {
      attempted,
      correct,
      pct: ids.length > 0 ? Math.round((attempted / ids.length) * 100) : 0,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
    };
  };

  // Global stats across all Ladder subjects
  const overviewStats = useMemo(() => {
    const allIds = datasets.flatMap((ds) => ds.keyedQuestions.map((q) => q.id));
    const allIdSet = new Set(allIds);
    const counts = getProgressCounts(allIds);
    const totalPyqs = datasets.reduce((acc, ds) => acc + ds.pyqKeyedCount, 0);
    const totalCroppedImages = datasets.reduce((acc, ds) => acc + ds.croppedImageKeyedCount, 0);
    const missedActive = Object.values(progress.mistakesByQuestionId).filter(
      (m) => !m.mastered && allIdSet.has(m.questionId),
    ).length;
    const bookmarkedCount = progress.bookmarkedIds.filter((id) => allIdSet.has(id)).length;
    return {
      totalQuestions: allIds.length,
      totalTopics: datasets.reduce((acc, ds) => acc + ds.regions.length, 0),
      totalLessons: datasets.reduce((acc, ds) => acc + ds.lessons.length, 0),
      totalPyqs,
      totalCroppedImages,
      missedActive,
      bookmarkedCount,
      ...counts,
    };
  }, [datasets, progress]);

  // Active subject lookup maps
  const questionById = useMemo(() => {
    const map = new Map<string, McqQuestion>();
    if (!activeDataset) return map;
    for (const q of activeDataset.keyedQuestions) {
      map.set(q.id, q);
    }
    return map;
  }, [activeDataset]);

  const lessonByNum = useMemo(() => {
    const map = new Map<number, LadderLessonSummary>();
    if (!activeDataset) return map;
    for (const l of activeDataset.lessons) {
      map.set(l.lessonNumber, l);
    }
    return map;
  }, [activeDataset]);

  const recordById = useMemo(() => {
    const map = new Map<
      string,
      { lessonNumber: number; isPYQ: boolean; region: string; hasImageReference: boolean; hasCroppedImage: boolean }
    >();
    if (!activeDataset) return map;
    for (const r of activeDataset.records) {
      map.set(r.id, {
        lessonNumber: r.lessonNumber,
        isPYQ: r.isPYQ,
        region: r.region,
        hasImageReference: r.hasImageReference,
        hasCroppedImage: r.hasCroppedImage,
      });
    }
    return map;
  }, [activeDataset]);

  const subjectStats = useMemo(() => {
    if (!activeDataset) {
      return {
        attempted: 0,
        correct: 0,
        pct: 0,
        accuracy: 0,
        missedActive: 0,
        bookmarkedCount: 0,
      };
    }
    const ids = activeDataset.keyedQuestions.map((q) => q.id);
    const counts = getProgressCounts(ids);
    const missedActive = Object.values(progress.mistakesByQuestionId).filter(
      (m) => !m.mastered && questionById.has(m.questionId),
    ).length;
    const bookmarkedCount = progress.bookmarkedIds.filter((id) => questionById.has(id)).length;
    return { ...counts, missedActive, bookmarkedCount };
  }, [activeDataset, progress, questionById]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredQuestions = useMemo(() => {
    if (!activeDataset) return [];
    return activeDataset.keyedQuestions.filter((q) => {
      const meta = recordById.get(q.id);
      if (!meta) return false;
      if (selectedTopic !== 'All' && meta.region !== selectedTopic) return false;
      if (lessonFilter === 'pyq' && !meta.isPYQ) return false;
      if (lessonFilter === 'concept' && meta.isPYQ) return false;
      if (questionTypeFilter === 'text' && meta.hasImageReference) return false;
      if (questionTypeFilter === 'image' && !meta.hasImageReference) return false;
      if (normalizedQuery) {
        const lesson = lessonByNum.get(meta.lessonNumber);
        const haystack = `${meta.region} ${lesson?.title ?? ''} ${q.question} ${q.options.join(' ')}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [
    activeDataset,
    recordById,
    selectedTopic,
    lessonFilter,
    questionTypeFilter,
    normalizedQuery,
    lessonByNum,
  ]);

  const filteredLessons = useMemo(() => {
    if (!activeDataset) return [];
    const matchingLessonNumsFromQuery = new Set<number>();
    if (normalizedQuery) {
      for (const q of filteredQuestions) {
        const meta = recordById.get(q.id);
        if (meta) matchingLessonNumsFromQuery.add(meta.lessonNumber);
      }
    }

    return activeDataset.lessons.filter((lesson) => {
      if (selectedTopic !== 'All' && lesson.region !== selectedTopic) return false;
      if (lessonFilter === 'pyq' && !lesson.isPYQ) return false;
      if (lessonFilter === 'concept' && lesson.isPYQ) return false;
      if (questionTypeFilter === 'image' && lesson.imageRefCount === 0) return false;
      if (questionTypeFilter === 'text' && lesson.keyedCount - lesson.imageRefCount <= 0) {
        return false;
      }

      if (normalizedQuery) {
        const titleHit =
          lesson.title.toLowerCase().includes(normalizedQuery) ||
          lesson.region.toLowerCase().includes(normalizedQuery) ||
          `lesson ${lesson.lessonNumber}`.includes(normalizedQuery) ||
          `l${lesson.lessonNumber}` === normalizedQuery;
        if (!titleHit && !matchingLessonNumsFromQuery.has(lesson.lessonNumber)) {
          return false;
        }
      }
      return true;
    });
  }, [
    activeDataset,
    selectedTopic,
    lessonFilter,
    questionTypeFilter,
    normalizedQuery,
    filteredQuestions,
    recordById,
  ]);

  // Group filtered lessons into Topic sub-sections preserving canonical order
  const topicSections = useMemo(() => {
    if (!activeDataset) return [];
    const grouped = new Map<string, LadderLessonSummary[]>();
    for (const lesson of filteredLessons) {
      const list = grouped.get(lesson.region) ?? [];
      list.push(lesson);
      grouped.set(lesson.region, list);
    }
    return activeDataset.regions
      .filter((r) => grouped.has(r.region))
      .map((region) => ({
        region,
        lessons: grouped.get(region.region) ?? [],
      }));
  }, [activeDataset, filteredLessons]);

  const pyqPool = useMemo(() => {
    if (!activeDataset) return [];
    return activeDataset.keyedQuestions.filter((q) => {
      const meta = recordById.get(q.id);
      if (!meta || !meta.isPYQ) return false;
      if (selectedTopic !== 'All' && meta.region !== selectedTopic) return false;
      if (questionTypeFilter === 'text' && meta.hasImageReference) return false;
      if (questionTypeFilter === 'image' && !meta.hasImageReference) return false;
      return true;
    });
  }, [activeDataset, recordById, selectedTopic, questionTypeFilter]);

  const selectSubject = (id: LadderSubjectId) => {
    setSelectedSubjectId(id);
    setSelectedTopic('All');
    setCollapsedTopics({});
    setLessonFilter('all');
    setQuestionTypeFilter('all');
    setSearchQuery('');
    setConfirmReset(false);
    void ensureSubjectLoaded(id);
  };

  const toggleTopicCollapse = (topicName: string) => {
    setCollapsedTopics((prev) => ({
      ...prev,
      [topicName]: !prev[topicName],
    }));
  };

  const handleLaunchSubjectFiltered = () => {
    if (!activeDataset) return;
    const deck = finalizeDeck(filteredQuestions, sessionLimit, shuffleOrder);
    if (deck.length === 0) return;
    const scopeLabel = selectedTopic === 'All' ? activeDataset.subjectName : selectedTopic;
    const tagSuffix =
      lessonFilter === 'pyq'
        ? ' · PYQs'
        : lessonFilter === 'concept'
          ? ' · Topic Lessons'
          : '';
    const imgSuffix =
      questionTypeFilter === 'text'
        ? ' · Text Only'
        : questionTypeFilter === 'image'
          ? ' · Image Qs'
          : '';
    onLaunchSession({
      subjectId: activeDataset.subjectId,
      title: `Ladder ${activeDataset.subjectName} · ${scopeLabel}`,
      subtitle: `${deck.length} ${activeDataset.subjectName} MCQs${tagSuffix}${imgSuffix}`,
      questions: deck,
      mode: studyMode,
    });
  };

  const handleLaunchSubjectPyq = (ds: LadderDataset, topicOverride?: string) => {
    const recById = new Map(ds.records.map((r) => [r.id, r]));
    const pool = ds.keyedQuestions.filter((q) => {
      const rec = recById.get(q.id);
      if (!rec || !rec.isPYQ) return false;
      if (topicOverride && topicOverride !== 'All' && rec.region !== topicOverride) return false;
      if (!topicOverride && questionTypeFilter === 'text' && rec.hasImageReference) return false;
      if (!topicOverride && questionTypeFilter === 'image' && !rec.hasImageReference) return false;
      return true;
    });
    const deck = finalizeDeck(pool, sessionLimit, true);
    if (deck.length === 0) return;
    onLaunchSession({
      subjectId: ds.subjectId,
      title: `Ladder PYQ Mix · ${topicOverride && topicOverride !== 'All' ? topicOverride : ds.subjectName}`,
      subtitle: `${deck.length} of ${pool.length} ${ds.subjectName} Previous Year Questions`,
      questions: deck,
      mode: studyMode,
    });
  };

  const handleLaunchAllSubjectsPyq = () => {
    const allPyqs = datasets.flatMap((ds) => {
      const recById = new Map(ds.records.map((r) => [r.id, r]));
      return ds.keyedQuestions.filter((q) => recById.get(q.id)?.isPYQ);
    });
    const deck = finalizeDeck(allPyqs, sessionLimit, true);
    if (deck.length === 0) return;
    onLaunchSession({
      subjectId: 'ladder-anatomy',
      title: 'Ladder PYQ Mix · All Subjects',
      subtitle: `${deck.length} of ${allPyqs.length} Previous Year Questions across ${datasets.length} subjects`,
      questions: deck,
      mode: studyMode,
    });
  };

  const handleLaunchFullSubjectTest = (ds: LadderDataset, shuffle = false) => {
    const pool = shuffle ? shuffleQuestions(ds.keyedQuestions) : [...ds.keyedQuestions];
    if (pool.length === 0) return;
    onLaunchSession({
      subjectId: ds.subjectId,
      title: `Ladder Full Test · ${ds.subjectName}`,
      subtitle: `${pool.length.toLocaleString()} MCQs · Complete ${ds.subjectName} Exam`,
      questions: pool,
      mode: 'exam',
      targetDurationMinutes: pool.length <= 300 ? Math.max(30, pool.length) : undefined,
    });
  };

  const handleLaunchTopic = (region: LadderRegionSummary) => {
    if (!activeDataset) return;
    const pool = region.questionIds
      .map((id) => questionById.get(id))
      .filter((q): q is McqQuestion => Boolean(q))
      .filter((q) => {
        if (lessonFilter === 'pyq' && q.yearTag !== 'PYQ') return false;
        if (lessonFilter === 'concept' && q.yearTag === 'PYQ') return false;
        if (questionTypeFilter === 'text' && q.hasImage === true) return false;
        if (questionTypeFilter === 'image' && q.hasImage !== true) return false;
        return true;
      });
    const deck = finalizeDeck(pool, sessionLimit, shuffleOrder);
    if (deck.length === 0) return;
    onLaunchSession({
      subjectId: activeDataset.subjectId,
      title: `${activeDataset.subjectName} · ${region.region}`,
      subtitle: `${deck.length} MCQs from topic sub-section`,
      questions: deck,
      mode: studyMode,
    });
  };

  const handleLaunchLesson = (lesson: LadderLessonSummary) => {
    if (!activeDataset) return;
    const pool = lesson.questionIds
      .map((id) => questionById.get(id))
      .filter((q): q is McqQuestion => Boolean(q))
      .filter((q) => {
        if (questionTypeFilter === 'text') return q.hasImage !== true;
        if (questionTypeFilter === 'image') return q.hasImage === true;
        return true;
      });
    if (pool.length === 0) return;
    const ordered = shuffleOrder ? shuffleQuestions(pool) : pool;
    onLaunchSession({
      subjectId: activeDataset.subjectId,
      title: `L${lesson.lessonNumber}: ${lesson.title}`,
      subtitle: `${activeDataset.subjectName} · ${lesson.region} · ${ordered.length} MCQs${lesson.isPYQ ? ' · PYQ' : ''}`,
      questions: ordered,
      mode: studyMode,
    });
  };

  const handleLaunchMissed = (ds?: LadderDataset) => {
    const scopeDatasets = ds ? [ds] : datasets;
    const lookup = new Map<string, McqQuestion>();
    for (const d of scopeDatasets) {
      for (const q of d.keyedQuestions) lookup.set(q.id, q);
    }
    const missedIds = Object.values(progress.mistakesByQuestionId)
      .filter((m) => !m.mastered)
      .sort((a, b) => b.lastMissedAt - a.lastMissedAt)
      .map((m) => m.questionId);
    const pool = missedIds
      .map((id) => lookup.get(id))
      .filter((q): q is McqQuestion => Boolean(q));
    if (pool.length === 0) return;
    const deck = finalizeDeck(pool, sessionLimit, true);
    const subjectId: LadderSubjectId = ds?.subjectId ?? 'ladder-anatomy';
    onLaunchSession({
      subjectId,
      title: ds ? `Ladder ${ds.subjectName} · Missed Recall` : 'Ladder Qbank · Missed Recall',
      subtitle: `${deck.length} ${ds ? ds.subjectName : 'Ladder'} Review Items`,
      questions: deck,
      mode: studyMode,
    });
  };

  const handleLaunchSaved = (ds?: LadderDataset) => {
    const scopeDatasets = ds ? [ds] : datasets;
    const lookup = new Map<string, McqQuestion>();
    for (const d of scopeDatasets) {
      for (const q of d.keyedQuestions) lookup.set(q.id, q);
    }
    const pool = progress.bookmarkedIds
      .map((id) => lookup.get(id))
      .filter((q): q is McqQuestion => Boolean(q));
    if (pool.length === 0) return;
    const deck = finalizeDeck(pool, sessionLimit, shuffleOrder);
    const subjectId: LadderSubjectId = ds?.subjectId ?? 'ladder-anatomy';
    onLaunchSession({
      subjectId,
      title: ds ? `Ladder ${ds.subjectName} · Saved` : 'Ladder Qbank · Saved MCQs',
      subtitle: `${deck.length} Bookmarked Questions`,
      questions: deck,
      mode: studyMode,
    });
  };

  if (selectedSubjectId && loadingSubjectId === selectedSubjectId && !activeDataset) {
    const cfg = LADDER_SUBJECTS.find((s) => s.id === selectedSubjectId);
    return (
      <div className="glass-panel rounded-2xl p-8 text-center space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin mx-auto" />
        <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Loading {cfg?.name ?? 'Subject'}…
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          Fetching only this subject to keep preview loading fast and avoid rate limits.
        </p>
      </div>
    );
  }

  if (selectedSubjectId && !activeDataset && error) {
    const targetId = selectedSubjectId;
    return (
      <div className="glass-panel rounded-2xl p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Could not load subject
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {error}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedSubjectId(null)}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-sm font-semibold"
          >
            Back to Subjects
          </button>
          <button
            type="button"
            onClick={() => void ensureSubjectLoaded(targetId)}
            className="min-h-[42px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────
  // LEVEL 1: MAIN SECTIONS BY SUBJECT
  // ───────────────────────────────────────────────────────────────
  if (!activeDataset) {
    return (
      <div className="space-y-5 sm:space-y-6">
        {/* Hero Overview */}
        <section className="glass-panel rounded-2xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-500/12 dark:bg-indigo-400/15 border border-indigo-500/20">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Standalone Ladder Qbank</span>
                </span>
                <span className="text-slate-400 dark:text-slate-500">·</span>
                <span className="text-slate-600 dark:text-slate-400 font-medium">
                  Separate from main FMGE MCQs
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Ladder Qbank
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                Browse by main subject below, then drill into topic sub-sections and lessons.
                All answers, bookmarks, and recall queues stay strictly inside Ladder Qbank.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2.5 shrink-0">
              <div className="rounded-xl glass-inset px-3.5 py-2.5 min-w-[106px]">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Subjects</p>
                <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {LADDER_SUBJECTS.length}
                </p>
              </div>
              <div className="rounded-xl glass-inset px-3.5 py-2.5 min-w-[106px]">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Loaded MCQs</p>
                <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {overviewStats.totalQuestions > 0 ? overviewStats.totalQuestions.toLocaleString() : 'On demand'}
                </p>
              </div>
              <div className="rounded-xl glass-inset px-3.5 py-2.5 min-w-[106px]">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Attempted</p>
                <p className="font-mono text-lg font-bold tabular-nums text-indigo-700 dark:text-indigo-300 mt-0.5">
                  {overviewStats.attempted}
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">
                    ({overviewStats.pct}%)
                  </span>
                </p>
              </div>
              <div className="rounded-xl glass-inset px-3.5 py-2.5 min-w-[106px]">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Accuracy</p>
                <p className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {overviewStats.attempted > 0 ? `${overviewStats.accuracy}%` : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Resume Unfinished Ladder Session */}
          {activeSession && (
            <div className="rounded-xl border border-indigo-300/70 dark:border-indigo-700/60 bg-indigo-50/75 dark:bg-indigo-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  Resume Ladder Session
                </p>
                <p className="text-xs text-indigo-700 dark:text-indigo-300/90 truncate">
                  {activeSession.title} · {activeSession.questionCount} MCQs
                </p>
              </div>
              <button
                type="button"
                onClick={onResumeActiveSession}
                className="min-h-[38px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Resume</span>
              </button>
            </div>
          )}

          {/* PYQ Mix & Session Size Controls (Choose 15, 25, 50, 100, or All) */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-tray">
                <span className="px-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Set
                </span>
                {SESSION_LIMITS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setSessionLimit(opt.value)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                      sessionLimit === opt.value
                        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-0.5 p-1 rounded-xl glass-tray">
                {MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeStudyMode(opt.id)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                      studyMode === opt.id
                        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {datasets.length < LADDER_SUBJECTS.length && (
                <button
                  type="button"
                  onClick={handleLoadAllSequential}
                  disabled={loading}
                  className="min-h-[40px] px-4 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  <Layers className={`w-3.5 h-3.5 ${loading ? 'animate-pulse' : ''}`} />
                  <span>
                    {loading && loadingAllProgress
                      ? `Loading ${loadingAllProgress.loaded}/${loadingAllProgress.total}…`
                      : `Load All Subjects (${datasets.length}/${LADDER_SUBJECTS.length})`}
                  </span>
                </button>
              )}
              {overviewStats.totalPyqs > 0 && (
                <button
                  type="button"
                  onClick={handleLaunchAllSubjectsPyq}
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-indigo-700 to-blue-600 hover:from-indigo-800 hover:to-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all active:scale-[0.98]"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>
                    All-Subjects PYQ Mix (
                    {sessionLimit === 'all'
                      ? overviewStats.totalPyqs
                      : `${Math.min(sessionLimit, overviewStats.totalPyqs)} of ${overviewStats.totalPyqs}`}
                    )
                  </span>
                </button>
              )}
              {overviewStats.missedActive > 0 && (
                <button
                  type="button"
                  onClick={() => handleLaunchMissed()}
                  className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <BrainCircuit className="w-3.5 h-3.5" />
                  <span>All Missed ({overviewStats.missedActive})</span>
                </button>
              )}
              {overviewStats.bookmarkedCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleLaunchSaved()}
                  className="min-h-[40px] px-3.5 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>All Saved ({overviewStats.bookmarkedCount})</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Main Subject Sections Grid */}
        <section aria-label="Ladder Qbank subjects" className="space-y-3">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/50 px-4 py-3 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="break-words">{error}</span>
              </span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
              Subjects
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {datasets.length}/{LADDER_SUBJECTS.length} loaded · opens one subject at a time
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            {LADDER_SUBJECTS.map((cfg) => {
              const ds = datasetBySubject.get(cfg.id);
              const stats = ds
                ? getProgressCounts(ds.keyedQuestions.map((q) => q.id))
                : { attempted: 0, correct: 0, pct: 0, accuracy: 0 };
              const isLoadingThis = loadingSubjectId === cfg.id;
              const isBiochem = cfg.id === 'ladder-biochem';
              const isPhysio = cfg.id === 'ladder-physiology';
              const isPharma = cfg.id === 'ladder-pharmacology';
              const isMicro = cfg.id === 'ladder-microbiology';
              const isFmt = cfg.id === 'ladder-forensic-medicine';
              const isPsych = cfg.id === 'ladder-psychiatry';
              const isRadio = cfg.id === 'ladder-radiology';
              const isObg = cfg.id === 'ladder-obg';
              const isOphth = cfg.id === 'ladder-ophthalmology';
              const isPatho = cfg.id === 'ladder-pathology';
              const isPsm = cfg.id === 'ladder-psm';
              const isMed = cfg.id === 'ladder-medicine';
              const isPeds = cfg.id === 'ladder-pediatrics';
              const isEnt = cfg.id === 'ladder-ent';
              const isOrtho = cfg.id === 'ladder-ortho';
              const isSurgery = cfg.id === 'ladder-surgery';

              return (
                <article
                  key={cfg.id}
                  className="glass-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-all duration-150 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-md"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                            isBiochem
                              ? 'bg-cyan-500/12 dark:bg-cyan-400/15 border-cyan-500/25 text-cyan-700 dark:text-cyan-300'
                              : isPhysio
                                ? 'bg-emerald-500/12 dark:bg-emerald-400/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                : isPharma
                                  ? 'bg-amber-500/12 dark:bg-amber-400/15 border-amber-500/25 text-amber-700 dark:text-amber-300'
                                  : isMicro
                                    ? 'bg-orange-500/12 dark:bg-orange-400/15 border-orange-500/25 text-orange-700 dark:text-orange-300'
                                    : isFmt
                                      ? 'bg-rose-500/12 dark:bg-rose-400/15 border-rose-500/25 text-rose-700 dark:text-rose-300'
                                      : isPsych
                                        ? 'bg-violet-500/12 dark:bg-violet-400/15 border-violet-500/25 text-violet-700 dark:text-violet-300'
                                        : isRadio
                                          ? 'bg-sky-500/12 dark:bg-sky-400/15 border-sky-500/25 text-sky-700 dark:text-sky-300'
                                          : isObg
                                            ? 'bg-pink-500/12 dark:bg-pink-400/15 border-pink-500/25 text-pink-700 dark:text-pink-300'
                                            : isOphth
                                              ? 'bg-teal-500/12 dark:bg-teal-400/15 border-teal-500/25 text-teal-700 dark:text-teal-300'
                                              : isPatho
                                                ? 'bg-fuchsia-500/12 dark:bg-fuchsia-400/15 border-fuchsia-500/25 text-fuchsia-700 dark:text-fuchsia-300'
                                                : isPsm
                                                  ? 'bg-lime-500/12 dark:bg-lime-400/15 border-lime-500/25 text-lime-700 dark:text-lime-300'
                                                  : isMed
                                                    ? 'bg-blue-500/12 dark:bg-blue-400/15 border-blue-500/25 text-blue-700 dark:text-blue-300'
                                                    : isPeds
                                                      ? 'bg-red-500/12 dark:bg-red-400/15 border-red-500/25 text-red-700 dark:text-red-300'
                                                      : isEnt
                                                        ? 'bg-yellow-500/15 dark:bg-yellow-400/15 border-yellow-500/30 text-yellow-700 dark:text-yellow-300'
                                                        : isOrtho
                                                          ? 'bg-stone-500/12 dark:bg-stone-400/15 border-stone-500/30 text-stone-700 dark:text-stone-200'
                                                          : isSurgery
                                                            ? 'bg-purple-500/12 dark:bg-purple-400/15 border-purple-500/30 text-purple-700 dark:text-purple-300'
                                                            : 'bg-indigo-500/12 dark:bg-indigo-400/15 border-indigo-500/25 text-indigo-700 dark:text-indigo-300'
                          }`}
                        >
                          <SubjectIcon subjectId={cfg.id} className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white leading-tight">
                            {cfg.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {cfg.subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                        {ds ? `${ds.keyedQuestions.length.toLocaleString()} Qs` : `${cfg.expectedLessons} lessons`}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {cfg.description}
                    </p>

                    {/* Subject Key Metrics */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <span>
                        <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                          {ds ? ds.regions.length : cfg.expectedRegions}
                        </strong>{' '}
                        topic sub-sections
                      </span>
                      <span>
                        <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                          {ds ? ds.lessons.length : cfg.expectedLessons}
                        </strong>{' '}
                        lessons
                      </span>
                      {ds ? (
                        <span>
                          <strong className="font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
                            {ds.pyqKeyedCount}
                          </strong>{' '}
                          PYQs
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          Tap Open to load
                        </span>
                      )}
                      {ds && ds.croppedImageKeyedCount > 0 && ds.croppedImageKeyedCount < ds.imageRefKeyedCount ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>
                            {ds.croppedImageKeyedCount} images ·{' '}
                            {ds.imageRefKeyedCount - ds.croppedImageKeyedCount} slots reserved
                          </span>
                        </span>
                      ) : ds && ds.croppedImageKeyedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>{ds.croppedImageKeyedCount} with cropped images</span>
                        </span>
                      ) : ds && ds.imageRefKeyedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>{ds.imageRefKeyedCount} image slots reserved</span>
                        </span>
                      ) : null}
                    </div>

                    {/* Preview of Topic Sub-sections inside this Subject */}
                    {ds && (
                      <div className="rounded-xl glass-inset p-3 space-y-2">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Topic Sub-sections
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {ds.regions.slice(0, 6).map((region) => (
                            <button
                              key={region.region}
                              type="button"
                              onClick={() => {
                                selectSubject(cfg.id);
                                setSelectedTopic(region.region);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white/75 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-indigo-500 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                            >
                              {region.region}{' '}
                              <span className="font-mono text-slate-400 dark:text-slate-500">
                                {region.keyedCount}
                              </span>
                            </button>
                          ))}
                          {ds.regions.length > 6 && (
                            <span className="px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              +{ds.regions.length - 6} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Progress & Actions */}
                  <div className="space-y-3.5 pt-1">
                    {ds && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <span>
                            {stats.attempted}/{ds.keyedQuestions.length} completed
                          </span>
                          <span>
                            {stats.attempted > 0 ? `${stats.accuracy}% accuracy` : 'Not started'}
                          </span>
                        </div>
                      <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                              isBiochem
                                ? 'bg-gradient-to-r from-cyan-600 to-emerald-500'
                                : isPhysio
                                  ? 'bg-gradient-to-r from-emerald-600 to-teal-500'
                                  : isPharma
                                    ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                                    : isMicro
                                      ? 'bg-gradient-to-r from-orange-500 to-amber-500'
                                      : isFmt
                                        ? 'bg-gradient-to-r from-rose-600 to-pink-500'
                                        : isPsych
                                          ? 'bg-gradient-to-r from-violet-600 to-purple-500'
                                          : isRadio
                                            ? 'bg-gradient-to-r from-sky-600 to-blue-500'
                                            : isObg
                                              ? 'bg-gradient-to-r from-pink-600 to-rose-500'
                                              : isOphth
                                                ? 'bg-gradient-to-r from-teal-600 to-cyan-500'
                                                : isPatho
                                                  ? 'bg-gradient-to-r from-fuchsia-600 to-purple-500'
                                                  : isPsm
                                                    ? 'bg-gradient-to-r from-lime-600 to-emerald-500'
                                                    : isMed
                                                      ? 'bg-gradient-to-r from-blue-600 to-indigo-500'
                                                      : isPeds
                                                        ? 'bg-gradient-to-r from-red-500 to-rose-500'
                                                        : isEnt
                                                          ? 'bg-gradient-to-r from-yellow-500 to-amber-500'
                                                          : isOrtho
                                                            ? 'bg-gradient-to-r from-stone-500 to-slate-600'
                                                            : isSurgery
                                                              ? 'bg-gradient-to-r from-purple-600 to-violet-500'
                                                              : 'bg-gradient-to-r from-indigo-600 to-blue-500'
                          }`}
                          style={{ width: `${stats.pct}%` }}
                        />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectSubject(cfg.id)}
                        disabled={isLoadingThis}
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-indigo-700 to-blue-600 hover:from-indigo-800 hover:to-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-[0.98] whitespace-nowrap disabled:opacity-60"
                      >
                        <span>{isLoadingThis ? 'Loading…' : ds ? 'Open Topics' : `Load & Open ${cfg.shortName}`}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      {ds && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleLaunchFullSubjectTest(ds, false)}
                            disabled={ds.keyedQuestions.length === 0}
                            className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Full Test ({ds.keyedQuestions.length.toLocaleString()})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLaunchSubjectPyq(ds)}
                            disabled={ds.pyqKeyedCount === 0}
                            className="min-h-[42px] px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/65 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/60 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>
                              PYQ Mix (
                              {sessionLimit === 'all'
                                ? ds.pyqKeyedCount
                                : `${Math.min(sessionLimit, ds.pyqKeyedCount)}/${ds.pyqKeyedCount}`}
                              )
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Source Footer & Full Ladder Reset */}
        <footer className="glass-inset rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Standalone Prepladder Version X bank · {datasets.length} of {LADDER_SUBJECTS.length} subjects loaded
            {overviewStats.totalQuestions > 0
              ? ` (${overviewStats.totalQuestions.toLocaleString()} MCQs ready)`
              : ''}
            {overviewStats.totalCroppedImages > 0
              ? ` · ${overviewStats.totalCroppedImages} questions include cropped images`
              : ''}
          </span>

          {confirmReset ? (
            <div className="inline-flex items-center gap-2">
              <span className="text-rose-700 dark:text-rose-300 font-medium">
                Clear all Ladder progress?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                }}
                className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 font-medium"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[34px] px-3 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/35 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset All Ladder Progress</span>
            </button>
          )}
        </footer>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────
  // LEVEL 2: SELECTED SUBJECT -> TOPIC SUB-SECTIONS -> LESSONS
  // ───────────────────────────────────────────────────────────────
  const keyedTotal = activeDataset.keyedQuestions.length;
  const isBiochem = activeDataset.subjectId === 'ladder-biochem';
  const isPhysio = activeDataset.subjectId === 'ladder-physiology';
  const isPharma = activeDataset.subjectId === 'ladder-pharmacology';
  const isMicro = activeDataset.subjectId === 'ladder-microbiology';
  const isFmt = activeDataset.subjectId === 'ladder-forensic-medicine';
  const isPsych = activeDataset.subjectId === 'ladder-psychiatry';
  const isRadio = activeDataset.subjectId === 'ladder-radiology';
  const isObg = activeDataset.subjectId === 'ladder-obg';
  const isOphth = activeDataset.subjectId === 'ladder-ophthalmology';
  const isPatho = activeDataset.subjectId === 'ladder-pathology';
  const isPsm = activeDataset.subjectId === 'ladder-psm';
  const isMed = activeDataset.subjectId === 'ladder-medicine';
  const isPeds = activeDataset.subjectId === 'ladder-pediatrics';
  const isEnt = activeDataset.subjectId === 'ladder-ent';
  const isOrtho = activeDataset.subjectId === 'ladder-ortho';
  const isSurgery = activeDataset.subjectId === 'ladder-surgery';
  const hasCroppedImages = activeDataset.croppedImageKeyedCount > 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Breadcrumb & Instant Subject Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => {
            setSelectedSubjectId(null);
            setConfirmReset(false);
          }}
          className="min-h-[38px] px-3 rounded-xl glass-card text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Subjects</span>
        </button>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl glass-tray">
          {LADDER_SUBJECTS.map((cfg) => {
            const active = cfg.id === activeDataset.subjectId;
            return (
              <button
                key={cfg.id}
                type="button"
                onClick={() => selectSubject(cfg.id)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <SubjectIcon subjectId={cfg.id} className="w-3.5 h-3.5" />
                <span>{cfg.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Subject Hero Banner */}
      <section className="glass-panel rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border ${
                  isBiochem
                    ? 'bg-cyan-500/12 dark:bg-cyan-400/15 border-cyan-500/25 text-cyan-800 dark:text-cyan-300'
                    : isPhysio
                      ? 'bg-emerald-500/12 dark:bg-emerald-400/15 border-emerald-500/25 text-emerald-800 dark:text-emerald-300'
                      : isPharma
                        ? 'bg-amber-500/12 dark:bg-amber-400/15 border-amber-500/25 text-amber-800 dark:text-amber-300'
                        : isMicro
                          ? 'bg-orange-500/12 dark:bg-orange-400/15 border-orange-500/25 text-orange-800 dark:text-orange-300'
                          : isFmt
                            ? 'bg-rose-500/12 dark:bg-rose-400/15 border-rose-500/25 text-rose-800 dark:text-rose-300'
                            : isPsych
                              ? 'bg-violet-500/12 dark:bg-violet-400/15 border-violet-500/25 text-violet-800 dark:text-violet-300'
                              : isRadio
                                ? 'bg-sky-500/12 dark:bg-sky-400/15 border-sky-500/25 text-sky-800 dark:text-sky-300'
                                : isObg
                                  ? 'bg-pink-500/12 dark:bg-pink-400/15 border-pink-500/25 text-pink-800 dark:text-pink-300'
                                  : isOphth
                                    ? 'bg-teal-500/12 dark:bg-teal-400/15 border-teal-500/25 text-teal-800 dark:text-teal-300'
                                    : isPatho
                                      ? 'bg-fuchsia-500/12 dark:bg-fuchsia-400/15 border-fuchsia-500/25 text-fuchsia-800 dark:text-fuchsia-300'
                                      : isPsm
                                        ? 'bg-lime-500/12 dark:bg-lime-400/15 border-lime-500/25 text-lime-800 dark:text-lime-300'
                                        : isMed
                                          ? 'bg-blue-500/12 dark:bg-blue-400/15 border-blue-500/25 text-blue-800 dark:text-blue-300'
                                          : isPeds
                                            ? 'bg-red-500/12 dark:bg-red-400/15 border-red-500/25 text-red-800 dark:text-red-300'
                                            : isEnt
                                              ? 'bg-yellow-500/15 dark:bg-yellow-400/15 border-yellow-500/30 text-yellow-800 dark:text-yellow-300'
                                              : isOrtho
                                                ? 'bg-stone-500/12 dark:bg-stone-400/15 border-stone-500/30 text-stone-800 dark:text-stone-200'
                                                : isSurgery
                                                  ? 'bg-purple-500/12 dark:bg-purple-400/15 border-purple-500/30 text-purple-800 dark:text-purple-300'
                                                  : 'bg-indigo-500/12 dark:bg-indigo-400/15 border-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                }`}
              >
                <SubjectIcon subjectId={activeDataset.subjectId} className="w-3.5 h-3.5" />
                <span>Ladder · {activeDataset.subjectName}</span>
              </span>
              <span className="text-slate-400 dark:text-slate-500">·</span>
              <span className="text-slate-600 dark:text-slate-400 font-medium">
                {activeDataset.regions.length} topic sub-sections
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {activeDataset.subjectName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Prepladder Version X {activeDataset.subjectName} — grouped into{' '}
              {activeDataset.regions.length} topic sub-sections and {activeDataset.lessons.length}{' '}
              lessons.
              {activeDataset.croppedImageKeyedCount > 0 &&
              activeDataset.croppedImageKeyedCount < activeDataset.imageRefKeyedCount
                ? ` Includes ${activeDataset.croppedImageKeyedCount} loaded question images and ${activeDataset.imageRefKeyedCount - activeDataset.croppedImageKeyedCount} reserved slots awaiting uploads.`
                : activeDataset.croppedImageKeyedCount > 0
                  ? ` Includes ${activeDataset.croppedImageKeyedCount} image-based questions with cropped PDF figures.`
                  : activeDataset.imageRefKeyedCount > 0
                    ? ` Includes ${activeDataset.imageRefKeyedCount} questions with reserved image slots awaiting uploads.`
                    : ''}
            </p>
          </div>

          {/* 4-Metric Compact Readout */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2.5 shrink-0">
            <div className="rounded-xl glass-inset px-3.5 py-2.5 min-w-[106px]">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Ready MCQs
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {keyedTotal.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl glass-inset px-3.5 py-2.5 min-w-[106px]">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {activeDataset.croppedImageKeyedCount > 0 &&
                activeDataset.croppedImageKeyedCount < activeDataset.imageRefKeyedCount
                  ? 'Images / Slots'
                  : activeDataset.croppedImageKeyedCount > 0
                    ? 'With Image'
                    : activeDataset.imageRefKeyedCount > 0
                      ? 'Image Slots'
                      : 'PYQ Items'}
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-indigo-700 dark:text-indigo-300 mt-0.5">
                {activeDataset.croppedImageKeyedCount > 0 &&
                activeDataset.croppedImageKeyedCount < activeDataset.imageRefKeyedCount
                  ? `${activeDataset.croppedImageKeyedCount}/${activeDataset.imageRefKeyedCount}`
                  : activeDataset.croppedImageKeyedCount > 0
                    ? activeDataset.croppedImageKeyedCount
                    : activeDataset.imageRefKeyedCount > 0
                      ? activeDataset.imageRefKeyedCount
                      : activeDataset.pyqKeyedCount}
              </p>
            </div>
            <div className="rounded-xl glass-inset px-3.5 py-2.5 min-w-[106px]">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Attempted
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {subjectStats.attempted}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">
                  ({subjectStats.pct}%)
                </span>
              </p>
            </div>
            <div className="rounded-xl glass-inset px-3.5 py-2.5 min-w-[106px]">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Accuracy
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                {subjectStats.attempted > 0 ? `${subjectStats.accuracy}%` : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Resume Unfinished Ladder Session */}
        {activeSession && (
          <div className="rounded-xl border border-indigo-300/70 dark:border-indigo-700/60 bg-indigo-50/75 dark:bg-indigo-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                Resume Ladder Session
              </p>
              <p className="text-xs text-indigo-700 dark:text-indigo-300/90 truncate">
                {activeSession.title} · {activeSession.questionCount} MCQs
              </p>
            </div>
            <button
              type="button"
              onClick={onResumeActiveSession}
              className="min-h-[38px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Resume</span>
            </button>
          </div>
        )}

        {/* Quick Launch Controls */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-tray">
              <span className="px-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Set
              </span>
              {SESSION_LIMITS.map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setSessionLimit(opt.value)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                    sessionLimit === opt.value
                      ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-0.5 p-1 rounded-xl glass-tray">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeStudyMode(opt.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    studyMode === opt.id
                      ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShuffleOrder((prev) => !prev)}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                shuffleOrder
                  ? 'border-indigo-500/50 bg-indigo-50/80 dark:bg-indigo-950/45 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-white/10 glass-inset text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>{shuffleOrder ? 'Shuffled' : 'In Order'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLaunchSubjectFiltered}
              disabled={filteredQuestions.length === 0}
              className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-indigo-700 to-blue-600 hover:from-indigo-800 hover:to-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-all active:scale-[0.98] disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                Practice{' '}
                {sessionLimit === 'all'
                  ? `(${filteredQuestions.length})`
                  : `${Math.min(sessionLimit, filteredQuestions.length)} of ${filteredQuestions.length}`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleLaunchFullSubjectTest(activeDataset, shuffleOrder)}
              disabled={activeDataset.keyedQuestions.length === 0}
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Full Subject Test ({activeDataset.keyedQuestions.length.toLocaleString()})</span>
            </button>

            <button
              type="button"
              onClick={() => handleLaunchSubjectPyq(activeDataset, selectedTopic)}
              disabled={pyqPool.length === 0}
              className="min-h-[42px] px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/65 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/60 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                PYQ Mix (
                {sessionLimit === 'all'
                  ? pyqPool.length
                  : `${Math.min(sessionLimit, pyqPool.length)} of ${pyqPool.length}`}
                )
              </span>
            </button>

            {subjectStats.missedActive > 0 && (
              <button
                type="button"
                onClick={() => handleLaunchMissed(activeDataset)}
                className="min-h-[42px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>Missed ({subjectStats.missedActive})</span>
              </button>
            )}

            {subjectStats.bookmarkedCount > 0 && (
              <button
                type="button"
                onClick={() => handleLaunchSaved(activeDataset)}
                className="min-h-[42px] px-3.5 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Saved ({subjectStats.bookmarkedCount})</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Topic Sub-section Filter Strip */}
      <section aria-label="Topic sub-sections" className="space-y-2.5">
        <div className="flex items-center gap-2 overflow-x-auto app-scroll pb-1">
          <button
            type="button"
            onClick={() => setSelectedTopic('All')}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              selectedTopic === 'All'
                ? 'bg-indigo-700 dark:bg-indigo-600 border-indigo-700 dark:border-indigo-500 text-white shadow-xs'
                : 'glass-card text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-700'
            }`}
          >
            All Topics ({keyedTotal})
          </button>
          {activeDataset.regions.map((region) => {
            const active = selectedTopic === region.region;
            const rProgress = getProgressCounts(region.questionIds);
            return (
              <button
                key={region.region}
                type="button"
                onClick={() => setSelectedTopic(region.region)}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-all ${
                  active
                    ? 'bg-indigo-700 dark:bg-indigo-600 border-indigo-700 dark:border-indigo-500 text-white shadow-xs'
                    : 'glass-card text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-700'
                }`}
              >
                <span>{region.region}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {rProgress.attempted > 0
                    ? `${rProgress.attempted}/${region.keyedCount}`
                    : region.keyedCount}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeDataset.subjectName} topics, lessons, or MCQ stems...`}
            className="w-full min-h-[42px] pl-10 pr-9 rounded-xl glass-inset text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 p-1 rounded-xl glass-tray">
            {(
              [
                { id: 'all', label: 'All Lessons' },
                { id: 'concept', label: 'Topic' },
                { id: 'pyq', label: 'PYQ' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLessonFilter(opt.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  lessonFilter === opt.id
                    ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-0.5 p-1 rounded-xl glass-tray">
            {(
              [
                { id: 'all', label: 'All Types' },
                { id: 'text', label: 'Text Only' },
                { id: 'image', label: hasCroppedImages ? 'With Image' : 'Image Ref' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setQuestionTypeFilter(opt.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  questionTypeFilter === opt.id
                    ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Active Result Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>
            Showing <strong className="text-slate-900 dark:text-white">{topicSections.length}</strong>{' '}
            topic sub-section{topicSections.length === 1 ? '' : 's'} ·{' '}
            <strong className="text-slate-900 dark:text-white">{filteredLessons.length}</strong>{' '}
            lesson{filteredLessons.length === 1 ? '' : 's'} ·{' '}
            <strong className="text-slate-900 dark:text-white font-mono tabular-nums">
              {filteredQuestions.length}
            </strong>{' '}
            matching MCQs
          </span>
        </span>
        {(selectedTopic !== 'All' ||
          lessonFilter !== 'all' ||
          questionTypeFilter !== 'all' ||
          searchQuery.trim().length > 0) && (
          <button
            type="button"
            onClick={() => {
              setSelectedTopic('All');
              setLessonFilter('all');
              setQuestionTypeFilter('all');
              setSearchQuery('');
            }}
            className="text-indigo-700 dark:text-indigo-400 hover:underline font-semibold"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* Grouped Topic Sub-sections with Lesson Cards */}
      {topicSections.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
          <p className="font-display text-base font-bold text-slate-900 dark:text-white">
            No {activeDataset.subjectName} topics match your filters
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Try switching topics, clearing the search text, or showing all question types.
          </p>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {topicSections.map(({ region, lessons }) => {
            const tStats = getProgressCounts(region.questionIds);
            const isCollapsed =
              selectedTopic === 'All' &&
              !normalizedQuery &&
              Boolean(collapsedTopics[region.region]);

            return (
              <section
                key={region.region}
                className="glass-panel rounded-2xl overflow-hidden"
              >
                {/* Topic Sub-section Header */}
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => toggleTopicCollapse(region.region)}
                    className="flex items-start sm:items-center gap-3 text-left min-w-0 flex-1 group"
                  >
                    <span className="mt-0.5 sm:mt-0 w-8 h-8 rounded-lg glass-inset flex items-center justify-center text-slate-500 dark:text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 shrink-0 transition-colors">
                      {isCollapsed ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronUp className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                          {region.region}
                        </h2>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {region.keyedCount} MCQs
                        </span>
                        {region.croppedImageCount > 0 && region.croppedImageCount < region.imageRefCount ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <ImageIcon className="w-3 h-3" />
                            <span>
                              {region.croppedImageCount} img ·{' '}
                              {region.imageRefCount - region.croppedImageCount} slots
                            </span>
                          </span>
                        ) : region.croppedImageCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <ImageIcon className="w-3 h-3" />
                            <span>{region.croppedImageCount} img</span>
                          </span>
                        ) : region.imageRefCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            <ImageIcon className="w-3 h-3" />
                            <span>{region.imageRefCount} slots</span>
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          {lessons.length} lesson{lessons.length === 1 ? '' : 's'}
                        </span>
                        {region.pyqKeyedCount > 0 && (
                          <span className="text-amber-700 dark:text-amber-400 font-medium">
                            {region.pyqKeyedCount} PYQs
                          </span>
                        )}
                        <span className="font-mono tabular-nums">
                          {tStats.attempted}/{region.keyedCount} done
                          {tStats.attempted > 0 ? ` · ${tStats.accuracy}% acc` : ''}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-3 sm:shrink-0 pl-11 sm:pl-0">
                    <div className="w-20 h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden hidden md:block">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isBiochem
                            ? 'bg-gradient-to-r from-cyan-600 to-emerald-500'
                            : isPhysio
                              ? 'bg-gradient-to-r from-emerald-600 to-teal-500'
                              : isPharma
                                ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                                : isMicro
                                  ? 'bg-gradient-to-r from-orange-500 to-amber-500'
                                  : isFmt
                                    ? 'bg-gradient-to-r from-rose-600 to-pink-500'
                                    : isPsych
                                      ? 'bg-gradient-to-r from-violet-600 to-purple-500'
                                      : isRadio
                                        ? 'bg-gradient-to-r from-sky-600 to-blue-500'
                                        : isObg
                                          ? 'bg-gradient-to-r from-pink-600 to-rose-500'
                                          : isOphth
                                            ? 'bg-gradient-to-r from-teal-600 to-cyan-500'
                                            : isPatho
                                              ? 'bg-gradient-to-r from-fuchsia-600 to-purple-500'
                                              : isPsm
                                                ? 'bg-gradient-to-r from-lime-600 to-emerald-500'
                                                : 'bg-gradient-to-r from-indigo-600 to-blue-500'
                        }`}
                        style={{ width: `${tStats.pct}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLaunchTopic(region)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Practice Topic</span>
                    </button>
                  </div>
                </div>

                {/* Lessons inside this Topic Sub-section */}
                {!isCollapsed && (
                  <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {lessons.map((lesson) => {
                      const lStats = getProgressCounts(lesson.questionIds);
                      const playableCount =
                        questionTypeFilter === 'text'
                          ? lesson.keyedCount - lesson.imageRefCount
                          : questionTypeFilter === 'image'
                            ? lesson.imageRefCount
                            : lesson.keyedCount;
                      const isComplete =
                        lesson.keyedCount > 0 && lStats.attempted === lesson.keyedCount;

                      return (
                        <article
                          key={lesson.lessonNumber}
                          className="glass-card rounded-xl p-4 flex flex-col justify-between gap-3.5 transition-all duration-150 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 hover:shadow-sm"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                                <span className="font-mono text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 dark:bg-indigo-400/15 px-2 py-0.5 rounded-md tabular-nums">
                                  L{String(lesson.lessonNumber).padStart(2, '0')}
                                </span>
                                {lesson.isPYQ && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-amber-500/12 dark:bg-amber-400/15 text-amber-800 dark:text-amber-300">
                                    PYQ
                                  </span>
                                )}
                              </div>
                              {isComplete && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              )}
                            </div>

                            <h3 className="font-display text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-snug">
                              {lesson.title}
                            </h3>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                                {lesson.keyedCount} MCQs
                              </span>
                              <span className="font-mono tabular-nums">
                                p. {lesson.startPage}–{lesson.endPage}
                              </span>
                              {lesson.imageRefCount > 0 && (
                                <span
                                  className={`inline-flex items-center gap-1 ${
                                    lesson.croppedImageCount > 0
                                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  <ImageIcon className="w-3 h-3" />
                                  <span>{lesson.imageRefCount}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="space-y-2.5 pt-0.5">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                <span>
                                  {lStats.attempted}/{lesson.keyedCount} done
                                </span>
                                <span>
                                  {lStats.attempted > 0 ? `${lStats.accuracy}% acc` : `${lStats.pct}%`}
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500 transition-all duration-300"
                                  style={{ width: `${lStats.pct}%` }}
                                />
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleLaunchLesson(lesson)}
                              disabled={playableCount === 0}
                              className="w-full min-h-[38px] px-3 rounded-xl bg-indigo-600/10 hover:bg-indigo-600 text-indigo-800 dark:text-indigo-200 hover:text-white border border-indigo-500/20 hover:border-indigo-600 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>
                                {lStats.attempted > 0 && !isComplete
                                  ? `Continue (${playableCount})`
                                  : `Practice Lesson (${playableCount})`}
                              </span>
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Source Notes & Per-Subject Reset */}
      <footer className="glass-inset rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>
          Source: {activeDataset.metadata.title} · {keyedTotal.toLocaleString()} graded MCQs
          {activeDataset.unkeyedCount > 0
            ? ` (${activeDataset.unkeyedCount} items without answer keys in source PDF excluded)`
            : ''}
          {activeDataset.croppedImageKeyedCount > 0 &&
          activeDataset.croppedImageKeyedCount < activeDataset.imageRefKeyedCount
            ? ` · ${activeDataset.croppedImageKeyedCount} loaded images · ${activeDataset.imageRefKeyedCount - activeDataset.croppedImageKeyedCount} reserved slots awaiting upload`
            : activeDataset.croppedImageKeyedCount > 0
              ? ` · ${activeDataset.croppedImageKeyedCount} cropped image-based questions`
              : ` · ${activeDataset.imageRefKeyedCount} reserved image slots awaiting upload`}
        </span>

        {confirmReset ? (
          <div className="inline-flex items-center gap-2">
            <span className="text-rose-700 dark:text-rose-300 font-medium">
              Clear {activeDataset.subjectName} progress only?
            </span>
            <button
              type="button"
              onClick={() => {
                onResetSubjectProgress(activeDataset.subjectId);
                setConfirmReset(false);
              }}
              className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 font-medium"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[34px] px-3 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/35 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset {activeDataset.subjectName} Progress</span>
          </button>
        )}
      </footer>
    </div>
  );
}
