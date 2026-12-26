import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileJson,
  Github,
  Globe,
  HardDriveDownload,
  HelpCircle,
  Laptop,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StudyMode, StudyProgressState, SubjectSummary } from '../types/fmge.ts';
import { AppSettings, FontScaleOption } from '../hooks/useAppSettings.ts';
import { ThemeMode } from '../hooks/useTheme.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import {
  buildStudyBackupJson,
  cacheOfflineImagesAndBank,
  clearLocalQuestionCache,
  getCacheStats,
  LocalCacheStats,
  McqUpdateStatus,
  parseStudyBackupJson,
} from '../services/localDataCache.ts';

import { CustomModule, listCustomModules } from '../services/customModules.ts';

interface SettingsViewProps {
  subjects: SubjectSummary[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  studyMode: StudyMode;
  onChangeStudyMode: (mode: StudyMode) => void;
  progress: StudyProgressState;
  onChangeDailyGoal: (goal: number) => void;
  onImportBackup: (nextState: StudyProgressState) => void;
  onClearSessionHistory: () => void;
  onClearMistakes: () => void;
  onRestoreModules: (modules: CustomModule[]) => Promise<void>;
  onResetAllProgress: () => void;
  onQuestionsImported: () => Promise<void> | void;
  mcqUpdate?: McqUpdateStatus | null;
  updatingMcqs?: boolean;
  checkingUpdates?: boolean;
  onCheckUpdates?: () => Promise<void> | void;
  onApplyMcqUpdate?: () => Promise<void> | void;
  onReplayIntro: () => void;
}

const DAILY_GOAL_OPTIONS = [25, 50, 75, 100, 150] as const;

export const SettingsView: React.FC<SettingsViewProps> = ({
  subjects,
  theme,
  onToggleTheme,
  settings,
  onUpdateSettings,
  onResetSettings,
  studyMode,
  onChangeStudyMode,
  progress,
  onChangeDailyGoal,
  onImportBackup,
  onClearSessionHistory,
  onClearMistakes,
  onRestoreModules,
  onResetAllProgress,
  onQuestionsImported,
  mcqUpdate,
  updatingMcqs = false,
  checkingUpdates = false,
  onCheckUpdates,
  onApplyMcqUpdate,
  onReplayIntro,
}) => {
  const pwa = usePWAInstall();
  const [activeInstallTab, setActiveInstallTab] = useState<
    'chrome-desktop' | 'chrome-android' | 'ios-safari'
  >('chrome-desktop');
  const [cacheStats, setCacheStats] = useState<
    (LocalCacheStats & { cachedImageCount: number }) | null
  >(null);
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [offlinePercent, setOfflinePercent] = useState(0);
  const [offlineStatus, setOfflineStatus] = useState<string | null>(null);
  const [selectedDownloadSubject, setSelectedDownloadSubject] = useState('anatomy');
  const [importTargetSubject, setImportTargetSubject] = useState('pharmacology');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [importingMcqs, setImportingMcqs] = useState(false);
  const [importMcqStatus, setImportMcqStatus] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    'history' | 'mistakes' | 'resetAll' | null
  >(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const subjectJsonInputRef = useRef<HTMLInputElement | null>(null);

  const refreshStats = useCallback(async () => {
    const stats = await getCacheStats(progress);
    setCacheStats(stats);
  }, [progress]);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  const triggerFileDownload = (url: string, filename: string) => {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleCacheOfflineContent = async () => {
    setOfflineBusy(true);
    setOfflinePercent(8);
    setOfflineStatus('Preparing full offline bank & clinical images...');
    try {
      const result = await cacheOfflineImagesAndBank((pct, stage) => {
        setOfflinePercent(pct);
        setOfflineStatus(stage);
      });
      await refreshStats();
      setOfflineStatus(
        `Offline ready: ${result.cachedQuestions} MCQs, ${result.cachedSubjects} subjects & ${result.cachedImages} images cached in this browser.`,
      );
    } catch {
      setOfflineStatus('Failed to prepare offline study content. Verify server connection.');
    } finally {
      setOfflineBusy(false);
    }
  };

  const handleExportProgress = async () => {
    const modules = await listCustomModules().catch(() => []);
    const json = buildStudyBackupJson(progress, modules);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerFileDownload(
      url,
      `fmge-master-prep-progress-${new Date().toISOString().slice(0, 10)}.json`,
    );
    URL.revokeObjectURL(url);
    setStatusMessage('Progress backup JSON downloaded.');
  };

  const handleImportProgress = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseStudyBackupJson(text);
      const { customModules } = JSON.parse(text) as { customModules?: CustomModule[] };
      if (Array.isArray(customModules) && customModules.length > 0) {
        await onRestoreModules(
          customModules.filter((m) => m && typeof m.id === 'string' && Array.isArray(m.items)),
        );
      }
      onImportBackup(parsed);
      setStatusMessage('Study progress backup restored successfully.');
    } catch {
      setStatusMessage('Could not restore backup: invalid JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleClearCache = async () => {
    await clearLocalQuestionCache();
    await refreshStats();
    await onCheckUpdates?.();
    setOfflineStatus('Temporary image/content caches cleared. Study progress in IndexedDB is preserved.');
  };

  const handleImportSubjectJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingMcqs(true);
    setImportMcqStatus(null);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as unknown;
      const questionsPayload = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === 'object' &&
            Array.isArray((parsed as { questions?: unknown[] }).questions)
          ? (parsed as { questions: unknown[] }).questions
          : null;

      if (!questionsPayload || questionsPayload.length === 0) {
        setImportMcqStatus(
          'JSON file must contain an array of MCQs (or { "questions": [...] }).',
        );
        return;
      }

      const res = await fetch(
        `/api/subjects/${encodeURIComponent(importTargetSubject)}/import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: importMode,
            questions: questionsPayload,
          }),
        },
      );
      const data = (await res.json()) as {
        error?: string;
        importedCount?: number;
        totalCount?: number;
      };
      if (!res.ok) {
        setImportMcqStatus(data.error ?? 'Failed to import subject JSON.');
        return;
      }
      await onQuestionsImported();
      await refreshStats();
      setImportMcqStatus(
        `Imported ${data.importedCount ?? questionsPayload.length} MCQs (${importMode}). Subject now has ${data.totalCount ?? 0} total MCQs.`,
      );
    } catch {
      setImportMcqStatus('Could not parse JSON file. Download the sample template to check formatting.');
    } finally {
      setImportingMcqs(false);
      e.target.value = '';
    }
  };

  const executeConfirmedReset = () => {
    if (confirmAction === 'history') {
      onClearSessionHistory();
      setStatusMessage('Session history cleared.');
    } else if (confirmAction === 'mistakes') {
      onClearMistakes();
      setStatusMessage('Mistake recall memory cleared.');
    } else if (confirmAction === 'resetAll') {
      onResetAllProgress();
      onResetSettings();
      setStatusMessage('All progress and preferences reset.');
    }
    setConfirmAction(null);
  };

  const totalServerQuestions = subjects.reduce((s, x) => s + x.questionCount, 0);

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-card-enter">
      {/* Header */}
      <div className="space-y-1">
        <p className="text-xs font-semibold text-[#1D4ED8] dark:text-sky-400">
          FMGE Master Prep · Preferences & Storage
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-white">
          Settings & Offline Content
        </h1>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Download complete question JSONs and clinical images for offline study, customize practice behavior, or back up your history.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/50 px-4 py-3 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3 animate-panel-reveal">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Section 0: Install App from Google Chrome & Mobile Devices */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-400"
        />
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white inline-flex items-center gap-2">
                  <Monitor className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400" />
                  <span>Install App on Google Chrome & Devices</span>
                </h2>
                {pwa.isInstalled ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Installed (Standalone)</span>
                  </span>
                ) : pwa.isInstallable ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-blue-100/80 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-300/80 dark:border-blue-800">
                    <Download className="w-3.5 h-3.5" />
                    <span>Ready to Install in Chrome</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100/80 text-stone-700 dark:bg-stone-800/80 dark:text-stone-300 border border-slate-200 dark:border-stone-700">
                    <Globe className="w-3.5 h-3.5" />
                    <span>Web Browser Mode</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400 max-w-xl">
                Install FMGE Master Prep directly to your Google Chrome browser, desktop, Android phone, or iPad. Runs offline, in an app window without browser tabs or address bar.
              </p>
            </div>

            {/* Direct Trigger Button */}
            <div className="shrink-0 flex items-center gap-2">
              {pwa.isInstalled ? (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>App Already Installed</span>
                </div>
              ) : pwa.isInstallable ? (
                <button
                  type="button"
                  onClick={async () => {
                    const success = await pwa.install();
                    if (success) {
                      setStatusMessage('FMGE Master Prep installed successfully!');
                    }
                  }}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] hover:from-[#1E40AF] hover:to-[#1D4ED8] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-blue-900/20 active:scale-[0.98] transition-all whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Install App from Google Chrome</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveInstallTab('chrome-desktop');
                    setStatusMessage('Follow the Chrome installation steps below.');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30 text-[#1D4ED8] dark:text-sky-400 hover:bg-blue-100/70 text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>How to Install in Chrome</span>
                </button>
              )}
            </div>
          </div>

          {/* Device Tabs */}
          <div className="pt-2 border-t border-[#ECEAE2] dark:border-[#262C36] space-y-3">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#ECEAE2] dark:bg-[#1B212B] w-fit overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveInstallTab('chrome-desktop')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
                  activeInstallTab === 'chrome-desktop'
                    ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>Google Chrome (Desktop)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveInstallTab('chrome-android')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
                  activeInstallTab === 'chrome-android'
                    ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Chrome (Android / Tablet)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveInstallTab('ios-safari')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
                  activeInstallTab === 'ios-safari'
                    ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Apple Safari (iPhone / iPad)</span>
              </button>
            </div>

            {/* Tab 1: Chrome Desktop */}
            {activeInstallTab === 'chrome-desktop' && (
              <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-4 text-xs text-stone-700 dark:text-stone-300 space-y-2.5">
                <p className="font-semibold text-stone-900 dark:text-white flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
                  <span>Installing in Google Chrome on Windows, macOS, or Linux:</span>
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-stone-600 dark:text-stone-400 pl-1 leading-relaxed">
                  <li>
                    Look at the <strong>right side of Google Chrome&apos;s address bar</strong> for the <strong>Install icon</strong> (an icon showing a computer screen with a down arrow).
                  </li>
                  <li>
                    Alternatively, click Chrome&apos;s top-right <strong>three-dot menu (⋮)</strong> &rarr; <strong>Save and share</strong> &rarr; <strong>Install FMGE Master Prep...</strong>
                  </li>
                  <li>
                    Click <strong>Install</strong> in the dialog. The app will launch in a dedicated borderless window with its own taskbar shortcut, full keyboard shortcuts, and zero browser distractions.
                  </li>
                </ol>
              </div>
            )}

            {/* Tab 2: Chrome Android */}
            {activeInstallTab === 'chrome-android' && (
              <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-4 text-xs text-stone-700 dark:text-stone-300 space-y-2.5">
                <p className="font-semibold text-stone-900 dark:text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
                  <span>Installing on Android Phone or Tablet:</span>
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-stone-600 dark:text-stone-400 pl-1 leading-relaxed">
                  <li>
                    Open this page in <strong>Google Chrome</strong> on your Android device.
                  </li>
                  <li>
                    Tap the <strong>three dots (⋮)</strong> at the top right of Chrome.
                  </li>
                  <li>
                    Tap <strong>&quot;Install app&quot;</strong> or <strong>&quot;Add to Home screen&quot;</strong>.
                  </li>
                  <li>
                    Tap <strong>Install</strong>. FMGE Master Prep will appear on your home screen and app drawer just like a Play Store medical app, with full touch gestures, offline question bank, and no browser UI.
                  </li>
                </ol>
              </div>
            )}

            {/* Tab 3: iOS Safari */}
            {activeInstallTab === 'ios-safari' && (
              <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-4 text-xs text-stone-700 dark:text-stone-300 space-y-2.5">
                <p className="font-semibold text-stone-900 dark:text-white flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
                  <span>Installing on Apple iPhone or iPad:</span>
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-stone-600 dark:text-stone-400 pl-1 leading-relaxed">
                  <li>
                    Open this URL in <strong>Apple Safari</strong>.
                  </li>
                  <li>
                    Tap the <strong>Share</strong> button (the square with an arrow pointing up at the bottom or top of Safari).
                  </li>
                  <li>
                    Scroll down and select <strong>&quot;Add to Home Screen&quot;</strong> (plus icon).
                  </li>
                  <li>
                    Tap <strong>Add</strong> in the top right. The app will launch in full-screen standalone mode with no Safari address bar and persistent offline storage.
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 1: Offline Content & File Downloads */}
      <section className="glass-card rounded-2xl overflow-hidden">
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-r from-[#1E3A8A] via-sky-500 to-emerald-500"
        />
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white inline-flex items-center gap-2">
                <HardDriveDownload className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400" />
                <span>Offline Study Cache (Questions & Images)</span>
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Caches all {totalServerQuestions} MCQs and clinical images in this browser for offline study. No archive download is needed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {mcqUpdate?.hasUpdate && onApplyMcqUpdate && (
                <button
                  type="button"
                  onClick={async () => {
                    await onApplyMcqUpdate();
                    await refreshStats();
                  }}
                  disabled={updatingMcqs || offlineBusy}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-900/15 transition-all active:scale-[0.98] disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-4 h-4 ${updatingMcqs ? 'animate-spin' : ''}`} />
                  <span>
                    {updatingMcqs
                      ? 'Updating...'
                      : mcqUpdate.newQuestionCount > 0
                        ? `Update (+${mcqUpdate.newQuestionCount} MCQs)`
                        : 'Update MCQs'}
                  </span>
                </button>
              )}

              {onCheckUpdates && !mcqUpdate?.hasUpdate && (
                <button
                  type="button"
                  onClick={async () => {
                    await onCheckUpdates();
                    await refreshStats();
                  }}
                  disabled={checkingUpdates || updatingMcqs}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] bg-white dark:bg-[#11151B] hover:border-blue-500 text-stone-800 dark:text-stone-200 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-4 h-4 ${checkingUpdates ? 'animate-spin' : ''}`} />
                  <span>{checkingUpdates ? 'Checking...' : 'Check for New MCQs'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleCacheOfflineContent()}
                disabled={offlineBusy}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] hover:from-[#1E40AF] hover:to-[#2563EB] dark:from-blue-600 dark:to-cyan-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-blue-900/15 transition-all active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>
                  {offlineBusy ? `Caching (${offlinePercent}%)...` : 'Cache for Offline Study'}
                </span>
              </button>
            </div>
          </div>

          {offlineBusy && (
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-[#ECEAE2] dark:bg-[#222834] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.05, offlinePercent / 100)})` }}
                />
              </div>
              {offlineStatus && (
                <p className="text-xs text-stone-500 dark:text-stone-400">{offlineStatus}</p>
              )}
            </div>
          )}

          {!offlineBusy && offlineStatus && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              {offlineStatus}
            </p>
          )}

          {/* Local Storage Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-3">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Progress Records</p>
              <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-stone-900 dark:text-white">
                {cacheStats?.progressRecordCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-3">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Live MCQ Bank</p>
              <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-stone-900 dark:text-white">
                {totalServerQuestions} ({subjects.length})
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-3">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Cached Images</p>
              <p className="mt-0.5 text-base font-bold font-mono tabular-nums text-stone-900 dark:text-white">
                {cacheStats?.cachedImageCount ?? 0} files
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-3">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Progress Storage</p>
              <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-[#1D4ED8] dark:text-sky-400 truncate">
                {cacheStats?.storageEngine ?? 'IndexedDB'}
              </p>
            </div>
          </div>

          {/* Individual File Downloads */}
          <div className="pt-4 border-t border-[#ECEAE2] dark:border-[#262C36] space-y-3">
            <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              Direct File Downloads (JSON & Images)
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    '/api/offline/questions.json',
                    'fmge-master-prep-all-questions.json',
                  )
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] bg-white dark:bg-[#11151B] hover:border-blue-500 text-xs font-semibold text-stone-800 dark:text-stone-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <FileJson className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
                <span>All Questions (.json)</span>
              </button>

              <div className="flex items-center gap-1.5">
                <select
                  value={selectedDownloadSubject}
                  onChange={(e) => setSelectedDownloadSubject(e.target.value)}
                  aria-label="Choose subject JSON to download"
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] bg-white dark:bg-[#11151B] text-xs font-medium text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-blue-600/35"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.questionCount})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      `/api/offline/subject/${encodeURIComponent(selectedDownloadSubject)}.json`,
                      `fmge-${selectedDownloadSubject}-mcqs.json`,
                    )
                  }
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F4F2EA] dark:bg-[#1F2530] hover:bg-[#EAE7DC] dark:hover:bg-[#28303E] text-xs font-semibold text-stone-800 dark:text-stone-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Study & Display Preferences */}
      <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400" />
          <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
            Study & Display Preferences
          </h2>
        </div>

        <div className="divide-y divide-[#ECEAE2] dark:divide-[#262C36]">
          {/* Theme */}
          <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Appearance Theme
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Switch between bright editorial light and low-glare dark study surfaces.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-800 dark:text-stone-100 inline-flex items-center gap-2 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530]"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-600" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>

          {/* Default Mode */}
          <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Default Study Mode
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Instant checks on tap, Submit reveals when you press Submit Answer, and Exam grades at the end.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEAE2] dark:bg-[#1B212B]">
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
                  onClick={() => {
                    onUpdateSettings({ defaultStudyMode: opt.id });
                    onChangeStudyMode(opt.id);
                  }}
                  className={`min-h-[36px] px-3.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    studyMode === opt.id
                      ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Question Font Size */}
          <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Question Text Scale
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Adjust MCQ stem and option readability for comfortable long sessions.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEAE2] dark:bg-[#1B212B]">
              {(['compact', 'standard', 'large'] as FontScaleOption[]).map((scale) => (
                <button
                  key={scale}
                  type="button"
                  onClick={() => onUpdateSettings({ fontScale: scale })}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                    settings.fontScale === scale
                      ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {scale}
                </button>
              ))}
            </div>
          </div>

          {/* Daily Target */}
          <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Daily Question Goal
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Sets your daily progress bar and streak target.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEAE2] dark:bg-[#1B212B]">
              {DAILY_GOAL_OPTIONS.map((goal) => (
                <button
                  key={goal}
                  type="button"
                  onClick={() => onChangeDailyGoal(goal)}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums font-medium transition-colors ${
                    progress.dailyGoal === goal
                      ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {goal}
                </button>
              ))}
            </div>
          </div>

          {/* Sound Effects Toggle */}
          <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Answer Audio Feedback
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Play subtle tone cues in Tutor Mode when locking in an answer.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                settings.soundEnabled
                  ? 'border-[#1D4ED8] dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 text-[#1D4ED8] dark:text-blue-400'
                  : 'border-[#E4E2DA] dark:border-[#2E3542] text-stone-600 dark:text-stone-400'
              }`}
            >
              {settings.soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>Enabled</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4" />
                  <span>Muted</span>
                </>
              )}
            </button>
          </div>

          {/* Tutor Auto-Advance */}
          <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Auto-Advance Correct Tutor Answers
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Automatically moves to the next MCQ after answering correctly in Tutor Mode.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ autoAdvance: !settings.autoAdvance })}
              className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                settings.autoAdvance
                  ? 'border-[#1D4ED8] dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 text-[#1D4ED8] dark:text-blue-400'
                  : 'border-[#E4E2DA] dark:border-[#2E3542] text-stone-600 dark:text-stone-400'
              }`}
            >
              {settings.autoAdvance ? 'Auto-Advance On' : 'Manual Next'}
            </button>
          </div>

          {/* Session Timer Display */}
          <div className="py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-white">
                Show Live Session Timer
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Display elapsed timer in the MCQ header during practice and mock exams.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ showTimer: !settings.showTimer })}
              className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                settings.showTimer
                  ? 'border-[#1D4ED8] dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/35 text-[#1D4ED8] dark:text-blue-400'
                  : 'border-[#E4E2DA] dark:border-[#2E3542] text-stone-600 dark:text-stone-400'
              }`}
            >
              {settings.showTimer ? 'Timer Visible' : 'Timer Hidden'}
            </button>
          </div>
        </div>
      </section>

      {/* Section 2.5: Custom Subject MCQ JSON Importer */}
      <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white inline-flex items-center gap-2">
              <FileJson className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400" />
              <span>Import Custom MCQs (.json)</span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Expand any of the 19 FMGE subjects with your own JSON decks without touching existing Anatomy & Physiology banks.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                '/api/offline/template.json',
                'fmge-sample-mcq-template.json',
              )
            }
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Sample Template</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={importTargetSubject}
            onChange={(e) => setImportTargetSubject(e.target.value)}
            aria-label="Target subject for MCQ import"
            className="min-h-[42px] px-3 py-1.5 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] bg-white dark:bg-[#11151B] text-xs sm:text-sm font-medium text-stone-800 dark:text-stone-200 focus:outline-none"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.questionCount} MCQs)
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECEAE2] dark:bg-[#1B212B]">
            {(['append', 'replace'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setImportMode(mode)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                  importMode === mode
                    ? 'bg-white dark:bg-[#11151B] text-[#1D4ED8] dark:text-sky-400 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => subjectJsonInputRef.current?.click()}
            disabled={importingMcqs}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>{importingMcqs ? 'Importing...' : 'Choose JSON & Import'}</span>
          </button>

          <input
            ref={subjectJsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportSubjectJson(e)}
            className="hidden"
          />
        </div>

        {importMcqStatus && (
          <p className="text-xs font-medium text-[#1D4ED8] dark:text-sky-400">
            {importMcqStatus}
          </p>
        )}
      </section>

      {/* Section 3: Backup, Cache & Reset */}
      <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400" />
          <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
            Experience, Backups & Reset
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onReplayIntro}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[#1D4ED8] dark:text-sky-400" />
            <span>Replay Welcome Animation</span>
          </button>

          <button
            type="button"
            onClick={handleExportProgress}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export Progress Backup (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>Restore Backup (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => void handleClearCache()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-[#FAF9F5] dark:hover:bg-[#1F2530] inline-flex items-center gap-2 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Clear Local Cache</span>
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportProgress(e)}
            className="hidden"
          />
        </div>

        <div className="pt-3 border-t border-[#ECEAE2] dark:border-[#262C36] flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmAction('history')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Past Records</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmAction('mistakes')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Mistake Memory</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmAction('resetAll')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset All Study Progress</span>
          </button>
        </div>
      </section>

      {/* Section 4: GitHub Pages Deployment (Fixing Blank Screen) */}
      <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Github className="w-5 h-5 text-[#1D4ED8] dark:text-sky-400" />
          <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
            GitHub Pages Deployment (Main Root Branch Fixed)
          </h2>
        </div>

        <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
          If you deploy this app to GitHub Pages using <span className="font-semibold text-stone-900 dark:text-white">&quot;Deploy from a branch: main / (root)&quot;</span>, the blank white screen is now permanently fixed through 4 integrated protections:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>1. Root Dual-Mode Loader</span>
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-normal">
              Root <code className="font-mono">index.html</code> auto-detects static GitHub Pages hosting and boots directly from committed <code className="font-mono">./assets/main.js</code> and <code className="font-mono">./assets/main.css</code>, avoiding uncompiled TypeScript errors.
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>2. Bundled Offline Question Bank</span>
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-normal">
              GitHub Pages is static-only (no Node.js server). The entire {subjects.reduce((sum, s) => sum + s.questionCount, 0) || 1128} MCQ question bank across all {subjects.length || 19} subjects is compiled client-side as a fallback, operating 100% serverless.
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>3. Root <code className="font-mono">.nojekyll</code> &amp; <code className="font-mono">404.html</code></span>
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-normal">
              Root <code className="font-mono">.nojekyll</code> stops Jekyll from ignoring asset files, and root <code className="font-mono">404.html</code> handles deep SPA links on GitHub Pages without 404s.
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF9F5] dark:bg-[#11151B] border border-[#ECEAE2] dark:border-[#262C36] p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>4. Direct Branch or Actions Support</span>
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-normal">
              Works seamlessly with <code className="font-mono">main / (root)</code>, <code className="font-mono">main /docs</code>, or automated <code className="font-mono">.github/workflows/deploy.yml</code> (GitHub Actions).
            </p>
          </div>
        </div>
      </section>

      {/* Safe In-App Confirmation Dialog */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="w-full max-w-md glass-modal rounded-2xl p-6 space-y-4 animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-extrabold text-stone-900 dark:text-white">
              {confirmAction === 'history'
                ? 'Clear Past Session Records?'
                : confirmAction === 'mistakes'
                  ? 'Reset Mistake Recall Memory?'
                  : 'Reset All Study Progress?'}
            </h3>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              {confirmAction === 'history'
                ? 'This deletes your completed session history log. Bookmarks and preferences remain untouched.'
                : confirmAction === 'mistakes'
                  ? 'This clears remembered incorrect questions from your spaced recall queue.'
                  : 'This clears answered history, mistake queue, bookmarks, notes, and streaks from this device.'}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold text-stone-700 dark:text-stone-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedReset}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
