import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  BrandResults,
  ChannelResult,
  GoalProgressItem,
  PerformancePoint,
} from '../../../shared/types/domain';
import { Button, Modal, Select, TextInput, Textarea } from '../../../shared/ui';

export interface ResultsEditorModalProps {
  open: boolean;
  brandName: string;
  initialResults: BrandResults | null;
  onClose: () => void;
  onSave: (
    payload: Omit<BrandResults, 'brandId' | 'lastUpdatedAt'>,
  ) => Promise<{ ok: boolean; error?: string }>;
}

function num(val: string, fallback = 0): number {
  const parsed = Number(val.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function ResultsEditorModal({
  open,
  brandName,
  initialResults,
  onClose,
  onSave,
}: ResultsEditorModalProps) {
  const [periodLabel, setPeriodLabel] = useState('Ciclo atual');
  const [leadsVal, setLeadsVal] = useState('0');
  const [leadsTarget, setLeadsTarget] = useState('100');
  const [leadsDelta, setLeadsDelta] = useState('0');
  const [reachVal, setReachVal] = useState('0');
  const [reachDelta, setReachDelta] = useState('0');
  const [investVal, setInvestVal] = useState('0');
  const [roasVal, setRoasVal] = useState('0');
  const [cplVal, setCplVal] = useState('0');
  const [cplDelta, setCplDelta] = useState('0');
  const [summary, setSummary] = useState('');
  const [nextActionsText, setNextActionsText] = useState('');

  const [timeline, setTimeline] = useState<PerformancePoint[]>([]);
  const [channels, setChannels] = useState<ChannelResult[]>([]);
  const [goals, setGoals] = useState<GoalProgressItem[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (!open) return;
    setError(undefined);
    if (initialResults) {
      setPeriodLabel(initialResults.periodLabel);
      setLeadsVal(String(initialResults.kpis.qualifiedLeads.value));
      setLeadsTarget(String(initialResults.kpis.qualifiedLeads.target));
      setLeadsDelta(String(initialResults.kpis.qualifiedLeads.delta));
      setReachVal(String(initialResults.kpis.organicReach.value));
      setReachDelta(String(initialResults.kpis.organicReach.delta));
      setInvestVal(String(initialResults.kpis.paidInvestment.value));
      setRoasVal(String(initialResults.kpis.paidInvestment.roas));
      setCplVal(String(initialResults.kpis.avgCpl.value));
      setCplDelta(String(initialResults.kpis.avgCpl.delta));
      setSummary(initialResults.agencyAnalysis.summary);
      setNextActionsText(initialResults.agencyAnalysis.nextActions.join('\n'));
      setTimeline(initialResults.timeline);
      setChannels(initialResults.channels);
      setGoals(initialResults.goals);
    } else {
      const now = new Date();
      const monthNames = [
        'Jan',
        'Fev',
        'Mar',
        'Abr',
        'Mai',
        'Jun',
        'Jul',
        'Ago',
        'Set',
        'Out',
        'Nov',
        'Dez',
      ];
      setPeriodLabel(`${monthNames[now.getMonth()]} ${now.getFullYear()}`);
      setLeadsVal('0');
      setLeadsTarget('100');
      setLeadsDelta('0');
      setReachVal('0');
      setReachDelta('0');
      setInvestVal('0');
      setRoasVal('0');
      setCplVal('0');
      setCplDelta('0');
      setSummary('');
      setNextActionsText('');
      setTimeline([]);
      setChannels([]);
      setGoals([]);
    }
  }, [open, initialResults]);

  const addTimelinePoint = () => {
    setTimeline((prev) => [
      ...prev,
      {
        label: `Mês ${prev.length + 1}`,
        currentLeads: 0,
        previousLeads: 0,
        organicReach: 0,
        paidReach: 0,
        investment: 0,
      },
    ]);
  };

  const addChannel = () => {
    setChannels((prev) => [
      ...prev,
      {
        id: `ch-${Date.now()}-${prev.length}`,
        channel: 'Instagram',
        origin: 'organic',
        impressions: 0,
        clicks: 0,
        leads: 0,
        conversionRate: 0,
        deltaPercent: 0,
      },
    ]);
  };

  const addGoal = () => {
    setGoals((prev) => [
      ...prev,
      {
        id: `goal-${Date.now()}-${prev.length}`,
        label: 'Meta de leads',
        current: 0,
        target: 100,
        unit: 'leads',
        status: 'on_track',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!periodLabel.trim()) {
      setError('Informe o período de referência.');
      return;
    }
    setSubmitting(true);
    try {
      const nextActions = nextActionsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const res = await onSave({
        periodLabel: periodLabel.trim(),
        kpis: {
          qualifiedLeads: {
            value: num(leadsVal),
            target: Math.max(1, num(leadsTarget, 1)),
            delta: num(leadsDelta),
          },
          organicReach: {
            value: num(reachVal),
            delta: num(reachDelta),
          },
          paidInvestment: {
            value: num(investVal),
            delta: 0,
            roas: num(roasVal),
          },
          avgCpl: {
            value: num(cplVal),
            delta: num(cplDelta),
          },
        },
        timeline,
        channels,
        goals,
        topContent: initialResults?.topContent ?? [],
        agencyAnalysis: {
          summary: summary.trim() || 'Análise de desempenho atualizada pela gestão da conta.',
          learnings: initialResults?.agencyAnalysis.learnings ?? [],
          nextActions,
        },
        unavailableMetrics: initialResults?.unavailableMetrics ?? [],
        reports: initialResults?.reports ?? [],
      });
      if (!res.ok) {
        setError(res.error ?? 'Erro ao salvar indicadores.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Configurar indicadores de performance"
      subtitle={`Painel de resultados de ${brandName}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
        <TextInput
          label="Período de referência"
          value={periodLabel}
          onChange={(e) => setPeriodLabel(e.target.value)}
          placeholder="Ex.: Dez 2026"
          error={error}
          required
        />

        {/* KPIs */}
        <div className="space-y-3 p-4 rounded-2xl bg-elevated/50 border border-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-accent">
              Indicadores principais
            </p>
            <span className="text-[11px] text-ink-secondary">
              Edição manual (integrações Meta/Google/GA4/IG não conectadas)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <TextInput label="Leads qualificados" value={leadsVal} onChange={(e) => setLeadsVal(e.target.value)} />
            <TextInput label="Meta de leads" value={leadsTarget} onChange={(e) => setLeadsTarget(e.target.value)} />
            <TextInput label="Variação leads (%)" value={leadsDelta} onChange={(e) => setLeadsDelta(e.target.value)} />
            <TextInput label="Alcance total" value={reachVal} onChange={(e) => setReachVal(e.target.value)} />
            <TextInput label="Variação alcance (%)" value={reachDelta} onChange={(e) => setReachDelta(e.target.value)} />
            <TextInput label="Investimento mídia (R$)" value={investVal} onChange={(e) => setInvestVal(e.target.value)} />
            <TextInput label="ROAS (x)" value={roasVal} onChange={(e) => setRoasVal(e.target.value)} />
            <TextInput label="CPL médio (R$)" value={cplVal} onChange={(e) => setCplVal(e.target.value)} />
            <TextInput label="Variação CPL (%)" value={cplDelta} onChange={(e) => setCplDelta(e.target.value)} />
          </div>
        </div>

        {/* Agency analysis */}
        <div className="space-y-3">
          <Textarea
            label="Leitura estratégica do período"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Resuma os principais vetores de crescimento e aprendizados do mês..."
            rows={2}
          />
          <Textarea
            label="Próximos passos (um por linha)"
            value={nextActionsText}
            onChange={(e) => setNextActionsText(e.target.value)}
            placeholder="Escalar campanha de fundo de funil&#10;Testar novos criativos em Reels"
            rows={2}
          />
        </div>

        {/* Timeline points */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink-strong">
              Série histórica ({timeline.length})
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addTimelinePoint}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Adicionar mês
            </Button>
          </div>
          {timeline.map((pt, idx) => (
            <div
              key={idx}
              className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-2.5 rounded-xl bg-canvas border border-white/[0.06] items-end"
            >
              <TextInput
                label="Mês"
                value={pt.label}
                onChange={(e) =>
                  setTimeline((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                  )
                }
              />
              <TextInput
                label="Leads"
                value={String(pt.currentLeads)}
                onChange={(e) =>
                  setTimeline((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, currentLeads: num(e.target.value) } : item,
                    ),
                  )
                }
              />
              <TextInput
                label="Leads ant."
                value={String(pt.previousLeads)}
                onChange={(e) =>
                  setTimeline((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, previousLeads: num(e.target.value) } : item,
                    ),
                  )
                }
              />
              <TextInput
                label="Alcance total"
                value={String(pt.organicReach)}
                onChange={(e) =>
                  setTimeline((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, organicReach: num(e.target.value) } : item,
                    ),
                  )
                }
              />
              <div className="flex justify-end pb-1">
                <button
                  type="button"
                  onClick={() => setTimeline((prev) => prev.filter((_, i) => i !== idx))}
                  className="w-8 h-8 rounded-full hover:bg-status-danger/10 text-ink-secondary hover:text-status-danger inline-flex items-center justify-center cursor-pointer"
                  aria-label="Remover ponto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Channels */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink-strong">
              Canais ({channels.length})
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addChannel}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Adicionar canal
            </Button>
          </div>
          {channels.map((ch, idx) => (
            <div
              key={ch.id}
              className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-2.5 rounded-xl bg-canvas border border-white/[0.06] items-end"
            >
              <TextInput
                label="Canal"
                value={ch.channel}
                onChange={(e) =>
                  setChannels((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, channel: e.target.value } : item)),
                  )
                }
              />
              <Select
                label="Origem"
                value={ch.origin}
                onChange={(e) =>
                  setChannels((prev) =>
                    prev.map((item, i) =>
                      i === idx
                        ? { ...item, origin: e.target.value as 'organic' | 'paid' }
                        : item,
                    ),
                  )
                }
                options={[
                  { value: 'organic', label: 'Orgânico' },
                  { value: 'paid', label: 'Mídia paga' },
                ]}
              />
              <TextInput
                label="Alcance"
                value={String(ch.impressions)}
                onChange={(e) =>
                  setChannels((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, impressions: num(e.target.value) } : item,
                    ),
                  )
                }
              />
              <TextInput
                label="Leads"
                value={String(ch.leads)}
                onChange={(e) =>
                  setChannels((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, leads: num(e.target.value) } : item,
                    ),
                  )
                }
              />
              <TextInput
                label="Conv. (%)"
                value={String(ch.conversionRate)}
                onChange={(e) =>
                  setChannels((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, conversionRate: num(e.target.value) } : item,
                    ),
                  )
                }
              />
              <div className="flex justify-end pb-1">
                <button
                  type="button"
                  onClick={() => setChannels((prev) => prev.filter((_, i) => i !== idx))}
                  className="w-8 h-8 rounded-full hover:bg-status-danger/10 text-ink-secondary hover:text-status-danger inline-flex items-center justify-center cursor-pointer"
                  aria-label="Remover canal"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Goals */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink-strong">
              Metas do ciclo ({goals.length})
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addGoal}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Adicionar meta
            </Button>
          </div>
          {goals.map((g, idx) => (
            <div
              key={g.id}
              className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-2.5 rounded-xl bg-canvas border border-white/[0.06] items-end"
            >
              <TextInput
                label="Meta"
                value={g.label}
                onChange={(e) =>
                  setGoals((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                  )
                }
              />
              <TextInput
                label="Atual"
                value={String(g.current)}
                onChange={(e) =>
                  setGoals((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, current: num(e.target.value) } : item,
                    ),
                  )
                }
              />
              <TextInput
                label="Alvo"
                value={String(g.target)}
                onChange={(e) =>
                  setGoals((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, target: Math.max(1, num(e.target.value, 1)) } : item,
                    ),
                  )
                }
              />
              <TextInput
                label="Unidade"
                value={g.unit}
                onChange={(e) =>
                  setGoals((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, unit: e.target.value } : item)),
                  )
                }
              />
              <div className="flex justify-end pb-1">
                <button
                  type="button"
                  onClick={() => setGoals((prev) => prev.filter((_, i) => i !== idx))}
                  className="w-8 h-8 rounded-full hover:bg-status-danger/10 text-ink-secondary hover:text-status-danger inline-flex items-center justify-center cursor-pointer"
                  aria-label="Remover meta"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-2 sticky bottom-0 bg-surface py-2 border-t border-white/[0.06]">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            Salvar indicadores
          </Button>
        </div>
      </form>
    </Modal>
  );
}
