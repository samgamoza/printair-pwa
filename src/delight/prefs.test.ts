import { createElement, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setPref, useSay } from './prefs';

// These tests run without a browser, so the hook is rendered with React's server renderer. That
// renderer always uses the server snapshot (the defaults); read the live preference instead.
vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>();
  return { ...react, useSyncExternalStore: <T,>(_subscribe: unknown, getSnapshot: () => T): T => getSnapshot() };
});

type Say = ReturnType<typeof useSay>;

/** Renders one component twice in a row, like a re-render on screen, and returns `say` from each. */
function sayAcrossRerender(): Say[] {
  const seen: Say[] = [];
  function Probe() {
    const [renders, setRenders] = useState(1);
    seen.push(useSay());
    if (renders < 2) setRenders(renders + 1);
    return null;
  }
  renderToString(createElement(Probe));
  return seen;
}

describe('useSay', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { documentElement: { lang: '' } });
    setPref('voice', 'en');
  });

  it('returns the first argument in English and the second in Taglish', () => {
    expect(sayAcrossRerender()[0]('Confirm', 'I-confirm')).toBe('Confirm');
    setPref('voice', 'taglish');
    expect(sayAcrossRerender()[0]('Confirm', 'I-confirm')).toBe('I-confirm');
    setPref('voice', 'en');
    expect(sayAcrossRerender()[0]('Confirm', 'I-confirm')).toBe('Confirm');
  });

  // A new function on every render would re-run any effect that lists `say` as a dependency.
  it('is the same function from one render to the next', () => {
    const [first, second] = sayAcrossRerender();
    expect(second).toBeTypeOf('function');
    expect(second).toBe(first);
  });

  it('keeps <html lang> in step with the language', () => {
    setPref('voice', 'taglish');
    expect(document.documentElement.lang).toBe('fil');
    setPref('voice', 'en');
    expect(document.documentElement.lang).toBe('en');
  });
});
