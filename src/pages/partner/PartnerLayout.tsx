import { useCallback, useEffect, useMemo, useState, Suspense } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { Home, Inbox, FileText, Package, PackageCheck, Building2, Settings } from 'lucide-react';
import { AppShell, type ShellNavItem } from '@/components/shell/AppShell';
import { Banner } from '@/components/ui/states';
import { useAuth } from '@/contexts/AuthContext';
import { getPartnerCapabilities, isProfileComplete } from '@/lib/api/partner';
import { getPartnerOpportunities } from '@/lib/api/opportunities';
import { getPartnerOrders } from '@/lib/api/orders';
import { PageLoader } from '@/components/ui/states';
import { useSay, useVoice } from '@/delight/prefs';

export default function PartnerLayout() {
  const say = useSay();
  const voice = useVoice();
  const { partnerProfile } = useAuth();
  const location = useLocation();
  const [complete, setComplete] = useState(true);
  const [newOpportunities, setNewOpportunities] = useState(0);
  const [readyToUpdate, setReadyToUpdate] = useState(0);

  // Simple in-app status indicators — counts only, no push/email, no
  // polling. Refreshed on entry and whenever the partner returns to Home,
  // since that's the natural moment they'd expect the sidebar to catch up
  // (e.g. after opening opportunities that just flipped NEW -> VIEWED).
  const refreshCounts = useCallback(() => {
    if (!partnerProfile) return;
    Promise.all([getPartnerOpportunities(partnerProfile.id), getPartnerOrders(partnerProfile.id)]).then(
      ([opps, orders]) => {
        setNewOpportunities(opps.filter((o) => o.status === 'NEW').length);
        setReadyToUpdate(orders.filter((o) => o.status === 'CONFIRMED' || o.status === 'IN_PRODUCTION').length);
      },
    );
  }, [partnerProfile]);

  useEffect(() => {
    if (!partnerProfile) return;
    getPartnerCapabilities(partnerProfile.id).then((caps) => {
      setComplete(isProfileComplete(partnerProfile, caps));
    });
    refreshCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerProfile]);

  useEffect(() => {
    if (location.pathname === '/partner') refreshCounts();
  }, [location.pathname, refreshCounts]);

  const nav: ShellNavItem[] = useMemo(
    () => {
      const tl = voice === 'taglish';
      return [
        { to: '/partner', label: 'Home', short: 'Home', icon: Home, end: true },
        { to: '/partner/opportunities', label: tl ? 'Mga opportunity' : 'New Opportunities', short: tl ? 'Bago' : 'New', icon: Inbox, count: newOpportunities },
        { to: '/partner/quotes', label: tl ? 'Mga quotation ko' : 'My Quotations', short: 'Quotes', icon: FileText },
        { to: '/partner/projects', label: tl ? 'Mga active project' : 'Active Projects', short: 'Active', icon: Package, count: readyToUpdate },
        { to: '/partner/completed', label: tl ? 'Mga natapos' : 'Completed Projects', short: tl ? 'Tapos' : 'Done', icon: PackageCheck },
        { to: '/partner/profile', label: 'Business Profile', short: 'Profile', icon: Building2 },
        { to: '/partner/settings', label: 'Settings', short: 'Settings', icon: Settings },
      ];
    },
    [newOpportunities, readyToUpdate, voice],
  );

  return (
    <AppShell
      navItems={nav}
      roleLabel={say('Printing partner', 'Printing partner')}
      banner={
        partnerProfile && partnerProfile.status !== 'active' ? (
          <PartnerStatusBanner status={partnerProfile.status} reason={partnerProfile.review_reason} />
        ) : !complete ? (
          <div className="mx-auto max-w-5xl px-5 pt-4 sm:px-8">
            <Banner
              tone="warning"
              action={
                <Link
                  to="/partner/profile"
                  className="-my-1 inline-flex min-h-11 items-center font-extrabold text-ink-950 underline decoration-2 underline-offset-4 hover:no-underline"
                >
                  {say('Complete profile', 'Kumpletuhin ang profile')}
                </Link>
              }
            >
              {say(
                'Complete your business profile to receive better-matched project opportunities.',
                'Kumpletuhin ang business profile mo para makatanggap ng mas swak na project opportunities.',
              )}
            </Banner>
          </div>
        ) : null
      }
    >
      {/* Keeps the tabs and side rail on screen while the next page's code arrives. */}
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
    </AppShell>
  );
}

/**
 * Security P1: a new printing partner waits for an admin's approval before any
 * customer brief reaches them, exactly as designers do. Say so, rather than
 * showing an empty opportunities list that reads as "nobody wants you".
 */
function PartnerStatusBanner({ status, reason }: { status: string; reason?: string | null }) {
  const say = useSay();
  if (status === 'pending_review') {
    return (
      <div className="mx-auto max-w-5xl px-5 pt-4 sm:px-8">
        <Banner tone="warning">
          {say(
            'Your business is being reviewed. Completing your profile and services helps — project opportunities start arriving once you are approved.',
            'Nire-review pa ang business mo. Makakatulong ang kumpletong profile at services — darating ang project opportunities kapag approved ka na.',
          )}
        </Banner>
      </div>
    );
  }
  const isRejected = status === 'rejected';
  return (
    <div className="mx-auto max-w-5xl px-5 pt-4 sm:px-8">
      <Banner tone="danger">
        {isRejected
          ? say('Your application was not approved.', 'Hindi naaprubahan ang application mo.')
          : say('Your partner account is suspended.', 'Naka-suspend ang partner account mo.')}
        {reason ? ` ${reason}` : ''}{' '}
        {say('Contact PrintAir support if you would like to discuss it.', 'Kontakin ang PrintAir support kung gusto mo itong pag-usapan.')}
      </Banner>
    </div>
  );
}
