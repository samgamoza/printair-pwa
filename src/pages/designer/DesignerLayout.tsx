import { useCallback, useEffect, useMemo, useState, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Home, Inbox, Package, UserCircle } from 'lucide-react';
import { AppShell, type ShellNavItem } from '@/components/shell/AppShell';
import { Banner } from '@/components/ui/states';
import { useAuth } from '@/contexts/AuthContext';
import { getDesignerOpportunities } from '@/lib/api/designer';
import { getDesignerOrders } from '@/lib/api/designOrders';
import { PageLoader } from '@/components/ui/states';
import { useSay } from '@/delight/prefs';

/**
 * Designer workspace shell.
 *
 * The one thing this does that PartnerLayout does not is take the approval
 * gate seriously. A designer sits at 'pending_review' until an admin decides,
 * and during that time they have no opportunities and no way to earn — showing
 * them an empty job board would read as "nobody wants you" rather than "we
 * have not finished reviewing you". The banner says which it is.
 */
export default function DesignerLayout() {
  const { designerProfile } = useAuth();
  const location = useLocation();
  const say = useSay();
  const [newOpportunities, setNewOpportunities] = useState(0);
  const [readyToUpdate, setReadyToUpdate] = useState(0);

  const approved = designerProfile?.status === 'active';

  const refreshCounts = useCallback(() => {
    if (!designerProfile || !approved) return;
    getDesignerOpportunities(designerProfile.id)
      .then((opps) => setNewOpportunities(opps.filter((o) => o.status === 'NEW').length))
      .catch(() => setNewOpportunities(0));
    getDesignerOrders(designerProfile.id)
      .then((orders) => setReadyToUpdate(orders.filter((o) => o.status === 'CONFIRMED' || o.status === 'IN_PROGRESS').length))
      .catch(() => setReadyToUpdate(0));
  }, [designerProfile, approved]);

  useEffect(() => {
    refreshCounts();
  }, [refreshCounts]);

  useEffect(() => {
    if (location.pathname === '/designer') refreshCounts();
  }, [location.pathname, refreshCounts]);

  const nav: ShellNavItem[] = useMemo(
    () => [
      { to: '/designer', label: say('Home', 'Home'), icon: Home, end: true },
      { to: '/designer/opportunities', label: say('Job Board', 'Job Board'), short: say('Jobs', 'Jobs'), icon: Inbox, count: newOpportunities },
      { to: '/designer/orders', label: say('My Orders', 'Mga order ko'), short: say('Orders', 'Orders'), icon: Package, count: readyToUpdate },
      { to: '/designer/profile', label: say('My Profile', 'Profile ko'), short: say('Profile', 'Profile'), icon: UserCircle },
    ],
    [newOpportunities, readyToUpdate, say],
  );

  return (
    <AppShell
      navItems={nav}
      roleLabel={say('Designer', 'Designer')}
      banner={<StatusBanner status={designerProfile?.status} reason={designerProfile?.review_reason} />}
    >
      {/* Keeps the tabs and side rail on screen while the next page's code arrives. */}
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
    </AppShell>
  );
}

function StatusBanner({ status, reason }: { status?: string; reason?: string | null }) {
  const say = useSay();
  if (!status || status === 'active') return null;

  if (status === 'pending_review') {
    return (
      <div className="mx-auto max-w-5xl px-5 pt-4 sm:px-8">
        <Banner tone="warning">
          {say(
            'Your application is being reviewed. Adding portfolio samples helps — work starts arriving once you are approved.',
            'Nire-review pa ang application mo. Makakatulong ang pag-add ng portfolio samples — darating ang work kapag approved ka na.',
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
          : say('Your designer account is suspended.', 'Naka-suspend ang designer account mo.')}
        {reason ? ` ${reason}` : ''}{' '}
        {say('Contact PrintAir support if you would like to discuss it.', 'Kontakin ang PrintAir support kung gusto mo itong pag-usapan.')}
      </Banner>
    </div>
  );
}
