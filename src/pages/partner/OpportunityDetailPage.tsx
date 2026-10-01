import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MessageCircleQuestion, Ban, Info, Send, SearchX, FilePenLine } from 'lucide-react';
import { OpportunityStatusBadge } from '@/components/dashboard/StatusBadge';
import { QuoteForm } from '@/components/dashboard/QuoteForm';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card, CardTitle, KeyValueList } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/bits';
import { EmptyState, FormError, PageLoader } from '@/components/ui/states';
import { useDialogs } from '@/components/ui/dialogs';
import { useAuth } from '@/contexts/AuthContext';
import {
  getOpportunityDetails,
  markOpportunityViewed,
  declineOpportunity,
  askClarificationQuestion,
  type OpportunityWithProject,
} from '@/lib/api/opportunities';
import { createQuoteDraft, getMyQuote, type QuoteRow } from '@/lib/api/quotes';
import { UNSURE } from '@/lib/api/projects';
import { formatDate } from '@/lib/format';
import { categoryNameFor } from '@/data/catalog';
import { useSay, useVoice } from '@/delight/prefs';
import { useSayMsg } from '@/i18n/messages';

type Say = (en: string, tl: string) => string;

/** "unsure" is a stored sentinel, not something to show a person. */
function readable(value: string | null, say: Say) {
  return value === UNSURE ? say('Not sure — recommend for me', 'Hindi sigurado — ikaw na ang mag-recommend') : value;
}

export default function OpportunityDetailPage() {
  const say = useSay();
  const sayMsg = useSayMsg();
  const voice = useVoice();
  const { id } = useParams<{ id: string }>();
  const { partnerProfile } = useAuth();
  const [opp, setOpp] = useState<OpportunityWithProject | null | undefined>(undefined);
  const [quote, setQuote] = useState<QuoteRow | null>(null);
  const [question, setQuestion] = useState('');
  const [askingQuestion, setAskingQuestion] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { confirm } = useDialogs();

  const load = useCallback(async () => {
    if (!id || !partnerProfile) return;
    const o = await getOpportunityDetails(id);
    setOpp(o);
    if (o) {
      const q = await getMyQuote(o.project_id, partnerProfile.id);
      setQuote(q);
      if (o.status === 'NEW') await markOpportunityViewed(o.id);
    }
  }, [id, partnerProfile]);

  useEffect(() => {
    load();
  }, [load]);

  if (opp === undefined) return <PageLoader label={say('Loading opportunity…', 'Sandali lang, nilo-load ang opportunity…')} />;

  if (opp === null) {
    return (
      <EmptyState
        icon={SearchX}
        tone="grape"
        title={say('This opportunity is no longer available.', 'Hindi na available ang opportunity na ito.')}
        action={<ButtonLink to="/partner/opportunities">{say('Back to opportunities', 'Bumalik sa opportunities')}</ButtonLink>}
      />
    );
  }

  const p = opp.project;

  async function handleDecline() {
    if (
      !(await confirm({
        title: say('Decline this opportunity?', 'Tanggihan ang opportunity na ito?'),
        body: say(
          'You can still change your mind and quote later, unless the project closes.',
          'Puwede ka pang magbago ng isip at mag-quote mamaya, basta hindi pa sarado ang project.',
        ),
        confirmLabel: say('Decline', 'Tanggihan'),
        cancelLabel: say('Keep it', 'Huwag na'),
        tone: 'danger',
      }))
    )
      return;
    setBusy(true);
    try {
      await declineOpportunity(opp!.id);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleAsk() {
    if (!question.trim()) return;
    setAskingQuestion(true);
    setError(null);
    try {
      await askClarificationQuestion(opp!.id, question.trim());
      await load();
    } catch {
      setError(say('Could not send your question. Please try again.', 'Hindi maipadala ang tanong mo. Subukan ulit.'));
    } finally {
      setAskingQuestion(false);
    }
  }

  async function handleStartQuote() {
    if (!partnerProfile) return;
    setBusy(true);
    setError(null);
    try {
      const q = await createQuoteDraft({ projectId: p.id, partnerId: partnerProfile.id });
      setQuote(q);
    } catch (e) {
      setError(e instanceof Error ? e.message : say('Could not start a quotation.', 'Hindi masimulan ang quotation.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        back={{ to: '/partner/opportunities', label: say('New Opportunities', 'Mga bagong opportunity') }}
        title={p.title}
        subtitle={categoryNameFor(p.category, voice)}
        badge={<OpportunityStatusBadge status={opp.status} />}
      />

      {/* One column on a phone, in reading order: the brief, a question if you have one, then your price.
          From lg the question moves to the side so the brief and the quotation sit together. */}
      <div className="grid items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Card className="lg:col-start-1 lg:row-start-1">
          <CardTitle>{say('Project brief', 'Project brief')}</CardTitle>
          <div className="mt-4">
            <KeyValueList
              rows={[
                { label: say('Description', 'Description'), value: p.description },
                { label: say('Quantity', 'Dami'), value: p.quantity ? p.quantity.toLocaleString('en-PH') : p.quantity_note },
                { label: say('Size / dimensions', 'Size / sukat'), value: readable(p.size_spec, say) },
                { label: say('Material preference', 'Gustong material'), value: readable(p.material_pref, say) },
                { label: say('Finishing preference', 'Gustong finishing'), value: readable(p.finishing_pref, say) },
                { label: say('Target date', 'Target date'), value: p.target_date ? formatDate(p.target_date, true) : null },
                { label: say('Delivery city', 'City ng delivery'), value: p.delivery_city },
                { label: say('Notes', 'Notes'), value: p.notes },
              ]}
            />
          </div>
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-ink-50 px-4 py-3 text-sm text-ink-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
            {say(
              "If the customer attached reference artwork, it becomes available for download once you're selected.",
              'Kung may reference artwork na in-attach ang customer, puwede mo itong i-download kapag napili ka na.',
            )}
          </div>
        </Card>

        <Card className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <CardTitle icon={<MessageCircleQuestion className="h-5 w-5 text-grape-600" />}>{say('Ask one clarification question', 'Magtanong ng isang clarification question')}</CardTitle>
          {opp.question ? (
            <div className="mt-5">
              {/* Your question, from the right… */}
              <div className="flex flex-col items-end">
                <p className="text-xs font-bold text-ink-500">{say('You asked:', 'Tanong mo:')}</p>
                <p className="mt-1 max-w-[85%] rounded-3xl rounded-tr-md bg-ink-950 px-4 py-2.5 text-white">{opp.question}</p>
              </div>
              {/* …and the customer's side from the left. */}
              {opp.answer ? (
                <div className="mt-3">
                  <p className="text-xs font-bold text-ink-500">{say('Customer replied:', 'Sagot ng customer:')}</p>
                  <p className="mt-1 inline-block max-w-[85%] rounded-3xl rounded-tl-md bg-ink-100 px-4 py-2.5 text-ink-900">{opp.answer}</p>
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-3xl rounded-tl-md bg-ink-100 px-4 py-3.5" aria-hidden="true">
                    <span className="h-1.5 w-1.5 rounded-full bg-ink-400" />
                    <span className="h-1.5 w-1.5 rounded-full bg-ink-300" />
                    <span className="h-1.5 w-1.5 rounded-full bg-ink-300" />
                  </span>
                  <p className="text-sm font-medium text-ink-500">{say('Waiting for the customer to reply.', 'Hinihintay ang sagot ng customer.')}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4">
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                rows={2}
                placeholder={say('e.g. Should the box have a matte or glossy finish?', 'hal. Matte o glossy ba ang finish ng box?')}
                aria-label={say('Your clarification question', 'Ang clarification question mo')}
                className="control resize-none"
              />
              <Button
                variant="secondary"
                className="mt-3"
                onClick={handleAsk}
                loading={askingQuestion}
                disabled={askingQuestion || !question.trim()}
                icon={<Send className="h-4 w-4" />}
              >
                {say('Send question', 'Ipadala ang tanong')}
              </Button>
            </div>
          )}
        </Card>

        <div className="space-y-5 lg:col-start-1 lg:row-start-2">
          <FormError>{error && sayMsg(error)}</FormError>

          {opp.status !== 'DECLINED' &&
            (!quote ? (
              <Card tone="sun" className="relative overflow-hidden">
                <span className="pointer-events-none absolute -right-6 -top-8 h-32 w-44 bg-halftone bg-dots text-sun-500/40" aria-hidden="true" />
                <p className="slug relative text-sun-800">{say('Your move', 'Ikaw na')}</p>
                <h2 className="relative mt-2 text-2xl text-ink-950">{say('Want this job?', 'Gusto mo ba ang job na ito?')}</h2>
                <div className="relative mt-5 flex flex-col gap-2.5 sm:flex-row">
                  <Button variant="primary" size="lg" onClick={handleStartQuote} loading={busy} icon={<FilePenLine className="h-5 w-5" />}>
                    {say('Submit Quotation', 'Mag-submit ng quotation')}
                  </Button>
                  <Button variant="danger" size="lg" onClick={handleDecline} disabled={busy} icon={<Ban className="h-5 w-5" />}>
                    {say('Decline', 'Tanggihan')}
                  </Button>
                </div>
              </Card>
            ) : (
              <QuoteForm quote={quote} onChanged={load} />
            ))}
        </div>
      </div>
    </>
  );
}
