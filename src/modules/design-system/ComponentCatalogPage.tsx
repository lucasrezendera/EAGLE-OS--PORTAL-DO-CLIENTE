import React, { useState } from 'react';
import { FolderArchive, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import {
  Avatar,
  EmptyState,
  ErrorBanner,
  MetricSummary,
  ProgressBar,
  RestrictedNotice,
  SkeletonBlock,
  StatusLabel,
  Surface,
} from '../../components/ui/DataDisplay';
import { SegmentedControl, TextInput, ToggleSwitch } from '../../components/ui/Input';
import { maskCpfOrCnpj, maskCurrencyBRL, maskPhoneBR } from '../../utils/masks';
import { validateCpfOrCnpj, validateEmail } from '../../utils/validators';
import { EAGLE_TOKENS } from '../../design-system/tokens';

const SWATCHES = [
  { name: 'Grafite profundo', hex: '#0F1115', usage: 'Canvas principal (60%)' },
  { name: 'Grafite secundário', hex: '#151922', usage: 'Superfícies e barra lateral' },
  { name: 'Grafite elevado', hex: '#1C2129', usage: 'Campos, hover e sobreposições' },
  { name: 'Gelo', hex: '#E6E9ED', usage: 'Texto principal e destaque claro' },
  { name: 'Branco suave', hex: '#F2F4F7', usage: 'Títulos e controles ativos' },
  { name: 'Cinza névoa', hex: '#A3AEBA', usage: 'Metadados e informações secundárias' },
  { name: 'Ciano gelado', hex: '#9FDCE6', usage: 'Acento principal e foco (10%)' },
  { name: 'Ciano claro', hex: '#C9EEF5', usage: 'Hover e destaque sutil' },
];

export function ComponentCatalogPage() {
  const [phone, setPhone] = useState('(11) 98412-6700');
  const [doc, setDoc] = useState('34.812.904/0001-18');
  const [currency, setCurrency] = useState('R$ 12.800,00');
  const [email, setEmail] = useState('invalido@');
  const [tab, setTab] = useState<'padrao' | 'carregando' | 'vazio' | 'erro' | 'restrito'>('padrao');
  const [toggleOn, setToggleOn] = useState(true);

  const emailValidation = validateEmail(email);
  const docValidation = validateCpfOrCnpj(doc);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[26px] font-semibold text-[#F2F4F7]">
          Biblioteca global EAGLE OS (Referência interna)
        </h1>
        <p className="text-[14px] text-[#A3AEBA] mt-1">
          Fonte única de identidade visual, componentes compartilhados, máscaras, validações e estados.
        </p>
      </div>

      {/* Palette Tokens */}
      <Surface className="p-6 space-y-4">
        <h2 className="text-[17px] font-semibold text-[#F2F4F7]">
          Identidade visual centralizada · Tipografia {EAGLE_TOKENS.typography.fontFamily}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {SWATCHES.map((s) => (
            <div
              key={s.hex}
              className="p-3 rounded-[14px] bg-[#1C2129] border border-white/[0.06] space-y-2"
            >
              <div
                className="h-10 rounded-[10px] border border-white/[0.1]"
                style={{ backgroundColor: s.hex }}
              />
              <div>
                <p className="text-[13px] font-semibold text-[#F2F4F7]">{s.name}</p>
                <p className="text-[11px] font-mono text-[#9FDCE6]">{s.hex}</p>
                <p className="text-[11px] text-[#A3AEBA] mt-0.5">{s.usage}</p>
              </div>
            </div>
          ))}
        </div>
      </Surface>

      {/* Actions & Semantic Statuses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Surface className="p-6 space-y-4">
          <h2 className="text-[17px] font-semibold text-[#F2F4F7]">Ações e estados de botão</h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="primary">Ação principal</Button>
            <Button variant="ice">Superfície gelo</Button>
            <Button variant="secondary">Secundário</Button>
            <Button variant="ghost">Discreto</Button>
            <Button variant="danger">Crítico</Button>
            <Button variant="primary" loading>
              Processando
            </Button>
            <Button variant="secondary" disabled>
              Indisponível
            </Button>
          </div>
          <div className="pt-3 border-t border-white/[0.06]">
            <ToggleSwitch
              checked={toggleOn}
              onChange={setToggleOn}
              label="Interruptor reutilizável"
              description="Padrão compartilhado com foco visível por teclado"
            />
          </div>
        </Surface>

        <Surface className="p-6 space-y-4">
          <h2 className="text-[17px] font-semibold text-[#F2F4F7]">
            Exibição de status (ícone + texto, sem depender só de cor)
          </h2>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            <StatusLabel status="waiting_approval" />
            <StatusLabel status="adjustment_requested" />
            <StatusLabel status="in_production" />
            <StatusLabel status="approved" />
            <StatusLabel status="scheduled" />
            <StatusLabel status="published" />
            <StatusLabel status="overdue" />
            <StatusLabel status="awaiting_confirmation" />
            <StatusLabel status="paid" />
          </div>
          <div className="flex items-center gap-3 pt-2 border-t border-white/[0.06]">
            <Avatar initials="HV" tone="cyan" />
            <Avatar initials="MD" tone="ice" />
            <Avatar initials="RM" />
            <div className="flex-1">
              <ProgressBar value={72} label="Barra de progresso tabular" />
            </div>
          </div>
        </Surface>
      </div>

      {/* Masks & Validations Interactive Sandbox */}
      <Surface className="p-6 space-y-4">
        <h2 className="text-[17px] font-semibold text-[#F2F4F7]">
          Máscaras e validações centralizadas
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <TextInput
            label="Celular BR (máscara)"
            value={phone}
            maskFn={maskPhoneBR}
            onValueChange={setPhone}
          />
          <TextInput
            label="CPF ou CNPJ (máscara + validação)"
            value={doc}
            maskFn={maskCpfOrCnpj}
            onValueChange={setDoc}
            error={docValidation.message}
          />
          <TextInput
            label="Moeda BRL (máscara)"
            value={currency}
            maskFn={maskCurrencyBRL}
            onValueChange={setCurrency}
          />
          <TextInput
            label="E-mail (erro demonstrativo)"
            value={email}
            onValueChange={setEmail}
            error={emailValidation.message}
          />
        </div>
        <TextInput
          label="Campo somente leitura"
          value="EAGLE Digital House · CNPJ 29.440.112/0001-40"
          readOnly
        />
      </Surface>

      {/* Feedback States Showcase */}
      <Surface className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold text-[#F2F4F7]">
            Estados globais de tela e feedback
          </h2>
          <SegmentedControl
            ariaLabel="Visualizar estados de componente"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'padrao', label: 'Sucesso / Métricas' },
              { value: 'carregando', label: 'Carregando' },
              { value: 'vazio', label: 'Vazio' },
              { value: 'erro', label: 'Erro' },
              { value: 'restrito', label: 'Acesso restrito' },
            ]}
          />
        </div>

        {tab === 'padrao' && (
          <div className="grid sm:grid-cols-3 gap-4">
            <MetricSummary featured label="Métrica em destaque" value="42" delta={{ text: '+23,5%', positive: true }} helper="Contraste gelo sobre grafite" />
            <MetricSummary label="Métrica padrão" value="R$ 12.800,00" helper="Numerais tabulares alinhados" />
            <div className="p-5 rounded-[20px] bg-emerald-500/8 border border-emerald-400/25 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-[14px] font-semibold text-emerald-100">Confirmação de sucesso</p>
                <p className="text-[13px] text-emerald-200/80 mt-0.5">
                  Ação registrada com orientação clara sobre o próximo passo.
                </p>
              </div>
            </div>
          </div>
        )}
        {tab === 'carregando' && <SkeletonBlock rows={3} />}
        {tab === 'vazio' && (
          <EmptyState
            icon={<FolderArchive className="w-5 h-5" />}
            title="Nenhum registro disponível"
            description="Quando novos itens forem adicionados a esta área, eles aparecerão organizados aqui."
            actionLabel="Criar primeiro item"
            onAction={() => setTab('padrao')}
          />
        )}
        {tab === 'erro' && (
          <ErrorBanner
            title="Falha temporária de comunicação"
            description="Seus dados preenchidos foram preservados. Tente novamente em instantes."
            onRetry={() => setTab('padrao')}
          />
        )}
        {tab === 'restrito' && (
          <RestrictedNotice
            title="Acesso indisponível para este perfil"
            description="As permissões protegem os dados e ações no núcleo da aplicação, não apenas na interface."
          />
        )}
      </Surface>
    </div>
  );
}
