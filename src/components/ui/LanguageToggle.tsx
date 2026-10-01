import { setPref, usePrefs } from '@/delight/prefs';

/**
 * EN | Taglish switch. Device-only (localStorage, like dark mode); the whole app follows it.
 * `tone="dark"` for the ink side rail.
 */
export function LanguageToggle({ tone = 'light', className = '' }: { tone?: 'light' | 'dark'; className?: string }) {
  const { voice } = usePrefs();
  const base = 'min-h-8 rounded-full px-2.5 text-[0.8125rem] font-bold transition-colors sm:px-3';
  const on = tone === 'dark' ? 'bg-white text-ink-950' : 'bg-ink-950 text-white';
  const off = tone === 'dark' ? 'text-white/65 hover:text-white' : 'text-ink-600 hover:text-ink-950';
  return (
    <div
      role="group"
      aria-label="Language / Wika"
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-full p-0.5 ${tone === 'dark' ? 'bg-white/10' : 'bg-ink-100'} ${className}`}
    >
      <button type="button" lang="en" aria-pressed={voice === 'en'} onClick={() => setPref('voice', 'en')} className={`${base} ${voice === 'en' ? on : off}`}>
        EN
      </button>
      <button type="button" lang="fil" aria-pressed={voice === 'taglish'} onClick={() => setPref('voice', 'taglish')} className={`${base} ${voice === 'taglish' ? on : off}`}>
        Taglish
      </button>
    </div>
  );
}
