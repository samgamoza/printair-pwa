import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Ban, Clock, MapPin, MessagesSquare, Pencil, Repeat2, Send, Share2, Truck, Wallet, Zap, BadgePercent } from 'lucide-react';
import { ProjectStatusBadge, QuoteStatusBadge } from '@/components/dashboard/StatusBadge';
import { OrderTimeline } from '@/components/dashboard/OrderTimeline';
import { ReviewForm } from '@/components/dashboard/ReviewForm';
import { ClarificationAnswers } from '@/components/dashboard/ClarificationAnswers';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card, CardTitle, KeyValueList } from '@/components/ui/Card';
import { TextField, TextAreaField } from '@/components/ui/Field';
import { Avatar, Badge, FileRow, PageHeader, Stars, Stat } from '@/components/ui/bits';
import { EmptyState, FormError, PageLoader } from '@/components/ui/states';
import { useDialogs } from '@/components/ui/dialogs';
import {
  getProjectDetails,
  updateProject,
  submitProject,
  cancelProject,
  getProjectFile,
  getArtworkDownloadUrl,
  UNSURE,
  type ProjectRow,
  type ProjectUpdate,
} from '@/lib/api/projects';
import { getProjectQuotes, type QuoteWithPartner } from '@/lib/api/quotes';
import { getProjectQuestions, answerClarificationQuestion, type OpportunityQuestion } from '@/lib/api/opportunities';
import { selectQuote, getOrderByProject, getOrderEvents, type OrderRow, type OrderStatusEventRow } from '@/lib/api/orders';
import { getReviewByOrder, type ReviewRow } from '@/lib/api/reviews';
import { createBookingCheckout, getBookingPayment, type BookingPaymentRow } from '@/lib/api/payments';
import { BOOKING_FEE_PCT, estimateBookingFee, formatPHP } from '@/lib/pricing';
import { formatDate, peso } from '@/lib/format';
import { validateProjectForSubmit, projectIsEditable, type OrderStatus, type ProjectStatus } from '@/lib/validation';
import { categoryNameFor } from '@/data/catalog';
import { useSay, useVoice } from '@/delight/prefs';
import { useSayMsg } from '@/i18n/messages';
import { SearchX } from 'lucide-react';
import { useCreate } from './createContext';
import { OrderHero } from '@/delight/OrderHero';
import { isTrackable } from '@/delight/checks';
import { ShareCardSheet } from '@/delight/ShareCard';
import { celebrate, chime, once } from '@/delight/effects';
import { shareText } from '@/delight/share';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const say = useSay();
  const sayMsg = useSayMsg();
  const voice = useVoice();

  const [project, setProject] = useState<ProjectRow | null | undefined>(undefined);
  const [quotes, setQuotes] = useState<QuoteWithPartner[]>([]);
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [events, setEvents] = useState<OrderStatusEventRow[]>([]);
  const [review, setReview] = useState<ReviewRow | null>(null);
  const [bookingPayment, setBookingPayment] = useState<BookingPaymentRow | null>(null);
  const [artworkName, setArtworkName] = useState<string | null>(null);
  const [artworkPath, setArtworkPath] = useState<string | null>(null);
  const [questions, setQuestions] = useState<OpportunityQuestion[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { reorder } = useCreate();

  // Small rewards, once each per device: a cheer the first time a delivered order is opened, a soft
  // ping the first time a new count of quotations is seen.
  const openQuotes = quotes.filter((q) => q.status === 'SUBMITTED').length;
  useEffect(() => {
    if (order?.status === 'DELIVERED') once(`delivered.${order.id}`, celebrate);
  }, [order?.status, order?.id]);
  useEffect(() => {
    if (project && project.status === 'OPEN_FOR_QUOTES' && openQuotes > 0) once(`quotes.${project.id}.${openQuotes}`, () => chime('ping'));
  }, [project, openQuotes]);
  const { confirm, toast } = useDialogs();

  const load = useCallback(async () => {
    if (!id) return;
    const p = await getProjectDetails(id);
    setProject(p);
    if (!p) return;

    if (p.status !== 'DRAFT') {
      const q = await getProjectQuotes(id);
      setQuotes(q);
      // Secondary content: a failure here should not blank the whole page.
      setQuestions(await getProjectQuestions(id).catch(() => []));
    }

    const file = await getProjectFile(id);
    setArtworkName(file?.file_name ?? null);
    setArtworkPath(file?.storage_path ?? null);

    if (['PROVIDER_SELECTED', 'IN_PROGRESS', 'READY', 'DELIVERED'].includes(p.status)) {
      const ord = await getOrderByProject(id);
      setOrder(ord);
      if (ord) {
        setEvents(await getOrderEvents(ord.id));
        if (ord.status === 'AWAITING_PAYMENT') {
          setBookingPayment(await getBookingPayment(ord.id));
        }
        if (p.status === 'DELIVERED') {
          setReview(await getReviewByOrder(ord.id));
        }
      }
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (project === undefined) return <PageLoader label={say('Loading project…', 'Kinukuha ang project…')} />;

  if (project === null) {
    return (
      <EmptyState
        icon={SearchX}
        tone="grape"
        title={say("We can't find that project", 'Hindi namin mahanap ang project na iyan')}
        body={say("This project doesn't exist, or you don't have access to it.", 'Wala ang project na ito, o wala kang access dito.')}
        action={<ButtonLink to="/dashboard">{say('Back to My Projects', 'Bumalik sa mga project ko')}</ButtonLink>}
      />
    );
  }

  async function handleSubmit() {
    setActionError(null);
    const errors = validateProjectForSubmit({
      title: project!.title,
      category: project!.category,
      description: project!.description ?? '',
      deliveryCity: project!.delivery_city ?? '',
    });
    if (errors.length) {
      setActionError(errors[0]);
      return;
    }
    setBusy(true);
    try {
      await submitProject(project!.id);
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : say('Could not submit this project.', 'Hindi ma-submit ang project na ito.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    const draft = project!.status === 'DRAFT';
    const ok = await confirm({
      title: draft ? say('Delete this draft?', 'Burahin ang draft na ito?') : say('Cancel this project?', 'I-cancel ang project na ito?'),
      body: say('This cannot be undone.', 'Hindi na ito maibabalik.'),
      confirmLabel: draft ? say('Delete draft', 'Burahin ang draft') : say('Cancel project', 'I-cancel ang project'),
      cancelLabel: say('Keep it', 'Huwag na'),
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    setActionError(null);
    try {
      await cancelProject(project!.id);
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : say('Could not cancel this project.', 'Hindi ma-cancel ang project na ito.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleChoose(quoteId: string) {
    // Say what choosing costs before it is final: the fee, who the job price goes to, and that the
    // other quotations close.
    const chosen = quotes.find((q) => q.id === quoteId);
    const price = chosen ? peso(chosen.total_price) : null;
    const fee = chosen ? formatPHP(estimateBookingFee(Number(chosen.total_price))) : null;
    const closes = say('Other quotations will no longer be available.', 'Hindi na available ang ibang quotations.');
    const ok = await confirm({
      title: say('Choose this printing partner?', 'Piliin ang printing partner na ito?'),
      body:
        price && fee
          ? say(
              `You'll pay PrintAir's ${fee} platform fee (${BOOKING_FEE_PCT}%) online to confirm the order. The ${price} job price is paid directly to the printing partner. ${closes}`,
              `Babayaran mo online ang ${fee} platform fee ng PrintAir (${BOOKING_FEE_PCT}%) para ma-confirm ang order. Ang ${price} na presyo ng job ay direkta mong babayaran sa printing partner. ${closes}`,
            )
          : closes,
      confirmLabel: say('Choose this provider', 'Piliin ang provider na ito'),
      cancelLabel: say('Never mind', 'Huwag na'),
    });
    if (!ok) return;
    setBusy(true);
    setActionError(null);
    try {
      // The price shown on this screen is sent along; the database refuses if
      // the quotation changed in the meantime (security P1).
      const seen = quotes.find((q) => q.id === quoteId)?.total_price ?? null;
      await selectQuote(quoteId, seen != null ? Number(seen) : null);
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : say('Could not select this quotation.', 'Hindi mapili ang quotation na ito.'));
    } finally {
      setBusy(false);
    }
  }

  async function handlePayNow() {
    if (!order) return;
    setPayBusy(true);
    setActionError(null);
    try {
      const { checkoutUrl } = await createBookingCheckout(order.id);
      window.location.href = checkoutUrl;
    } catch (e) {
      setActionError(e instanceof Error ? e.message : say('Could not start checkout.', 'Hindi masimulan ang checkout.'));
      setPayBusy(false);
    }
  }

  async function handleDownloadArtwork() {
    if (!artworkPath) return;
    const url = await getArtworkDownloadUrl(artworkPath);
    window.open(url, '_blank');
  }

  const submittedQuotes = quotes.filter((q) => q.status === 'SUBMITTED');
  const historicalQuotes = quotes.filter((q) => q.status === 'NOT_SELECTED' || q.status === 'SELECTED');
  const hasProvider = ['PROVIDER_SELECTED', 'IN_PROGRESS', 'READY', 'DELIVERED'].includes(project.status);

  return (
    <>
      <PageHeader
        back={{ to: '/dashboard', label: say('My Projects', 'Mga project ko') }}
        title={project.title}
        subtitle={categoryNameFor(project.category, voice)}
        badge={<ProjectStatusBadge status={project.status} />}
      />

      {actionError && (
        <div className="mb-5">
          <FormError>{sayMsg(actionError)}</FormError>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr] [&>*]:min-w-0">
        <div className="space-y-5">
          {order && isTrackable(order.status) && (
            <OrderHero
              status={order.status}
              what={project.title.toLowerCase()}
              partner={quotes.find((q) => q.status === 'SELECTED')?.partner?.business_name ?? say('Your printing partner', 'Ang printing partner mo')}
            />
          )}

          {order?.status === 'DELIVERED' && (
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button variant="accent" size="lg" icon={<Repeat2 className="h-5 w-5" />} onClick={() => reorder(project)}>
                {say('Print this again', 'I-print ulit ito')}
              </Button>
              <Button variant="secondary" size="lg" icon={<Share2 className="h-5 w-5" />} onClick={() => setShareOpen(true)}>
                {say('Show it off', 'I-flex mo')}
              </Button>
            </div>
          )}

          {/* What needs doing comes first; the brief it refers to sits underneath. */}
          {order && order.status === 'AWAITING_PAYMENT' && bookingPayment && (
            <BookingFeeCard payment={bookingPayment} onPay={handlePayNow} busy={payBusy} />
          )}

          {order && order.status === 'DELIVERED' && !review && <ReviewForm orderId={order.id} onSubmitted={load} />}

          <ClarificationAnswers
            items={questions.map((q) => ({
              id: q.id,
              askerName: q.partner?.business_name ?? say('A printing partner', 'Isang printing partner'),
              question: q.question,
              answer: q.answer,
            }))}
            askerNoun="printing partner"
            onAnswer={async (id, answer) => {
              await answerClarificationQuestion(id, answer);
              await load();
            }}
          />

          {project.status === 'OPEN_FOR_QUOTES' && (
            <QuoteComparison
              quotes={submittedQuotes}
              onChoose={handleChoose}
              busy={busy}
              onAsk={async () => {
                const lines = submittedQuotes.map(
                  (q) =>
                    `• ${q.partner?.business_name ?? say('A printing partner', 'Isang printing partner')}: ${peso(Number(q.total_price))}, ${q.turnaround_days} ${say('days', 'araw')}`,
                );
                const how = await shareText({
                  title: say(`Quotations for ${project.title}`, `Quotations para sa ${project.title}`),
                  text: say(
                    `Help me choose a printer for "${project.title}" on PrintAir:\n${lines.join('\n')}\nWhich one would you pick?`,
                    `Tulungan mo akong pumili ng printer para sa "${project.title}" sa PrintAir:\n${lines.join('\n')}\nAlin ang pipiliin mo?`,
                  ),
                });
                if (how === 'copied') toast(say('Copied. Paste it into Messenger or Viber.', 'Na-copy na. I-paste mo sa Messenger o Viber.'), 'success');
                if (how === 'failed') toast(say("Couldn't share from this browser.", 'Hindi maka-share mula sa browser na ito.'), 'error');
              }}
            />
          )}

          <ProjectSummaryCard
            project={project}
            artworkName={artworkName}
            onDownloadArtwork={handleDownloadArtwork}
            editable={projectIsEditable(project.status as ProjectStatus)}
            onSave={async (patch) => {
              setBusy(true);
              setActionError(null);
              try {
                await updateProject(project.id, patch);
                await load();
              } catch (e) {
                setActionError(e instanceof Error ? e.message : say('Could not save your changes.', 'Hindi ma-save ang changes mo.'));
              } finally {
                setBusy(false);
              }
            }}
          />

          {project.status === 'DRAFT' && (
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button variant="accent" size="lg" onClick={handleSubmit} disabled={busy} icon={<Send className="h-5 w-5" />}>
                {say('Send to printing partners', 'Ipadala sa printing partners')}
              </Button>
              <Button variant="danger" size="lg" onClick={handleCancel} disabled={busy} icon={<Ban className="h-5 w-5" />}>
                {say('Delete draft', 'Burahin ang draft')}
              </Button>
            </div>
          )}

          {project.status === 'OPEN_FOR_QUOTES' && (
            <Button variant="danger" onClick={handleCancel} disabled={busy} icon={<Ban className="h-5 w-5" />}>
              {say('Cancel project', 'I-cancel ang project')}
            </Button>
          )}

          {review && (
            <Card>
              <CardTitle>{say('Your review', 'Ang review mo')}</CardTitle>
              <div className="mt-3">
                <Stars rating={review.rating} className="h-5 w-5" />
              </div>
              {review.comment && <p className="mt-3 text-ink-700">{review.comment}</p>}
            </Card>
          )}
        </div>

        <div className="space-y-5">
          {hasProvider && <SelectedProviderCard quote={quotes.find((q) => q.status === 'SELECTED') ?? null} />}

          {order && (
            <Card>
              <CardTitle>{say('Order timeline', 'Order timeline')}</CardTitle>
              <div className="mt-5">
                <OrderTimeline currentStatus={order.status as OrderStatus} events={events} />
              </div>
            </Card>
          )}

          {historicalQuotes.length > 0 && project.status === 'DELIVERED' && (
            <Card>
              <CardTitle>{say('Quotation history', 'History ng quotations')}</CardTitle>
              <ul className="mt-4 space-y-3">
                {quotes.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate font-medium text-ink-800">{q.partner?.business_name}</span>
                    <QuoteStatusBadge status={q.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <ShareCardSheet open={shareOpen} onClose={() => setShareOpen(false)} title={project.title} category={categoryNameFor(project.category, voice)} />
    </>
  );
}

type EditableFields = {
  description: string;
  quantity: string;
  size_spec: string;
  material_pref: string;
  finishing_pref: string;
  target_date: string;
  delivery_city: string;
  notes: string;
};

type Say = (en: string, tl: string) => string;

/** "unsure" is a stored sentinel, not something to show a person. */
function readable(value: string | null, say: Say) {
  return value === UNSURE ? say('Not sure — recommend for me', 'Hindi sigurado — i-recommend na lang sa akin') : value;
}

function ProjectSummaryCard({
  project,
  artworkName,
  onDownloadArtwork,
  editable,
  onSave,
}: {
  project: ProjectRow;
  artworkName: string | null;
  onDownloadArtwork: () => void;
  editable: boolean;
  onSave: (patch: Partial<ProjectUpdate>) => Promise<void>;
}) {
  const say = useSay();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<EditableFields>(toForm(project));
  const [saving, setSaving] = useState(false);

  function toForm(p: ProjectRow): EditableFields {
    return {
      description: p.description ?? '',
      quantity: p.quantity ? String(p.quantity) : '',
      size_spec: p.size_spec ?? '',
      material_pref: p.material_pref ?? '',
      finishing_pref: p.finishing_pref ?? '',
      target_date: p.target_date ?? '',
      delivery_city: p.delivery_city ?? '',
      notes: p.notes ?? '',
    };
  }

  const set = (key: keyof EditableFields) => (v: string) => setForm((f) => ({ ...f, [key]: v }));

  if (editing) {
    return (
      <Card className="ring-2 ring-ink-950">
        <CardTitle>{say('Edit project details', 'I-edit ang project details')}</CardTitle>
        <div className="mt-5 space-y-4">
          <TextAreaField label={say('Description', 'Description')} value={form.description} onChange={set('description')} rows={3} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label={say('Quantity', 'Dami')} type="number" inputMode="numeric" value={form.quantity} onChange={set('quantity')} />
            <TextField label={say('Target date', 'Target na petsa')} type="date" value={form.target_date} onChange={set('target_date')} />
          </div>
          <TextField label={say('Size / dimensions', 'Size / sukat')} value={form.size_spec} onChange={set('size_spec')} />
          <TextField label={say('Material preference', 'Gustong material')} value={form.material_pref} onChange={set('material_pref')} />
          <TextField label={say('Finishing preference', 'Gustong finishing')} value={form.finishing_pref} onChange={set('finishing_pref')} />
          <TextField label={say('Delivery city', 'Delivery city')} value={form.delivery_city} onChange={set('delivery_city')} />
          <TextAreaField label={say('Notes', 'Notes')} value={form.notes} onChange={set('notes')} rows={2} />
        </div>
        <div className="mt-5 flex gap-2.5">
          <Button
            loading={saving}
            onClick={async () => {
              setSaving(true);
              await onSave({
                description: form.description,
                quantity: form.quantity ? Number(form.quantity) : null,
                size_spec: form.size_spec || null,
                material_pref: form.material_pref || null,
                finishing_pref: form.finishing_pref || null,
                target_date: form.target_date || null,
                delivery_city: form.delivery_city,
                notes: form.notes || null,
              });
              setSaving(false);
              setEditing(false);
            }}
          >
            {say('Save changes', 'I-save ang changes')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setForm(toForm(project));
              setEditing(false);
            }}
          >
            {say('Cancel', 'Huwag na')}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <CardTitle
        action={
          editable ? (
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)} icon={<Pencil className="h-4 w-4" />}>
              {say('Edit', 'I-edit')}
            </Button>
          ) : undefined
        }
      >
        {say('Project brief', 'Project brief')}
      </CardTitle>
      <div className="mt-4">
        <KeyValueList
          rows={[
            { label: say('Description', 'Description'), value: project.description },
            { label: say('Quantity', 'Dami'), value: project.quantity ? project.quantity.toLocaleString('en-PH') : project.quantity_note },
            { label: say('Size / dimensions', 'Size / sukat'), value: readable(project.size_spec, say) },
            { label: say('Material preference', 'Gustong material'), value: readable(project.material_pref, say) },
            { label: say('Finishing preference', 'Gustong finishing'), value: readable(project.finishing_pref, say) },
            { label: say('Target date', 'Target na petsa'), value: project.target_date ? formatDate(project.target_date, true) : null },
            { label: say('Delivery city', 'Delivery city'), value: project.delivery_city },
            { label: say('Notes', 'Notes'), value: project.notes },
          ]}
        />
      </div>
      {artworkName && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-bold text-ink-500">{say('Artwork', 'Artwork')}</p>
          <FileRow name={artworkName} meta={say('Tap to download', 'I-tap para i-download')} onDownload={onDownloadArtwork} />
        </div>
      )}
    </Card>
  );
}

function QuoteComparison({
  quotes,
  onChoose,
  busy,
  onAsk,
}: {
  quotes: QuoteWithPartner[];
  onChoose: (id: string) => void;
  busy: boolean;
  /** Send the quotations to a business partner or spouse for a second opinion. */
  onAsk: () => void;
}) {
  const say = useSay();
  if (quotes.length === 0) {
    return (
      <Card tone="cyan" className="relative overflow-hidden">
        <span className="pointer-events-none absolute -right-6 -top-8 h-32 w-44 bg-halftone bg-dots text-cyan-500/30" aria-hidden="true" />
        <p className="slug text-cyan-700">{say('Matching', 'Naghahanap')}</p>
        <h2 className="mt-2 text-2xl text-ink-950">{say('We\'re looking for the right printing partner.', 'Hinahanap namin ang tamang printing partner.')}</h2>
        <p className="mt-2 text-ink-700">
          {say(
            'Quotations will land here as partners respond. There\'s nothing you need to do yet.',
            'Dito lalabas ang quotations habang sumasagot ang partners. Wala ka pang kailangang gawin.',
          )}
        </p>
      </Card>
    );
  }

  // Facts, not a verdict: the customer still chooses. With one quote there is nothing to compare.
  const lowest = quotes.length > 1 ? Math.min(...quotes.map((q) => Number(q.total_price))) : null;
  const fastest = quotes.length > 1 ? Math.min(...quotes.map((q) => Number(q.turnaround_days))) : null;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl text-ink-950">
          {say(
            `${quotes.length} quotation${quotes.length === 1 ? '' : 's'} received`,
            `${quotes.length} quotation${quotes.length === 1 ? '' : 's'} na ang dumating`,
          )}
        </h2>
        <Button variant="ghost" size="sm" icon={<MessagesSquare className="h-4 w-4" />} onClick={onAsk}>
          {say('Ask someone\'s opinion', 'Magtanong ng opinyon')}
        </Button>
      </div>
      <div className="space-y-3">
        {quotes.map((q) => (
          <Card key={q.id} className="transition-shadow hover:shadow-card">
            <div className="flex items-start gap-3.5">
              <Avatar name={q.partner?.business_name ?? 'Partner'} square className="h-12 w-12 text-base" />
              <div className="min-w-0 flex-1">
                <Link to={`/partners/${q.partner_id}`} className="block truncate font-display text-lg font-bold text-ink-950 hover:underline">
                  {q.partner?.business_name}
                </Link>
                <p className="flex items-center gap-1 text-sm text-ink-500">
                  <MapPin className="h-3.5 w-3.5" /> {q.partner?.city}
                </p>
              </div>
              <p className="shrink-0 font-display text-2xl font-extrabold text-ink-950">{peso(q.total_price)}</p>
            </div>
            {/* The fee is part of what choosing this quotation costs, so it is shown before the choice,
                not first on the pay card afterwards. */}
            <p className="mt-1 text-right text-sm font-medium text-ink-600">
              {say(
                `+ ${formatPHP(estimateBookingFee(Number(q.total_price)))} PrintAir platform fee (${BOOKING_FEE_PCT}%)`,
                `+ ${formatPHP(estimateBookingFee(Number(q.total_price)))} platform fee ng PrintAir (${BOOKING_FEE_PCT}%)`,
              )}
            </p>

            {(Number(q.total_price) === lowest || Number(q.turnaround_days) === fastest) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {Number(q.total_price) === lowest && (
                  <Badge tone="leaf" dot={false}>
                    <BadgePercent className="h-3.5 w-3.5" /> {say('Lowest price', 'Pinakamura')}
                  </Badge>
                )}
                {Number(q.turnaround_days) === fastest && (
                  <Badge tone="cyan" dot={false}>
                    <Zap className="h-3.5 w-3.5" /> {say('Fastest', 'Pinakamabilis')}
                  </Badge>
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 rounded-2xl bg-ink-50 p-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              <Stat label={say('Down payment', 'Down payment')} value={`${q.down_payment_pct}%`} />
              <Stat
                label={say('Turnaround', 'Turnaround')}
                icon={<Clock className="h-3.5 w-3.5" />}
                value={say(`${q.turnaround_days} days`, `${q.turnaround_days} araw`)}
              />
              <Stat label={say('Est. completion', 'Tantyang tapos')} value={formatDate(q.estimated_completion)} />
              <Stat
                label={say('Delivery', 'Delivery')}
                icon={<Truck className="h-3.5 w-3.5" />}
                value={q.delivery_available ? say('Available', 'Available') : say('Pickup only', 'Pickup lang')}
              />
            </div>

            {q.note && <p className="mt-4 rounded-2xl rounded-tl-md bg-sun-50 px-4 py-3 text-ink-800">&ldquo;{q.note}&rdquo;</p>}

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <ButtonLink to={`/partners/${q.partner_id}`} variant="ghost">
                {say('View provider profile', 'Tingnan ang profile ng provider')}
              </ButtonLink>
              <Button onClick={() => onChoose(q.id)} disabled={busy}>
                {say('Choose this provider', 'Piliin ang provider na ito')}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}

function BookingFeeCard({
  payment,
  onPay,
  busy,
}: {
  payment: BookingPaymentRow;
  onPay: () => void;
  busy: boolean;
}) {
  const say = useSay();
  const failed = payment.status === 'failed' || payment.status === 'expired';
  return (
    <Card tone="ink" className="relative overflow-hidden">
      <span className="pointer-events-none absolute -right-8 -top-10 h-40 w-52 bg-halftone bg-dots text-white/10" aria-hidden="true" />
      <p className="slug text-sun-300">
        <Wallet className="h-3.5 w-3.5" /> {say('Platform fee required', 'Kailangan ang platform fee')}
      </p>
      <p className="relative mt-3 font-display text-5xl font-extrabold tracking-tight">{formatPHP(Number(payment.amount))}</p>
      <p className="relative mt-3 text-white/70">
        {say(
          'Pay PrintAir\'s platform fee to confirm this order and notify your printing partner. This is separate from the job price, which is paid directly to the partner.',
          'Bayaran ang platform fee ng PrintAir para ma-confirm ang order at ma-notify ang printing partner mo. Hiwalay ito sa presyo ng job, na direkta mong babayaran sa partner.',
        )}
      </p>
      {failed && (
        <p className="relative mt-3 rounded-2xl bg-white/10 px-4 py-3 font-medium text-sun-200">
          {say('Your last payment attempt didn\'t go through — you can try again.', 'Hindi pumasok ang huling payment mo — puwede mong subukan ulit.')}
        </p>
      )}
      <Button variant="accent" size="lg" fullWidth className="relative mt-5" onClick={onPay} loading={busy}>
        {say('Pay now', 'Magbayad na')}
      </Button>
      <p className="relative mt-3 flex flex-wrap items-center justify-center gap-1.5 text-sm text-white/70">
        {say('Pay with', 'Magbayad gamit ang')}
        {['GCash', 'Maya', 'Card'].map((m) => (
          <span key={m} className="rounded-full bg-white/10 px-2.5 py-0.5 font-bold text-white">
            {m}
          </span>
        ))}
        <span className="basis-full text-center text-xs">{say('Secured by PayMongo', 'Secured ng PayMongo')}</span>
      </p>
    </Card>
  );
}

function SelectedProviderCard({ quote }: { quote: QuoteWithPartner | null }) {
  const say = useSay();
  if (!quote) return null;
  return (
    <Card tone="cyan">
      <p className="slug text-cyan-800">{say('Your printing partner', 'Ang printing partner mo')}</p>
      <div className="mt-3 flex items-center gap-3.5">
        <Avatar name={quote.partner?.business_name ?? 'Partner'} square className="h-12 w-12 text-base" />
        <div className="min-w-0">
          <Link to={`/partners/${quote.partner_id}`} className="block truncate font-display text-xl font-bold text-ink-950 hover:underline">
            {quote.partner?.business_name}
          </Link>
          <p className="flex items-center gap-1 text-sm text-ink-600">
            <MapPin className="h-3.5 w-3.5" /> {quote.partner?.city}
          </p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 rounded-2xl bg-white/70 p-4">
        <Stat label={say('Price', 'Presyo')} value={peso(quote.total_price)} />
        <Stat label={say('Down', 'Down')} value={`${quote.down_payment_pct}%`} />
        <Stat label={say('Turnaround', 'Turnaround')} value={`${quote.turnaround_days}d`} />
      </div>
    </Card>
  );
}
