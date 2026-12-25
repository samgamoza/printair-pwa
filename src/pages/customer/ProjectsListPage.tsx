import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, Plus } from 'lucide-react';
import { ProjectStatusBadge } from '@/components/dashboard/StatusBadge';
import { Button } from '@/components/ui/Button';
import { LinkCard, Chevron } from '@/components/ui/Card';
import { FilterTabs, PageHeader } from '@/components/ui/bits';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/states';
import { useAuth } from '@/contexts/AuthContext';
import { getCustomerProjects, type ProjectRow } from '@/lib/api/projects';
import { getProjectQuotes } from '@/lib/api/quotes';
import { categoryNameFor } from '@/data/catalog';
import { useSay, useVoice } from '@/delight/prefs';
import { useSayMsg } from '@/i18n/messages';
import { formatDate } from '@/lib/format';
import { useCreate } from './createContext';
import { SukiCard } from '@/delight/SukiCard';
import { ActivityPill } from '@/delight/ActivityPill';
import { SeasonKits } from '@/delight/SeasonKits';

const FILTERS: { key: string; label: string; labelTl: string; statuses: string[] }[] = [
  { key: 'all', label: 'All', labelTl: 'Lahat', statuses: [] },
  { key: 'draft', label: 'Draft', labelTl: 'Draft', statuses: ['DRAFT'] },
  { key: 'open', label: 'Open for Quotes', labelTl: 'Bukas sa quotes', statuses: ['OPEN_FOR_QUOTES'] },
  { key: 'active', label: 'Active', labelTl: 'Ginagawa', statuses: ['PROVIDER_SELECTED', 'IN_PROGRESS', 'READY'] },
  { key: 'completed', label: 'Completed', labelTl: 'Tapos na', statuses: ['DELIVERED'] },
];

type Say = (en: string, tl: string) => string;

/** Statuses where the ball is in the customer's court, so the card is flagged. */
const NEEDS_YOU = new Set(['DRAFT', 'READY', 'DELIVERED']);

function nextAction(project: ProjectRow, quoteCount: number, say: Say): string {
  switch (project.status) {
    case 'DRAFT':
      return say('Finish and submit your project', 'Tapusin at i-submit ang project mo');
    case 'OPEN_FOR_QUOTES':
      return quoteCount > 0
        ? say(`Compare ${quoteCount} quotation${quoteCount === 1 ? '' : 's'}`, `Ikumpara ang ${quoteCount} quotation${quoteCount === 1 ? '' : 's'}`)
        : say("We're looking for the right printing partner", 'Hinahanap namin ang tamang printing partner');
    case 'PROVIDER_SELECTED':
      return say('Waiting for your printing partner to start production', 'Hinihintay ang printing partner mo na mag-start ng production');
    case 'IN_PROGRESS':
      return say('In production', 'Ginagawa na');
    case 'READY':
      return say('Ready — arrange delivery or pickup', 'Ready na — ayusin ang delivery o pickup');
    case 'DELIVERED':
      return say('Leave a review', 'Mag-iwan ng review');
    case 'CANCELLED':
      return say('Cancelled', 'Kinansela');
    default:
      return '';
  }
}

export default function ProjectsListPage() {
  const { profile } = useAuth();
  const say = useSay();
  const sayMsg = useSayMsg();
  const voice = useVoice();
  const { startProject, version } = useCreate();
  const [searchParams, setSearchParams] = useSearchParams();
  const filterKey = searchParams.get('filter') ?? 'all';
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [quoteCounts, setQuoteCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError(null);
    try {
      const list = await getCustomerProjects(profile.id);
      setProjects(list);
      const openProjects = list.filter((p) => p.status === 'OPEN_FOR_QUOTES');
      const counts: Record<string, number> = {};
      await Promise.all(
        openProjects.map(async (p) => {
          // A per-row count failing must not lose the whole list.
          const quotes = await getProjectQuotes(p.id).catch(() => []);
          counts[p.id] = quotes.filter((q) => q.status === 'SUBMITTED').length;
        }),
      );
      setQuoteCounts(counts);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your projects.');
    } finally {
      // Always clears: without this a thrown fetch left the page spinning forever.
      setLoading(false);
    }
  }, [profile]);

  // `version` bumps when the project builder closes, so a new or saved project shows up at once.
  useEffect(() => {
    load();
  }, [load, version]);

  const filter = FILTERS.find((f) => f.key === filterKey) ?? FILTERS[0];
  const filtered = filter.statuses.length ? projects.filter((p) => filter.statuses.includes(p.status)) : projects;
  const firstName = profile?.full_name.split(' ')[0];

  return (
    <>
      <ActivityPill inShell />
      <PageHeader
        title={firstName ? say(`Hi ${firstName}, what's printing?`, `Hi ${firstName}, ano ang ipi-print natin?`) : say('My Projects', 'Mga project ko')}
        subtitle={say('Track every printing project from draft to delivery.', 'I-track ang bawat printing project mula draft hanggang delivery.')}
        action={
          <Button variant="accent" icon={<Plus className="h-5 w-5" strokeWidth={2.75} />} onClick={() => startProject()} className="hidden lg:inline-flex">
            {say('New project', 'Bagong project')}
          </Button>
        }
      />

      {/* Standing and what's in season: only once the list has loaded, so the page doesn't jump. */}
      {!loading && !error && projects.length > 0 && (
        <div className="mb-6 space-y-5">
          <SukiCard delivered={projects.filter((p) => p.status === 'DELIVERED').length} />
          <SeasonKits compact onPick={(categoryId) => startProject(categoryId)} />
        </div>
      )}

      <FilterTabs
        value={filter.key}
        onChange={(key) => setSearchParams(key === 'all' ? {} : { filter: key })}
        tabs={FILTERS.map((f) => ({
          key: f.key,
          label: say(f.label, f.labelTl),
          count: f.statuses.length ? projects.filter((p) => f.statuses.includes(p.status)).length : undefined,
        }))}
      />

      <div className="mt-5">
        {loading ? (
          <SkeletonList rows={4} />
        ) : error ? (
          <ErrorState title={say("Couldn't load your projects", 'Hindi ma-load ang projects mo')} message={error === 'Could not load your projects.' ? say(error, 'Hindi ma-load ang projects mo.') : sayMsg(error)} onRetry={load} />
        ) : filtered.length === 0 ? (
          projects.length === 0 ? (
            <EmptyState pip
              icon={ClipboardList}
              title={say('No projects yet', 'Wala pang projects')}
              body={say(
                "Start a guided project and we'll match you with printing partners who can make it.",
                'Mag-start ng guided project at ihahanap ka namin ng printing partners na kayang gumawa nito.',
              )}
              action={
                <Button variant="accent" size="lg" onClick={() => startProject()} icon={<Plus className="h-5 w-5" strokeWidth={2.75} />}>
                  {say('Start a project', 'Mag-start ng project')}
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={ClipboardList}
              tone="cyan"
              title={say(`Nothing under "${filter.label}"`, `Walang laman ang "${filter.labelTl}"`)}
              body={say('Try another filter to see the rest of your projects.', 'Subukan ang ibang filter para makita ang iba mong projects.')}
            />
          )
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((p) => {
              const quotes = quoteCounts[p.id] ?? 0;
              const flagged = NEEDS_YOU.has(p.status) || quotes > 0;
              return (
                <LinkCard key={p.id} to={`/dashboard/projects/${p.id}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="slug text-ink-500">{categoryNameFor(p.category, voice)}</p>
                      <h2 className="mt-1.5 truncate text-xl text-ink-950">{p.title}</h2>
                    </div>
                    <ProjectStatusBadge status={p.status} />
                  </div>
                  <div className={`mt-4 flex items-center gap-3 rounded-2xl px-3.5 py-3 ${flagged ? 'bg-sun-100' : 'bg-ink-50'}`}>
                    <p className={`min-w-0 flex-1 text-sm font-bold ${flagged ? 'text-sun-900' : 'text-ink-700'}`}>{nextAction(p, quotes, say)}</p>
                    <Chevron />
                  </div>
                  <p className="mt-3 text-xs font-medium text-ink-400">{say(`Updated ${formatDate(p.updated_at)}`, `In-update noong ${formatDate(p.updated_at)}`)}</p>
                </LinkCard>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
