import { Badge, type BadgeTone } from '@/components/ui/bits';
import { useSay } from '@/delight/prefs';

/** `label` is the English shown for each stored status value; `labelTl` is its Taglish label. Keys never change. */
type StatusMap = Record<string, { label: string; labelTl: string; tone: BadgeTone }>;

const PROJECT: StatusMap = {
  DRAFT: { label: 'Draft', labelTl: 'Draft', tone: 'neutral' },
  OPEN_FOR_QUOTES: { label: 'Open for quotes', labelTl: 'Bukas sa quotes', tone: 'sun' },
  PROVIDER_SELECTED: { label: 'Provider selected', labelTl: 'May napiling partner', tone: 'cyan' },
  IN_PROGRESS: { label: 'In progress', labelTl: 'Ginagawa na', tone: 'grape' },
  READY: { label: 'Ready', labelTl: 'Ready na', tone: 'magenta' },
  DELIVERED: { label: 'Delivered', labelTl: 'Na-deliver na', tone: 'leaf' },
  CANCELLED: { label: 'Cancelled', labelTl: 'Kinansela', tone: 'danger' },
};

const ORDER: StatusMap = {
  AWAITING_PAYMENT: { label: 'Awaiting payment', labelTl: 'Hinihintay ang bayad', tone: 'sun' },
  CONFIRMED: { label: 'Confirmed', labelTl: 'Kumpirmado', tone: 'cyan' },
  IN_PRODUCTION: { label: 'In production', labelTl: 'Ginagawa na', tone: 'grape' },
  READY: { label: 'Ready', labelTl: 'Ready na', tone: 'magenta' },
  DELIVERED: { label: 'Delivered', labelTl: 'Na-deliver na', tone: 'leaf' },
};

const OFFER: StatusMap = {
  DRAFT: { label: 'Draft', labelTl: 'Draft', tone: 'neutral' },
  SUBMITTED: { label: 'Awaiting decision', labelTl: 'Hinihintay ang desisyon', tone: 'sun' },
  WITHDRAWN: { label: 'Withdrawn', labelTl: 'Binawi', tone: 'muted' },
  SELECTED: { label: 'Selected', labelTl: 'Napili', tone: 'leaf' },
  NOT_SELECTED: { label: 'Not selected', labelTl: 'Hindi napili', tone: 'muted' },
};

const OPPORTUNITY: StatusMap = {
  NEW: { label: 'New', labelTl: 'Bago', tone: 'magenta' },
  VIEWED: { label: 'Viewed', labelTl: 'Nakita na', tone: 'neutral' },
  QUOTED: { label: 'Quoted', labelTl: 'May quote na', tone: 'cyan' },
  DECLINED: { label: 'Declined', labelTl: 'Tinanggihan', tone: 'muted' },
};

const DESIGN_REQUEST: StatusMap = {
  DRAFT: { label: 'Draft', labelTl: 'Draft', tone: 'neutral' },
  OPEN_FOR_PROPOSALS: { label: 'Open for proposals', labelTl: 'Bukas sa proposals', tone: 'sun' },
  DESIGNER_SELECTED: { label: 'Designer selected', labelTl: 'May napiling designer', tone: 'cyan' },
  IN_PROGRESS: { label: 'In progress', labelTl: 'Ginagawa na', tone: 'grape' },
  DELIVERED: { label: 'Delivered', labelTl: 'Na-deliver na', tone: 'leaf' },
  CANCELLED: { label: 'Cancelled', labelTl: 'Kinansela', tone: 'danger' },
};

const DESIGN_ORDER: StatusMap = {
  AWAITING_PAYMENT: { label: 'Awaiting payment', labelTl: 'Hinihintay ang bayad', tone: 'sun' },
  CONFIRMED: { label: 'Confirmed', labelTl: 'Kumpirmado', tone: 'cyan' },
  IN_PROGRESS: { label: 'In progress', labelTl: 'Ginagawa na', tone: 'grape' },
  DELIVERED: { label: 'Delivered', labelTl: 'Na-deliver na', tone: 'leaf' },
};

const DESIGN_OPPORTUNITY: StatusMap = {
  NEW: { label: 'New', labelTl: 'Bago', tone: 'magenta' },
  VIEWED: { label: 'Viewed', labelTl: 'Nakita na', tone: 'neutral' },
  PROPOSED: { label: 'Proposed', labelTl: 'May proposal na', tone: 'cyan' },
  DECLINED: { label: 'Declined', labelTl: 'Tinanggihan', tone: 'muted' },
};

const ACCOUNT: StatusMap = {
  active: { label: 'Active', labelTl: 'Active', tone: 'leaf' },
  suspended: { label: 'Suspended', labelTl: 'Naka-suspend', tone: 'danger' },
  pending_review: { label: 'Pending review', labelTl: 'Nire-review pa', tone: 'sun' },
  rejected: { label: 'Rejected', labelTl: 'Hindi naaprubahan', tone: 'muted' },
};

function StatusView({ map, status }: { map: StatusMap; status: string }) {
  const say = useSay();
  const entry = map[status];
  return <Badge tone={entry?.tone ?? 'neutral'}>{entry ? say(entry.label, entry.labelTl) : status}</Badge>;
}

function render(map: StatusMap, status: string) {
  return <StatusView map={map} status={status} />;
}

export const ProjectStatusBadge = ({ status }: { status: string }) => render(PROJECT, status);
export const OrderStatusBadge = ({ status }: { status: string }) => render(ORDER, status);
export const QuoteStatusBadge = ({ status }: { status: string }) => render(OFFER, status);
export const OpportunityStatusBadge = ({ status }: { status: string }) => render(OPPORTUNITY, status);
export const DesignRequestStatusBadge = ({ status }: { status: string }) => render(DESIGN_REQUEST, status);
export const DesignOrderStatusBadge = ({ status }: { status: string }) => render(DESIGN_ORDER, status);
export const DesignProposalStatusBadge = ({ status }: { status: string }) => render(OFFER, status);
export const DesignOpportunityStatusBadge = ({ status }: { status: string }) => render(DESIGN_OPPORTUNITY, status);
export const AccountStatusBadge = ({ status }: { status: string }) => render(ACCOUNT, status);
