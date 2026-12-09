import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { EAGLE_TOKEN_SWATCHES } from '../../shared/styles/tokens';
import {
  Avatar,
  Button,
  ConfirmDialog,
  DataTable,
  DateInput,
  MetricSummary,
  ProgressBar,
  SearchInput,
  SegmentedControl,
  Select,
  StatusIndicator,
  Surface,
  TextInput,
  ToggleSwitch,
} from '../../shared/ui';

export function ComponentCatalogPage() {
  const [segment, setSegment] = useState<'a' | 'b'>('a');
  const [toggle, setToggle] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [query, setQuery] = useState('');

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
          Sistema de Design EAGLE OS
        </h1>
      </div>

      {/* Semantic Tokens */}
      <Surface padding="lg" className="space-y-4">
        <h2 className="text-[17px] font-semibold text-ink-strong">Tokens visuais (tokens.css)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {EAGLE_TOKEN_SWATCHES.map((token) => (
            <div key={token.cssVar} className="p-3.5 rounded-2xl bg-elevated space-y-2">
              <div
                className="h-12 rounded-xl border border-white/[0.1]"
                style={{ backgroundColor: `var(${token.cssVar})` }}
              />
              <div>
                <p className="text-[13px] font-semibold text-ink-strong">{token.name}</p>
                <p className="text-[11px] font-mono text-accent">
                  {token.cssVar} ({token.hexReference})
                </p>
                <p className="text-[11px] text-ink-secondary mt-0.5">{token.usage}</p>
              </div>
            </div>
          ))}
        </div>
      </Surface>

      {/* Interactive Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Surface padding="lg" className="space-y-4">
          <h2 className="text-[17px] font-semibold text-ink-strong">Botões, seletores e diálogos</h2>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary">Primário</Button>
            <Button variant="secondary">Secundário</Button>
            <Button variant="outline">Contorno</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger" onClick={() => setConfirmOpen(true)}>
              Confirmar ação
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <SegmentedControl
              ariaLabel="Exemplo de controle segmentado"
              value={segment}
              onChange={setSegment}
              options={[
                { value: 'a', label: 'Aba A', count: 3 },
                { value: 'b', label: 'Aba B', count: 1 },
              ]}
            />
            <StatusIndicator
              descriptor={{
                label: 'Operação confirmada',
                tone: 'success',
                icon: <CheckCircle2 className="w-3.5 h-3.5" />,
              }}
            />
          </div>
          <ToggleSwitch
            checked={toggle}
            onChange={setToggle}
            label="Alternador acessível"
            description="Respeita prefers-reduced-motion e navegação por teclado."
          />
        </Surface>

        <Surface padding="lg" className="space-y-4">
          <h2 className="text-[17px] font-semibold text-ink-strong">Entradas e métricas</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput label="Campo de texto" placeholder="Ex.: Vértice Arquitetura" />
            <DateInput label="Data" defaultValue="2026-12-06" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Buscar no catálogo..." />
            <Select
              aria-label="Seleção de exemplo"
              options={[
                { value: '1', label: 'Retainer Growth' },
                { value: '2', label: 'Performance Full' },
              ]}
            />
          </div>
          <div className="flex items-center gap-4 pt-2">
            <Avatar name="Helena Vasconcelos" tone="client" />
            <Avatar name="Marina Duarte" tone="agency" />
            <ProgressBar value={74} label="Progresso de exemplo" showValue />
          </div>
        </Surface>
      </div>

      {/* DataTable with Pagination */}
      <Surface padding="none" className="overflow-hidden">
        <div className="p-5 border-b border-white/[0.06] flex items-center justify-between">
          <MetricSummary label="Componentes globais ativos" value="22" caption="Todos conectados aos tokens CSS" />
        </div>
        <DataTable
          rows={[
            { id: '1', name: 'Modal / SideDrawer', feature: 'Focus trap, Escape e restauração de foco' },
            { id: '2', name: 'DataTable', feature: 'Ordenação, paginação, loading e erro' },
            { id: '3', name: 'DropdownMenu', feature: 'Fechamento por clique externo e Escape' },
            { id: '4', name: 'StatusIndicator', feature: 'Desacoplado de dicionários de domínio' },
          ]}
          rowKey={(r) => r.id}
          pageSize={3}
          columns={[
            { key: 'name', label: 'Componente', sortable: true, sortValue: (r) => r.name, render: (r) => r.name },
            { key: 'feature', label: 'Capacidade', render: (r) => r.feature },
          ]}
        />
      </Surface>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => setConfirmOpen(false)}
        title="Diálogo com foco contido"
        description="Pressione Tab ou Escape para testar a retenção de foco e a restauração ao fechar."
      />
    </div>
  );
}
