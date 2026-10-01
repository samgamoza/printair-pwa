import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Segmented, TextAreaField } from '@/components/ui/Field';
import { StarInput } from '@/components/ui/bits';
import { FormError } from '@/components/ui/states';
import { isValidRating } from '@/lib/validation';
import { useSay } from '@/delight/prefs';
import { useSayMsg } from '@/i18n/messages';

/**
 * The review form both marketplaces share. The caller supplies only what
 * differs: who is being reviewed, and the call that saves it.
 */
export function ReviewFormView({
  subject,
  delivered = 'project',
  onSave,
  onSubmitted,
}: {
  /** e.g. 'partner' / 'designer' — completes "would you work with this … again". */
  subject: string;
  /** What was delivered: 'project' or 'design'. */
  delivered?: string;
  onSave: (input: { rating: number; comment?: string; wouldWorkAgain: boolean }) => Promise<unknown>;
  onSubmitted: () => void;
}) {
  const say = useSay();
  const sayMsg = useSayMsg();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [wouldWorkAgain, setWouldWorkAgain] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    if (!isValidRating(rating)) {
      setError(say('Choose a rating from 1 to 5.', 'Pumili ng rating mula 1 hanggang 5.'));
      return;
    }
    if (wouldWorkAgain === null) {
      setError(say(`Let us know if you would work with this ${subject} again.`, `Sabihin mo kung gusto mo ulit makatrabaho ang ${subject} na ito.`));
      return;
    }
    setSubmitting(true);
    try {
      await onSave({ rating, comment: comment || undefined, wouldWorkAgain });
      onSubmitted();
    } catch (e) {
      setError(e instanceof Error ? e.message : say('Could not submit your review. Please try again.', 'Hindi ma-submit ang review mo. Subukan ulit.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card tone="sun">
      <h2 className="text-2xl text-ink-950">{say('Leave a review', 'Mag-iwan ng review')}</h2>
      <p className="mt-1 text-ink-700">{say(`Your ${delivered} was delivered — how was your experience?`, `Na-deliver na ang ${delivered} mo — kumusta ang experience mo?`)}</p>

      <div className="mt-5 space-y-5">
        <StarInput value={rating} onChange={setRating} />
        <TextAreaField label={say('Comment (optional)', 'Comment (opsyonal)')} value={comment} onChange={setComment} placeholder={say('What went well? Anything that could improve?', 'Ano ang maganda? May puwede pa bang i-improve?')} />
        <Field label={say('Would you work with them again?', 'Gusto mo ba ulit silang makatrabaho?')}>
          <Segmented
            value={wouldWorkAgain}
            onChange={setWouldWorkAgain}
            options={[
              { value: true, label: say('Yes', 'Oo') },
              { value: false, label: say('No', 'Hindi') },
            ]}
          />
        </Field>
        <FormError>{error && sayMsg(error)}</FormError>
        <Button onClick={handleSubmit} loading={submitting}>
          {say('Submit review', 'I-submit ang review')}
        </Button>
      </div>
    </Card>
  );
}
