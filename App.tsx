import { ComponentType, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bookmark,
  Network,
  FilePlus,
  ClipboardCheck,
  Download,
  Layers,
  LayoutGrid,
  Moon,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import {
  McqQuestion,
  StudyMode,
  SubjectSummary,
} from './types/fmge.ts';
import { MasterPrepLogo } from './components/MasterPrepLogo.tsx';
import { SubjectBrowser } from './components/SubjectBrowser.tsx';
import type { SessionLaunchConfig } from './components/SessionStartModal.tsx';
import { useAppSettings } from './hooks/useAppSettings.ts';
import { useStudyProgress } from './hooks/useStudyProgress.ts';
import { useLadderProgress } from './hooks/useLadderProgress.ts';
import { useTheme } from './hooks/useTheme.ts';
import { usePWAInstall } from './hooks/usePWAInstall.ts';
import {
  computeMcqUpdateStatus,
  fetchLiveStaticBank,
  fetchWithBackoff,
  loadStaticFallbackBank,
  McqUpdateStatus,
  purgeLegacyContentCaches,
  syncMcqBankWithFallback,
} from './services/localDataCache.ts';

const DYNAMIC_IMPORT_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i;

function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 1,
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        const message = err instanceof Error ? err.message : String(err ?? '');
        if (DYNAMIC_IMPORT_ERROR_RE.test(message) && typeof window !== 'undefined') {
          try {
            const flagKey = 'fmge_chunk_reload_attempted';
            if (sessionStorage.getItem(flagKey) !== '1') {
              sessionStorage.setItem(flagKey, '1');
              window.location.reload();
              // Hold Suspense in loading state while the browser reloads cleanly
              return await new Promise<{ default: T }>(() => {});
            }
          } catch {
            // Fall through to error boundary if sessionStorage is unavailable
          }
          break;
        }
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  });
}

const McqPracticeView = lazyWithRetry(() =>
  import('./components/McqPracticeView.tsx').then((m) => ({ default: m.McqPracticeView })),
);
const MindMapsView = lazyWithRetry(() =>
  import('./components/MindMapsView.tsx').then((m) => ({ default: m.MindMapsView })),
);
const BookmarksView = lazyWithRetry(() =>
  import('./components/BookmarksView.tsx').then((m) => ({ default: m.BookmarksView })),
);
const MockTestView = lazyWithRetry(() =>
  import('./components/MockTestView.tsx').then((m) => ({ default: m.MockTestView })),
);
const ReadinessView = lazyWithRetry(() =>
  import('./components/ReadinessView.tsx').then((m) => ({ default: m.ReadinessView })),
);
const SettingsView = lazyWithRetry(() =>
  import('./components/SettingsView.tsx').then((m) => ({ default: m.SettingsView })),
);
const LadderQbankView = lazyWithRetry(() =>
  import('./components/LadderQbankView.tsx').then((m) => ({ default: m.LadderQbankView })),
);
const WelcomeSplashView = lazyWithRetry(() =>
  import('./components/WelcomeSplashView.tsx').then((m) => ({ default: m.WelcomeSplashView })),
);
const PriorityBuilderModal = lazyWithRetry(() =>
  import('./components/PriorityBuilderModal.tsx').then((m) => ({
    default: m.PriorityBuilderModal,
  })),
);
const QuestionSearchModal = lazyWithRetry(() =>
  import('./components/QuestionSearchModal.tsx').then((m) => ({
    default: m.QuestionSearchModal,
  })),
);
const SessionStartModal = lazyWithRetry(() =>
  import('./components/SessionStartModal.tsx').then((m) => ({
    default: m.SessionStartModal,
  })),
);
import { buildPriorityQuestionSet } from './services/priorityEngine.ts';
import { LadderSubjectId, loadAllLadderDatasets } from './services/ladderBank.ts';
import {
  isLadderQuestion,
  loadAllPastYearMocks,
  PAST_YEAR_MOCKS,
  PastYearMockDataset,
} from './services/pastYearMocks.ts';
import {
  buildCrossBankRepeatDeck,
  computeCrossBankMistakeCounts,
  CrossBankSource,
  isMistakeDue,
  mergeStudyProgressForMixedSession,
} from './services/crossBankMistakes.ts';
import CustomModulesView from './components/CustomModulesView.tsx';
import {
  CustomModule,
  deleteCustomModule,
  getModuleQuestions,
  isCustomQuestionId,
  listCustomModules,
  saveCustomModules,
} from './services/customModules.ts';
import { loadMissedPool } from './services/missedPool.ts';
import {
  AdaptiveCacheState,
  clearAdaptiveCache,
  loadAdaptiveCache,
  normalizeToCoreSubjectId,
  recordAdaptiveAnswer,
  seedAdaptiveCacheFromProgress,
  selectAdaptiveQuestions,
} from './services/adaptiveEngine.ts';

type ActiveView =
  | 'subjects'
  | 'ladder'
  | 'ladder-practice'
  | 'readiness'
  | 'mock-test'
  | 'practice'
  | 'bookmarks'
  | 'custom'
  | 'settings'
  | 'mindmaps';
type OriginView = 'subjects' | 'readiness' | 'mock-test' | 'bookmarks' | 'custom';

interface PracticeSession {
  sessionId: string;
  title: string;
  subtitle: string;
  subjectId?: string;
  targetDurationMinutes?: number;
  returnOrigin?: OriginView;
  isCrossBank?: boolean;
  finished?: boolean;
  questions: McqQuestion[];
}

const ACTIVE_SESSION_STORAGE_KEY = 'fmge_active_session_v1';
const LADDER_ACTIVE_SESSION_STORAGE_KEY = 'fmge_ladder_active_session_v1';

function loadSavedActiveSession(storageKey = ACTIVE_SESSION_STORAGE_KEY): PracticeSession | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const rawParsed = JSON.parse(raw) as unknown;
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      localStorage.removeItem(storageKey);
      return null;
    }
    const parsed = rawParsed as Partial<PracticeSession>;
    if (
      typeof parsed.sessionId === 'string' &&
      typeof parsed.title === 'string' &&
      Array.isArray(parsed.questions) &&
      parsed.questions.length > 0
    ) {
      return {
        sessionId: parsed.sessionId,
        title: parsed.title,
        subtitle: parsed.subtitle ?? '',
        subjectId: parsed.subjectId,
        targetDurationMinutes: parsed.targetDurationMinutes,
        returnOrigin: parsed.returnOrigin ?? 'subjects',
        isCrossBank: parsed.isCrossBank === true,
        questions: parsed.questions,
      };
    }
    localStorage.removeItem(storageKey);
    return null;
  } catch {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage cleanup error
    }
    return null;
  }
}

function applyOfflineLaunchFilter(
  pool: McqQuestion[],
  config: SessionLaunchConfig,
): McqQuestion[] {
  let list = [...pool];
  if (config.mode === 'locked') {
    if (config.difficulty !== 'All') {
      list = list.filter((q) => (q.difficulty ?? 'Medium') === config.difficulty);
    }
    if (config.topic !== 'All') {
      list = list.filter((q) => q.topic === config.topic);
    }
    if (config.questionType === 'text') {
      list = list.filter((q) => q.hasImage !== true);
    } else if (config.questionType === 'image') {
      list = list.filter((q) => q.hasImage === true);
    }
    if (config.order !== 'sequential') {
      list.sort(() => Math.random() - 0.5);
    }
  } else {
    list.sort(() => Math.random() - 0.5);
  }
  return config.limit === 'all' ? list : list.slice(0, config.limit);
}

export default function App() {
  const pwa = usePWAInstall();
  const { theme, toggleTheme } = useTheme();
  const {
    settings,
    updateSettings,
    resetSettings,
    hasCompletedIntro,
    completeIntro,
    replayIntro,
  } = useAppSettings();

  const {
    progress,
    streakMetrics,
    recordAnswer,
    toggleBookmark,
    toggleFlagQuestion,
    setLastSubject,
    rateQuestionLocal,
    saveQuestionNote,
    recordCompletedSession,
    deleteSessionHistoryEntry,
    clearSessionHistory,
    setDailyGoal,
    clearMistakesBank,
    removeQuestionData,
    importProgressBackup,
    resetAllProgress,
  } = useStudyProgress();

  const ladder = useLadderProgress();

  const [customModules, setCustomModules] = useState<CustomModule[]>([]);
  const customQuestions = useMemo(
    () => customModules.flatMap(getModuleQuestions),
    [customModules],
  );
  useEffect(() => {
    void listCustomModules().then(setCustomModules).catch(() => {});
  }, []);
  const handleSaveModules = useCallback(async (modules: CustomModule[]) => {
    await saveCustomModules(modules);
    setCustomModules(await listCustomModules());
  }, []);

  const [activeView, setActiveView] = useState<ActiveView>('subjects');
  const [pendingNavigation, setPendingNavigation] = useState<ActiveView | null>(null);
  const [subjects, setSubjects] = useState<SubjectSummary[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [studyMode, setStudyMode] = useState<StudyMode>(settings.defaultStudyMode);
  const [ladderStudyMode, setLadderStudyMode] = useState<StudyMode>(settings.defaultStudyMode);
  const [practiceSession, setPracticeSession] = useState<PracticeSession | null>(
    () => loadSavedActiveSession(ACTIVE_SESSION_STORAGE_KEY),
  );
  const [ladderSession, setLadderSession] = useState<PracticeSession | null>(
    () => loadSavedActiveSession(LADDER_ACTIVE_SESSION_STORAGE_KEY),
  );
  const [loadingSession, setLoadingSession] = useState(false);
  const [bookmarkedQuestions, setBookmarkedQuestions] = useState<McqQuestion[]>([]);
  const [loadingBookmarks, setLoadingBookmarks] = useState(false);

  const [allBankQuestions, setAllBankQuestions] = useState<McqQuestion[]>([]);
  const [loadingBank, setLoadingBank] = useState(false);
  const [ladderQuestions, setLadderQuestions] = useState<McqQuestion[]>([]);
  const [loadingLadderBank, setLoadingLadderBank] = useState(false);
  const [pastYearMocks, setPastYearMocks] = useState<PastYearMockDataset[]>(() =>
    PAST_YEAR_MOCKS.map((meta) => ({
      meta,
      available: false,
      questions: [],
      subjectCount: 0,
      imageQuestionCount: 0,
    })),
  );
  const [loadingPastYearMocks, setLoadingPastYearMocks] = useState(false);
  const [pastYearMocksChecked, setPastYearMocksChecked] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingSubject, setPendingSubject] = useState<SubjectSummary | null>(null);
  const [pendingOrigin, setPendingOrigin] = useState<OriginView>('subjects');
  const [pendingLadderSubjectId, setPendingLadderSubjectId] = useState<LadderSubjectId | null>(null);
  const [adaptiveCache, setAdaptiveCache] = useState<AdaptiveCacheState>(() => loadAdaptiveCache());
  const adaptiveSeedKeyRef = useRef<string>('');
  const [mcqUpdate, setMcqUpdate] = useState<McqUpdateStatus | null>(null);
  const [updatingMcqs, setUpdatingMcqs] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateNotice, setUpdateNotice] = useState<string | null>(null);
  const bankPromiseRef = useRef<Promise<McqQuestion[]> | null>(null);

  const requestNavigation = (nextView: ActiveView) => {
    if (nextView === activeView) return;
    const hasUnfinishedSession =
      (activeView === 'practice' && practiceSession && !practiceSession.finished) ||
      (activeView === 'ladder-practice' && ladderSession && !ladderSession.finished);
    if (hasUnfinishedSession) {
      setPendingNavigation(nextView);
      return;
    }
    setActiveView(nextView);
  };

  useEffect(() => {
    try {
      if (practiceSession && !practiceSession.finished) {
        localStorage.setItem(
          ACTIVE_SESSION_STORAGE_KEY,
          JSON.stringify(practiceSession),
        );
      } else {
        localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota overflow if full bank is huge
    }
  }, [practiceSession]);

  useEffect(() => {
    try {
      if (ladderSession && !ladderSession.finished) {
        localStorage.setItem(
          LADDER_ACTIVE_SESSION_STORAGE_KEY,
          JSON.stringify(ladderSession),
        );
      } else {
        localStorage.removeItem(LADDER_ACTIVE_SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota overflow gracefully
    }
  }, [ladderSession]);

  useEffect(() => {
    void purgeLegacyContentCaches();
  }, []);

  const handleApplyMcqUpdate = useCallback(async () => {
    if (updatingMcqs) return;
    setUpdatingMcqs(true);
    setUpdateNotice(null);
    try {
      const result = await syncMcqBankWithFallback();
      setSubjects(result.subjects);
      setAllBankQuestions(result.questions);
      const nextStatus = await computeMcqUpdateStatus(
        result.subjects,
        result.subjects,
        result.source,
      );
      setMcqUpdate(nextStatus);
      setUpdateNotice(
        `Loaded ${result.questions.length} live MCQs across ${result.subjects.length} subjects.`,
      );
    } catch {
      setUpdateNotice('Could not refresh live MCQs. Check connection and retry.');
    } finally {
      setUpdatingMcqs(false);
    }
  }, [updatingMcqs]);

  const fetchSubjects = useCallback(async () => {
    setLoadingSubjects(true);
    setSubjectsError(null);
    try {
      const res = await fetchWithBackoff('/api/subjects', { cache: 'no-cache' }, 2);
      if (res.status === 429) {
        const fallback = await loadStaticFallbackBank();
        setSubjects(fallback.subjects);
        setAllBankQuestions(fallback.questions);
        setSubjectsError(
          'Rate limit exceeded on preview host (429). Showing built-in MCQs — tap Retry in a few seconds for the live bank.',
        );
        const status = await computeMcqUpdateStatus(
          fallback.subjects,
          fallback.subjects,
          'static',
        );
        setMcqUpdate(status);
        return;
      }
      if (!res.ok) throw new Error('Failed to load subjects.');
      const data = (await res.json()) as { subjects: SubjectSummary[] };
      setSubjects(data.subjects);
      const status = await computeMcqUpdateStatus(data.subjects, data.subjects, 'server');
      setMcqUpdate(status);
    } catch {
      const liveStatic = await fetchLiveStaticBank();
      setSubjects(liveStatic.subjects);
      setAllBankQuestions(liveStatic.questions);
      const status = await computeMcqUpdateStatus(
        liveStatic.subjects,
        liveStatic.subjects,
        'static',
      );
      setMcqUpdate(status);
    } finally {
      setLoadingSubjects(false);
    }
  }, []);

  const handleCheckForMcqUpdates = useCallback(async () => {
    if (checkingUpdates || updatingMcqs) return;
    setCheckingUpdates(true);
    setUpdateNotice(null);
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update();
          }
        } catch {
          // Ignore SW update errors
        }
      }

      let availableSubjects: SubjectSummary[] = [];
      let latestQuestions: McqQuestion[] | null = null;
      let source: 'server' | 'static' = 'static';

      try {
        const res = await fetchWithBackoff(`/api/subjects?t=${Date.now()}`, { cache: 'no-store' }, 2);
        if (res.status === 429) {
          setUpdateNotice('Host rate limit reached (429). Please wait 15–30 seconds before checking again.');
          return;
        }
        if (!res.ok) {
          throw new Error('Static hosting (no /api/subjects)');
        }
        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          throw new Error('Non-JSON response from /api/subjects');
        }
        const data = (await res.json()) as { subjects: SubjectSummary[] };
        if (!Array.isArray(data.subjects) || data.subjects.length === 0) {
          throw new Error('Empty subjects list');
        }
        availableSubjects = data.subjects;
        source = 'server';
      } catch {
        const liveStatic = await fetchLiveStaticBank();
        availableSubjects = liveStatic.subjects;
        latestQuestions = liveStatic.questions;
      }

      const status = await computeMcqUpdateStatus(availableSubjects, subjects, source);
      if (status.hasUpdate) {
        setSubjects(availableSubjects);
        if (latestQuestions) {
          setAllBankQuestions(latestQuestions);
        } else if (source === 'server') {
          const allRes = await fetchWithBackoff(
            `/api/questions/all?t=${Date.now()}`,
            { cache: 'no-store' },
            2,
          );
          if (allRes.ok) {
            const allData = (await allRes.json()) as { questions: McqQuestion[] };
            setAllBankQuestions(allData.questions ?? []);
          }
        }
        const clearedStatus = await computeMcqUpdateStatus(
          availableSubjects,
          availableSubjects,
          source,
        );
        setMcqUpdate(clearedStatus);
        setUpdateNotice(
          `Loaded +${status.newQuestionCount} new MCQs (${status.availableCount} total live).`,
        );
      } else {
        setMcqUpdate(status);
        setUpdateNotice(`All ${status.availableCount} MCQs are live and up to date.`);
      }
    } finally {
      setCheckingUpdates(false);
    }
  }, [checkingUpdates, updatingMcqs, subjects]);

  useEffect(() => {
    void fetchSubjects();
  }, [fetchSubjects]);

  const fetchAllBankQuestions = useCallback(async (forceRefresh = false): Promise<McqQuestion[]> => {
    if (!forceRefresh && allBankQuestions.length > 0) return allBankQuestions;
    setLoadingBank(true);
    try {
      const url = forceRefresh ? `/api/questions/all?t=${Date.now()}` : '/api/questions/all';
      const res = await fetchWithBackoff(
        url,
        { cache: forceRefresh ? 'no-store' : 'no-cache' },
        2,
      );
      if (res.status === 429) {
        const fallback = await loadStaticFallbackBank();
        if (allBankQuestions.length === 0) {
          setAllBankQuestions(fallback.questions);
        }
        return allBankQuestions.length > 0 ? allBankQuestions : fallback.questions;
      }
      if (!res.ok) throw new Error('Failed to load full bank.');
      const data = (await res.json()) as { questions: McqQuestion[] };
      setAllBankQuestions(data.questions);
      return data.questions;
    } catch {
      const liveStatic = await fetchLiveStaticBank();
      setAllBankQuestions(liveStatic.questions);
      return liveStatic.questions;
    } finally {
      setLoadingBank(false);
    }
  }, [allBankQuestions]);

  const loadAllBankQuestions = useCallback(
    (forceRefresh = false): Promise<McqQuestion[]> => {
      if (!forceRefresh && bankPromiseRef.current) return bankPromiseRef.current;
      const promise = fetchAllBankQuestions(forceRefresh).finally(() => {
        bankPromiseRef.current = null;
      });
      bankPromiseRef.current = promise;
      return promise;
    },
    [fetchAllBankQuestions],
  );

  const loadLadderQuestions = useCallback(async (): Promise<McqQuestion[]> => {
    if (ladderQuestions.length > 0) return ladderQuestions;
    setLoadingLadderBank(true);
    try {
      const datasets = await loadAllLadderDatasets();
      const combined = datasets.flatMap((ds) => ds.keyedQuestions);
      if (combined.length > 0) setLadderQuestions(combined);
      return combined;
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (/429|rate limit/i.test(message)) {
        setSubjectsError(
          'Rate limit exceeded (429) while loading Ladder Qbank. Wait a moment and retry.',
        );
      }
      return [];
    } finally {
      setLoadingLadderBank(false);
    }
  }, [ladderQuestions]);

  const ensurePastYearMocksLoaded = useCallback(async (): Promise<PastYearMockDataset[]> => {
    if (pastYearMocksChecked) return pastYearMocks;
    setLoadingPastYearMocks(true);
    try {
      const loaded = await loadAllPastYearMocks();
      setPastYearMocks(loaded);
      setPastYearMocksChecked(true);
      return loaded;
    } finally {
      setLoadingPastYearMocks(false);
    }
  }, [pastYearMocksChecked, pastYearMocks]);

  const handleOpenSearchModal = useCallback(() => {
    setSearchOpen(true);
    void loadAllBankQuestions();
  }, [loadAllBankQuestions]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (activeView !== 'subjects' || searchOpen || priorityOpen || pendingSubject) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '/') {
        e.preventDefault();
        handleOpenSearchModal();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [activeView, searchOpen, priorityOpen, pendingSubject, handleOpenSearchModal]);

  const launchSession = useCallback(
    (session: Omit<PracticeSession, 'sessionId'>) => {
      const newSession: PracticeSession = {
        ...session,
        sessionId: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      };
      setPracticeSession(newSession);
      setActiveView('practice');
    },
    [],
  );

  const launchLadderSession = useCallback(
    (config: {
      subjectId?: string;
      title: string;
      subtitle: string;
      questions: McqQuestion[];
      mode: StudyMode;
      targetDurationMinutes?: number;
    }) => {
      setLadderStudyMode(config.mode);
      const newSession: PracticeSession = {
        sessionId: `ladder_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: config.title,
        subtitle: config.subtitle,
        subjectId: config.subjectId ?? config.questions[0]?.subjectId ?? 'ladder-anatomy',
        targetDurationMinutes: config.targetDurationMinutes,
        questions: config.questions,
      };
      setLadderSession(newSession);
      setActiveView('ladder-practice');
    },
    [],
  );

  const startSubjectPractice = useCallback(
    async (subject: SubjectSummary, config: SessionLaunchConfig) => {
      setPendingSubject(null);
      setLoadingSession(true);
      setSubjectsError(null);
      setStudyMode(settings.defaultStudyMode);

      const params = new URLSearchParams({
        mode: config.mode,
        limit: String(config.limit),
        difficulty: config.difficulty,
        topic: config.topic,
        type: config.questionType,
        order: config.order,
      });

      const subtitleSuffix =
        config.mode === 'locked'
          ? `${config.difficulty === 'All' ? 'Filtered' : config.difficulty} · ${
              config.limit === 'all' ? 'Full Set' : `${config.limit} MCQs`
            }`
          : `${subject.phase} · ${
              config.limit === 'all' ? 'Full Set' : `${config.limit} Randomized`
            }`;

      try {
        const res = await fetchWithBackoff(
          `/api/subjects/${encodeURIComponent(subject.id)}/questions?${params.toString()}`,
          { cache: 'no-cache' },
          2,
        );
        if (res.status === 429) throw new Error('RATE_LIMITED');
        if (!res.ok) throw new Error('Unable to fetch subject MCQs.');
        const data = (await res.json()) as {
          subject: { id: string; name: string; phase: string };
          questions: McqQuestion[];
        };
        setLastSubject(data.subject.id);
        launchSession({
          title: data.subject.name,
          subtitle: `${data.questions.length} MCQs · ${subtitleSuffix}`,
          subjectId: data.subject.id,
          returnOrigin: pendingOrigin,
          questions: data.questions,
        });
      } catch (err) {
        const isRateLimited = err instanceof Error && err.message === 'RATE_LIMITED';
        let bank = allBankQuestions;
        if (bank.length === 0 && !isRateLimited) {
          const liveStatic = await fetchLiveStaticBank();
          bank = liveStatic.questions;
        }
        let pool = bank.filter((q) => q.subjectId === subject.id);
        if (pool.length === 0) {
          const fallback = await loadStaticFallbackBank();
          pool = fallback.questions.filter((q) => q.subjectId === subject.id);
        }
        if (pool.length > 0) {
          const filtered = applyOfflineLaunchFilter(pool, config);
          setLastSubject(subject.id);
          launchSession({
            title: subject.name,
            subtitle: `${filtered.length} MCQs · ${subtitleSuffix}`,
            subjectId: subject.id,
            returnOrigin: pendingOrigin,
            questions: filtered,
          });
        } else {
          setSubjectsError(
            isRateLimited
              ? 'Rate limit exceeded (429). Please wait a moment and try again.'
              : 'Failed to load questions for the selected subject.',
          );
        }
      } finally {
        setLoadingSession(false);
      }
    },
    [setLastSubject, launchSession, pendingOrigin, settings.defaultStudyMode, allBankQuestions],
  );

  const handleStartMockTest1 = useCallback(
    async (variant: 'standard' | 'fresh' = 'standard', mode: StudyMode = 'exam') => {
      setLoadingSession(true);
      setSubjectsError(null);
      setStudyMode(mode);
      try {
        const url =
          variant === 'fresh'
            ? `/api/mock-tests/mock-1?variant=fresh&t=${Date.now()}`
            : `/api/mock-tests/mock-1?t=${Date.now()}`;
        const res = await fetchWithBackoff(url, { cache: 'no-store' }, 2);
        if (res.status === 429) throw new Error('RATE_LIMITED');
        if (!res.ok) throw new Error('Unable to load Mock Test.');
        const data = (await res.json()) as {
          title: string;
          subtitle: string;
          durationMinutes?: number;
          questions: McqQuestion[];
        };
        launchSession({
          title: data.title,
          subtitle: data.subtitle,
          targetDurationMinutes: data.durationMinutes ?? 150,
          returnOrigin: 'mock-test',
          questions: data.questions,
        });
      } catch (err) {
        const isRateLimited = err instanceof Error && err.message === 'RATE_LIMITED';
        let bank = allBankQuestions;
        if (bank.length === 0 && !isRateLimited) {
          const liveStatic = await fetchLiveStaticBank();
          bank = liveStatic.questions;
        }
        if (bank.length === 0) {
          const fallback = await loadStaticFallbackBank();
          bank = fallback.questions;
        }
        const sampled = [...bank].sort(() => Math.random() - 0.5).slice(0, 150);
        if (sampled.length > 0) {
          launchSession({
            title:
              variant === 'fresh'
                ? 'FMGE Grand Mock Test (Fresh Mix)'
                : 'FMGE High-Yield Mock Test 1',
            subtitle: `${sampled.length} High-Yield MCQs Across Subjects`,
            targetDurationMinutes: 150,
            returnOrigin: 'mock-test',
            questions: sampled,
          });
        } else {
          setSubjectsError(
            isRateLimited
              ? 'Rate limit exceeded (429). Please wait a moment and try again.'
              : 'Unable to load Mock Test questions.',
          );
        }
      } finally {
        setLoadingSession(false);
      }
    },
    [allBankQuestions, launchSession],
  );

  const handleStartPastYearMock = useCallback(
    (
      mock: PastYearMockDataset,
      variant: 'exam' | 'refresher' | 'mistakes',
      options?: { limit?: number | 'all'; shuffle?: boolean },
    ) => {
      if (!mock.available || mock.questions.length === 0) {
        setSubjectsError(
          `${mock.meta.title} is not loaded yet. Re-attach ${mock.meta.sourceFileName} to import it.`,
        );
        return;
      }
      setSubjectsError(null);
      const limit = options?.limit ?? 'all';
      const applyLimit = (list: McqQuestion[]) =>
        limit === 'all' ? list : list.slice(0, Math.min(limit, list.length));

      if (variant === 'mistakes') {
        const missed = mock.questions.filter((q) => {
          const rec = progress.mistakesByQuestionId[q.id];
          return Boolean(rec && isMistakeDue(rec));
        });
        if (missed.length === 0) {
          setSubjectsError(`No active wrong questions remaining in ${mock.meta.title}.`);
          return;
        }
        const shuffled = [...missed].sort(() => Math.random() - 0.5);
        setStudyMode('tutor');
        launchSession({
          title: `${mock.meta.title} · Repeat Wrong`,
          subtitle: `${shuffled.length} Missed Questions from ${mock.meta.shortTitle}`,
          returnOrigin: 'mock-test',
          questions: shuffled,
        });
        return;
      }

      if (variant === 'refresher') {
        const pool = applyLimit([...mock.questions].sort(() => Math.random() - 0.5));
        setStudyMode('tutor');
        launchSession({
          title: `${mock.meta.title} · Refresher`,
          subtitle: `${pool.length}${limit !== 'all' ? ` of ${mock.questions.length}` : ''} Shuffled MCQs · Instant Feedback`,
          returnOrigin: 'mock-test',
          questions: pool,
        });
        return;
      }

      const orderedPool = options?.shuffle
        ? [...mock.questions].sort(() => Math.random() - 0.5)
        : mock.questions;
      const deck = applyLimit(orderedPool);
      const isFullPaper = deck.length >= mock.questions.length;
      const durationMinutes = isFullPaper
        ? mock.meta.durationMinutes
        : Math.max(15, Math.round((mock.meta.durationMinutes * deck.length) / mock.questions.length));
      setStudyMode('exam');
      launchSession({
        title: isFullPaper
          ? mock.meta.title
          : `${mock.meta.title} · ${deck.length}-MCQ Drill`,
        subtitle: `${deck.length} MCQs · ${mock.subjectCount} Subjects · Timed Exam`,
        targetDurationMinutes: durationMinutes,
        returnOrigin: 'mock-test',
        questions: deck,
      });
    },
    [progress.mistakesByQuestionId, launchSession],
  );

  const handleStartCrossBankRepeat = useCallback(
    async (options: {
      source: CrossBankSource;
      kind: 'due' | 'mistakes' | 'refresher';
      includeMastered: boolean;
      limit: number | 'all';
      mode: StudyMode;
      returnOrigin?: 'subjects' | 'readiness';
    }) => {
      setLoadingSession(true);
      setSubjectsError(null);
      try {
        const mainBank =
          options.source === 'all' || options.source === 'main'
            ? await loadAllBankQuestions()
            : allBankQuestions;
        const mocks =
          options.source === 'all' || options.source === 'mock'
            ? await ensurePastYearMocksLoaded()
            : pastYearMocks;
        const ladderBank =
          options.source === 'all' || options.source === 'ladder'
            ? await loadLadderQuestions()
            : ladderQuestions;

        const built = buildCrossBankRepeatDeck({
          source: options.source,
          kind: options.kind,
          includeMastered: options.includeMastered,
          limit: options.limit,
          mainProgress: progress,
          ladderProgress: ladder.progress,
          allBankQuestions: [...mainBank, ...customQuestions],
          ladderQuestions: ladderBank,
          pastYearMocks: mocks,
        });

        if (built.questions.length === 0) {
          setSubjectsError(
            options.kind === 'due'
              ? 'No questions are due for review right now.'
              : options.kind === 'mistakes'
                ? 'No wrong questions are currently queued for that selection.'
                : 'No questions available for a refresher drill yet.',
          );
          return;
        }

        setStudyMode(options.mode);
        launchSession({
          title: built.title,
          subtitle: built.subtitle,
          returnOrigin: options.returnOrigin ?? 'readiness',
          isCrossBank: true,
          questions: built.questions,
        });
      } finally {
        setLoadingSession(false);
      }
    },
    [
      loadAllBankQuestions,
      allBankQuestions,
      customQuestions,
      loadLadderQuestions,
      ladderQuestions,
      ensurePastYearMocksLoaded,
      pastYearMocks,
      progress,
      ladder.progress,
      launchSession,
    ],
  );

  const handleStartFinalMix = useCallback(
    async (options: {
      subjectIds: string[];
      limit: number | 'all';
      mode: StudyMode;
      label: string;
    }) => {
      setLoadingSession(true);
      setSubjectsError(null);
      setStudyMode(options.mode);
      const params = new URLSearchParams({
        mode: 'auto',
        subjects: options.subjectIds.join(','),
        limit: String(options.limit),
        t: String(Date.now()),
      });

      try {
        const res = await fetchWithBackoff(`/api/practice/mixed?${params.toString()}`, {
          cache: 'no-store',
        }, 2);
        if (res.status === 429) throw new Error('RATE_LIMITED');
        if (!res.ok) throw new Error('Unable to create final MCQ mix.');
        const data = (await res.json()) as { questions: McqQuestion[] };
        launchSession({
          title: options.label,
          subtitle: `${data.questions.length} Randomized MCQs Across ${options.subjectIds.length} Subjects`,
          returnOrigin: 'mock-test',
          questions: data.questions,
        });
      } catch (err) {
        const isRateLimited = err instanceof Error && err.message === 'RATE_LIMITED';
        let bank = allBankQuestions;
        if (bank.length === 0 && !isRateLimited) {
          const liveStatic = await fetchLiveStaticBank();
          bank = liveStatic.questions;
        }
        if (bank.length === 0) {
          const fallback = await loadStaticFallbackBank();
          bank = fallback.questions;
        }
        const idSet = new Set(options.subjectIds);
        const filtered = bank.filter((q) => idSet.has(q.subjectId));
        filtered.sort(() => Math.random() - 0.5);
        const sliced =
          options.limit === 'all' ? filtered : filtered.slice(0, options.limit);
        if (sliced.length > 0) {
          launchSession({
            title: options.label,
            subtitle: `${sliced.length} Randomized MCQs Across ${options.subjectIds.length} Subjects`,
            returnOrigin: 'mock-test',
            questions: sliced,
          });
        } else {
          setSubjectsError(
            isRateLimited
              ? 'Rate limit exceeded (429). Please wait a moment and try again.'
              : 'Unable to build final MCQ mix.',
          );
        }
      } finally {
        setLoadingSession(false);
      }
    },
    [allBankQuestions, launchSession],
  );

  const handleOpenPriorityBuilder = useCallback(() => {
    setPriorityOpen(true);
    void (async () => {
      if (allBankQuestions.length === 0) {
        await loadAllBankQuestions();
      }
      if (!pastYearMocksChecked) {
        await ensurePastYearMocksLoaded();
      }
    })();
  }, [
    allBankQuestions.length,
    pastYearMocksChecked,
    loadAllBankQuestions,
    ensurePastYearMocksLoaded,
  ]);

  const loadMergedBankPools = useCallback(async () => {
    const [bank, mocks, ladderBank] = await Promise.all([
      loadAllBankQuestions(),
      ensurePastYearMocksLoaded(),
      loadLadderQuestions(),
    ]);
    const mainBank = [...bank, ...customQuestions];
    const mockQs = mocks
      .filter((m) => m.available && m.questions.length > 0)
      .flatMap((m) => m.questions);
    const ladderPyqs = ladderBank.filter((q) => q.yearTag === 'PYQ');

    const seenAll = new Set<string>();
    const all: McqQuestion[] = [];
    for (const q of [...mainBank, ...mockQs, ...ladderBank]) {
      if (!seenAll.has(q.id)) {
        seenAll.add(q.id);
        all.push(q);
      }
    }

    const seenPyq = new Set<string>();
    const pyq: McqQuestion[] = [];
    for (const q of [...mockQs, ...ladderPyqs]) {
      if (!seenPyq.has(q.id)) {
        seenPyq.add(q.id);
        pyq.push(q);
      }
    }
    return { mainBank, ladderBank, mockQs, all, pyq };
  }, [loadAllBankQuestions, loadLadderQuestions, ensurePastYearMocksLoaded, customQuestions]);

  const handleStartMergedPyq = useCallback(
    async (options: {
      limit: number | 'all';
      adaptive: boolean;
      subjectId?: string;
      label?: string;
    }) => {
      setLoadingSession(true);
      setSubjectsError(null);
      try {
        const pools = await loadMergedBankPools();
        const filtered = options.subjectId
          ? pools.pyq.filter((q) => normalizeToCoreSubjectId(q) === options.subjectId)
          : pools.pyq;

        if (filtered.length === 0) {
          setSubjectsError('No PYQ questions are available for this selection yet.');
          return;
        }

        if (options.adaptive) {
          const picked = selectAdaptiveQuestions(filtered, {
            limit: options.limit,
            strategy: 'pyq_adaptive',
            cache: adaptiveCache,
          });
          setStudyMode('tutor');
          launchSession({
            title: options.label ?? 'Merged PYQ Adaptive Session',
            subtitle: `${picked.questions.length} PYQs · ${picked.stats.missedIncluded} missed · ${picked.stats.dueIncluded} due · ${picked.stats.freshIncluded} fresh`,
            returnOrigin: 'subjects',
            isCrossBank: true,
            questions: picked.questions,
          });
        } else {
          const shuffled = [...filtered];
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          const deck =
            options.limit === 'all' ? shuffled : shuffled.slice(0, options.limit);
          setStudyMode('tutor');
          launchSession({
            title: options.label ?? 'Merged PYQ Random Mix',
            subtitle: `${deck.length} Combined Past Year Questions (Papers + Ladder PYQs)`,
            returnOrigin: 'subjects',
            isCrossBank: true,
            questions: deck,
          });
        }
      } finally {
        setLoadingSession(false);
      }
    },
    [loadMergedBankPools, adaptiveCache, launchSession],
  );

  const handleStartAdaptiveTraining = useCallback(
    async (options?: {
      source?: 'all' | 'pyq' | 'main' | 'ladder';
      strategy?: 'adaptive' | 'weak_focus' | 'mistakes_boost';
      limit?: number;
      subjectId?: string;
      label?: string;
    }) => {
      setLoadingSession(true);
      setSubjectsError(null);
      try {
        const pools = await loadMergedBankPools();
        const source = options?.source ?? 'all';
        const strategy = options?.strategy ?? 'adaptive';
        const limit = options?.limit ?? 25;

        let basePool: McqQuestion[];
        if (source === 'pyq') basePool = pools.pyq;
        else if (source === 'main') basePool = pools.mainBank;
        else if (source === 'ladder') basePool = pools.ladderBank;
        else basePool = pools.all;

        const filtered = options?.subjectId
          ? basePool.filter((q) => normalizeToCoreSubjectId(q) === options.subjectId)
          : basePool;

        if (filtered.length === 0) {
          setSubjectsError('No questions available for adaptive training yet.');
          return;
        }

        const picked = selectAdaptiveQuestions(filtered, {
          limit,
          strategy,
          cache: adaptiveCache,
        });

        setStudyMode('tutor');
        launchSession({
          title:
            options?.label ??
            (strategy === 'mistakes_boost'
              ? 'High-Risk Mistake Drill'
              : strategy === 'weak_focus'
                ? 'Weak-Focus Adaptive Set'
                : 'Adaptive Smart Trainer'),
          subtitle: `${picked.questions.length} MCQs · ${picked.stats.missedIncluded} missed · ${picked.stats.dueIncluded} due · ${picked.stats.avgErrorProb}% avg miss risk`,
          returnOrigin: activeView === 'readiness' ? 'readiness' : 'subjects',
          isCrossBank: true,
          questions: picked.questions,
        });
      } finally {
        setLoadingSession(false);
      }
    },
    [loadMergedBankPools, adaptiveCache, launchSession, activeView],
  );

  const handleOpenLadderSubject = useCallback((subjectId: LadderSubjectId) => {
    setPendingLadderSubjectId(subjectId);
    setActiveView('ladder');
  }, []);

  const startMissedSession = useCallback(
    async (withFresh: boolean) => {
      setLoadingSession(true);
      setSubjectsError(null);
      try {
        const records = Object.values(
          mergeStudyProgressForMixedSession(progress, ladder.progress).mistakesByQuestionId,
        );
        const { missed, pool } = await loadMissedPool({
          records,
          knownQuestions: [
            ...allBankQuestions,
            ...ladderQuestions,
            ...pastYearMocks.flatMap((m) => m.questions),
          ],
          customQuestions,
          loadFullBank: loadAllBankQuestions,
          withFresh,
        });
        const limit = withFresh ? 25 : 30;
        const shuffle = <T,>(items: T[]) => [...items].sort(() => Math.random() - 0.5);
        const now = Date.now();
        const due = new Set(records.filter((r) => isMistakeDue(r, now)).map((r) => r.questionId));
        // Due questions first; the mix keeps about 40% of its slots for fresh ones
        const chosen = [
          ...shuffle(missed.filter((q) => due.has(q.id))),
          ...shuffle(missed.filter((q) => !due.has(q.id))),
        ].slice(0, withFresh ? 15 : limit);

        let fresh: McqQuestion[] = [];
        if (withFresh) {
          const missedIds = new Set(records.map((r) => r.questionId));
          fresh = selectAdaptiveQuestions(
            pool.filter((q) => !missedIds.has(q.id)),
            { limit: limit - chosen.length, strategy: 'adaptive', cache: adaptiveCache },
          ).questions;
        }

        const questions = shuffle([...chosen, ...fresh]);
        if (questions.length === 0) {
          setSubjectsError(
            records.length === 0 && !withFresh
              ? 'No missed questions are queued.'
              : 'Could not load the questions. Check your connection and try again.',
          );
          return;
        }
        launchSession({
          title: withFresh ? 'Mistakes + Adaptive Mix' : 'Cross-Bank Mistake Recall',
          subtitle: `${questions.length} MCQs · ${chosen.length} missed · ${fresh.length} fresh`,
          returnOrigin: 'subjects',
          isCrossBank: true,
          questions,
        });
      } finally {
        setLoadingSession(false);
      }
    },
    [
      progress,
      ladder.progress,
      allBankQuestions,
      ladderQuestions,
      pastYearMocks,
      customQuestions,
      loadAllBankQuestions,
      adaptiveCache,
      launchSession,
    ],
  );
  const handleStartMistakeRecall = useCallback(
    () => startMissedSession(false),
    [startMissedSession],
  );
  const handleStartMistakeMix = useCallback(
    () => startMissedSession(true),
    [startMissedSession],
  );

  const handleStartWeakTopicDrill = useCallback(
    async (topic?: string) => {
      setLoadingSession(true);
      setSubjectsError(null);
      try {
        const pools = await loadMergedBankPools();
        const combinedProgress = mergeStudyProgressForMixedSession(progress, ladder.progress);
        const result = buildPriorityQuestionSet(
          pools.all,
          combinedProgress,
          {
            focusMode: topic ? 'custom_priority' : 'weak_topics_first',
            subjectIds: [],
            topics: topic ? [topic] : [],
            difficulties: [],
            imageOnly: false,
            includeReworkedMistakes: true,
            shuffle: true,
            questionLimit: 20,
          },
          adaptiveCache,
        );
        if (result.questions.length > 0) {
          launchSession({
            title: topic ? `Weak Topic Drill: ${topic}` : result.label,
            subtitle: result.rationale,
            returnOrigin: activeView === 'readiness' ? 'readiness' : 'subjects',
            isCrossBank: true,
            questions: result.questions,
          });
        } else {
          setSubjectsError('No weak-topic drill questions found.');
        }
      } finally {
        setLoadingSession(false);
      }
    },
    [loadMergedBankPools, progress, ladder.progress, adaptiveCache, activeView, launchSession],
  );

  const handleStartImageSpotters = useCallback(async () => {
    setLoadingSession(true);
    setSubjectsError(null);
    try {
      const pools = await loadMergedBankPools();
      const combinedProgress = mergeStudyProgressForMixedSession(progress, ladder.progress);
      const result = buildPriorityQuestionSet(
        pools.all,
        combinedProgress,
        {
          focusMode: 'custom_priority',
          subjectIds: [],
          topics: [],
          difficulties: [],
          imageOnly: true,
          includeReworkedMistakes: true,
          shuffle: true,
          questionLimit: 24,
        },
        adaptiveCache,
      );
      if (result.questions.length > 0) {
        launchSession({
          title: 'Clinical Image Spotters',
          subtitle: `${result.questions.length} Illustrated Plates & Scans`,
          returnOrigin: 'subjects',
          isCrossBank: true,
          questions: result.questions,
        });
      } else {
        setSubjectsError('No clinical image spotter questions loaded yet.');
      }
    } finally {
      setLoadingSession(false);
    }
  }, [loadMergedBankPools, progress, ladder.progress, adaptiveCache, launchSession]);

  const handleRateQuestion = useCallback(
    async (question: McqQuestion, stars: number) => {
      const prevUserStars = progress.ratingsByQuestionId[question.id];
      rateQuestionLocal(question.id, stars);

      try {
        const res = await fetch(
          `/api/questions/${encodeURIComponent(question.id)}/rate`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stars, previousStars: prevUserStars }),
          },
        );
        if (!res.ok) return;
        const updated = (await res.json()) as {
          questionId: string;
          subjectId: string;
          rating: number;
          ratingCount: number;
        };

        setPracticeSession((prev) =>
          prev
            ? {
                ...prev,
                questions: prev.questions.map((q) =>
                  q.id === updated.questionId
                    ? { ...q, rating: updated.rating, ratingCount: updated.ratingCount }
                    : q,
                ),
              }
            : null,
        );
        setAllBankQuestions((prev) =>
          prev.map((q) =>
            q.id === updated.questionId
              ? { ...q, rating: updated.rating, ratingCount: updated.ratingCount }
              : q,
          ),
        );
      } catch {
        // Local star rating already persisted in localStorage
      }
    },
    [progress.ratingsByQuestionId, rateQuestionLocal],
  );

  const [savedBankQuestions, setSavedBankQuestions] = useState<McqQuestion[]>([]);

  const loadSavedHubQuestions = useCallback(async () => {
    const hasNotes = Object.keys(progress.notesByQuestionId).some((k) =>
      Boolean(progress.notesByQuestionId[k]?.trim()),
    );
    if (
      progress.bookmarkedIds.length === 0 &&
      progress.flaggedIds.length === 0 &&
      !hasNotes
    ) {
      setBookmarkedQuestions([]);
      setSavedBankQuestions([]);
      return;
    }
    setLoadingBookmarks(true);
    try {
      const bank = [...(await loadAllBankQuestions()), ...customQuestions];
      setSavedBankQuestions(bank);
      const idSet = new Set(progress.bookmarkedIds);
      setBookmarkedQuestions(bank.filter((q) => idSet.has(q.id)));
    } catch {
      setBookmarkedQuestions([]);
      setSavedBankQuestions([]);
    } finally {
      setLoadingBookmarks(false);
    }
  }, [
    progress.bookmarkedIds,
    progress.flaggedIds,
    progress.notesByQuestionId,
    loadAllBankQuestions,
    customQuestions,
  ]);

  useEffect(() => {
    let cancelled = false;
    if (activeView === 'bookmarks') {
      void loadSavedHubQuestions();
    } else if (activeView === 'readiness') {
      void (async () => {
        if (allBankQuestions.length === 0) {
          await loadAllBankQuestions();
        }
        if (cancelled) return;
        if (!pastYearMocksChecked) {
          await ensurePastYearMocksLoaded();
        }
      })();
    } else if (activeView === 'mock-test') {
      if (!pastYearMocksChecked) {
        void ensurePastYearMocksLoaded();
      }
    }
    return () => {
      cancelled = true;
    };
  }, [
    activeView,
    allBankQuestions.length,
    pastYearMocksChecked,
    loadSavedHubQuestions,
    loadAllBankQuestions,
    ensurePastYearMocksLoaded,
  ]);

  const bankWithCustom = useMemo(
    () => (allBankQuestions.length > 0 ? [...allBankQuestions, ...customQuestions] : []),
    [allBankQuestions, customQuestions],
  );

  const notedQuestions = useMemo(() => {
    const pool = bankWithCustom.length > 0 ? bankWithCustom : savedBankQuestions;
    return pool.filter((q) => Boolean(progress.notesByQuestionId[q.id]?.trim()));
  }, [bankWithCustom, savedBankQuestions, progress.notesByQuestionId]);

  const flaggedQuestions = useMemo(() => {
    const pool = bankWithCustom.length > 0 ? bankWithCustom : savedBankQuestions;
    const flagSet = new Set(progress.flaggedIds);
    return pool.filter((q) => flagSet.has(q.id));
  }, [bankWithCustom, savedBankQuestions, progress.flaggedIds]);

  const totalQuestionCount = useMemo(
    () => subjects.reduce((sum, s) => sum + s.questionCount, 0),
    [subjects],
  );

  const crossBankCounts = useMemo(
    () =>
      computeCrossBankMistakeCounts(
        progress,
        ladder.progress,
        bankWithCustom,
        ladderQuestions,
        pastYearMocks,
      ),
    [progress, ladder.progress, bankWithCustom, ladderQuestions, pastYearMocks],
  );

  const mergedCrossBankProgress = useMemo(
    () => mergeStudyProgressForMixedSession(progress, ladder.progress),
    [progress, ladder.progress],
  );

  const mergedAllQuestions = useMemo(() => {
    const seen = new Set<string>();
    const out: McqQuestion[] = [];
    for (const q of [...allBankQuestions, ...customQuestions]) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        out.push(q);
      }
    }
    for (const mock of pastYearMocks) {
      if (!mock.available) continue;
      for (const q of mock.questions) {
        if (!seen.has(q.id)) {
          seen.add(q.id);
          out.push(q);
        }
      }
    }
    for (const q of ladderQuestions) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        out.push(q);
      }
    }
    return out;
  }, [allBankQuestions, customQuestions, pastYearMocks, ladderQuestions]);

  // Seed historical progress/mistakes into the adaptive equation cache whenever banks finish loading
  useEffect(() => {
    if (mergedAllQuestions.length === 0) return;
    const key = `${allBankQuestions.length}:${ladderQuestions.length}:${pastYearMocksChecked ? 1 : 0}`;
    if (adaptiveSeedKeyRef.current === key) return;
    adaptiveSeedKeyRef.current = key;
    const seeded = seedAdaptiveCacheFromProgress(
      progress,
      ladder.progress,
      mergedAllQuestions,
    );
    setAdaptiveCache(seeded);
  }, [
    allBankQuestions.length,
    ladderQuestions.length,
    pastYearMocksChecked,
    mergedAllQuestions,
    progress,
    ladder.progress,
  ]);

  const isLadderQuestionId = useCallback(
    (questionId: string) =>
      questionId.startsWith('anat-') ||
      questionId.startsWith('biochem-') ||
      questionId.startsWith('physio-') ||
      questionId.startsWith('pharma-') ||
      questionId.startsWith('micro-') ||
      questionId.startsWith('fmt-') ||
      questionId.startsWith('psych-') ||
      questionId.startsWith('radio-') ||
      questionId.startsWith('obgyn-') ||
      questionId.startsWith('ophth-') ||
      questionId.startsWith('patho-') ||
      questionId.startsWith('psm-') ||
      questionId.startsWith('lmed-') ||
      questionId.startsWith('lped-') ||
      questionId.startsWith('lent-') ||
      questionId.startsWith('lort-') ||
      questionId.startsWith('lsrg-') ||
      ladderQuestions.some((q) => q.id === questionId),
    [ladderQuestions],
  );

  const exitLabel = useMemo(() => {
    if (practiceSession?.returnOrigin === 'readiness') return 'Back to Readiness';
    if (practiceSession?.returnOrigin === 'mock-test') return 'Back to Mock Test';
    if (practiceSession?.returnOrigin === 'bookmarks') return 'Back to Bookmarks';
    if (practiceSession?.returnOrigin === 'custom') return 'Back to Custom';
    return 'Back to Subjects';
  }, [practiceSession?.returnOrigin]);

  if (!hasCompletedIntro) {
    return (
      <Suspense
        fallback={
          <div className="min-h-[100dvh] flex items-center justify-center bg-[#EEF3FC] dark:bg-[#0B0F17] text-sm text-stone-600 dark:text-stone-400">
            Loading workspace...
          </div>
        }
      >
        <WelcomeSplashView
          totalQuestions={totalQuestionCount}
          subjectCount={subjects.length}
          onEnterWorkspace={() => {
            completeIntro();
            setActiveView('subjects');
          }}
          onStartMockTest={() => {
            completeIntro();
            void handleStartMockTest1('standard');
          }}
        />
      </Suspense>
    );
  }

  const isLockedPracticeShell =
    (activeView === 'practice' &&
      Boolean(practiceSession) &&
      !practiceSession?.finished) ||
    (activeView === 'ladder-practice' &&
      Boolean(ladderSession) &&
      !ladderSession?.finished);

  return (
    <div
      className={`relative flex flex-col bg-[#EEF3FC] dark:bg-[#0B0F17] text-stone-900 dark:text-stone-100 ${
        isLockedPracticeShell
          ? 'h-[100dvh] overflow-hidden'
          : 'min-h-[100dvh] overflow-x-clip'
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#1E3A8A] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Subtle Ambient Gradient Mesh for Crisp Glass Depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -top-40 -left-32 w-[560px] h-[560px] rounded-full bg-blue-500/14 dark:bg-blue-700/12 blur-3xl" />
        <div className="absolute top-1/4 -right-36 w-[480px] h-[480px] rounded-full bg-cyan-400/12 dark:bg-teal-700/10 blur-3xl" />
        <div className="absolute -bottom-40 left-1/4 w-[520px] h-[520px] rounded-full bg-indigo-400/10 dark:bg-indigo-800/10 blur-3xl" />
      </div>

      {/* Tablet & Desktop 3-Zone Frosted Top Bar */}
      <header className="hidden md:block sticky top-0 z-40 shrink-0 pt-safe glass-bar border-b">
        <div
          className={`max-w-7xl mx-auto px-4 lg:px-6 flex items-center justify-between gap-3 lg:gap-8 ${
            isLockedPracticeShell ? 'h-14' : 'h-16'
          }`}
        >
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => requestNavigation('subjects')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg whitespace-nowrap shrink-0"
          >
            <MasterPrepLogo size={32} />
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-2.5 lg:gap-5 text-xs lg:text-sm font-medium min-w-0"
          >
            {(
              [
                {
                  id: 'subjects',
                  label: 'Subjects',
                  active:
                    activeView === 'subjects' ||
                    (activeView === 'practice' &&
                      (!practiceSession?.returnOrigin ||
                        practiceSession.returnOrigin === 'subjects')),
                  isLadder: false,
                  onClick: () => requestNavigation('subjects'),
                },
                {
                  id: 'ladder',
                  label: 'Ladder Qbank',
                  active: activeView === 'ladder' || activeView === 'ladder-practice',
                  isLadder: true,
                  onClick: () => requestNavigation('ladder'),
                },
                {
                  id: 'readiness',
                  label: 'Readiness',
                  active:
                    activeView === 'readiness' ||
                    (activeView === 'practice' &&
                      practiceSession?.returnOrigin === 'readiness'),
                  isLadder: false,
                  onClick: () => {
                    requestNavigation('readiness');
                    void loadAllBankQuestions();
                  },
                },
                {
                  id: 'mock-test',
                  label: 'Mock Test',
                  active:
                    activeView === 'mock-test' ||
                    (activeView === 'practice' &&
                      practiceSession?.returnOrigin === 'mock-test'),
                  isLadder: false,
                  onClick: () => requestNavigation('mock-test'),
                },
                {
                  id: 'mindmaps',
                  label: 'Mind Maps',
                  active: activeView === 'mindmaps',
                  isLadder: false,
                  onClick: () => requestNavigation('mindmaps'),
                },
                {
                  id: 'bookmarks',
                  label: 'Bookmarks',
                  active:
                    activeView === 'bookmarks' ||
                    (activeView === 'practice' &&
                      practiceSession?.returnOrigin === 'bookmarks'),
                  isLadder: false,
                  onClick: () => requestNavigation('bookmarks'),
                },
                {
                  id: 'custom',
                  label: 'Custom',
                  active:
                    activeView === 'custom' ||
                    (activeView === 'practice' && practiceSession?.returnOrigin === 'custom'),
                  isLadder: false,
                  onClick: () => requestNavigation('custom'),
                },
                {
                  id: 'settings',
                  label: 'Settings',
                  active: activeView === 'settings',
                  isLadder: false,
                  onClick: () => requestNavigation('settings'),
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className={`min-h-[44px] px-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  item.active
                    ? item.isLadder
                      ? 'border-indigo-600 dark:border-indigo-400 text-slate-900 dark:text-white font-semibold'
                      : 'border-[#1D4ED8] dark:border-sky-400 text-slate-900 dark:text-white font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Actions */}
          <div className="shrink-0 flex items-center gap-2">
            {mcqUpdate?.hasUpdate && (
              <button
                type="button"
                onClick={() => void handleApplyMcqUpdate()}
                disabled={updatingMcqs}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all shadow-sm whitespace-nowrap shrink-0 disabled:opacity-60"
                title={`Sync ${mcqUpdate.newQuestionCount > 0 ? `+${mcqUpdate.newQuestionCount} new` : 'latest'} MCQs`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${updatingMcqs ? 'animate-spin' : ''}`} />
                <span>
                  {updatingMcqs
                    ? 'Updating...'
                    : mcqUpdate.newQuestionCount > 0
                      ? `Update +${mcqUpdate.newQuestionCount}`
                      : 'Update MCQs'}
                </span>
              </button>
            )}
            {pwa.isInstallable && (
              <button
                type="button"
                onClick={() => void pwa.install()}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[#1D4ED8] dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
                title="Install FMGE Master Prep in Google Chrome"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Install</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] hover:border-blue-400/60 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>
            <button
              type="button"
              onClick={handleOpenPriorityBuilder}
              className="min-h-[40px] px-3 lg:px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Priority Builder</span>
              <span className="lg:hidden">Priority</span>
            </button>
          </div>
        </div>
      </header>

      {/* Phone & Narrow Tablet Compact Frosted Top App Bar */}
      <header
        className={`md:hidden sticky top-0 z-40 shrink-0 pt-safe glass-bar border-b ${
          isLockedPracticeShell ? 'hidden' : ''
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => requestNavigation('subjects')}
            className="whitespace-nowrap shrink-0"
          >
            <MasterPrepLogo size={28} />
          </button>

          <div className="flex items-center gap-0.5">
            {mcqUpdate?.hasUpdate && (
              <button
                type="button"
                onClick={() => void handleApplyMcqUpdate()}
                disabled={updatingMcqs}
                aria-label="Update new MCQs"
                className="min-h-[38px] px-2.5 mr-1 rounded-xl bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                title="Update new MCQs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${updatingMcqs ? 'animate-spin' : ''}`} />
                <span>
                  {updatingMcqs
                    ? '...'
                    : mcqUpdate.newQuestionCount > 0
                      ? `+${mcqUpdate.newQuestionCount}`
                      : 'Update'}
                </span>
              </button>
            )}
            {pwa.isInstallable && (
              <button
                type="button"
                onClick={() => void pwa.install()}
                aria-label="Install app in Google Chrome"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#1D4ED8] dark:text-sky-400"
                title="Install app in Google Chrome"
              >
                <Download className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenPriorityBuilder}
              aria-label="Open priority set builder"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-stone-700 dark:text-stone-300"
            >
              <SlidersHorizontal className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => requestNavigation('settings')}
              aria-label="Open settings and offline downloads"
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                activeView === 'settings'
                  ? 'text-[#1D4ED8] dark:text-sky-400'
                  : 'text-stone-700 dark:text-stone-300'
              }`}
            >
              <Settings className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl flex items-center justify-center text-stone-700 dark:text-stone-300"
            >
              {theme === 'dark' ? (
                <Sun className="w-5 h-5 text-amber-400" />
              ) : (
                <Moon className="w-5 h-5 text-indigo-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className={`relative z-10 flex-1 w-full max-w-7xl mx-auto focus:outline-none ${
          isLockedPracticeShell
            ? 'min-h-0 flex flex-col px-3 sm:px-6 lg:px-8 pt-2.5 sm:pt-4 pb-2 overflow-hidden'
            : `px-4 sm:px-6 lg:px-8 py-5 sm:py-6 ${
                activeView !== 'practice' && activeView !== 'ladder-practice'
                  ? 'pb-24 md:pb-10'
                  : ''
              }`
        }`}
      >
        {subjectsError && (activeView !== 'subjects' || subjects.length > 0) && (
          <div className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/50 px-4 py-3 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3 animate-panel-reveal">
            <span className="inline-flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="break-words">{subjectsError}</span>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {activeView === 'subjects' && (
                <button
                  type="button"
                  onClick={() => void fetchSubjects()}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubjectsError(null)}
                aria-label="Dismiss error"
                className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <Suspense
          fallback={
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-stone-600 dark:text-stone-400">
              Loading view...
            </div>
          }
        >
          {loadingSession ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-stone-600 dark:text-stone-400 animate-pulse">
              Preparing MCQ deck...
            </div>
          ) : activeView === 'subjects' ? (
          <SubjectBrowser
            subjects={subjects}
            allBankQuestions={allBankQuestions}
            ladderQuestions={ladderQuestions}
            pastYearMocks={pastYearMocks}
            loading={loadingSubjects}
            loadingCrossBank={loadingBank || loadingLadderBank || loadingPastYearMocks}
            error={subjectsError}
            progress={progress}
            ladderProgress={ladder.progress}
            adaptiveCache={adaptiveCache}
            streakMetrics={streakMetrics}
            studyMode={studyMode}
            onChangeStudyMode={setStudyMode}
            onSelectSubject={(subject) => {
              setPendingOrigin('subjects');
              setPendingSubject(subject);
            }}
            onStartMergedPyq={(opts) => void handleStartMergedPyq(opts)}
            onStartAdaptiveTraining={(opts) => void handleStartAdaptiveTraining(opts)}
            onStartPastYearMock={handleStartPastYearMock}
            onOpenLadderSubject={handleOpenLadderSubject}
            onOpenReadiness={() => {
              requestNavigation('readiness');
            }}
            onStartDueReview={() =>
              void handleStartCrossBankRepeat({
                source: 'all',
                kind: 'due',
                includeMastered: false,
                limit: 15,
                mode: 'tutor',
                returnOrigin: 'subjects',
              })
            }
            onStartMistakeRecall={() => void handleStartMistakeRecall()}
            onStartMistakeMix={() => void handleStartMistakeMix()}
            onStartWeakTopicDrill={(topic) => void handleStartWeakTopicDrill(topic)}
            onStartImageSpotters={() => void handleStartImageSpotters()}
            onOpenPriorityBuilder={handleOpenPriorityBuilder}
            onOpenSearchModal={handleOpenSearchModal}
            onChangeDailyGoal={setDailyGoal}
            onDeleteSessionRecord={deleteSessionHistoryEntry}
            onClearSessionHistory={clearSessionHistory}
            onImportBackup={importProgressBackup}
            onRetryLoad={() => void fetchSubjects()}
            mcqUpdate={mcqUpdate}
            updatingMcqs={updatingMcqs}
            checkingUpdates={checkingUpdates}
            updateNotice={updateNotice}
            onDismissUpdateNotice={() => setUpdateNotice(null)}
            onCheckUpdates={() => void handleCheckForMcqUpdates()}
            onApplyMcqUpdate={() => void handleApplyMcqUpdate()}
          />
        ) : activeView === 'ladder' ? (
          <LadderQbankView
            progress={ladder.progress}
            studyMode={ladderStudyMode}
            onChangeStudyMode={setLadderStudyMode}
            activeSession={
              ladderSession && !ladderSession.finished
                ? {
                    title: ladderSession.title,
                    subtitle: ladderSession.subtitle,
                    subjectId: ladderSession.subjectId ?? 'ladder-anatomy',
                    questionCount: ladderSession.questions.length,
                  }
                : null
            }
            onResumeActiveSession={() => setActiveView('ladder-practice')}
            onLaunchSession={launchLadderSession}
            onResetSubjectProgress={(subjectId) => {
              if (ladderSession?.subjectId === subjectId) {
                setLadderSession(null);
              }
              ladder.resetLadderSubjectProgress(subjectId);
            }}
            onResetProgress={() => {
              setLadderSession(null);
              ladder.resetLadderProgress();
            }}
            initialSubjectId={pendingLadderSubjectId}
            onConsumeInitialSubjectId={() => setPendingLadderSubjectId(null)}
          />
        ) : activeView === 'ladder-practice' && ladderSession ? (
          <McqPracticeView
            sessionId={ladderSession.sessionId}
            title={ladderSession.title}
            subtitle={ladderSession.subtitle}
            questions={ladderSession.questions}
            studyMode={ladderStudyMode}
            onChangeStudyMode={setLadderStudyMode}
            progress={ladder.progress}
            fontScale={settings.fontScale}
            soundEnabled={settings.soundEnabled}
            autoAdvance={settings.autoAdvance}
            showTimer={settings.showTimer}
            targetDurationMinutes={ladderSession.targetDurationMinutes}
            exitLabel="Back to Ladder Qbank"
            onSessionFinished={() =>
              setLadderSession((prev) => (prev ? { ...prev, finished: true } : null))
            }
            onRecordAnswer={(q, selectedIndex, isCorrect) => {
              ladder.recordAnswer(q, selectedIndex, isCorrect);
              setAdaptiveCache(recordAdaptiveAnswer(q, isCorrect));
            }}
            onToggleBookmark={ladder.toggleBookmark}
            onToggleFlag={ladder.toggleFlagQuestion}
            onRateQuestion={(q, stars) => ladder.rateQuestionLocal(q.id, stars)}
            onSaveNote={ladder.saveQuestionNote}
            onRecordCompletedSession={ladder.recordCompletedSession}
            onStartMissedReview={(missed) => {
              const shuffled = [...missed].sort(() => Math.random() - 0.5);
              launchLadderSession({
                subjectId: ladderSession.subjectId,
                title: 'Ladder Missed Review',
                subtitle: `${shuffled.length} Ladder Re-Work Items`,
                questions: shuffled,
                mode: ladderStudyMode,
              });
            }}
            onResetSession={() =>
              setLadderSession((prev) => (prev ? { ...prev, finished: false } : null))
            }
            onExit={(clearSession) => {
              if (clearSession || ladderSession.finished) {
                setLadderSession(null);
              }
              setActiveView('ladder');
            }}
          />
        ) : activeView === 'readiness' ? (
          <ReadinessView
            subjects={subjects}
            allBankQuestions={bankWithCustom}
            ladderQuestions={ladderQuestions}
            pastYearMocks={pastYearMocks}
            loadingBank={loadingBank}
            loadingCrossBank={loadingBank || loadingLadderBank || loadingPastYearMocks}
            progress={progress}
            ladderProgress={ladder.progress}
            adaptiveCache={adaptiveCache}
            onSelectSubject={(subject) => {
              setPendingOrigin('readiness');
              setPendingSubject(subject);
            }}
            onStartWeakTopicDrill={(topic) => void handleStartWeakTopicDrill(topic)}
            onStartAdaptiveTraining={(opts) => void handleStartAdaptiveTraining(opts)}
            onStartCrossBankRepeat={(opts) => void handleStartCrossBankRepeat(opts)}
            onGoToSubjects={() => requestNavigation('subjects')}
          />
        ) : activeView === 'mock-test' ? (
          <MockTestView
            subjects={subjects}
            lastSubjectId={progress.lastSubjectId}
            progress={progress}
            pastYearMocks={pastYearMocks}
            loadingPastYearMocks={loadingPastYearMocks}
            crossBankActiveMistakes={crossBankCounts.totalActive}
            activeSession={
              practiceSession && !practiceSession.finished
                ? {
                    title: practiceSession.title,
                    subtitle: practiceSession.subtitle,
                    questionCount: practiceSession.questions.length,
                  }
                : null
            }
            onResumeActiveSession={() => setActiveView('practice')}
            onSelectSubject={(subject) => {
              setPendingOrigin('mock-test');
              setPendingSubject(subject);
            }}
            onStartMockTest1={(mode) => void handleStartMockTest1('standard', mode ?? 'exam')}
            onStartMockTestFresh={() => void handleStartMockTest1('fresh', 'exam')}
            onStartPastYearMock={handleStartPastYearMock}
            onOpenReadinessRepeat={() => {
              requestNavigation('readiness');
            }}
            onStartFinalMix={(opts) => void handleStartFinalMix(opts)}
            loadingSession={loadingSession}
          />
        ) : activeView === 'practice' && practiceSession ? (
          <McqPracticeView
            sessionId={practiceSession.sessionId}
            title={practiceSession.title}
            subtitle={practiceSession.subtitle}
            questions={practiceSession.questions}
            studyMode={studyMode}
            onChangeStudyMode={setStudyMode}
            progress={practiceSession.isCrossBank ? mergedCrossBankProgress : progress}
            fontScale={settings.fontScale}
            soundEnabled={settings.soundEnabled}
            autoAdvance={settings.autoAdvance}
            showTimer={settings.showTimer}
            targetDurationMinutes={practiceSession.targetDurationMinutes}
            exitLabel={exitLabel}
            onSessionFinished={() =>
              setPracticeSession((prev) => (prev ? { ...prev, finished: true } : null))
            }
            onRecordAnswer={(q, selectedIndex, isCorrect) => {
              if (isLadderQuestion(q)) {
                ladder.recordAnswer(q, selectedIndex, isCorrect);
              } else {
                recordAnswer(q, selectedIndex, isCorrect);
              }
              setAdaptiveCache(recordAdaptiveAnswer(q, isCorrect));
            }}
            onToggleBookmark={(questionId) => {
              if (practiceSession.isCrossBank && isLadderQuestionId(questionId)) {
                ladder.toggleBookmark(questionId);
              } else {
                toggleBookmark(questionId);
              }
            }}
            onToggleFlag={(questionId) => {
              if (practiceSession.isCrossBank && isLadderQuestionId(questionId)) {
                ladder.toggleFlagQuestion(questionId);
              } else {
                toggleFlagQuestion(questionId);
              }
            }}
            onRateQuestion={(q, stars) => {
              if (isLadderQuestion(q)) {
                ladder.rateQuestionLocal(q.id, stars);
              } else {
                void handleRateQuestion(q, stars);
              }
            }}
            onSaveNote={(questionId, note) => {
              if (practiceSession.isCrossBank && isLadderQuestionId(questionId)) {
                ladder.saveQuestionNote(questionId, note);
              } else {
                saveQuestionNote(questionId, note);
              }
            }}
            onRecordCompletedSession={recordCompletedSession}
            onStartMissedReview={(missed) => {
              const shuffled = [...missed].sort(() => Math.random() - 0.5);
              launchSession({
                title: 'Missed Questions Re-Work',
                subtitle: `${shuffled.length} Randomized Review Items`,
                returnOrigin: practiceSession.returnOrigin ?? 'subjects',
                isCrossBank: practiceSession.isCrossBank,
                questions: shuffled,
              });
            }}
            onResetSession={() =>
              setPracticeSession((prev) => (prev ? { ...prev, finished: false } : null))
            }
            onExit={(clearSession) => {
              const origin = practiceSession.returnOrigin ?? 'subjects';
              if (clearSession || practiceSession.finished) {
                setPracticeSession(null);
              }
              setActiveView(origin);
            }}
          />
        ) : activeView === 'custom' ? (
          <CustomModulesView
            modules={customModules}
            onSave={handleSaveModules}
            onDelete={async (module) => {
              await deleteCustomModule(module.id);
              removeQuestionData(module.items.map((i) => i.id));
              setPracticeSession((prev) =>
                prev?.questions.some((q) => isCustomQuestionId(q.id)) ? null : prev,
              );
              setCustomModules(await listCustomModules());
            }}
            onPractice={(title, questions) =>
              launchSession({
                title,
                subtitle: `${questions.length} Custom Questions`,
                returnOrigin: 'custom',
                questions,
              })
            }
          />
        ) : activeView === 'settings' ? (
          <SettingsView
            subjects={subjects}
            theme={theme}
            onToggleTheme={toggleTheme}
            settings={settings}
            onUpdateSettings={updateSettings}
            onResetSettings={resetSettings}
            studyMode={studyMode}
            onChangeStudyMode={setStudyMode}
            progress={progress}
            onChangeDailyGoal={setDailyGoal}
            onImportBackup={importProgressBackup}
            onClearSessionHistory={clearSessionHistory}
            onClearMistakes={clearMistakesBank}
            onRestoreModules={handleSaveModules}
            onResetAllProgress={() => {
              setPracticeSession(null);
              try {
                for (let i = localStorage.length - 1; i >= 0; i--) {
                  const key = localStorage.key(i);
                  if (
                    key &&
                    key.startsWith('fmge_draft_') &&
                    !key.startsWith('fmge_draft_ladder_')
                  ) {
                    localStorage.removeItem(key);
                  }
                }
              } catch {
                // Ignore storage errors
              }
              resetAllProgress();
              setAdaptiveCache(clearAdaptiveCache());
              adaptiveSeedKeyRef.current = '';
            }}
            onQuestionsImported={async () => {
              setAllBankQuestions([]);
              await fetchSubjects();
              await loadAllBankQuestions(true);
            }}
            mcqUpdate={mcqUpdate}
            updatingMcqs={updatingMcqs}
            checkingUpdates={checkingUpdates}
            onCheckUpdates={() => void handleCheckForMcqUpdates()}
            onApplyMcqUpdate={() => void handleApplyMcqUpdate()}
            onReplayIntro={replayIntro}
          />
        ) : activeView === 'mindmaps' ? (
          <MindMapsView />
        ) : activeView === 'bookmarks' ? (
          <BookmarksView
            bookmarkedQuestions={bookmarkedQuestions}
            notedQuestions={notedQuestions}
            flaggedQuestions={flaggedQuestions}
            subjects={subjects}
            loading={loadingBookmarks}
            notesByQuestionId={progress.notesByQuestionId}
            answersByQuestionId={progress.answersByQuestionId}
            onPracticeDeck={(deckTitle, qs) => {
              launchSession({
                title: deckTitle,
                subtitle: `${qs.length} Saved Questions`,
                returnOrigin: 'bookmarks',
                questions: qs,
              });
            }}
            onRemoveBookmark={toggleBookmark}
            onRemoveFlag={toggleFlagQuestion}
            onClearNote={(qId) => saveQuestionNote(qId, '')}
            onGoToSubjects={() => requestNavigation('subjects')}
          />
        ) : (
          <SubjectBrowser
            subjects={subjects}
            allBankQuestions={allBankQuestions}
            ladderQuestions={ladderQuestions}
            pastYearMocks={pastYearMocks}
            loading={loadingSubjects}
            loadingCrossBank={loadingBank || loadingLadderBank || loadingPastYearMocks}
            error={subjectsError}
            progress={progress}
            ladderProgress={ladder.progress}
            adaptiveCache={adaptiveCache}
            streakMetrics={streakMetrics}
            studyMode={studyMode}
            onChangeStudyMode={setStudyMode}
            onSelectSubject={(subject) => {
              setPendingOrigin('subjects');
              setPendingSubject(subject);
            }}
            onStartMergedPyq={(opts) => void handleStartMergedPyq(opts)}
            onStartAdaptiveTraining={(opts) => void handleStartAdaptiveTraining(opts)}
            onStartPastYearMock={handleStartPastYearMock}
            onOpenLadderSubject={handleOpenLadderSubject}
            onOpenReadiness={() => {
              requestNavigation('readiness');
            }}
            onStartDueReview={() =>
              void handleStartCrossBankRepeat({
                source: 'all',
                kind: 'due',
                includeMastered: false,
                limit: 15,
                mode: 'tutor',
                returnOrigin: 'subjects',
              })
            }
            onStartMistakeRecall={() => void handleStartMistakeRecall()}
            onStartMistakeMix={() => void handleStartMistakeMix()}
            onStartWeakTopicDrill={(topic) => void handleStartWeakTopicDrill(topic)}
            onStartImageSpotters={() => void handleStartImageSpotters()}
            onOpenPriorityBuilder={handleOpenPriorityBuilder}
            onOpenSearchModal={handleOpenSearchModal}
            onChangeDailyGoal={setDailyGoal}
            onDeleteSessionRecord={deleteSessionHistoryEntry}
            onClearSessionHistory={clearSessionHistory}
            onImportBackup={importProgressBackup}
            onRetryLoad={() => void fetchSubjects()}
            mcqUpdate={mcqUpdate}
            updatingMcqs={updatingMcqs}
            checkingUpdates={checkingUpdates}
            updateNotice={updateNotice}
            onDismissUpdateNotice={() => setUpdateNotice(null)}
            onCheckUpdates={() => void handleCheckForMcqUpdates()}
            onApplyMcqUpdate={() => void handleApplyMcqUpdate()}
          />
        )}
        </Suspense>
      </main>

      <Suspense fallback={null}>
        {/* Start Filter Prompt Modal */}
        <SessionStartModal
          subject={pendingSubject}
          onClose={() => setPendingSubject(null)}
          onStart={(subj, config) => void startSubjectPractice(subj, config)}
        />

        {/* Global Question Search Modal */}
        <QuestionSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          subjects={subjects}
          allQuestions={mergedAllQuestions.length > 0 ? mergedAllQuestions : allBankQuestions}
          loadingBank={loadingBank || loadingLadderBank || loadingPastYearMocks}
          onLaunchQuestions={(deckTitle, deckSubtitle, qs) => {
            launchSession({
              title: deckTitle,
              subtitle: deckSubtitle,
              returnOrigin: 'subjects',
              isCrossBank: true,
              questions: qs,
            });
          }}
        />

        {/* Priority Set Builder Modal */}
        <PriorityBuilderModal
          open={priorityOpen}
          onClose={() => setPriorityOpen(false)}
          subjects={subjects}
          allQuestions={mergedAllQuestions.length > 0 ? mergedAllQuestions : allBankQuestions}
          loadingBank={loadingBank || loadingLadderBank || loadingPastYearMocks}
          progress={mergedCrossBankProgress}
          adaptiveCache={adaptiveCache}
          onLaunchSet={(title, subtitle, qs) => {
            launchSession({
              title,
              subtitle,
              returnOrigin: 'subjects',
              isCrossBank: true,
              questions: qs,
            });
          }}
        />
      </Suspense>

      {pendingNavigation && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="leave-session-title"
          aria-describedby="leave-session-description"
          onClick={() => setPendingNavigation(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] shadow-2xl overflow-hidden animate-modal-in"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500" />
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2
                    id="leave-session-title"
                    className="font-display text-lg font-extrabold text-stone-900 dark:text-white"
                  >
                    Leave this session?
                  </h2>
                  <p
                    id="leave-session-description"
                    className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed"
                  >
                    Your answers are saved. You can leave now and resume this set later.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingNavigation(null)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] transition-colors button-press"
                >
                  Stay in MCQ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveView(pendingNavigation);
                    setPendingNavigation(null);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all button-press"
                >
                  Leave &amp; Resume Later
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Android Phone Bottom Frosted Thumb Navigation Bar */}
      {activeView !== 'practice' && activeView !== 'ladder-practice' && (
        <nav
          aria-label="Primary mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 glass-bar border-t pb-safe"
        >
          <div className="grid grid-cols-7 h-16 items-stretch">
            {(
              [
                { id: 'subjects', label: 'Subjects', Icon: LayoutGrid },
                { id: 'ladder', label: 'Ladder', Icon: Layers },
                { id: 'readiness', label: 'Readiness', Icon: Activity },
                { id: 'mock-test', label: 'Mock', Icon: ClipboardCheck },
                { id: 'mindmaps', label: 'Maps', Icon: Network },
                { id: 'bookmarks', label: 'Saved', Icon: Bookmark },
                { id: 'custom', label: 'Custom', Icon: FilePlus },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeView === id;
              const isLadder = id === 'ladder';
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    requestNavigation(id);
                    if (id === 'readiness') void loadAllBankQuestions();
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                    active
                      ? isLadder
                        ? 'text-indigo-700 dark:text-indigo-400 font-semibold'
                        : 'text-[#1D4ED8] dark:text-sky-400 font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full ${
                        isLadder
                          ? 'bg-indigo-600 dark:bg-indigo-400'
                          : 'bg-[#1D4ED8] dark:bg-sky-400'
                      }`}
                    />
                  )}
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                  <span className="text-[10.5px] tracking-tight whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
