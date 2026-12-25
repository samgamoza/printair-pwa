import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Mail } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/bits';
import { useAuth } from '@/contexts/AuthContext';
import { requestPasswordReset } from '@/lib/api/auth';
import { useSay } from '@/delight/prefs';

/**
 * The customer half of what partners already had at /partner/settings, and
 * kept deliberately close to it: the same two things in the same order, so
 * someone who is both a customer and a partner is not learning two screens.
 *
 * Device preferences — Taglish, sounds, dark mode — stay in the account sheet
 * where they were. They belong to the phone, not the account, and moving them
 * here would strand them for anyone signed out.
 */
export default function CustomerSettingsPage() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const say = useSay();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleResetPassword() {
    if (!profile) return;
    setSending(true);
    try {
      await requestPasswordReset(profile.email);
      setSent(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader title={say('Settings', 'Settings')} />

      <Card>
        <p className="slug text-ink-500">{say('Account email', 'Email ng account')}</p>
        <p className="mt-2 flex items-center gap-2.5 break-all font-bold text-ink-900">
          <Mail className="h-5 w-5 shrink-0 text-ink-400" /> {profile?.email}
        </p>
        <Button variant="secondary" fullWidth className="mt-5" onClick={handleResetPassword} loading={sending} disabled={!profile || sending || sent}>
          {sent ? say('Reset link sent', 'Naipadala na ang reset link') : say('Send password reset link', 'Ipadala ang password reset link')}
        </Button>
      </Card>

      <Button
        variant="danger"
        size="lg"
        fullWidth
        className="mt-5"
        onClick={async () => {
          await signOut();
          navigate('/');
        }}
        icon={<LogOut className="h-5 w-5" />}
      >
        {say('Sign out', 'Mag-log out')}
      </Button>

      <p className="mt-6 text-center text-sm text-ink-500">
        <Link to="/delete-account" className="font-bold underline underline-offset-4 hover:text-ink-900">
          {say('Delete my account', 'I-delete ang account ko')}
        </Link>
      </p>
    </div>
  );
}
