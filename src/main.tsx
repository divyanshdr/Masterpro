import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error instanceof Error ? error.message : 'Unexpected application error.',
    };
  }

  componentDidCatch(error: unknown) {
    const message = error instanceof Error ? error.message : String(error ?? '');
    const isDynamicImportError =
      /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i.test(
        message,
      );
    if (!isDynamicImportError || typeof window === 'undefined') return;
    try {
      const flagKey = 'fmge_chunk_reload_attempted';
      if (sessionStorage.getItem(flagKey) === '1') return;
      sessionStorage.setItem(flagKey, '1');
      window.location.reload();
    } catch {
      // Fall back to showing the reload UI button
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F3F5FA] dark:bg-[#0B0F17] p-6 text-stone-900 dark:text-stone-100">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E2DA] dark:border-[#262C36] p-6 space-y-4 shadow-lg text-center">
            <h1 className="font-display text-lg font-bold">
              FMGE Master Prep encountered a display error
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 break-words">
              {this.state.errorMessage}
            </p>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-semibold"
              >
                Reload App
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('fmge_active_session_v1');
                    localStorage.removeItem('fmge_ladder_active_session_v1');
                    localStorage.removeItem('fmge_master_prep_settings_v1');
                    sessionStorage.removeItem('fmge_chunk_reload_attempted');
                    sessionStorage.removeItem('fmge_sw_reload_attempted');
                  } catch {
                    // Ignore
                  }
                  window.location.reload();
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E4E2DA] dark:border-[#2E3542] text-xs font-semibold"
              >
                Reset View &amp; Settings
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (!import.meta.env.PROD) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
  } else {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    let registration: ServiceWorkerRegistration | null = null;
    let lastUpdateCheck = 0;
    const checkForUpdates = () => {
      if (!registration || document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastUpdateCheck < 60_000) return;
      lastUpdateCheck = now;
      void registration.update().catch(() => {});
    };

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });
    window.addEventListener('focus', checkForUpdates);
    window.addEventListener('online', checkForUpdates);
    document.addEventListener('visibilitychange', checkForUpdates);
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => {
          registration = reg;
          checkForUpdates();
        })
        .catch(() => {});
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    try {
      sessionStorage.removeItem('fmge_chunk_reload_attempted');
      sessionStorage.removeItem('fmge_sw_reload_attempted');
    } catch {
      // Ignore storage errors
    }
  }, 5000);
}
