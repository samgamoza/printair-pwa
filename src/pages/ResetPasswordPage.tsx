import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Link2Off, Lock } from 'lucide-react';
import { Logo, ColorBar } from '@/components/ui/Marks';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { FormError } from '@/components/ui/states';
import { resetPassword } from '@/lib/api/auth';
import { isSecurePassword, MIN_PASSWORD_LENGTH } from '@/lib/validation';
import { supabase } from '@/lib/api/client';
import { useSay } from '@/delight/prefs';

/**
 * Reached from the "reset your password" email link. Supabase puts a
 * recovery session in the URL fragment automatically (detectSessionInUrl),
 * so by the time this renders we're briefly authenticated as the account
 * whose password is being reset — enough to call updateUser().
 *
 * getSession() alone isn't enough to gate the form: it returns true for
 * *any* active session, including an ordinary pre-existing login with no
 * recovery token in the URL at all (e.g. someone navigating here directly,
 * or clicking a stale/foreign reset link while still signed in elsewhere).
 * Requiring `type=recovery` in the URL fragment first, and preferring the
 * PASSWORD_RECOVERY auth event, keeps this scoped to a real recovery flow.
 */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const say = useSay();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // PKCE links arrive as ?code=…; older implicit links as #…type=recovery. Either
    // marks this visit as a recovery, and the PASSWORD_RECOVERY event (or an
    // already-exchanged session) opens the form.
    const params = new URLSearchParams(window.location.search);
    if (!/type=recovery/.test(window.location.hash) && !params.get('code') && params.get('type') !== 'recovery') {
      setReady(false);
      return;
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setReady(true);
    });

    // The event may already have fired before this listener attached
    // (supabase-js processes the URL on client init, before React mounts).
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isSecurePassword(password)) {
      setError(say(`Use a password with at least ${MIN_PASSWORD_LENGTH} characters.`, `Gumamit ng password na may at least ${MIN_PASSWORD_LENGTH} characters.`));
      return;
    }
    if (password !== confirm) {
      setError(say('Passwords do not match.', 'Hindi magkapareho ang passwords.'));
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(password);
      setDone(true);
    } catch {
      setError(say('That reset link has expired. Request a new one and try again.', 'Expired na ang reset link na iyan. Humingi ng bago at subukan ulit.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-paper-200 px-4 py-10">
      <span className="pointer-events-none absolute -left-10 top-10 h-56 w-56 bg-halftone-lg bg-dots-lg text-cyan-300/50" aria-hidden="true" />
      <span className="pointer-events-none absolute -right-10 bottom-10 h-56 w-56 bg-halftone-lg bg-dots-lg text-magenta-300/50" aria-hidden="true" />

      <Logo className="relative" />

      <div className="relative mt-8 w-full max-w-md animate-fade-up rounded-4xl bg-white px-5 py-8 shadow-lift ring-1 ring-ink-900/5 sm:px-8 sm:py-10">
        {done ? (
          <div className="text-center">
            <span className="relative mx-auto flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 animate-pulse-ring rounded-full bg-leaf-300" aria-hidden="true" />
              <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-leaf-400 text-ink-950">
                <Check className="h-9 w-9" strokeWidth={3} />
              </span>
            </span>
            <h1 className="mt-6 text-3xl text-ink-950">{say('Password updated', 'Na-update na ang password')}</h1>
            <p className="mt-2 text-ink-600">{say('You can now sign in with your new password.', 'Puwede ka nang mag-log in gamit ang bagong password mo.')}</p>
            <Button variant="primary" size="lg" fullWidth className="mt-7" onClick={() => navigate('/')}>
              {say('Back to PrintAir', 'Bumalik sa PrintAir')}
            </Button>
          </div>
        ) : !ready ? (
          <div className="text-center">
            <span className="mx-auto flex h-16 w-16 -rotate-6 items-center justify-center rounded-3xl bg-sun-200 text-ink-950">
              <Link2Off className="h-8 w-8" strokeWidth={1.75} />
            </span>
            <h1 className="mt-6 text-3xl text-ink-950">{say('This link is invalid or has expired.', 'Invalid o expired na ang link na ito.')}</h1>
            <p className="mt-2 text-ink-600">{say('Return home and request a new one.', 'Bumalik sa home at humingi ng bago.')}</p>
            <Button variant="primary" size="lg" fullWidth className="mt-7" onClick={() => navigate('/')}>
              {say('Return home', 'Bumalik sa home')}
            </Button>
          </div>
        ) : (
          <>
            <h1 className="text-3xl text-ink-950">{say('Choose a new password', 'Pumili ng bagong password')}</h1>
            <p className="mt-2 text-ink-600">
              {say(
                `Use at least ${MIN_PASSWORD_LENGTH} characters, then type it once more to be sure.`,
                `Gumamit ng at least ${MIN_PASSWORD_LENGTH} characters, tapos i-type ulit para sigurado.`,
              )}
            </p>
            <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
              <PasswordField label={say('New password', 'Bagong password')} value={password} onChange={setPassword} />
              <PasswordField label={say('Confirm new password', 'I-confirm ang bagong password')} value={confirm} onChange={setConfirm} />
              <FormError>{error}</FormError>
              <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
                {say('Update password', 'I-update ang password')}
              </Button>
            </form>
          </>
        )}
      </div>

      <ColorBar className="relative mt-10" />
    </div>
  );
}

function PasswordField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return <TextField icon={Lock} type="password" autoComplete="new-password" label={label} value={value} onChange={onChange} />;
}
