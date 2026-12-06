import React, { useState, useEffect, useMemo } from 'react';
import { CheckSquare, ArrowRight, Film, Images, FileText, Image as ImageIcon } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { DeliverableFormat } from '../../types/portal';
import { ApprovalStudio } from './ApprovalStudio';
import { EmptyState, MediaFrame, StatusLabel, Surface } from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import { SearchInput, SegmentedControl } from '../../components/ui/Input';
import { formatDateShort } from '../../utils/formatters';
import { searchItems } from '../../utils/collections';

function FormatIcon({ format }: { format: DeliverableFormat }) {
  switch (format) {
    case 'carousel':
      return <Images className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'video':
      return <Film className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'image':
      return <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />;
    default:
      return <FileText className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

export function ApprovalsPage() {
  const { deliverables, focusedItemId, clearFocusedItem } = usePortal();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'all'>('pending');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (focusedItemId) {
      const exists = deliverables.some((d) => d.id === focusedItemId);
      if (exists) setSelectedId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, deliverables, clearFocusedItem]);

  const selectedDeliverable = useMemo(
    () => deliverables.find((d) => d.id === selectedId) ?? null,
    [deliverables, selectedId],
  );

  const filtered = useMemo(() => {
    const byStatus = deliverables.filter((d) => {
      if (statusFilter === 'pending') {
        return d.status === 'waiting_approval' || d.status === 'adjustment_requested';
      }
      if (statusFilter === 'approved') {
        return d.status === 'approved' || d.status === 'scheduled' || d.status === 'published';
      }
      return true;
    });
    return searchItems(byStatus, query, (d) => [d.title, d.projectName, d.channel, d.campaign]);
  }, [deliverables, statusFilter, query]);

  if (selectedDeliverable) {
    return (
      <ApprovalStudio
        deliverable={selectedDeliverable}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  const pendingCount = deliverables.filter(
    (d) => d.status === 'waiting_approval' || d.status === 'adjustment_requested',
  ).length;
  const approvedCount = deliverables.filter(
    (d) => d.status === 'approved' || d.status === 'scheduled' || d.status === 'published',
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold text-[#F2F4F7]">Entregas e aprovações</h1>
        <p className="text-[14px] text-[#A3AEBA] mt-1">
          Revise imagens, carrosséis, vídeos e textos, marque pontos de ajuste e acompanhe cada versão.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Filtrar entregas"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'pending', label: 'Fila de avaliação', count: pendingCount },
            { value: 'approved', label: 'Aprovadas e publicadas', count: approvedCount },
            { value: 'all', label: 'Todas', count: deliverables.length },
          ]}
        />
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Buscar por peça, canal ou campanha..."
          className="sm:w-80"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-5 h-5" />}
          title={
            statusFilter === 'pending'
              ? 'Fila de avaliação zerada'
              : 'Nenhuma entrega corresponde à busca'
          }
          description={
            statusFilter === 'pending'
              ? 'Todas as entregas pendentes já foram avaliadas. Materiais aprovados permanecem disponíveis no acervo.'
              : 'Limpe os filtros para visualizar todas as entregas da sua marca.'
          }
          actionLabel="Ver todas as entregas"
          onAction={() => {
            setStatusFilter('all');
            setQuery('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((del) => {
            const currentVer =
              del.versions.find((v) => v.versionNumber === del.currentVersion) ??
              del.versions[del.versions.length - 1];
            const thumb = currentVer?.slides[0]?.imageUrl;
            const approvedCountByApprovers = del.approvers.filter(
              (a) => a.status === 'approved',
            ).length;

            return (
              <Surface
                key={del.id}
                className="overflow-hidden flex flex-col justify-between hover:border-white/[0.15] transition-colors"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(del.id)}
                    className="block w-full aspect-[16/10] bg-[#1C2129] overflow-hidden relative text-left"
                  >
                    <MediaFrame
                      src={thumb}
                      alt={del.title}
                      fallbackTitle={del.title}
                      className="w-full h-full hover:scale-[1.02] transition-transform duration-300"
                    />
                    <div className="absolute top-3 left-3 px-2.5 py-1 rounded-[10px] eagle-glass border border-white/[0.1] text-[12px] text-[#F2F4F7] inline-flex items-center gap-1.5">
                      <FormatIcon format={del.format} />
                      <span>
                        {del.format === 'carousel'
                          ? `Carrossel (${currentVer.slides.length})`
                          : del.format === 'video'
                            ? 'Vídeo'
                            : del.format === 'document'
                              ? 'Documento'
                              : 'Imagem'}
                      </span>
                    </div>
                    <span className="absolute top-3 right-3 px-2 py-1 rounded-[10px] bg-black/70 text-[11px] font-mono text-[#E6E9ED]">
                      v{del.currentVersion}
                    </span>
                  </button>

                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-[12px] text-[#A3AEBA]">
                      <span>{del.channel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{del.campaign}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Prazo {formatDateShort(del.reviewDeadline)}</span>
                    </div>

                    <h2 className="text-[16px] font-semibold text-[#F2F4F7] leading-snug">
                      <button
                        type="button"
                        onClick={() => setSelectedId(del.id)}
                        className="text-left hover:text-[#9FDCE6] transition-colors"
                      >
                        {del.title}
                      </button>
                    </h2>

                    <div className="pt-1 flex items-center justify-between gap-2">
                      <StatusLabel status={del.status} short />
                      {del.approvers.length > 1 && (
                        <span className="text-[12px] text-[#A3AEBA] tabular-nums">
                          {approvedCountByApprovers}/{del.approvers.length} aprovadores
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[#A3AEBA] truncate">{del.projectName}</span>
                  <Button
                    variant={
                      del.status === 'waiting_approval' ? 'primary' : 'secondary'
                    }
                    size="sm"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={() => setSelectedId(del.id)}
                  >
                    {del.status === 'waiting_approval' ? 'Avaliar peça' : 'Abrir estúdio'}
                  </Button>
                </div>
              </Surface>
            );
          })}
        </div>
      )}
    </div>
  );
}
