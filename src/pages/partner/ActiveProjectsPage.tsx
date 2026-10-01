import { useCallback, useEffect, useState } from 'react';
import { Package, ArrowRight } from 'lucide-react';
import { OrderStatusBadge } from '@/components/dashboard/StatusBadge';
import { OrderTimeline } from '@/components/dashboard/OrderTimeline';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FileRow, PageHeader } from '@/components/ui/bits';
import { Banner, EmptyState, FormError, SkeletonList } from '@/components/ui/states';
import { useDialogs } from '@/components/ui/dialogs';
import { useAuth } from '@/contexts/AuthContext';
import { getPartnerOrders, updateOrderStatus, getOrderEvents, type PartnerOrder, type OrderStatusEventRow } from '@/lib/api/orders';
import { getProjectFile, getArtworkDownloadUrl } from '@/lib/api/projects';
import { nextOrderStatus, type OrderStatus } from '@/lib/validation';
import { categoryNameFor } from '@/data/catalog';
import { useSay, useVoice } from '@/delight/prefs';
import { useSayMsg } from '@/i18n/messages';

type ProjectFile = Awaited<ReturnType<typeof getProjectFile>>;

const STAGE_LABEL: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: 'Confirmed', // never rendered as a button — advancing out of this stage is webhook-only, see below
  CONFIRMED: 'In Production',
  IN_PRODUCTION: 'Ready',
  READY: 'Delivered',
  DELIVERED: 'Delivered',
};

/** Taglish button labels for the same stages — display only; the status sent to the API is nextOrderStatus(). */
const STAGE_LABEL_TL: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: 'Kumpirmado',
  CONFIRMED: 'Ginagawa na',
  IN_PRODUCTION: 'Ready na',
  READY: 'Na-deliver na',
  DELIVERED: 'Na-deliver na',
};

export default function ActiveProjectsPage() {
  const say = useSay();
  const sayMsg = useSayMsg();
  const voice = useVoice();
  const { partnerProfile } = useAuth();
  const [orders, setOrders] = useState<PartnerOrder[]>([]);
  const [events, setEvents] = useState<Record<string, OrderStatusEventRow[]>>({});
  // The customer's artwork per order. Partners could already read it once selected, but no screen offered it.
  const [files, setFiles] = useState<Record<string, ProjectFile>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const { toast } = useDialogs();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!partnerProfile) return;
    const all = await getPartnerOrders(partnerProfile.id);
    const active = all.filter((o) => o.status !== 'DELIVERED');
    setOrders(active);
    const evByOrder: Record<string, OrderStatusEventRow[]> = {};
    const fileByOrder: Record<string, ProjectFile> = {};
    await Promise.all(
      active.map(async (o) => {
        // Artwork is optional extra: a failed lookup must never take the page down with it.
        const [ev, file] = await Promise.all([getOrderEvents(o.id), getProjectFile(o.project_id).catch(() => null)]);
        evByOrder[o.id] = ev;
        fileByOrder[o.id] = file;
      }),
    );
    setEvents(evByOrder);
    setFiles(fileByOrder);
    setLoading(false);
  }, [partnerProfile]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAdvance(orderId: string, current: OrderStatus) {
    const next = nextOrderStatus(current);
    if (!next) return;
    setBusyId(orderId);
    setError(null);
    try {
      await updateOrderStatus(orderId, next, notes[orderId] || undefined);
      setNotes((n) => ({ ...n, [orderId]: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : say('Could not update this project.', 'Hindi ma-update ang project na ito.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownloadArtwork(orderId: string, storagePath: string) {
    setDownloadingId(orderId);
    try {
      const url = await getArtworkDownloadUrl(storagePath);
      window.open(url, '_blank');
    } catch {
      toast(say('Could not open the artwork. Please try again.', 'Hindi mabuksan ang artwork. Subukan ulit.'), 'error');
    } finally {
      setDownloadingId(null);
    }
  }

  const header = (
    <PageHeader
      title={say('Active Projects', 'Mga active project')}
      subtitle={say('Projects you won — keep customers updated as you go.', 'Mga project na nakuha mo — i-update ang customers habang tumatakbo.')}
    />
  );

  if (loading) {
    return (
      <>
        {header}
        <SkeletonList rows={2} />
      </>
    );
  }

  return (
    <>
      {header}

      {error && (
        <div className="mb-5">
          <FormError>{sayMsg(error)}</FormError>
        </div>
      )}

      {orders.length === 0 ? (
        <EmptyState pip icon={Package} tone="grape" title={say('No active projects right now.', 'Walang active project ngayon.')} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {orders.map((o) => {
            const next = nextOrderStatus(o.status as OrderStatus);
            const file = files[o.id];
            return (
              <Card key={o.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="slug text-ink-500">{categoryNameFor(o.project.category, voice)}</p>
                    <h2 className="mt-1.5 text-xl text-ink-950">{o.project.title}</h2>
                  </div>
                  <OrderStatusBadge status={o.status} />
                </div>

                <div className="mt-5">
                  <OrderTimeline currentStatus={o.status as OrderStatus} events={events[o.id] ?? []} />
                </div>

                {file && (
                  <div className="mt-5">
                    <p className="mb-2 text-sm font-bold text-ink-500">{say("Customer's artwork", 'Artwork ng customer')}</p>
                    <FileRow
                      name={file.file_name}
                      meta={say('Tap to download', 'I-tap para i-download')}
                      onDownload={() => handleDownloadArtwork(o.id, file.storage_path)}
                      busy={downloadingId === o.id}
                    />
                  </div>
                )}

                {o.status === 'AWAITING_PAYMENT' ? (
                  <Banner tone="warning" className="mt-5">
                    {say(
                      "Waiting for the customer's platform fee payment before you can start.",
                      'Hinihintay pa ang platform fee payment ng customer bago ka makapagsimula.',
                    )}
                  </Banner>
                ) : (
                  next && (
                    <div className="mt-auto pt-5">
                      <div className="border-t border-ink-100 pt-5">
                        <input
                          value={notes[o.id] ?? ''}
                          onChange={(e) => setNotes((n) => ({ ...n, [o.id]: e.target.value }))}
                          placeholder={say('Optional note for this update', 'Opsyonal na note para sa update na ito')}
                          aria-label={say('Optional note for this update', 'Opsyonal na note para sa update na ito')}
                          className="control"
                        />
                        <Button
                          variant="primary"
                          size="lg"
                          fullWidth
                          className="mt-3"
                          onClick={() => handleAdvance(o.id, o.status as OrderStatus)}
                          loading={busyId === o.id}
                          iconRight={<ArrowRight className="h-5 w-5" />}
                        >
                          {say(`Mark as ${STAGE_LABEL[o.status as OrderStatus]}`, `I-mark bilang ${STAGE_LABEL_TL[o.status as OrderStatus]}`)}
                        </Button>
                      </div>
                    </div>
                  )
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
