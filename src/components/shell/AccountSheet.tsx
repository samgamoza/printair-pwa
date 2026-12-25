import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Building2, ChevronRight, Download, Gift, KeyRound, Languages, LayoutDashboard, LifeBuoy, LogIn, LogOut, Moon, Palette, Printer, UserPlus, UserX, Volume2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ROLE_HOME, ROLE_DASHBOARD_LABEL } from '@/routes/roles';
import { requestPasswordReset } from '@/lib/api/auth';
import { Sheet } from '@/components/ui/Sheet';
import { Avatar, Badge } from '@/components/ui/bits';
import { useDialogs } from '@/components/ui/dialogs';
import { useInstall } from '@/pwa/install';
import { InstallSheet } from '@/pwa/InstallPrompt';
import { setPref, usePrefs, useSay } from '@/delight/prefs';
import { chime } from '@/delight/effects';
import { shareText } from '@/delight/share';

const ROLE_NAME: Record<string, string> = {
  customer: 'Customer',
  partner: 'Printing partner',
  designer: 'Designer',
  admin: 'Admin',
};
/** Taglish display labels for ROLE_DASHBOARD_LABEL (roles.ts stays as is). */
const DASHBOARD_LABEL_TL: Record<string, string> = {
  customer: 'Mga project ko',
  partner: 'Partner dashboard',
  designer: 'Designer workspace',
  admin: 'Admin',
};

/** A preference kept on this device: same row shape, with a switch where the chevron would be. */
function Toggle({ icon: Icon, label, detail, on, onChange }: { icon: LucideIcon; label: string; detail?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex min-h-14 w-full items-center gap-3.5 rounded-2xl px-3 py-2 text-left text-ink-900 transition-colors hover:bg-ink-50 active:bg-ink-100"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-100 text-ink-700">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{label}</span>
        {detail && <span className="block text-sm leading-snug text-ink-500">{detail}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-leaf-500' : 'bg-ink-200'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-[#fff] shadow-soft transition-all ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}

function Row({
  icon: Icon,
  label,
  detail,
  onClick,
  tone = 'plain',
}: {
  icon: LucideIcon;
  label: string;
  detail?: ReactNode;
  onClick: () => void;
  tone?: 'plain' | 'danger';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-14 w-full items-center gap-3.5 rounded-2xl px-3 text-left transition-colors hover:bg-ink-50 active:bg-ink-100 ${
        tone === 'danger' ? 'text-danger-600' : 'text-ink-900'
      }`}
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone === 'danger' ? 'bg-danger-50' : 'bg-ink-100 text-ink-700'}`}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{label}</span>
        {detail && <span className="block truncate text-sm text-ink-500">{detail}</span>}
      </span>
      <ChevronRight className="h-5 w-5 text-ink-300" />
    </button>
  );
}

/**
 * The account menu, as a sheet. Role-aware when signed in; offers sign-in and
 * the two ways to join when not. Also where the install option always lives,
 * even after the banner has been dismissed.
 */
export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session, profile, openSignIn, signOut } = useAuth();
  const { toast } = useDialogs();
  const { available, how, install } = useInstall();
  const prefs = usePrefs();
  const say = useSay();
  const navigate = useNavigate();
  const [iosOpen, setIosOpen] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  async function handleReset() {
    if (!profile || resetSent) return;
    try {
      await requestPasswordReset(profile.email);
      setResetSent(true);
      toast(say(`Reset link sent to ${profile.email}`, `Naipadala na ang reset link sa ${profile.email}`));
    } catch {
      toast(say('Could not send the reset link. Please try again.', 'Hindi maipadala ang reset link. Subukan ulit.'), 'error');
    }
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} size="sm" labelledBy="account-title">
        <div className="px-4 pb-5 pt-5 sm:px-5 sm:pt-6">
          {session && profile ? (
            <div className="flex items-center gap-4 px-2 pb-4 pr-12">
              <Avatar name={profile.full_name} className="h-14 w-14 text-lg" />
              <div className="min-w-0">
                <h2 id="account-title" className="truncate text-xl text-ink-950">
                  {profile.full_name}
                </h2>
                <p className="truncate text-sm text-ink-500">{profile.email}</p>
                <div className="mt-1.5">
                  <Badge tone="grape" dot={false}>
                    {ROLE_NAME[profile.role] ?? profile.role}
                  </Badge>
                </div>
              </div>
            </div>
          ) : (
            <div className="px-2 pb-4 pr-12">
              <h2 id="account-title" className="text-2xl text-ink-950">
                {say('Welcome to PrintAir', 'Welcome sa PrintAir')}
              </h2>
              <p className="mt-1 text-ink-600">{say('Log in to track projects, or join as a maker.', 'Mag-log in para i-track ang projects mo, o sumali bilang maker.')}</p>
            </div>
          )}

          <div className="space-y-0.5">
            {session && profile ? (
              <>
                <Row
                  icon={LayoutDashboard}
                  label={say(ROLE_DASHBOARD_LABEL[profile.role] ?? 'My projects', DASHBOARD_LABEL_TL[profile.role] ?? 'Mga project ko')}
                  onClick={() => go(ROLE_HOME[profile.role] ?? '/dashboard')}
                />
                <Row icon={Printer} label={say('Browse printing partners', 'Tingnan ang printing partners')} onClick={() => go('/partners')} />
                <Row icon={Palette} label={say('Browse designers', 'Tingnan ang designers')} onClick={() => go('/designers')} />
                <Row
                  icon={KeyRound}
                  label={resetSent ? say('Reset link sent', 'Naipadala na ang reset link') : say('Send password reset link', 'Ipadala ang password reset link')}
                  detail={profile.email}
                  onClick={handleReset}
                />
              </>
            ) : (
              <>
                {/* Two rows, not one. Logging in and signing up are different
                    errands and the old combined row left people unsure which
                    one they had just done. */}
                <Row
                  icon={LogIn}
                  label={say('Log in', 'Mag-log in')}
                  detail={say('Already have an account', 'May account na ako')}
                  onClick={() => {
                    onClose();
                    openSignIn();
                  }}
                />
                <Row
                  icon={UserPlus}
                  label={say('Sign up', 'Mag-sign up')}
                  detail={say('New to PrintAir', 'Bago sa PrintAir')}
                  onClick={() => {
                    onClose();
                    navigate('/signup');
                  }}
                />
                <Row
                  icon={Building2}
                  label={say('Join as a Printing Partner', 'Sumali bilang Printing Partner')}
                  detail={say('Receive matched print projects', 'Tumanggap ng mga print project na swak sa iyo')}
                  onClick={() => {
                    onClose();
                    navigate('/signup?role=partner');
                  }}
                />
                <Row
                  icon={Palette}
                  label={say('Apply as a designer', 'Mag-apply bilang designer')}
                  detail={say('Print-ready design commissions', 'Mga design commission na print-ready')}
                  onClick={() => {
                    onClose();
                    navigate('/signup?role=designer');
                  }}
                />
              </>
            )}
            {available && (
              <Row
                icon={Download}
                label={say('Install the app', 'I-install ang app')}
                detail={say('Add PrintAir to your home screen', 'Idagdag ang PrintAir sa home screen mo')}
                onClick={() => {
                  if (how === 'prompt') void install();
                  else setIosOpen(true);
                }}
              />
            )}
            <Row
              icon={Gift}
              label={say('Invite a ka-negosyo', 'Mag-imbita ng ka-negosyo')}
              detail={say('Share PrintAir with a fellow business owner', 'I-share ang PrintAir sa kapwa business owner')}
              onClick={async () => {
                const how = await shareText({
                  title: 'PrintAir',
                  text: say(
                    'I use PrintAir to get printing and packaging quotes from verified printers. Free to post, and you compare real quotations:',
                    'Gamit ko ang PrintAir para makakuha ng printing at packaging quotes mula sa verified printers. Libre mag-post, at maikukumpara mo ang totoong quotations:',
                  ),
                  url: window.location.origin,
                });
                if (how === 'copied') toast(say('Link copied. Paste it into Messenger or Viber.', 'Na-copy na ang link. I-paste sa Messenger o Viber.'), 'success');
              }}
            />
            <Row icon={LifeBuoy} label={say('Help', 'Tulong')} detail={say('How PrintAir works', 'Paano gumagana ang PrintAir')} onClick={() => go('/#how')} />

            <p className="px-3 pb-1 pt-4 text-xs font-extrabold uppercase tracking-wider text-ink-400">{say('This device', 'Itong device')}</p>
            <Toggle icon={Languages} label="Taglish" detail={say('Show the whole app in Taglish', 'Ipakita ang buong app sa Taglish')} on={prefs.voice === 'taglish'} onChange={(on) => setPref('voice', on ? 'taglish' : 'en')} />
            <Toggle
              icon={Volume2}
              label={say('Sounds and vibration', 'Sounds at vibration')}
              detail={say('A chime when something good happens', 'May chime kapag may magandang nangyari')}
              on={prefs.sounds}
              onChange={(on) => {
                setPref('sounds', on);
                if (on) chime('ping');
              }}
            />
            <Toggle icon={Moon} label="Dark mode" detail="Beta" on={prefs.theme === 'dark'} onChange={(on) => setPref('theme', on ? 'dark' : 'light')} />
            {session && (
              // Google Play asks for this to be reachable from inside the app, for every kind of account.
              <Row
                icon={UserX}
                label={say('Delete my account', 'I-delete ang account ko')}
                detail={say('Ask us to remove your account and details', 'Hilinging alisin ang account at details mo')}
                onClick={() => go('/delete-account')}
              />
            )}
            {session && (
              <Row
                icon={LogOut}
                label={say('Sign out', 'Mag-log out')}
                tone="danger"
                onClick={async () => {
                  onClose();
                  await signOut();
                  navigate('/');
                }}
              />
            )}
          </div>
        </div>
      </Sheet>
      <InstallSheet open={iosOpen} onClose={() => setIosOpen(false)} />
    </>
  );
}
