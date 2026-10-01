import { ORDER_STAGES, type OrderStatus } from '@/lib/validation';
import type { OrderStatusEventRow } from '@/lib/api/orders';
import { Timeline } from '@/components/ui/Timeline';
import { useSay } from '@/delight/prefs';

const STAGE_LABELS: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: 'Awaiting payment',
  CONFIRMED: 'Confirmed',
  IN_PRODUCTION: 'In production',
  READY: 'Ready',
  DELIVERED: 'Delivered',
};

const STAGE_LABELS_TL: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: 'Hinihintay ang bayad',
  CONFIRMED: 'Kumpirmado',
  IN_PRODUCTION: 'Ginagawa na',
  READY: 'Ready na',
  DELIVERED: 'Na-deliver na',
};

export function OrderTimeline({ currentStatus, events }: { currentStatus: OrderStatus; events: OrderStatusEventRow[] }) {
  const say = useSay();
  return <Timeline stages={ORDER_STAGES.map((key) => ({ key, label: say(STAGE_LABELS[key], STAGE_LABELS_TL[key]) }))} currentKey={currentStatus} events={events} />;
}
