import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CircleUserRound, Mail, MapPin, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ROLE_HOME } from '@/routes/roles';
import { Logo, ColorBar } from '@/components/ui/Marks';
import { Avatar } from '@/components/ui/bits';
import { Button } from '@/components/ui/Button';
import { AccountSheet } from '@/components/shell/AccountSheet';
import { GetAppButton } from '@/pwa/InstallPrompt';

/** The address the website publishes in its footer — the only contact point people are given. */
const CONTACT_EMAIL = 'hello@printair.ph';

/**
 * Header links: the headline face at a calm weight, near-black, with an ink underline that draws in
 * from the left on hover — the same gesture as the highlighter stroke under "printing." in the hero.
 */
const NAV_LINK =
  "relative whitespace-nowrap rounded-full px-3.5 py-2 font-display text-[0.9375rem] font-semibold tracking-[-0.01em] text-ink-800 transition-colors hover:text-ink-950 " +
  "after:absolute after:inset-x-3.5 after:bottom-1 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-magenta-500 after:transition-transform after:duration-300 hover:after:scale-x-100 motion-reduce:after:transition-none";

/** Top bar for the two welcome pages. */
export function MarketingHeader() {
  const { session, profile, openSignIn } = useAuth();
  const navigate = useNavigate();
  const [accountOpen, setAccountOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-ink-900/5 bg-paper-200/85 backdrop-blur-xl">
      <div className="pt-safe">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-5 sm:px-8">
          <Link to="/" className="mr-auto">
            <Logo />
          </Link>
          <nav className="mr-3 hidden items-center gap-0.5 md:flex" aria-label="Sections">
            {/* In-page sections, as on the website. "/#how" works from any page, and the landing page
                scrolls to the hash itself after a client-side navigation. */}
            <Link to="/#how" className={`${NAV_LINK} hidden lg:block`}>
              How it works
            </Link>
            <Link to="/#inspiration" className={`${NAV_LINK} hidden lg:block`}>
              Inspiration
            </Link>
            <Link to="/partners" className={NAV_LINK}>
              Printing partners
            </Link>
            <Link to="/designers" className={NAV_LINK}>
              Designers
            </Link>
            <Link to="/#faq" className={`${NAV_LINK} hidden xl:block`}>
              FAQ
            </Link>
            <GetAppButton className="ml-2 inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 font-display text-[0.9375rem] font-semibold tracking-[-0.01em] text-magenta-700 ring-1 ring-inset ring-magenta-300 transition-colors hover:bg-magenta-50 hover:ring-magenta-400" />
          </nav>
          <LanguageToggle className="mr-1" />
          {session && profile ? (
            <>
              <Button size="sm" onClick={() => navigate(ROLE_HOME[profile.role] ?? '/dashboard')} className="hidden sm:inline-flex">
                Open my workspace
              </Button>
              <button type="button" onClick={() => setAccountOpen(true)} aria-label="Account" className="rounded-full active:scale-95">
                <Avatar name={profile.full_name} className="h-10 w-10 text-sm" />
              </button>
            </>
          ) : (
            <>
              <Button size="sm" variant="secondary" onClick={() => openSignIn()}>
                Log in
              </Button>
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                aria-label="Account menu"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-100 text-ink-700 active:scale-95"
              >
                <CircleUserRound className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>
      <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} />
    </header>
  );
}

/** One column of footer links. */
function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title}>
      <p className="slug text-white/60">{title}</p>
      <ul className="mt-3">{children}</ul>
    </nav>
  );
}

const FOOT_LINK = 'flex min-h-10 items-center py-1.5 text-left font-medium text-white/65 transition-colors hover:text-white';

/**
 * Footer for the welcome pages: a "start" band, then customers / businesses /
 * help / company columns, then payment, legal and copyright. Every link goes
 * somewhere real; FAQ links open the matching question on the landing page.
 */
export function MarketingFooter() {
  const navigate = useNavigate();
  const { session, profile, openSignIn } = useAuth();
  const isCustomer = Boolean(session && profile?.role === 'customer');
  const startProject = () => navigate(isCustomer ? '/dashboard?new=1' : '/#builder');
  const trackOrder = () => (session && profile ? navigate(ROLE_HOME[profile.role] ?? '/dashboard') : openSignIn());

  return (
    <footer className="relative overflow-hidden bg-ink-950 text-white">
      <span className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 bg-halftone-lg bg-dots-lg text-white/[0.06]" aria-hidden="true" />

      {/* Start band */}
      <div className="relative mx-auto max-w-6xl px-5 pt-14 sm:px-8">
        <div className="flex flex-col gap-6 rounded-4xl bg-white/[0.06] p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-display text-2xl font-bold sm:text-3xl">Got something to print?</p>
            <p className="mt-2 max-w-xl text-white/65">Describe it in a few taps. Philippine print shops quote — free, with no obligation to accept.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="accent" size="lg" onClick={startProject} iconRight={<ArrowRight className="h-5 w-5" />}>
              Start a project
            </Button>
            <Link
              to="/#faq"
              className="inline-flex min-h-14 items-center rounded-full px-6 font-bold text-white ring-2 ring-inset ring-white/25 transition-colors hover:ring-white/60"
            >
              Read the FAQ
            </Link>
          </div>
        </div>
      </div>

      {/* Columns */}
      <div className="relative mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-5 pb-10 pt-12 sm:gap-x-8 sm:px-8 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div className="col-span-2 lg:col-span-1">
          <Logo tone="light" />
          <p className="mt-4 max-w-sm text-white/60">
            PrintAir is your AI printing partner in the Philippines. We guide you from idea to professionally manufactured print
            products — no printing knowledge required.
          </p>
          <div className="mt-5 space-y-2 text-sm text-white/60">
            <a href={`mailto:${CONTACT_EMAIL}`} className="flex min-h-9 items-center gap-2 hover:text-white">
              <Mail className="h-4 w-4 text-white/40" /> {CONTACT_EMAIL}
            </a>
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-white/40" /> Metro Manila, Philippines
            </p>
          </div>
          <GetAppButton className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 font-bold text-ink-950 transition-colors hover:bg-ink-100" />
        </div>

        <FooterColumn title="For customers">
          <li><button type="button" onClick={startProject} className={FOOT_LINK}>Start a print project</button></li>
          <li><Link to="/#how" className={FOOT_LINK}>How it works</Link></li>
          <li><Link to="/#inspiration" className={FOOT_LINK}>Inspiration</Link></li>
          <li><Link to="/partners" className={FOOT_LINK}>Find a printing partner</Link></li>
          <li><Link to="/designers" className={FOOT_LINK}>Hire a designer</Link></li>
          <li><button type="button" onClick={trackOrder} className={FOOT_LINK}>Track my order</button></li>
        </FooterColumn>

        <FooterColumn title="For businesses">
          <li><Link to="/signup?role=partner" className={FOOT_LINK}>Join as a Printing Partner</Link></li>
          <li><Link to="/design" className={FOOT_LINK}>Design on PrintAir</Link></li>
          <li><Link to="/signup?role=designer" className={FOOT_LINK}>Apply as a designer</Link></li>
          {!session && <li><button type="button" onClick={() => openSignIn()} className={FOOT_LINK}>Log in</button></li>}
        </FooterColumn>

        <FooterColumn title="Help">
          <li><Link to="/#faq-how" className={FOOT_LINK}>How PrintAir works</Link></li>
          <li><Link to="/#faq-cost" className={FOOT_LINK}>Pricing &amp; fees</Link></li>
          <li><Link to="/#faq-time" className={FOOT_LINK}>Production times</Link></li>
          <li><Link to="/#faq-pay" className={FOOT_LINK}>Payment methods</Link></li>
          <li><Link to="/#faq-delay" className={FOOT_LINK}>Delayed orders</Link></li>
          <li><Link to="/#faq" className={FOOT_LINK}>All questions</Link></li>
        </FooterColumn>

        <FooterColumn title="Company">
          <li><Link to="/#faq-partners" className={FOOT_LINK}>How partners are vetted</Link></li>
          <li><a href={`mailto:${CONTACT_EMAIL}`} className={FOOT_LINK}>Contact us</a></li>
          <li><Link to="/privacy" className={FOOT_LINK}>Privacy Policy</Link></li>
          <li><Link to="/terms" className={FOOT_LINK}>Terms of Service</Link></li>
        </FooterColumn>
      </div>

      {/* Payments */}
      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/10 pt-6 text-sm text-white/60">
          <ShieldCheck className="h-4 w-4 text-leaf-300" />
          <span>Platform fees paid securely through PayMongo</span>
          {['GCash', 'Maya', 'Visa', 'Mastercard'].map((m) => (
            <span key={m} className="rounded-full bg-white/[0.08] px-2.5 py-1 text-xs font-bold tracking-wide text-white/75">
              {m}
            </span>
          ))}
        </p>
      </div>

      {/* Bottom line */}
      <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/60">
          <span>&copy; {new Date().getFullYear()} PrintAir. Your AI Printing Partner.</span>
          <span>Made in the Philippines</span>
        </p>
        <ColorBar size="h-2 w-5" />
      </div>
      <div className="pb-safe" />
    </footer>
  );
}
