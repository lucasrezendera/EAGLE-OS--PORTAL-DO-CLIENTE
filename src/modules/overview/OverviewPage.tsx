import { useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Briefcase,
  CalendarDays,
  CalendarRange,
  Check,
  CheckSquare,
  Clock,
  Compass,
  Eye,
  FileBarChart2,
  FolderOpen,
  Inbox,
  Layers,
  MessageSquare,
  Plus,
  Receipt,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  formatDateShort,
  formatNumberBR,
  formatPercent,
} from '../../shared/formatters';
import { PerformanceChart, StatusIndicator, Surface } from '../../shared/ui';
import {
  useApprovalsModule,
  useCalendarModule,
  useFinancialModule,
  useNavigation,
  useProjectsModule,
  useResultsModule,
  useSession,
} from '../../app/providers';
import { getDeliverableStatusDescriptor } from '../approvals/status';
import { computeFinancialSummary } from '../financial/rules';

function formatCurrencySplit(amount: number): { main: string; cents: string } {
  const formatted = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  const [integerPart, decimalPart = '00'] = formatted.split(',');
  return { main: `R$ ${integerPart}`, cents: `,${decimalPart}` };
}

export function OverviewPage() {
  const { currentUser, activeBrand } = useSession();
  const { navigateTo } = useNavigation();
  const { projects } = useProjectsModule();
  const { deliverables, counts } = useApprovalsModule();
  const { publications } = useCalendarModule();
  const { results } = useResultsModule();
  const { canViewFinancial, invoices } = useFinancialModule();

  const [rightTab, setRightTab] = useState<'pending' | 'schedule'>('pending');

  const firstName = currentUser.name.split(' ')[0];
  const activeProjects = projects.filter((p) => !p.archived);
  const waitingDeliverables = deliverables.filter((d) => d.status === 'waiting_approval');
  const featuredDeliverable = waitingDeliverables[0] ?? deliverables[0];
  const featuredVersion = featuredDeliverable
    ? featuredDeliverable.versions.find(
        (v) => v.versionNumber === featuredDeliverable.currentVersion,
      ) ?? featuredDeliverable.versions[featuredDeliverable.versions.length - 1]
    : undefined;

  const clientRequests = activeProjects.flatMap((p) =>
    p.clientRequirements
      .filter((r) => r.status === 'pending')
      .map((r) => ({ ...r, projectId: p.id, projectName: p.name })),
  );

  const attentionDeliverables = deliverables.filter(
    (d) => d.status === 'waiting_approval' || d.status === 'adjustment_requested',
  );
  const pendingCount = attentionDeliverables.length + clientRequests.length;
  const upcomingPublications = publications.filter((p) => p.status !== 'published').slice(0, 5);

  const financialSummary = computeFinancialSummary(invoices);
  const nextOpenInvoice = invoices.find((i) => i.status === 'open' || i.status === 'overdue');
  const displayedAmount = nextOpenInvoice ? nextOpenInvoice.amount : financialSummary.openTotal;
  const currencyParts = formatCurrencySplit(displayedAmount);
  const latestInvoiceWithNfse = invoices.find((i) => Boolean(i.fiscalNote?.number));

  const cycleProgress =
    activeProjects.length > 0
      ? Math.round(
          activeProjects.reduce((sum, p) => sum + p.progress, 0) / activeProjects.length,
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Editorial Greeting Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[40px] font-light text-ink-strong tracking-tight leading-none">
          Olá, {firstName}
        </h1>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            aria-label="Abrir calendário"
            onClick={() => navigateTo('calendar')}
            className="w-10 h-10 rounded-full border border-white/[0.08] bg-surface hover:bg-elevated inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors"
          >
            <CalendarDays className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Abrir conversas"
            onClick={() => navigateTo('conversations')}
            className="w-10 h-10 rounded-full border border-white/[0.08] bg-surface hover:bg-elevated inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => navigateTo('results')}
            className="h-10 px-4 rounded-full border border-white/[0.08] bg-surface hover:bg-elevated text-[13px] text-ink-primary inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <CalendarRange className="w-3.5 h-3.5 text-ink-secondary" />
            <span>{results?.periodLabel || 'Resultados'}</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('conversations')}
            className="h-10 px-5 rounded-full bg-accent hover:bg-accent-hover text-ink-on-accent text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nova conversa</span>
          </button>
        </div>
      </div>

      {/* Signature 3-Column Bento Dashboard (container-aware when pushed by side panels) */}
      <div className="grid grid-cols-1 @[760px]:grid-cols-12 gap-5 items-stretch">
        {/* LEFT RAIL: Operational Balance, Quick Circular Shortcuts, Cycle Slider, Mini KPIs */}
        <Surface padding="lg" className="@[760px]:col-span-5 @[1100px]:col-span-3 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-2">
                <p className="text-[13px] text-ink-secondary inline-flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-accent" />
                  <span>{canViewFinancial ? 'Financeiro em aberto' : 'Entregas aguardando você'}</span>
                </p>
                {canViewFinancial ? (
                  <p className="text-[32px] font-light text-ink-strong tracking-tight tabular-nums leading-none">
                    {currencyParts.main}
                    <span className="text-[19px] text-ink-secondary">{currencyParts.cents}</span>
                  </p>
                ) : (
                  <p className="text-[36px] font-light text-ink-strong tracking-tight tabular-nums leading-none">
                    {counts.waitingApproval}
                    <span className="text-[15px] text-ink-secondary ml-2">peças</span>
                  </p>
                )}
              </div>

              <button
                type="button"
                aria-label={canViewFinancial ? 'Ir para financeiro' : 'Ir para aprovações'}
                onClick={() => navigateTo(canViewFinancial ? 'financial' : 'approvals')}
                className="w-8 h-8 rounded-full hover:bg-white/[0.06] inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            {/* 4 Circular Quick Actions */}
            <div className="grid grid-cols-4 gap-2.5">
              {[
                { label: 'Aprovações', icon: CheckSquare, section: 'approvals' as const },
                { label: 'Arquivos', icon: FolderOpen, section: 'files' as const },
                { label: 'Resultados', icon: TrendingUp, section: 'results' as const },
                {
                  label: canViewFinancial ? 'Financeiro' : 'Projetos',
                  icon: Receipt,
                  section: canViewFinancial ? ('financial' as const) : ('projects' as const),
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.label}
                    type="button"
                    aria-label={action.label}
                    title={action.label}
                    onClick={() => navigateTo(action.section)}
                    className="aspect-square rounded-full bg-elevated/80 hover:bg-elevated border border-white/[0.06] hover:border-accent/35 inline-flex items-center justify-center text-ink-primary hover:text-accent transition-colors cursor-pointer"
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>

            {/* Cycle Progress with Cyan Knob */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="text-ink-secondary">Entregas do ciclo</span>
                <span className="font-medium text-ink-strong tabular-nums">{cycleProgress}%</span>
              </div>
              <div className="h-3 rounded-full bg-canvas border border-white/[0.06] p-0.5 flex items-center">
                <div
                  className="h-full rounded-full bg-accent flex items-center justify-end pr-0.5 transition-all duration-500"
                  style={{ width: `${Math.max(12, cycleProgress)}%` }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-canvas" />
                </div>
              </div>
              <p className="text-[11.5px] text-ink-secondary">
                {counts.waitingApproval} aguardando você · {counts.inAgencyAdjustment} em ajuste na
                agência
              </p>
            </div>
          </div>

          {/* Mini KPIs + Brand Footer */}
          <div className="space-y-4">
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => navigateTo('results')}
                className="w-full flex items-center justify-between gap-3 p-3.5 rounded-[18px] bg-canvas/80 hover:bg-elevated border border-white/[0.05] transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-elevated text-accent inline-flex items-center justify-center shrink-0">
                    <Target className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-ink-strong tabular-nums">
                      {results ? formatNumberBR(results.kpis.qualifiedLeads.value) : '—'}
                    </p>
                    <p className="text-[11px] text-ink-secondary">Leads</p>
                  </div>
                </div>
                <span className="text-[12px] font-medium text-accent tabular-nums">
                  {results ? formatPercent(results.kpis.qualifiedLeads.delta, true) : 'Configurar'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigateTo('results')}
                className="w-full flex items-center justify-between gap-3 p-3.5 rounded-[18px] bg-canvas/80 hover:bg-elevated border border-white/[0.05] transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-elevated text-accent inline-flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-ink-strong tabular-nums">
                      {results ? formatNumberBR(results.kpis.organicReach.value) : '—'}
                    </p>
                    <p className="text-[11px] text-ink-secondary">Alcance total</p>
                  </div>
                </div>
                <span className="text-[12px] font-medium text-accent tabular-nums">
                  {results ? formatPercent(results.kpis.organicReach.delta, true) : 'Configurar'}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 text-[10.5px] tracking-[0.12em] uppercase text-ink-secondary">
              <span className="truncate">{activeBrand.name}</span>
              <span>EAGLE OS</span>
            </div>
          </div>
        </Surface>

        {/* CENTER COLUMN: Projects Stack + Featured Media Approval Card + Performance Chart */}
        <div className="@[760px]:col-span-7 @[1100px]:col-span-5 flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
            {/* Projects Compact Card */}
            <Surface padding="md" className="sm:col-span-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-normal text-ink-strong inline-flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-accent" />
                  <span>Projetos</span>
                </h2>
                <button
                  type="button"
                  aria-label="Ver todos os projetos"
                  onClick={() => navigateTo('projects')}
                  className="w-7 h-7 rounded-full hover:bg-white/[0.06] inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                {activeProjects.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => navigateTo('projects')}
                    className="w-full p-4 rounded-[18px] bg-canvas/90 hover:bg-elevated border border-dashed border-white/[0.12] text-left transition-colors cursor-pointer space-y-1.5"
                  >
                    <p className="text-[13px] font-medium text-ink-strong">
                      Criar primeiro projeto
                    </p>
                    <p className="text-[11.5px] text-ink-secondary">
                      Estruture etapas, prazos e entregas da sua marca.
                    </p>
                  </button>
                ) : (
                  activeProjects.slice(0, 2).map((project, idx) => {
                    const isHighlight = idx === 1;
                    const ProjectIcon = idx === 0 ? Compass : Layers;
                    return (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => navigateTo('projects', project.id)}
                        className={`w-full flex items-center justify-between gap-2.5 p-3 rounded-[18px] text-left transition-colors cursor-pointer ${
                          isHighlight
                            ? 'bg-accent text-ink-on-accent hover:bg-accent-hover'
                            : 'bg-canvas/90 text-ink-strong hover:bg-elevated border border-white/[0.05]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 ${
                              isHighlight
                                ? 'bg-canvas text-accent'
                                : 'bg-elevated text-accent'
                            }`}
                          >
                            <ProjectIcon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-medium truncate">{project.name}</p>
                            <p
                              className={`text-[11px] ${
                                isHighlight ? 'text-ink-on-accent/70' : 'text-ink-secondary'
                              }`}
                            >
                              {formatDateShort(project.dueDate)}
                            </p>
                          </div>
                        </div>
                        <span className="text-[12.5px] font-semibold tabular-nums shrink-0">
                          {project.progress}%
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </Surface>

            {/* Featured Deliverable Photographic Card */}
            {featuredDeliverable && featuredVersion ? (
              <div className="media-dark-surface sm:col-span-6 relative min-h-[250px] rounded-[26px] overflow-hidden bg-surface border border-white/[0.08] flex flex-col justify-between p-4 group">
                {featuredVersion.slides[0]?.imageUrl && (
                  <img
                    src={featuredVersion.slides[0].imageUrl}
                    alt={featuredDeliverable.title}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-b from-canvas/45 via-canvas/15 to-canvas/90"
                />

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-canvas/70 backdrop-blur-md text-[11.5px] font-medium text-ink-strong border border-white/[0.1]">
                    v{featuredDeliverable.currentVersion} · {featuredDeliverable.channel}
                  </span>
                  <button
                    type="button"
                    aria-label="Abrir estúdio de aprovação"
                    onClick={() => navigateTo('approvals', featuredDeliverable.id)}
                    className="w-9 h-9 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 inline-flex items-center justify-center transition-opacity cursor-pointer"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative z-10 space-y-3">
                  <p className="text-[15px] font-medium text-ink-strong leading-snug line-clamp-2">
                    {featuredDeliverable.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigateTo('approvals', featuredDeliverable.id)}
                      className="h-9 px-3 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Aprovar v{featuredDeliverable.currentVersion}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('approvals', featuredDeliverable.id)}
                      className="h-9 px-3 rounded-full bg-canvas/65 backdrop-blur-md hover:bg-canvas/85 text-ink-strong border border-white/[0.12] text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span>Avaliar</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <Surface
                padding="md"
                className="sm:col-span-6 min-h-[220px] flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink-strong inline-flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-accent" />
                    <span>Aprovações</span>
                  </span>
                  <button
                    type="button"
                    aria-label="Ir para aprovações"
                    onClick={() => navigateTo('approvals')}
                    className="w-7 h-7 rounded-full hover:bg-white/[0.06] inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[14px] font-medium text-ink-strong">
                    Nenhuma peça pendente
                  </p>
                  <p className="text-[12px] text-ink-secondary leading-relaxed">
                    Envie criativos, vídeos ou textos para aprovação com marcação visual e histórico de versões.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('approvals')}
                  className="h-9 px-4 rounded-full bg-elevated hover:bg-accent hover:text-ink-on-accent text-[12.5px] font-medium text-ink-strong inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova entrega</span>
                </button>
              </Surface>
            )}
          </div>

          {/* Performance Card */}
          <Surface padding="md" className="flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-normal text-ink-strong inline-flex items-center gap-2">
                <Activity className="w-4 h-4 text-accent" />
                <span>Performance</span>
              </h2>
              <button
                type="button"
                aria-label="Abrir relatório de resultados"
                onClick={() => navigateTo('results')}
                className="w-7 h-7 rounded-full hover:bg-white/[0.06] inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            {results && results.timeline.length > 0 ? (
              <PerformanceChart data={results.timeline} metric="leads" showComparison compact />
            ) : (
              <div className="flex-1 min-h-[140px] flex flex-col items-center justify-center text-center gap-2 px-4">
                <p className="text-[13px] font-medium text-ink-strong">
                  Indicadores ainda não cadastrados
                </p>
                <p className="text-[12px] text-ink-secondary max-w-xs">
                  Registre leads, alcance e investimento na aba Resultados para acompanhar a curva de performance.
                </p>
              </div>
            )}
          </Surface>
        </div>

        {/* RIGHT COLUMN: 3 Iconic Action Tiles + Pendências / Agenda List */}
        <div className="@[760px]:col-span-12 @[1100px]:col-span-4 flex flex-col gap-5">
          {/* 3 Color-Coded Tiles */}
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => navigateTo('approvals')}
              className="rounded-[24px] bg-accent hover:bg-accent-hover text-ink-on-accent p-4 flex flex-col justify-between gap-5 text-left transition-colors cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-canvas text-ink-strong text-[12px] font-semibold tabular-nums inline-flex items-center justify-center">
                {counts.waitingApproval}
              </span>
              <div>
                <p className="text-[14px] font-medium leading-tight">Aprovar</p>
                <p className="text-[11.5px] text-ink-on-accent/70 mt-0.5">
                  {counts.waitingApproval} {counts.waitingApproval === 1 ? 'peça' : 'peças'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateTo(canViewFinancial ? 'financial' : 'files')}
              className="rounded-[24px] bg-contrast hover:opacity-90 text-ink-on-accent p-4 flex flex-col justify-between gap-5 text-left transition-opacity cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-canvas text-ink-strong inline-flex items-center justify-center">
                {canViewFinancial ? (
                  <Receipt className="w-3.5 h-3.5" />
                ) : (
                  <FolderOpen className="w-3.5 h-3.5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-medium leading-tight">
                  {canViewFinancial ? 'NF-e' : 'Acervo'}
                </p>
                <p className="text-[11px] text-ink-on-accent/65 mt-0.5 truncate">
                  {canViewFinancial
                    ? latestInvoiceWithNfse?.fiscalNote?.number ?? 'Emitidas'
                    : 'Arquivos finais'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('results')}
              className="rounded-[24px] bg-surface hover:bg-elevated border border-white/[0.06] text-ink-strong p-4 flex flex-col justify-between gap-5 text-left transition-colors cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-canvas text-ink-strong inline-flex items-center justify-center">
                <FileBarChart2 className="w-3.5 h-3.5 text-accent" />
              </span>
              <div>
                <p className="text-[14px] font-medium leading-tight">Relatório</p>
                <p className="text-[11.5px] text-ink-secondary mt-0.5 truncate">
                  {results?.reports[0]?.periodLabel || 'Publicar'}
                </p>
              </div>
            </button>
          </div>

          {/* Pendências / Agenda Feed Card */}
          <Surface padding="md" className="flex-1 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-canvas border border-white/[0.06] shrink-0">
                <button
                  type="button"
                  onClick={() => setRightTab('pending')}
                  className={`h-8 px-3 rounded-full text-[12.5px] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    rightTab === 'pending'
                      ? 'bg-contrast text-ink-on-accent font-medium'
                      : 'text-ink-secondary hover:text-ink-strong'
                  }`}
                >
                  <Inbox className="w-3.5 h-3.5 shrink-0" />
                  <span>Pendências ({pendingCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('schedule')}
                  className={`h-8 px-3 rounded-full text-[12.5px] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    rightTab === 'schedule'
                      ? 'bg-contrast text-ink-on-accent font-medium'
                      : 'text-ink-secondary hover:text-ink-strong'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                  <span>Agenda ({upcomingPublications.length})</span>
                </button>
              </div>

              <button
                type="button"
                aria-label={rightTab === 'pending' ? 'Abrir aprovações' : 'Abrir calendário'}
                onClick={() => navigateTo(rightTab === 'pending' ? 'approvals' : 'calendar')}
                className="w-7 h-7 rounded-full hover:bg-white/[0.06] inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            {rightTab === 'pending' ? (
              <div className="space-y-2.5">
                {pendingCount === 0 && (
                  <p className="text-[13px] text-ink-secondary px-2 py-6 text-center">
                    Nenhuma pendência aguardando sua ação no momento.
                  </p>
                )}
                {attentionDeliverables.map((del) => {
                  const ver =
                    del.versions.find((v) => v.versionNumber === del.currentVersion) ??
                    del.versions[0];
                  return (
                    <button
                      key={del.id}
                      type="button"
                      onClick={() => navigateTo('approvals', del.id)}
                      className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl hover:bg-elevated/70 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {ver?.slides[0]?.imageUrl ? (
                          <img
                            src={ver.slides[0].imageUrl}
                            alt={del.title}
                            className="w-10 h-10 rounded-xl object-cover shrink-0 bg-elevated"
                          />
                        ) : (
                          <span className="w-10 h-10 rounded-xl bg-elevated inline-flex items-center justify-center text-accent shrink-0">
                            <CheckSquare className="w-4 h-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-ink-strong truncate">
                            {del.title}
                          </p>
                          <p className="text-[11.5px] text-ink-secondary truncate">
                            {del.channel} · v{del.currentVersion}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="text-[11.5px] text-ink-primary tabular-nums">
                          {formatDateShort(del.reviewDeadline)}
                        </p>
                        <StatusIndicator
                          descriptor={{
                            ...getDeliverableStatusDescriptor(del.status),
                            label: del.status === 'waiting_approval' ? 'Aprovar' : 'Em ajuste',
                          }}
                        />
                      </div>
                    </button>
                  );
                })}

                {clientRequests.slice(0, 2).map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => navigateTo('projects', req.projectId)}
                    className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl hover:bg-elevated/70 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-elevated inline-flex items-center justify-center text-accent shrink-0">
                        <Clock className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-ink-strong truncate">
                          {req.title}
                        </p>
                        <p className="text-[11.5px] text-ink-secondary">Insumo</p>
                      </div>
                    </div>
                    <p className="text-[11.5px] text-ink-secondary tabular-nums shrink-0">
                      {formatDateShort(req.dueDate)}
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingPublications.length === 0 ? (
                  <p className="text-[13px] text-ink-secondary px-2 py-6 text-center">
                    Nenhuma publicação agendada ainda.
                  </p>
                ) : (
                  upcomingPublications.map((pub) => (
                    <button
                      key={pub.id}
                      type="button"
                      onClick={() =>
                        pub.deliverableId
                          ? navigateTo('approvals', pub.deliverableId)
                          : navigateTo('calendar')
                      }
                      className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl hover:bg-elevated/70 transition-colors text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-ink-strong truncate">
                          {pub.title}
                        </p>
                        <p className="text-[11.5px] text-ink-secondary">
                          {pub.channel} · {pub.time}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="text-[11.5px] text-accent tabular-nums">
                          {formatDateShort(pub.date)}
                        </p>
                        <StatusIndicator descriptor={getDeliverableStatusDescriptor(pub.status)} />
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </Surface>
        </div>
      </div>
    </div>
  );
}
