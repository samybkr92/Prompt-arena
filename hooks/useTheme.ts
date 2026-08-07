'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type ThemeMode = 'dark' | 'grey';

export const THEME_STORAGE_KEY = 'promptarena_theme';

/**
 * Two glass modes: `dark` (smoked black glass) and `grey` (brilliant frosted).
 *
 * Both keep the `dark` class so `dark:` utilities still apply; `grey` layers
 * its own token overrides on top. An inline script in the head applies the
 * classes before first paint, so there's no flash.
 */
let mode: ThemeMode = 'dark';
let hydrated = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

const isThemeMode = (value: unknown): value is ThemeMode => value === 'dark' || value === 'grey';

function apply(value: ThemeMode) {
  const root = document.documentElement;
  root.classList.add('dark');
  root.classList.toggle('grey', value === 'grey');
  root.style.colorScheme = 'dark';
}

function hydrate() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(stored)) mode = stored;
  } catch {
    /* storage unavailable */
  }
}

function subscribe(listener: () => void) {
  hydrate();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => mode;
const getServerSnapshot = (): ThemeMode => 'dark';

export function useTheme() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setMode = useCallback((next: ThemeMode) => {
    mode = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    apply(next);
    emit();
  }, []);

  return { mode: current, setMode };
}
