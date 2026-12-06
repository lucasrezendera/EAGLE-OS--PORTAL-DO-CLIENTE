import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ExternalLink,
  Clock,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { CalendarPublication, DeliverableStatus } from '../../types/portal';
import { EmptyState, MediaFrame, StatusLabel, Surface } from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import { Select, SegmentedControl, TextInput, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Overlay';
import { formatDateFull, formatDateShort } from '../../utils/formatters';
import { isPublicationAtRisk } from '../../utils/approvalWorkflow';
import { hasPermission } from '../../utils/permissions';

const DAYS_IN_DEC_2026 = Array.from({ length: 31 }, (_, i) => i + 1);
const WEEK_DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
// Dec 1, 2026 is Tuesday (index 2)
const DEC_START_OFFSET = 2;

export function CalendarPage() {
  const {
    calendarItems,
    currentUser,
    focusedItemId,
    clearFocusedItem,
    navigateTo,
    requestCalendarReschedule,
  } = usePortal();

  const [viewMode, setViewMode] = useState<'month' | 'week' | 'list'>('month');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedPubId, setSelectedPubId] = useState<string | null>(null);

  // Reschedule form state
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('18:00');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | undefined>();

  useEffect(() => {
    if (focusedItemId) {
      const exists = calendarItems.some((c) => c.id === focusedItemId);
      if (exists) setSelectedPubId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, calendarItems, clearFocusedItem]);

  const filtered = useMemo(() => {
    return calendarItems.filter((item) => {
      if (channelFilter !== 'all' && item.channel !== channelFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });
  }, [calendarItems, channelFilter, statusFilter]);

  const selectedPub: CalendarPublication | null = useMemo(
    () => calendarItems.find((c) => c.id === selectedPubId) ?? null,
    [calendarItems, selectedPubId],
  );

  const canReschedule = hasPermission(currentUser.role, 'reschedule_calendar');
  const atRiskCount = filtered.filter((p) => isPublicationAtRisk(p)).length;

  const handleOpenReschedule = (pub: CalendarPublication) => {
    setNewDate(pub.date);
    setNewTime(pub.time);
    setRescheduleReason('');
    setRescheduleError(undefined);
    setShowRescheduleForm(true);
  };

  const handleSubmitReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPub) return;
    if (!newDate || !rescheduleReason.trim()) {
      setRescheduleError('Informe a nova data desejada e o motivo do reagendamento.');
      return;
    }
    const res = requestCalendarReschedule(selectedPub.id, newDate, newTime, rescheduleReason);
    if (res.ok) {
      setShowRescheduleForm(false);
    }
  };

  // Current week slice: Dec 6 to Dec 12, 2026
  const weekDates = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#F2F4F7]">Calendário editorial</h1>
          <p className="text-[14px] text-[#A3AEBA] mt-1">
            Dezembro 2026 · Publicações, campanhas e prazos com sinalização de risco por pendência.
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Modo de visualização do calendário"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { value: 'month', label: 'Mensal' },
            { value: 'week', label: 'Semanal' },
            { value: 'list', label: 'Lista' },
          ]}
        />
      </div>

      {/* Filters & Risk Notice */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Filtrar por canal"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Todos os canais' },
              { value: 'Instagram', label: 'Instagram' },
              { value: 'LinkedIn', label: 'LinkedIn' },
              { value: 'YouTube', label: 'YouTube' },
              { value: 'Meta Ads', label: 'Meta Ads' },
              { value: 'E-mail', label: 'E-mail' },
            ]}
          />
          <Select
            aria-label="Filtrar por situação"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Todas as situações' },
              { value: 'waiting_approval', label: 'Aguardando aprovação' },
              { value: 'adjustment_requested', label: 'Ajuste solicitado' },
              { value: 'approved', label: 'Aprovada' },
              { value: 'scheduled', label: 'Agendada' },
              { value: 'published', label: 'Publicada' },
              { value: 'in_production', label: 'Em produção' },
            ]}
          />
        </div>

        {atRiskCount > 0 && (
          <div className="inline-flex items-center gap-2 text-[13px] text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {atRiskCount} publicação(ões) com prazo em risco por pendência de aprovação
            </span>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-5 h-5" />}
          title="Nenhuma publicação neste filtro"
          description="Altere os filtros de canal ou situação para visualizar o cronograma completo de dezembro."
          actionLabel="Mostrar todo o calendário"
          onAction={() => {
            setChannelFilter('all');
            setStatusFilter('all');
          }}
        />
      ) : viewMode === 'month' ? (
        <Surface className="p-4 sm:p-5 overflow-x-auto">
          <div className="min-w-[700px]">
            <div className="grid grid-cols-7 gap-2 mb-2">
              {WEEK_DAYS.map((day) => (
                <div
                  key={day}
                  className="text-[12px] font-medium text-[#A3AEBA] px-2 py-1"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: DEC_START_OFFSET }).map((_, i) => (
                <div key={`empty-${i}`} className="min-h-[106px] rounded-[14px] bg-[#0F1115]/40" />
              ))}

              {DAYS_IN_DEC_2026.map((day) => {
                const iso = `2026-12-${String(day).padStart(2, '0')}`;
                const dayItems = filtered.filter((item) => item.date === iso);
                const isToday = iso === '2026-12-06';

                return (
                  <div
                    key={iso}
                    className={`min-h-[106px] p-2 rounded-[14px] border flex flex-col gap-1.5 ${
                      isToday
                        ? 'bg-[#1C2129] border-[#9FDCE6]/45'
                        : 'bg-[#0F1115]/60 border-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[12px]">
                      <span
                        className={`tabular-nums font-medium ${
                          isToday ? 'text-[#9FDCE6]' : 'text-[#A3AEBA]'
                        }`}
                      >
                        {day}
                      </span>
                      {isToday && <span className="text-[10px] text-[#9FDCE6]">Hoje</span>}
                    </div>

                    {dayItems.map((pub) => {
                      const risk = isPublicationAtRisk(pub);
                      return (
                        <button
                          key={pub.id}
                          type="button"
                          onClick={() => {
                            setShowRescheduleForm(false);
                            setSelectedPubId(pub.id);
                          }}
                          className={`w-full text-left p-2 rounded-[10px] text-[11px] leading-snug transition-colors border ${
                            risk
                              ? 'bg-amber-500/10 border-amber-400/30 hover:bg-amber-500/18'
                              : pub.status === 'published' || pub.status === 'approved'
                                ? 'bg-emerald-500/10 border-emerald-400/20 hover:bg-emerald-500/18'
                                : 'bg-[#151922] border-white/[0.08] hover:border-[#9FDCE6]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[#A3AEBA]">
                            <span className="truncate">{pub.channel}</span>
                            <span className="tabular-nums shrink-0">{pub.time}</span>
                          </div>
                          <p className="font-medium text-[#F2F4F7] line-clamp-2 mt-0.5">
                            {pub.title}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </Surface>
      ) : viewMode === 'week' ? (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((iso, idx) => {
            const dayItems = filtered.filter((c) => c.date === iso);
            const isToday = iso === '2026-12-06';
            return (
              <Surface
                key={iso}
                className={`p-3.5 space-y-2.5 min-h-[220px] ${
                  isToday ? 'border-[#9FDCE6]/45 bg-[#1C2129]/70' : ''
                }`}
              >
                <div className="pb-2 border-b border-white/[0.06] flex items-center justify-between">
                  <span className="text-[12px] text-[#A3AEBA]">{WEEK_DAYS[idx]}</span>
                  <span
                    className={`text-[13px] font-semibold tabular-nums ${
                      isToday ? 'text-[#9FDCE6]' : 'text-[#F2F4F7]'
                    }`}
                  >
                    {formatDateShort(iso)}
                  </span>
                </div>
                {dayItems.length === 0 ? (
                  <p className="text-[12px] text-[#A3AEBA]/55 pt-2">Sem publicações</p>
                ) : (
                  dayItems.map((pub) => (
                    <button
                      key={pub.id}
                      type="button"
                      onClick={() => {
                        setShowRescheduleForm(false);
                        setSelectedPubId(pub.id);
                      }}
                      className="w-full text-left p-2.5 rounded-[12px] bg-[#1C2129] hover:bg-[#242B36] border border-white/[0.06] space-y-1"
                    >
                      <p className="text-[11px] text-[#9FDCE6] tabular-nums">
                        {pub.time} · {pub.channel}
                      </p>
                      <p className="text-[13px] font-medium text-[#F2F4F7] leading-snug">
                        {pub.title}
                      </p>
                      <StatusLabel status={pub.status} short className="text-[11px]" />
                    </button>
                  ))
                )}
              </Surface>
            );
          })}
        </div>
      ) : (
        <Surface className="divide-y divide-white/[0.06]">
          {[...filtered]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((pub) => {
              const risk = isPublicationAtRisk(pub);
              return (
                <button
                  key={pub.id}
                  type="button"
                  onClick={() => {
                    setShowRescheduleForm(false);
                    setSelectedPubId(pub.id);
                  }}
                  className="w-full text-left p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-14 text-center py-2 rounded-[12px] bg-[#1C2129] border border-white/[0.06] shrink-0">
                      <p className="text-[11px] text-[#A3AEBA] uppercase">Dez</p>
                      <p className="text-[17px] font-semibold text-[#F2F4F7] tabular-nums leading-tight">
                        {pub.date.slice(8, 10)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#A3AEBA]">
                        <span>{pub.channel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{pub.time}</span>
                        <span aria-hidden="true">·</span>
                        <span>{pub.campaign}</span>
                      </div>
                      <p className="text-[15px] font-semibold text-[#F2F4F7] mt-0.5">{pub.title}</p>
                      {risk && (
                        <p className="text-[12px] text-amber-300 mt-1 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Prazo em risco por falta de aprovação</span>
                        </p>
                      )}
                      {pub.rescheduleRequest && (
                        <p className="text-[12px] text-[#9FDCE6] mt-1">
                          Reagendamento solicitado para {formatDateShort(pub.rescheduleRequest.requestedDate)} às{' '}
                          {pub.rescheduleRequest.requestedTime}
                        </p>
                      )}
                    </div>
                  </div>
                  <StatusLabel status={pub.status as DeliverableStatus} />
                </button>
              );
            })}
        </Surface>
      )}

      {/* Publication Detail & Reschedule Modal */}
      <Modal
        open={Boolean(selectedPub)}
        onClose={() => {
          setSelectedPubId(null);
          setShowRescheduleForm(false);
        }}
        title={selectedPub?.title ?? ''}
        subtitle={
          selectedPub
            ? `${selectedPub.channel} · ${selectedPub.campaign} · ${formatDateFull(
                selectedPub.date,
              )} às ${selectedPub.time}`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {selectedPub && (
          <div className="space-y-5">
            {selectedPub.previewImageUrl && (
              <div className="aspect-[16/9] rounded-[16px] overflow-hidden border border-white/[0.08]">
                <MediaFrame
                  src={selectedPub.previewImageUrl}
                  alt={selectedPub.title}
                  fallbackTitle={selectedPub.title}
                  className="w-full h-full"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <StatusLabel status={selectedPub.status} />
              {selectedPub.publishedUrl && (
                <a
                  href={selectedPub.publishedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[13px] font-medium text-[#9FDCE6] hover:text-[#C9EEF5] inline-flex items-center gap-1"
                >
                  <span>Abrir publicação no canal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {isPublicationAtRisk(selectedPub) && (
              <div className="p-3.5 rounded-[14px] bg-amber-500/10 border border-amber-400/25 text-[13px] text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Esta publicação está próxima da data planejada e depende de aprovação final para
                  ser agendada sem atraso.
                </span>
              </div>
            )}

            {selectedPub.caption && (
              <div className="p-4 rounded-[14px] bg-[#1C2129] border border-white/[0.06]">
                <p className="text-[12px] text-[#A3AEBA] mb-1">Legenda planejada</p>
                <p className="text-[14px] text-[#E6E9ED] leading-relaxed">{selectedPub.caption}</p>
              </div>
            )}

            {selectedPub.rescheduleRequest && (
              <div className="p-3.5 rounded-[14px] bg-[#9FDCE6]/10 border border-[#9FDCE6]/25 text-[13px] text-[#E6E9ED] flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#9FDCE6] shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">
                    Alteração solicitada para {formatDateFull(selectedPub.rescheduleRequest.requestedDate)} às{' '}
                    {selectedPub.rescheduleRequest.requestedTime}
                  </p>
                  <p className="text-[#A3AEBA] mt-0.5">
                    Motivo: {selectedPub.rescheduleRequest.reason}
                  </p>
                </div>
              </div>
            )}

            {showRescheduleForm ? (
              <form
                onSubmit={handleSubmitReschedule}
                className="p-4 rounded-[16px] bg-[#1C2129] border border-white/[0.08] space-y-3.5"
              >
                <p className="text-[14px] font-semibold text-[#F2F4F7]">
                  Solicitar nova data de publicação
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <TextInput
                    label="Nova data"
                    type="date"
                    required
                    value={newDate}
                    onValueChange={setNewDate}
                  />
                  <TextInput
                    label="Horário"
                    type="time"
                    required
                    value={newTime}
                    onValueChange={setNewTime}
                  />
                </div>
                <Textarea
                  label="Motivo da alteração"
                  required
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  error={rescheduleError}
                  placeholder="Ex.: Alinhar publicação com o evento presencial da marca."
                />
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setShowRescheduleForm(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Enviar solicitação
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-white/[0.06]">
                {selectedPub.status !== 'published' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canReschedule}
                    leftIcon={<Clock className="w-3.5 h-3.5" />}
                    onClick={() => handleOpenReschedule(selectedPub)}
                  >
                    Solicitar mudança de data
                  </Button>
                )}
                {selectedPub.deliverableId && (
                  <Button
                    variant="primary"
                    size="sm"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={() => {
                      const targetDelId = selectedPub.deliverableId;
                      setSelectedPubId(null);
                      navigateTo('approvals', targetDelId);
                    }}
                  >
                    Abrir peça em Aprovações
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
