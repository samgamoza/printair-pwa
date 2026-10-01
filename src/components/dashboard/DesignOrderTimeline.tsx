import { DESIGN_ORDER_STAGES, type DesignOrderStageStatus } from '@/lib/validation';
import type { DesignOrderStatusEventRow } from '@/lib/api/designOrders';
import { Timeline } from '@/components/ui/Timeline';
import { useSay } from '@/delight/prefs';

const STAGE_LABELS: Record<DesignOrderStageStatus, string> = {
  AWAITING_PAYMENT: 'Awaiting payment',
  CONFIRMED: 'Confirmed',
  IN_PROGRESS: 'In progress',
  DELIVERED: 'Delivered',
};

const STAGE_LABELS_TL: Record<DesignOrderStageStatus, string> = {
  AWAITING_PAYMENT: 'Hinihintay ang bayad',
  CONFIRMED: 'Kumpirmado',
  IN_PROGRESS: 'Ginagawa na',
  DELIVERED: 'Na-deliver na',
};

/** Mirrors OrderTimeline, minus the READY stage — a design deliverable has no physical pickup step. */
export function DesignOrderTimeline({
  currentStatus,
  events,
}: {
  currentStatus: DesignOrderStageStatus;
  events: DesignOrderStatusEventRow[];
}) {
  const say = useSay();
  return (
    <Timeline stages={DESIGN_ORDER_STAGES.map((key) => ({ key, label: say(STAGE_LABELS[key], STAGE_LABELS_TL[key]) }))} currentKey={currentStatus} events={events} />
  );
}
