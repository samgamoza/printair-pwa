import { useCallback, useSyncExternalStore } from 'react';

/**
 * Small per-device preferences for the playful side of the app: which voice it speaks in, whether it
 * makes sounds, and light or dark. Kept in localStorage; nothing here touches the account.
 */
export type Voice = 'en' | 'taglish';
export type Theme = 'light' | 'dark';
type Prefs = { voice: Voice; sounds: boolean; theme: Theme };

const KEY = 'printair.prefs';
const DEFAULTS: Prefs = { voice: 'en', sounds: true, theme: 'light' };
const listeners = new Set<() => void>();
let cached: Prefs | null = null;

function read(): Prefs {
  if (cached) return cached;
  try {
    cached = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    cached = { ...DEFAULTS };
  }
  return cached;
}

export function getPrefs(): Prefs {
  return read();
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  cached = { ...read(), [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(cached));
  } catch {
    /* private mode: lasts until reload */
  }
  if (key === 'theme') applyTheme();
  if (key === 'voice') applyLang();
  listeners.forEach((l) => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => DEFAULTS,
  );
}

export function applyTheme() {
  document.documentElement.classList.toggle('dark', read().theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', read().theme === 'dark' ? '#14121f' : '#f6f5fa');
}

/** Keeps <html lang> in step with the voice, for screen readers and the browser's translate prompt. */
export function applyLang() {
  document.documentElement.lang = read().voice === 'taglish' ? 'fil' : 'en';
}

/**
 * The app's language: English by default, Taglish from the EN / Taglish switch (header, side rail,
 * account menu). Every screen except admin and the legal pages speaks both — see docs/TAGLISH.md.
 *
 * Usage inside a component: `const say = useSay();` then `say('English', 'Taglish')`. The English
 * argument is the exact original text (tests and the demo read it).
 *
 * House rules (2026-10-02, owner's call): Taglish is clear, everyday Manila Taglish — errors,
 * statuses and payment explanations included. Peso amounts, dates and numbers are never reworded.
 * Values sent to the backend (statuses, categories, option values) are never translated; only
 * their labels are. Privacy and Terms stay English (legal documents).
 */
export function useSay(): (en: string, taglish: string) => string {
  const { voice } = usePrefs();
  // Stable until the language changes, so it is safe in hook dependency lists.
  return useCallback((en: string, taglish: string) => (voice === 'taglish' ? taglish : en), [voice]);
}

export function useVoice(): Voice {
  return usePrefs().voice;
}
