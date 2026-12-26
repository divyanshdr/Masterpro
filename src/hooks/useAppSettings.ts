import { useCallback, useEffect, useState } from 'react';
import { StudyMode } from '../types/fmge.ts';

export type FontScaleOption = 'compact' | 'standard' | 'large';

export interface AppSettings {
  fontScale: FontScaleOption;
  soundEnabled: boolean;
  autoAdvance: boolean;
  defaultStudyMode: StudyMode;
  showTimer: boolean;
}

const SETTINGS_STORAGE_KEY = 'fmge_master_prep_settings_v1';
const ONBOARDED_KEY = 'fmge_master_prep_onboarded_v1';

const DEFAULT_SETTINGS: AppSettings = {
  fontScale: 'standard',
  soundEnabled: true,
  autoAdvance: false,
  defaultStudyMode: 'tutor',
  showTimer: true,
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const rawParsed = JSON.parse(raw) as unknown;
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
      return DEFAULT_SETTINGS;
    }
    const parsed = rawParsed as Partial<AppSettings>;
    return {
      fontScale:
        parsed.fontScale === 'compact' ||
        parsed.fontScale === 'standard' ||
        parsed.fontScale === 'large'
          ? parsed.fontScale
          : 'standard',
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      autoAdvance:
        typeof parsed.autoAdvance === 'boolean' ? parsed.autoAdvance : false,
      defaultStudyMode:
        parsed.defaultStudyMode === 'exam'
          ? 'exam'
          : parsed.defaultStudyMode === 'submit'
            ? 'submit'
            : 'tutor',
      showTimer:
        typeof parsed.showTimer === 'boolean' ? parsed.showTimer : true,
    };
  } catch {
    try {
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup errors
    }
    return DEFAULT_SETTINGS;
  }
}

function loadOnboarded(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === 'true';
  } catch {
    return true;
  }
}

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [hasCompletedIntro, setHasCompletedIntro] = useState<boolean>(loadOnboarded);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const completeIntro = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDED_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
    setHasCompletedIntro(true);
  }, []);

  const replayIntro = useCallback(() => {
    setHasCompletedIntro(false);
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
    hasCompletedIntro,
    completeIntro,
    replayIntro,
  };
}
