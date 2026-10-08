import { useState } from 'react';
import { Ban, Save, Send, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardTitle } from '@/components/ui/Card';
import { TextField, TextAreaField } from '@/components/ui/Field';
import { FormError } from '@/components/ui/states';
import { useDialogs } from '@/components/ui/dialogs';
import { updateProposal, submitProposal, withdrawProposal, type DesignProposalRow } from '@/lib/api/designProposals';
import { validateProposalForSubmit } from '@/lib/validation';
import { useSay } from '@/delight/prefs';
import { useSayMsg } from '@/i18n/messages';

/** Mirrors QuoteForm, with a revision-rounds field quotes have no equivalent of. */
export function ProposalForm({ proposal, onChanged }: { proposal: DesignProposalRow; onChanged: () => void }) {
  const say = useSay();
  const sayMsg = useSayMsg();
  // Security P1: a submitted proposal is frozen; withdraw and resubmit to change it.
  const editable = proposal.status === 'DRAFT';
  const submitted = proposal.status === 'SUBMITTED';
  const [price, setPrice] = useState(proposal.price != null ? String(proposal.price) : '');
  const [downPaymentPct, setDownPaymentPct] = useState(proposal.down_payment_pct != null ? String(proposal.down_payment_pct) : '');
  const [turnaroundDays, setTurnaroundDays] = useState(proposal.turnaround_days != null ? String(proposal.turnaround_days) : '');
  const [revisionRounds, setRevisionRounds] = useState(String(proposal.revision_rounds_included));
  const [note, setNote] = useState(proposal.note ?? '');
  const [validUntil, setValidUntil] = useState(proposal.valid_until ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'submit' | 'withdraw' | null>(null);
  const { confirm } = useDialogs();

  async function persist() {
    await updateProposal(proposal.id, {
      price: price ? Number(price) : null,
      downPaymentPct: downPaymentPct ? Number(downPaymentPct) : null,
      turnaroundDays: turnaroundDays ? Number(turnaroundDays) : null,
      revisionRoundsIncluded: revisionRounds ? Number(revisionRounds) : undefined,
      note: note || null,
      validUntil: validUntil || null,
    });
  }

  async function handleSaveDraft() {
    setError(null);
    setBusy('save');
    try {
      await persist();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : say('Could not save your proposal.', 'Hindi ma-save ang proposal mo.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleSubmit() {
    setError(null);
    const errors = validateProposalForSubmit({
      price: price ? Number(price) : null,
      downPaymentPct: downPaymentPct ? Number(downPaymentPct) : null,
      turnaroundDays: turnaroundDays ? Number(turnaroundDays) : null,
      validUntil: validUntil || null,
    });
    if (errors.length) {
      setError(errors[0]);
      return;
    }
    setBusy('submit');
    try {
      await persist();
      await submitProposal(proposal.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : say('Could not submit your proposal.', 'Hindi ma-submit ang proposal mo.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleWithdraw() {
    if (
      !(await confirm({
        title: say('Withdraw this proposal?', 'Bawiin ang proposal na ito?'),
        body: say('The customer will no longer see it.', 'Hindi na ito makikita ng customer.'),
        confirmLabel: say('Withdraw', 'Bawiin'),
        cancelLabel: say('Keep it', 'Huwag na'),
        tone: 'danger',
      }))
    )
      return;
    setBusy('withdraw');
    setError(null);
    try {
      await withdrawProposal(proposal.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : say('Could not withdraw your proposal.', 'Hindi mabawi ang proposal mo.'));
    } finally {
      setBusy(null);
    }
  }

  if (submitted) {
    return (
      <Card>
        <CardTitle>{say('Your proposal is with the customer', 'Nasa customer na ang proposal mo')}</CardTitle>
        <p className="mt-1.5 text-sm text-ink-600">
          {say(
            'A submitted proposal cannot be edited, so the customer always chooses the price they saw. To change anything, withdraw it and send a new one.',
            'Hindi na ma-e-edit ang na-submit na proposal, para ang presyong nakita ng customer ang pipiliin nila. Para baguhin, bawiin ito at magpadala ng bago.',
          )}
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="slug text-ink-500">{say('Price', 'Presyo')}</dt><dd className="mt-1 font-bold text-ink-950">₱{Number(proposal.price ?? 0).toLocaleString('en-PH')}</dd></div>
          <div><dt className="slug text-ink-500">{say('Down payment', 'Down payment')}</dt><dd className="mt-1 text-ink-800">{proposal.down_payment_pct ?? '—'}%</dd></div>
          <div><dt className="slug text-ink-500">{say('Turnaround', 'Turnaround')}</dt><dd className="mt-1 text-ink-800">{proposal.turnaround_days ?? '—'} {say('days', 'araw')}</dd></div>
          <div><dt className="slug text-ink-500">{say('Revision rounds', 'Revision rounds')}</dt><dd className="mt-1 text-ink-800">{proposal.revision_rounds_included}</dd></div>
        </dl>
        {proposal.note && <p className="mt-4 whitespace-pre-line rounded-3xl rounded-tl-md bg-ink-100 px-4 py-3 text-sm text-ink-800">{proposal.note}</p>}
        <div className="mt-5 space-y-3">
          <FormError>{error && sayMsg(error)}</FormError>
          <Button variant="danger" onClick={handleWithdraw} disabled={busy !== null} loading={busy === 'withdraw'} icon={<Ban className="h-4 w-4" />}>
            {say('Withdraw and propose again', 'Bawiin at mag-propose ulit')}
          </Button>
        </div>
      </Card>
    );
  }

  if (!editable) {
    const won = proposal.status === 'SELECTED';
    return (
      <Card tone={won ? 'leaf' : 'plain'}>
        <p className={`flex items-start gap-3 font-medium ${won ? 'text-leaf-800' : 'text-ink-700'}`}>
          {won && (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-leaf-700">
              <Trophy className="h-5 w-5" />
            </span>
          )}
          <span className={won ? 'mt-2' : ''}>
            {proposal.status === 'SELECTED'
              ? say('This proposal is selected — you won this commission.', 'Napili ang proposal na ito — sa iyo ang commission na ito.')
              : say(
                  `This proposal is ${proposal.status.toLowerCase().replace('_', ' ')}.`,
                  proposal.status === 'WITHDRAWN'
                    ? 'Binawi na ang proposal na ito.'
                    : proposal.status === 'NOT_SELECTED'
                      ? 'Hindi napili ang proposal na ito.'
                      : `Ang proposal na ito ay ${proposal.status.toLowerCase().replace('_', ' ')}.`,
                )}
          </span>
        </p>
      </Card>
    );
  }

  return (
    <Card>
      <CardTitle>{proposal.status === 'DRAFT' ? say('Prepare your proposal', 'Ihanda ang proposal mo') : say('Edit your proposal', 'I-edit ang proposal mo')}</CardTitle>
      <p className="mt-1.5 text-sm text-ink-600">{say('Amounts shown are quoted in Philippine Pesos (₱). Payment happens through PrintAir.', 'Naka-Philippine Pesos (₱) ang mga amount. Sa PrintAir dumadaan ang payment.')}</p>

      <div className="mt-5 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label={say('Price (₱)', 'Presyo (₱)')} type="number" inputMode="decimal" value={price} onChange={setPrice} placeholder="8500" />
          <TextField label={say('Down payment (%)', 'Down payment (%)')} type="number" inputMode="decimal" value={downPaymentPct} onChange={setDownPaymentPct} placeholder="50" />
          <TextField label={say('Turnaround (days)', 'Turnaround (tagal ng paggawa, araw)')} type="number" inputMode="numeric" value={turnaroundDays} onChange={setTurnaroundDays} placeholder="5" />
          <TextField label={say('Revision rounds included', 'Ilang revision rounds ang kasama')} type="number" inputMode="numeric" value={revisionRounds} onChange={setRevisionRounds} placeholder="2" />
          <TextField label={say('Valid until', 'Valid hanggang')} type="date" value={validUntil} onChange={setValidUntil} />
        </div>

        <TextAreaField
          label={say('Note to customer (optional)', 'Note sa customer (opsyonal)')}
          value={note}
          onChange={setNote}
          rows={3}
          placeholder={say("What's included, your process, or anything the customer should know.", 'Ano ang kasama, ang process mo, o anumang dapat malaman ng customer.')}
        />

        <FormError>{error && sayMsg(error)}</FormError>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <Button variant="accent" onClick={handleSubmit} loading={busy === 'submit'} disabled={busy !== null} icon={<Send className="h-4 w-4" />}>
            {say('Submit proposal', 'I-submit ang proposal')}
          </Button>
          <Button variant="secondary" onClick={handleSaveDraft} loading={busy === 'save'} disabled={busy !== null} icon={<Save className="h-4 w-4" />}>
            {say('Save draft', 'I-save ang draft')}
          </Button>
          {proposal.status === 'SUBMITTED' && (
            <Button variant="danger" onClick={handleWithdraw} loading={busy === 'withdraw'} disabled={busy !== null} icon={<Ban className="h-4 w-4" />}>
              {say('Withdraw', 'Bawiin')}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
