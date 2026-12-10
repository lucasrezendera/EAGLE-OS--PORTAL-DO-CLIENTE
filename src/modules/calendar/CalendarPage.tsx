import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Columns3, List, Plus } from 'lucide-react';
import type { CalendarPublication } from '../../shared/types/domain';
import { EmptyState, SegmentedControl, Select } from '../../shared/ui';
import { hasPermission } from '../clients/permissions';
import { useCalendarModule, useNavigation, useSession } from '../../app/providers';
import { CalendarMonthGrid } from './components/CalendarMonthGrid';
import { CalendarWeekGrid } from './components/CalendarWeekGrid';
import { CalendarListView } from './components/CalendarListView';
import { PublicationModal } from './components/PublicationModal';
import { NewPublicationModal } from './components/NewPublicationModal';

type CalendarViewMode = 'month' | 'week' | 'list';

export function CalendarPage() {
  const { currentUser } = useSession();
  const { focusedItemId, clearFocusedItem, navigateTo } = useNavigation();
  const {
    publications,
    referenceDate,
    todayIso,
    setCalendarPeriod,
    requestReschedule,
    updatePublication,
    deletePublication,
  } = useCalendarModule();

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [channelFilter, setChannelFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [visibleDate, setVisibleDate] = useState<Date>(() => new Date(referenceDate));

  useEffect(() => {
    const year = visibleDate.getFullYear();
    const month = visibleDate.getMonth();
    const start = new Date(year, month, 1);
    start.setDate(start.getDate() - 7);
    const end = new Date(year, month + 1, 0);
    end.setDate(end.getDate() + 7);
    const toIso = (d: Date) => d.toISOString().slice(0, 10);
    setCalendarPeriod({ startIso: toIso(start), endIso: toIso(end) });
    return () => setCalendarPeriod(null);
  }, [visibleDate, setCalendarPeriod]);

  useEffect(() => {
    if (focusedItemId && publications.some((p) => p.id === focusedItemId)) {
      setSelectedId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, publications, clearFocusedItem]);

  const shiftMonth = (delta: number) => {
    setVisibleDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const channels = useMemo(
    () => Array.from(new Set(publications.map((p) => p.channel))),
    [publications],
  );

  const filtered = useMemo(
    () =>
      channelFilter === 'all'
        ? publications
        : publications.filter((p) => p.channel === channelFilter),
    [publications, channelFilter],
  );

  const selectedPublication: CalendarPublication | null = useMemo(
    () => publications.find((p) => p.id === selectedId) ?? null,
    [publications, selectedId],
  );

  const canReschedule = hasPermission(currentUser.role, 'reschedule_calendar');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
          Calendário de publicações
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-full bg-surface border border-white/[0.08] p-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Mês anterior"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong hover:bg-elevated transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setVisibleDate(new Date(referenceDate))}
              className="px-2.5 h-8 rounded-full text-[12px] font-medium text-ink-secondary hover:text-ink-strong hover:bg-elevated transition-colors cursor-pointer"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Próximo mês"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong hover:bg-elevated transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <Select
            aria-label="Filtrar por canal"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Todos os canais' },
              ...channels.map((ch) => ({ value: ch, label: ch })),
            ]}
            className="w-44"
          />

          <SegmentedControl
            ariaLabel="Modo de visualização do calendário"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'month', label: 'Mês', icon: <CalendarDays className="w-3.5 h-3.5" /> },
              { value: 'week', label: 'Semana', icon: <Columns3 className="w-3.5 h-3.5" /> },
              { value: 'list', label: 'Lista', icon: <List className="w-3.5 h-3.5" /> },
            ]}
          />

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-10 px-5 rounded-full bg-accent hover:bg-accent-hover text-ink-on-accent text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nova publicação</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-5 h-5" />}
          title={
            publications.length === 0
              ? 'Nenhuma publicação agendada ainda'
              : 'Nenhuma publicação neste filtro'
          }
          description={
            publications.length === 0
              ? 'Adicione publicações vinculadas aos projetos e entregas para acompanhar o calendário editorial.'
              : 'Altere o canal selecionado para consultar o restante do cronograma editorial.'
          }
          actionLabel={publications.length === 0 ? 'Agendar publicação' : 'Ver todos os canais'}
          onAction={
            publications.length === 0
              ? () => setCreateOpen(true)
              : () => setChannelFilter('all')
          }
        />
      ) : viewMode === 'month' ? (
        <CalendarMonthGrid
          publications={filtered}
          referenceDate={visibleDate}
          todayIso={todayIso}
          onSelectPublication={(pub) => setSelectedId(pub.id)}
        />
      ) : viewMode === 'week' ? (
        <CalendarWeekGrid
          publications={filtered}
          referenceDate={visibleDate}
          onSelectPublication={(pub) => setSelectedId(pub.id)}
        />
      ) : (
        <CalendarListView
          publications={filtered}
          referenceDate={visibleDate}
          onSelectPublication={(pub) => setSelectedId(pub.id)}
        />
      )}

      <PublicationModal
        publication={selectedPublication}
        onClose={() => setSelectedId(null)}
        canReschedule={canReschedule}
        onOpenDeliverable={(deliverableId) => navigateTo('approvals', deliverableId)}
        onRequestReschedule={requestReschedule}
        onMarkPublished={async (id) => {
          await updatePublication(id, { status: 'published' });
          setSelectedId(null);
        }}
        onDelete={async (id) => {
          await deletePublication(id);
          setSelectedId(null);
        }}
      />

      <NewPublicationModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
