import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CheckSquare,
  FileText,
  Film,
  Image,
  Images,
  Plus,
} from 'lucide-react';
import type { DeliverableFormat } from '../../shared/types/domain';
import { formatDateShort } from '../../shared/formatters';
import { searchItems } from '../../shared/utils/collections';
import {
  EmptyState,
  SearchInput,
  SegmentedControl,
  StatusIndicator,
} from '../../shared/ui';
import { useApprovalsModule, useNavigation } from '../../app/providers';
import { getDeliverableStatusDescriptor } from './status';
import { ApprovalStudio } from './ApprovalStudio';
import { NewDeliverableModal } from './components/NewDeliverableModal';

type ApprovalQueueFilter = 'waiting_approval' | 'adjustment_requested' | 'completed' | 'all';

function getFormatBadge(format: DeliverableFormat, slidesCount: number) {
  if (format === 'video') {
    return { icon: <Film className="w-3.5 h-3.5" />, label: 'Vídeo' };
  }
  if (format === 'carousel') {
    return {
      icon: <Images className="w-3.5 h-3.5" />,
      label: `${slidesCount} ${slidesCount === 1 ? 'tela' : 'telas'}`,
    };
  }
  if (format === 'document' || format === 'copy') {
    return { icon: <FileText className="w-3.5 h-3.5" />, label: 'Editorial' };
  }
  return { icon: <Image className="w-3.5 h-3.5" />, label: 'Imagem' };
}

export function ApprovalsPage() {
  const { deliverables, counts, setActiveDeliverableId, hasMore, loadingMore, loadMore } =
    useApprovalsModule();
  const { focusedItemId, clearFocusedItem, navigateTo } = useNavigation();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ApprovalQueueFilter>('waiting_approval');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    setActiveDeliverableId(selectedId);
    return () => setActiveDeliverableId(null);
  }, [selectedId, setActiveDeliverableId]);

  useEffect(() => {
    if (focusedItemId && deliverables.some((d) => d.id === focusedItemId)) {
      setSelectedId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, deliverables, clearFocusedItem]);

  const activeDeliverable = useMemo(
    () => deliverables.find((d) => d.id === selectedId) ?? null,
    [deliverables, selectedId],
  );

  const approvedItems = useMemo(
    () =>
      deliverables.filter(
        (item) =>
          item.status === 'approved' ||
          item.status === 'scheduled' ||
          item.status === 'published',
      ),
    [deliverables],
  );

  const filtered = useMemo(() => {
    const byStatus = deliverables.filter((item) => {
      if (filter === 'waiting_approval') return item.status === 'waiting_approval';
      if (filter === 'adjustment_requested') return item.status === 'adjustment_requested';
      if (filter === 'completed') {
        return (
          item.status === 'approved' ||
          item.status === 'scheduled' ||
          item.status === 'published'
        );
      }
      return true;
    });

    return searchItems(byStatus, query, (d) => [d.title, d.campaign, d.projectName, d.channel]);
  }, [deliverables, filter, query]);

  if (activeDeliverable) {
    return (
      <ApprovalStudio
        deliverable={activeDeliverable}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Clean Editorial Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
          Entregas
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            ariaLabel="Filtrar entregas por fila"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'waiting_approval', label: 'Aguardando', count: counts.waitingApproval },
              { value: 'adjustment_requested', label: 'Em ajuste', count: counts.inAgencyAdjustment },
              { value: 'completed', label: 'Aprovadas', count: counts.approvedOrScheduledOrPublished },
              { value: 'all', label: 'Todas', count: counts.total },
            ]}
          />
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Buscar peça..."
            ariaLabel="Buscar entregas"
            className="w-full sm:w-52"
          />
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-10 px-5 rounded-full bg-accent hover:bg-accent-hover text-ink-on-accent text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nova entrega</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-5 h-5" />}
          title={
            deliverables.length === 0
              ? 'Nenhuma entrega criada ainda'
              : 'Nenhum material nesta fila'
          }
          description={
            deliverables.length === 0
              ? 'Publique a primeira peça criativa, vídeo ou documento para iniciar o fluxo de aprovação.'
              : 'Altere o filtro acima para consultar peças em ajuste ou materiais já aprovados.'
          }
          actionLabel={deliverables.length === 0 ? 'Nova entrega' : 'Ver todas as entregas'}
          onAction={
            deliverables.length === 0
              ? () => setCreateOpen(true)
              : () => {
                  setFilter('all');
                  setQuery('');
                }
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const latestVersion = item.versions[item.versions.length - 1];
            const thumb = latestVersion?.slides[0]?.imageUrl;
            const badge = getFormatBadge(item.format, latestVersion?.slides.length ?? 1);
            const approvedCount = item.approvers.filter((a) => a.status === 'approved').length;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className="media-dark-surface group relative aspect-[4/3] rounded-[28px] overflow-hidden bg-surface border border-white/[0.08] hover:border-accent/45 text-left transition-all flex flex-col justify-between p-5 cursor-pointer"
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={item.title}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-elevated via-surface to-canvas" />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-b from-canvas/45 via-canvas/15 to-canvas/95"
                />

                {/* Top Overlay Bar */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-canvas/70 backdrop-blur-md border border-white/[0.1] text-[12px] text-ink-strong">
                      {badge.icon}
                      <span>{badge.label}</span>
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-canvas/70 backdrop-blur-md border border-white/[0.1] text-[12px] font-medium text-ink-strong tabular-nums">
                      v{item.currentVersion}
                    </span>
                  </div>

                  <span className="w-10 h-10 rounded-full bg-contrast text-ink-on-accent group-hover:opacity-90 inline-flex items-center justify-center transition-opacity shrink-0">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>

                {/* Bottom Metadata Overlay */}
                <div className="relative z-10 space-y-2">
                  <div className="flex items-center justify-between text-[12px] text-ink-primary/85">
                    <span>
                      {item.channel} · {formatDateShort(item.reviewDeadline)}
                    </span>
                    {item.approvers.length > 0 && (
                      <span className="tabular-nums text-ink-secondary">
                        {approvedCount}/{item.approvers.length}
                      </span>
                    )}
                  </div>
                  <h2 className="text-[17px] font-medium text-ink-strong leading-snug line-clamp-2">
                    {item.title}
                  </h2>
                  <StatusIndicator
                    descriptor={{
                      ...getDeliverableStatusDescriptor(item.status),
                      label:
                        item.status === 'waiting_approval'
                          ? 'Aprovar'
                          : item.status === 'adjustment_requested'
                            ? 'Em ajuste'
                            : getDeliverableStatusDescriptor(item.status).label,
                    }}
                  />
                </div>
              </button>
            );
          })}

          {/* Signature Light Approved Archive Tile (inspired by Reference #2 Collections card) */}
          <button
            type="button"
            onClick={() => navigateTo('files')}
            className="group relative aspect-[4/3] rounded-[28px] bg-contrast hover:opacity-95 text-ink-on-accent p-6 text-left transition-opacity flex flex-col justify-between cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[16px] font-medium">Acervo aprovado</span>
              <span className="w-9 h-9 rounded-full bg-ink-on-accent/12 group-hover:bg-ink-on-accent/18 inline-flex items-center justify-center transition-colors">
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>

            <div className="flex items-center justify-center my-2">
              {(() => {
                const thumbUrl = approvedItems
                  .flatMap((d) => d.versions)
                  .flatMap((v) => v.slides)
                  .find((s) => Boolean(s.imageUrl))?.imageUrl;
                return (
                  <div className="relative flex items-center justify-center">
                    <div className="relative z-0 w-24 h-20 rounded-2xl bg-surface text-ink-strong text-[11px] font-medium flex items-center justify-center -rotate-6 shadow-lg border border-white/10">
                      LinkedIn
                    </div>
                    {thumbUrl && (
                      <img
                        src={thumbUrl}
                        alt="Peça aprovada"
                        className="relative z-10 w-24 h-20 rounded-2xl object-cover -ml-8 rotate-3 shadow-lg border-2 border-contrast"
                      />
                    )}
                    <div className="relative z-20 w-16 h-16 rounded-full bg-surface text-ink-strong shadow-xl -ml-6 flex flex-col items-center justify-center border border-white/[0.12]">
                      <span className="text-[17px] font-semibold leading-none tabular-nums">
                        {approvedItems.length}
                      </span>
                      <span className="text-[10px] text-ink-secondary mt-0.5">peças</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center justify-between text-[12.5px]">
              <span className="text-ink-on-accent/65">Prontas para publicar</span>
              <span className="font-medium">Abrir arquivos</span>
            </div>
          </button>
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={loadMore}
            className="h-9 px-5 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[13px] font-medium text-ink-secondary hover:text-ink-strong transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loadingMore ? 'Carregando...' : 'Carregar mais entregas'}
          </button>
        </div>
      )}

      <NewDeliverableModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
