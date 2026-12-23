import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'entrada_qr_theme';

function readStoredTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') {
      return val;
    }
  } catch {
    // ignore storage restrictions
  }
  return 'system';
}

export function applyThemeToDocument(pref: ThemePreference): boolean {
  if (typeof window === 'undefined') return false;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = pref === 'dark' || (pref === 'system' && prefersDark);

  const root = document.documentElement;
  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', isDark ? '#0A0F1A' : '#003DA5');
  }

  return isDark;
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => readStoredTheme());
  const [isDark, setIsDark] = useState<boolean>(() => applyThemeToDocument(readStoredTheme()));

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    setIsDark(applyThemeToDocument(next));
  }, []);

  useEffect(() => {
    setIsDark(applyThemeToDocument(preference));

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (preference === 'system') {
        setIsDark(applyThemeToDocument('system'));
      }
    };

    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [preference]);

  return { preference, isDark, setPreference };
}
