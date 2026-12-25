import { useCallback, useEffect, useState } from 'react';
import { UserX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, PageHeader } from '@/components/ui/bits';
import { useDialogs } from '@/components/ui/dialogs';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/states';
import { formatDate } from '@/lib/format';
import { listDeletionRequests, resolveDeletionRequest, type DeletionRequestForAdmin } from '@/account/deletion';
import { AdminLoadingLabel } from './AdminPager';

const SUBTITLE = 'People who asked for their account to be deleted, oldest first.';

/**
 * The queue behind "Delete my account". Marking a request completed records that the account's
 * details were removed; it does not remove them. See docs/PLAY-STORE.md for how to carry one out.
 */
export default function AdminDeletionRequestsPage() {
  const { askReason, toast } = useDialogs();
  const [requests, setRequests] = useState<DeletionRequestForAdmin[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRequests(await listDeletionRequests());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load deletion requests.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleComplete(r: DeletionRequestForAdmin) {
    const note = await askReason({
      title: 'Mark this request as completed?',
      body: "Only after the account's details have been removed. The person can no longer cancel.",
      label: 'What was done (recorded in the audit log)',
      confirmLabel: 'Mark completed',
    });
    if (!note) return;
    setBusyId(r.id);
    try {
      await resolveDeletionRequest(r.id, note);
      await load();
      toast('Request marked completed.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update this request.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  if (error) {
    return (
      <div>
        <PageHeader title="Deletion requests" subtitle={SUBTITLE} />
        <ErrorState title="Couldn't load deletion requests" message={error} onRetry={() => load()} />
      </div>
    );
  }

  if (requests === null) {
    return (
      <div>
        <PageHeader title="Deletion requests" subtitle={SUBTITLE} />
        <AdminLoadingLabel>Loading deletion requests…</AdminLoadingLabel>
        <SkeletonList rows={2} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Deletion requests" subtitle={requests.length === 0 ? 'Nobody is waiting.' : `${requests.length} waiting. ${SUBTITLE}`} />

      {requests.length === 0 ? (
        <EmptyState icon={UserX} title="No deletion requests." body="When someone asks for their account to be deleted, it appears here." tone="grape" />
      ) : (
        <ul className="space-y-3">
          {requests.map((r) => (
            <li key={r.id} className="rounded-3xl bg-white p-5 shadow-soft ring-1 ring-ink-900/5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="break-words font-display text-lg font-bold text-ink-950">{r.person?.full_name ?? 'Unknown account'}</span>
                {r.person && (
                  <Badge tone="grape" dot={false}>
                    {r.person.role}
                  </Badge>
                )}
                <span className="ml-auto text-sm text-ink-500">Asked {formatDate(r.requested_at, true)}</span>
              </div>
              <p className="mt-1 break-all text-ink-600">{r.person?.email ?? r.user_id}</p>
              {r.reason ? (
                <p className="mt-3 whitespace-pre-line rounded-3xl rounded-tl-md bg-ink-100 px-4 py-3 text-ink-800">{r.reason}</p>
              ) : (
                <p className="mt-3 text-sm text-ink-500">No reason given.</p>
              )}
              <div className="mt-4">
                <Button variant="secondary" onClick={() => handleComplete(r)} loading={busyId === r.id} disabled={busyId !== null}>
                  Mark as completed
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 max-w-2xl text-sm text-ink-500">
        Do not delete the login in the Supabase dashboard: it would take the person's orders with it, and the order and payment
        records refuse to be deleted. Remove the account's details as described in docs/PLAY-STORE.md, then mark the request completed.
      </p>
    </div>
  );
}
