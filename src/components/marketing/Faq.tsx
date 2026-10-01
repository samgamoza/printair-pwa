import { useEffect, useId, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowRight, Mail, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FAQS, FAQ_EMAIL, faqAnswer, faqPlainText, faqQuestion, type FaqItem } from '@/data/faq';
import { useSay, useVoice } from '@/delight/prefs';

/**
 * "Frequently asked questions" for the landing page.
 *
 * Disclosure rows (buttons with aria-expanded). Several can be open at once —
 * people compare the cost and payment answers side by side.
 * `/#faq-<id>` opens that question and scrolls to it (footer links use this).
 * Also emits FAQPage structured data so the answers can show in search.
 */
export function Faq({ onStart }: { onStart?: () => void }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const { hash, key } = useLocation();
  const baseId = useId();
  const say = useSay();
  const voice = useVoice();

  useEffect(() => {
    if (!hash.startsWith('#faq-')) return;
    const id = hash.slice(5);
    if (!FAQS.some((f) => f.id === id)) return;
    setOpen((s) => new Set(s).add(id));
    const t = window.setTimeout(() => document.getElementById(`faq-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    return () => window.clearTimeout(t);
  }, [hash, key]);

  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const jsonLd = useMemo(
    () =>
      JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: FAQS.map((f) => ({ '@type': 'Question', name: faqQuestion(f, voice), acceptedAnswer: { '@type': 'Answer', text: faqPlainText(f, voice) } })),
      }).replace(/</g, '\\u003c'),
    [voice],
  );

  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 bg-white py-14 lg:py-20">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="slug text-cyan-700">{say('Questions', 'Mga tanong')}</p>
          <h2 id="faq-title" className="mt-2 text-4xl text-ink-950 sm:text-5xl">
            {say('Before you start, ', 'Bago ka mag-start, ')}<span className="text-ink-500">{say('the short answers.', 'ang mabilisang sagot.')}</span>
          </h2>
          <p className="mt-4 max-w-md text-ink-600">
            {say(
              'How quoting, pricing, payment and delivery work on PrintAir — so your first project goes the way you expect.',
              'Paano gumagana ang quoting, pricing, payment at delivery sa PrintAir — para maayos ang takbo ng first project mo.',
            )}
          </p>

          <div className="mt-8 hidden rounded-4xl bg-paper-200 p-6 lg:block">
            <StillAsking onStart={onStart} />
          </div>
        </div>

        <div>
          <ul className="divide-y divide-ink-900/10 rounded-4xl bg-paper-200 px-5 sm:px-7">
            {FAQS.map((item) => (
              <Row key={item.id} item={item} open={open.has(item.id)} onToggle={() => toggle(item.id)} panelId={`${baseId}-${item.id}`} />
            ))}
          </ul>
          <div className="mt-6 rounded-4xl bg-paper-200 p-6 lg:hidden">
            <StillAsking onStart={onStart} />
          </div>
        </div>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
    </section>
  );
}

function Row({ item, open, onToggle, panelId }: { item: FaqItem; open: boolean; onToggle: () => void; panelId: string }) {
  const voice = useVoice();
  const q = faqQuestion(item, voice);
  return (
    <li id={`faq-${item.id}`} className="scroll-mt-24">
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className="group flex min-h-16 w-full items-center gap-4 py-4 text-left"
        >
          <span className="flex-1 font-display text-lg font-bold leading-snug text-ink-950 sm:text-xl">{q}</span>
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-[transform,background-color] duration-300 motion-reduce:transition-none ${
              open ? 'rotate-45 bg-ink-950 text-white' : 'bg-white text-ink-800 group-hover:bg-ink-100'
            }`}
            aria-hidden="true"
          >
            <Plus className="h-5 w-5" />
          </span>
        </button>
      </h3>
      <div
        id={panelId}
        role="region"
        aria-label={q}
        hidden={!open}
        className="pb-6 pr-2 text-ink-700 sm:pr-14"
      >
        <div className="space-y-3 leading-relaxed">
          {faqAnswer(item, voice).map((block, i) =>
            typeof block === 'string' ? (
              <p key={i}>{block}</p>
            ) : (
              <ul key={i} className="space-y-2">
                {block.list.map((line, j) => (
                  <li key={j} className="flex gap-3">
                    <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-magenta-500" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            ),
          )}
        </div>
      </div>
    </li>
  );
}

function StillAsking({ onStart }: { onStart?: () => void }) {
  const say = useSay();
  return (
    <>
      <p className="font-display text-xl font-bold text-ink-950">{say('Still have a question?', 'May tanong ka pa?')}</p>
      <p className="mt-2 text-ink-600">
        {say(
          'Write to us and we will get back to you. Or post your project — it is free, and partners can ask and answer questions about your job before they quote.',
          'Mag-message ka sa amin at sasagutin ka namin. O i-post ang project mo — libre ito, at puwedeng magtanong at sumagot ang mga partner tungkol sa job mo bago sila mag-quote.',
        )}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        {onStart && (
          <Button variant="accent" onClick={onStart} iconRight={<ArrowRight className="h-5 w-5" />}>
            {say('Start a project', 'Mag-start ng project')}
          </Button>
        )}
        <a
          href={`mailto:${FAQ_EMAIL}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 font-bold text-ink-900 ring-2 ring-inset ring-ink-200 transition-colors hover:ring-ink-900"
        >
          <Mail className="h-4 w-4" /> {FAQ_EMAIL}
        </a>
      </div>
    </>
  );
}
