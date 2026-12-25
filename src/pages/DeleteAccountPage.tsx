import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { PublicShell } from '@/components/shell/PublicShell';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Field';
import { Banner, FormError } from '@/components/ui/states';
import { InkLoader } from '@/components/ui/Marks';
import { useDialogs } from '@/components/ui/dialogs';
import { useAuth } from '@/contexts/AuthContext';
import { LEGAL } from '@/data/legal';
import { formatDate } from '@/lib/format';
import { useSay } from '@/delight/prefs';
import {
  cancelAccountDeletion,
  DeletionUnavailableError,
  getMyDeletionRequest,
  requestAccountDeletion,
  type DeletionRequest,
} from '@/account/deletion';

/**
 * "Delete my account". One page does both jobs Google Play asks for: it is where the app sends
 * people from the account menu and Settings, and it is the public web address (/delete-account)
 * that can be opened without the app.
 *
 * It sends a request rather than deleting on the spot: orders, payments and reviews involve other
 * people and the books, so a person removes the account's details and keeps those records.
 * If the backend has not been given the request table yet, the page falls back to email.
 */
export default function DeleteAccountPage() {
  const { session, profile, loading, openSignIn } = useAuth();
  const { confirm, toast } = useDialogs();
  const say = useSay();
  const [request, setRequest] = useState<DeletionRequest | null>(null);
  const [checking, setChecking] = useState(false);
  const [emailOnly, setEmailOnly] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userId = session?.user.id ?? null;

  const load = useCallback(async () => {
    if (!userId) {
      setRequest(null);
      return;
    }
    setChecking(true);
    try {
      setRequest(await getMyDeletionRequest(userId));
      setEmailOnly(false);
    } catch (e) {
      // No request table on this backend yet, or the check failed: email still works either way.
      setEmailOnly(true);
      if (!(e instanceof DeletionUnavailableError)) setError(say('Could not check your account. You can still send the request by email.', 'Hindi ma-check ang account mo. Puwede mo pa ring ipadala ang request sa email.'));
    } finally {
      setChecking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const mailto = `mailto:${LEGAL.email}?subject=${encodeURIComponent('Delete my PrintAir account')}&body=${encodeURIComponent(
    `Please delete my PrintAir account.\n\nAccount email: ${profile?.email ?? ''}\n`,
  )}`;

  async function handleRequest() {
    const sure = await confirm({
      title: say('Ask us to delete this account?', 'Ipa-delete ang account na ito?'),
      body: say(
        `We will remove ${profile?.email ?? 'this account'} and its details within ${LEGAL.deletionDays} days. You can cancel until then.`,
        `Aalisin namin ang ${profile?.email ?? 'account na ito'} at ang details nito sa loob ng ${LEGAL.deletionDays} araw. Puwede mo pang i-cancel bago noon.`,
      ),
      confirmLabel: say('Yes, delete my account', 'Oo, i-delete ang account ko'),
      cancelLabel: say('Keep my account', 'Huwag na'),
      tone: 'danger',
    });
    if (!sure) return;
    setBusy(true);
    setError(null);
    try {
      setRequest(await requestAccountDeletion(reason));
      setReason('');
    } catch (e) {
      if (e instanceof DeletionUnavailableError) setEmailOnly(true);
      else setError(e instanceof Error ? e.message : say('Could not send your request.', 'Hindi maipadala ang request mo.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    setError(null);
    try {
      await cancelAccountDeletion();
      setRequest(null);
      toast(say('Request cancelled. Your account stays.', 'Na-cancel ang request. Mananatili ang account mo.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : say('Could not cancel your request.', 'Hindi ma-cancel ang request mo.'));
    } finally {
      setBusy(false);
    }
  }

  const card = 'rounded-3xl bg-white p-6 shadow-soft ring-1 ring-ink-900/5 sm:p-7';
  const list = 'mt-3 space-y-2 text-ink-700 [&_li]:ml-5 [&_li]:list-disc';

  return (
    <PublicShell back={{ to: '/', label: say('Back to PrintAir', 'Bumalik sa PrintAir') }} width="max-w-3xl">
      <article className="pb-16">
        <h1 className="text-4xl text-ink-950 sm:text-5xl">{say('Delete your account', 'I-delete ang account mo')}</h1>
        <p className="mt-3 text-lg text-ink-600">
          {say(
            `Ask us to delete your PrintAir account and we will do it within ${LEGAL.deletionDays} days. This is what happens to your information.`,
            `Hilingin na i-delete ang PrintAir account mo at gagawin namin ito sa loob ng ${LEGAL.deletionDays} araw. Ito ang mangyayari sa information mo.`,
          )}
        </p>

        <div className="mt-8 space-y-4">
          <section className={card}>
            <h2 className="text-xl text-ink-950">{say('What we delete', 'Ano ang ide-delete namin')}</h2>
            <ul className={list}>
              <li>{say('Your login, name, mobile number and city.', 'Ang login, pangalan, mobile number at city mo.')}</li>
              <li>
                {say(
                  'Your printing-partner or designer profile, portfolio samples and place in the directory.',
                  'Ang printing-partner o designer profile mo, portfolio samples at ang puwesto mo sa directory.',
                )}
              </li>
              <li>
                {say(
                  'Drafts, and projects or design requests that nobody was chosen for, with their files.',
                  'Mga draft, at mga project o design request na walang napiling gagawa, kasama ang files nito.',
                )}
              </li>
            </ul>
          </section>

          <section className={card}>
            <h2 className="text-xl text-ink-950">{say('What we keep, and why', 'Ano ang itatago namin, at bakit')}</h2>
            <ul className={list}>
              <li>
                {say(
                  'Orders, quotations, payments and reviews from jobs that went ahead. The other person in the job still needs their record, and payment and tax rules require ours. They are kept without your contact details.',
                  'Mga order, quotation, payment at review mula sa mga job na natuloy. Kailangan pa rin ng kabilang party ang record nila, at kailangan namin ang amin para sa payment at tax rules. Itatago ang mga ito nang wala ang contact details mo.',
                )}
              </li>
              <li>
                {say(
                  'A note that the account was deleted, and when, so the request can be shown to have been carried out.',
                  'Isang tala na na-delete ang account, at kailan, para mapatunayang natupad ang request.',
                )}
              </li>
            </ul>
            <p className="mt-3 text-ink-700">
              {say('More in the ', 'Mas detalyado sa ')}
              <Link to="/privacy" className="font-bold text-magenta-700 underline">
                {say('Privacy Policy', 'Privacy Policy')}
              </Link>
              .
            </p>
          </section>

          <section className={card}>
            <h2 className="text-xl text-ink-950">{say('Send the request', 'Ipadala ang request')}</h2>

            {loading || checking ? (
              <p className="mt-4 flex items-center gap-3 text-sm font-medium text-ink-500">
                <InkLoader className="[&>span]:h-2 [&>span]:w-2" /> {say('Checking your account…', 'Chine-check ang account mo…')}
              </p>
            ) : !session ? (
              <>
                <p className="mt-3 text-ink-700">
                  {say('Log in first, so we know the request really comes from you.', 'Mag-log in muna, para sigurado kaming ikaw talaga ang nag-request.')}
                </p>
                <Button variant="primary" size="lg" className="mt-5" onClick={() => openSignIn({ stayPut: true })}>
                  {say('Log in to continue', 'Mag-log in para magpatuloy')}
                </Button>
                <p className="mt-5 text-sm text-ink-600">
                  {say('Cannot log in? Email ', 'Hindi maka-log in? Mag-email sa ')}
                  <a className="font-bold text-magenta-700 underline" href={mailto}>
                    {LEGAL.email}
                  </a>
                  {say(' from the address the account uses.', ' gamit ang email address ng account.')}
                </p>
              </>
            ) : request ? (
              <>
                <Banner tone="success" className="mt-4">
                  {say(
                    `We received your request on ${formatDate(request.requested_at, true)}. Your account will be deleted within ${LEGAL.deletionDays} days. You can keep using it until then.`,
                    `Natanggap namin ang request mo noong ${formatDate(request.requested_at, true)}. Ide-delete ang account mo sa loob ng ${LEGAL.deletionDays} araw. Magagamit mo pa ito hanggang noon.`,
                  )}
                </Banner>
                <Button variant="secondary" size="lg" className="mt-5" onClick={handleCancel} loading={busy}>
                  {say('Cancel the request', 'I-cancel ang request')}
                </Button>
              </>
            ) : (
              <>
                <p className="mt-3 text-ink-700">
                  {say('Signed in as ', 'Naka-log in bilang ')}
                  <b className="break-all text-ink-950">{profile?.email}</b>.
                </p>
                {emailOnly ? (
                  <>
                    <p className="mt-3 text-ink-700">
                      {say(
                        'Send us the request by email from this address and we will take it from there.',
                        'Ipadala sa amin ang request sa email gamit ang address na ito at kami na ang bahala.',
                      )}
                    </p>
                    <Button variant="danger" size="lg" className="mt-5" icon={<Trash2 className="h-5 w-5" />} onClick={() => (window.location.href = mailto)}>
                      {say('Email the request', 'I-email ang request')}
                    </Button>
                  </>
                ) : (
                  <>
                    <TextAreaField
                      className="mt-5"
                      label={say('Why are you leaving? (optional)', 'Bakit ka aalis? (opsyonal)')}
                      value={reason}
                      onChange={setReason}
                      rows={2}
                      placeholder={say('Anything we could have done better.', 'Anumang sana ay nagawa namin nang mas maayos.')}
                    />
                    <Button variant="danger" size="lg" className="mt-5" icon={<Trash2 className="h-5 w-5" />} onClick={handleRequest} loading={busy}>
                      {say('Delete my account', 'I-delete ang account ko')}
                    </Button>
                  </>
                )}
              </>
            )}

            {error && (
              <div className="mt-4">
                <FormError>{error}</FormError>
              </div>
            )}
          </section>
        </div>
      </article>
    </PublicShell>
  );
}
