import { useCallback, useEffect, useState } from 'react';
import { Building2, Check, X, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Field';
import { Avatar, PageHeader } from '@/components/ui/bits';
import { EmptyState, ErrorState, FormError, SkeletonList } from '@/components/ui/states';
import { AccountStatusBadge } from '@/components/dashboard/StatusBadge';
import { formatDate } from '@/lib/format';
import {
  listProviders,
  listPartnerApplications,
  reviewPartner,
  ADMIN_PAGE_SIZE,
  type AdminPartnerRow,
  type AdminPartnerApplicationRow,
} from '@/lib/api/admin';
import { useAdminList } from './useAdminList';
import { AdminLoadingLabel, AdminPager, AdminTable, type AdminColumn } from './AdminPager';

const COLUMNS: AdminColumn<AdminPartnerRow>[] = [
  {
    label: 'Business',
    primary: true,
    cell: (p) => (
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={p.business_name ?? ''} square className="h-9 w-9 text-xs" />
        <span className="min-w-0 break-words">{p.business_name}</span>
      </span>
    ),
  },
  { label: 'Contact', cell: (p) => p.contact_name },
  { label: 'City', cell: (p) => p.city },
  { label: 'Status', cell: (p) => <AccountStatusBadge status={p.status} /> },
];

export default function AdminProvidersPage() {
  const fetcher = useCallback((page: number, pageSize: number) => listProviders(page, pageSize), []);
  const { rows: providers, count, page, setPage, loading, error, reload } = useAdminList(fetcher, ADMIN_PAGE_SIZE);

  if (loading) {
    return (
      <div>
        <PageHeader title="Providers" subtitle="The printing partners on PrintAir." />
        <AdminLoadingLabel>Loading providers…</AdminLoadingLabel>
        <SkeletonList rows={5} />
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <PageHeader title="Providers" subtitle="The printing partners on PrintAir." />
        <ErrorState title="Couldn't load providers" message={error} onRetry={() => reload()} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Providers" subtitle={`${count} printing partners.`} />

      <ApplicationQueue onDecided={reload} />

      {providers.length === 0 ? (
        <EmptyState icon={Building2} title="No printing partners yet" body="Partners appear here once they register their business." />
      ) : (
        <AdminTable caption="Providers" columns={COLUMNS} rows={providers} rowKey={(p) => p.id} />
      )}
      <AdminPager page={page} pageSize={ADMIN_PAGE_SIZE} count={count} onChange={setPage} />
      <p className="mt-4 text-sm text-ink-500">Suspend a provider's account from the Users tab.</p>
    </div>
  );
}

/**
 * The human gate for printing partners (security P1). A new partner signs up
 * as pending_review and receives no customer briefs until someone here
 * approves them, exactly like designers. Approval also hands them the briefs
 * that are already open in their categories.
 */
function ApplicationQueue({ onDecided }: { onDecided: () => Promise<void> | void }) {
  const [apps, setApps] = useState<AdminPartnerApplicationRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setApps(await listPartnerApplications());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load applications.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState title="Couldn't load partner applications" message={error} onRetry={() => load()} />;
  if (!apps || apps.length === 0) return null;

  return (
    <section className="mb-8">
      <p className="slug text-ink-500">Awaiting review</p>
      <p className="mt-1 text-ink-600">
        {apps.length} new printing partner{apps.length === 1 ? '' : 's'}. They see no customer briefs until approved.
      </p>
      <div className="mt-3 space-y-3">
        {apps.map((a) => (
          <PartnerApplicationCard
            key={a.id}
            application={a}
            open={openId === a.id}
            onToggle={() => setOpenId(openId === a.id ? null : a.id)}
            onDecided={async () => {
              await load();
              await onDecided();
            }}
          />
        ))}
      </div>
    </section>
  );
}

function PartnerApplicationCard({
  application: a,
  open,
  onToggle,
  onDecided,
}: {
  application: AdminPartnerApplicationRow;
  open: boolean;
  onToggle: () => void;
  onDecided: () => Promise<void> | void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<'active' | 'rejected' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function decide(decision: 'active' | 'rejected') {
    if (!reason.trim()) {
      setActionError('Add a reason — it is recorded in the audit log.');
      return;
    }
    setBusy(decision);
    setActionError(null);
    try {
      await reviewPartner(a.id, decision, reason.trim());
      await onDecided();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not record that decision.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={`overflow-hidden rounded-3xl bg-white ring-1 transition-shadow ${open ? 'shadow-card ring-ink-900/10' : 'shadow-soft ring-ink-900/5'}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-4 p-5 text-left transition-colors hover:bg-ink-50/60">
        <Avatar name={a.business_name} square />
        <div className="min-w-0 flex-1">
          <p className="break-words font-display text-lg font-bold text-ink-950">{a.business_name}</p>
          <p className="mt-0.5 text-ink-600">
            {a.contact_name} · {a.city}
          </p>
          <p className="mt-1 text-sm text-ink-500">
            Applied {formatDate(a.applied_at, true)}
            {a.services?.length ? ` · ${a.services.join(', ')}` : ''}
          </p>
        </div>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-700">
          {open ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </span>
      </button>

      {open && (
        <div className="animate-fade-in border-t border-ink-100 p-5">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="slug text-ink-500">Contact</dt>
              <dd className="mt-1 break-all text-ink-800">{a.email ?? '—'}{a.mobile ? ` · ${a.mobile}` : ''}</dd>
            </div>
            <div>
              <dt className="slug text-ink-500">Service areas</dt>
              <dd className="mt-1 text-ink-800">{a.service_areas?.length ? a.service_areas.join(', ') : '—'}</dd>
            </div>
          </dl>
          {a.description && <p className="mt-4 whitespace-pre-line rounded-3xl rounded-tl-md bg-ink-100 px-4 py-3 text-ink-800">{a.description}</p>}

          <TextAreaField
            className="mt-6"
            label="Reason (recorded in the audit log)"
            required
            value={reason}
            onChange={setReason}
            rows={2}
            placeholder="e.g. Business permit and sample work checked by phone."
          />
          {actionError && (
            <div className="mt-3">
              <FormError>{actionError}</FormError>
            </div>
          )}
          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <Button variant="primary" onClick={() => decide('active')} disabled={busy !== null} loading={busy === 'active'} icon={<Check className="h-4 w-4 text-leaf-300" strokeWidth={3} />}>
              Approve
            </Button>
            <Button variant="danger" onClick={() => decide('rejected')} disabled={busy !== null} loading={busy === 'rejected'} icon={<X className="h-4 w-4" strokeWidth={3} />}>
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
