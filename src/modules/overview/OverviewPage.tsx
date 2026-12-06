import React from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import {
  ErrorBanner,
  MediaFrame,
  MetricSummary,
  ProgressBar,
  SkeletonBlock,
  StatusLabel,
  Surface,
} from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import {
  formatCurrencyBRL,
  formatDateShort,
  formatNumberBR,
  formatPercent,
  formatRelativeDate,
} from '../../utils/formatters';
import { isPublicationAtRisk } from '../../utils/approvalWorkflow';
import { hasPermission } from '../../utils/permissions';

export function OverviewPage() {
  const {
    activeBrand,
    currentUser,
    projects,
    deliverables,
    calendarItems,
    results,
    invoices,
    notifications,
    navigateTo,
    approveDeliverable,
    simulatedViewState,
    setSimulatedViewState,
  } = usePortal();

  if (simulatedViewState === 'loading') {
    return (
      <div className="space-y-6">
        <div className="h-9 w-72 rounded-xl bg-[#151922] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="h-32 rounded-[20px] bg-[#151922] animate-pulse" />
          ))}
        </div>
        <SkeletonBlock rows={4} />
      </div>
    );
  }

  if (simulatedViewState === 'error') {
    return (
      <ErrorBanner
        title="Não foi possível carregar o resumo da conta"
        description="Houve uma instabilidade temporária ao sincronizar os dados do portal. Nenhuma informação foi perdida."
        onRetry={() => setSimulatedViewState('normal')}
      />
    );
  }

  const pendingDeliverables = deliverables.filter(
    (d) => d.status === 'waiting_approval' || d.status === 'adjustment_requested',
  );
  const activeProjects = projects.filter((p) => !p.archived);
  const pendingRequirements = activeProjects.flatMap((p) =>
    p.clientRequirements
      .filter((r) => r.status === 'pending')
      .map((r) => ({ ...r, projectId: p.id, projectName: p.name })),
  );
  const upcomingPublications = calendarItems
    .filter((c) => c.status !== 'published')
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);

  const openInvoices = invoices.filter(
    (i) => i.status === 'open' || i.status === 'overdue' || i.status === 'awaiting_confirmation',
  );
  const canSeeFinancial = hasPermission(currentUser.role, 'view_financial');
  const canApprove = hasPermission(currentUser.role, 'approve_deliverable');

  const firstName = currentUser.name.split(' ')[0];

  return (
    <div className="space-y-8">
      {/* Greeting Header (Inspired by Ref 3) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-[#A3AEBA]">
            {activeBrand.name} · {activeBrand.segment}
          </p>
          <h1 className="text-[28px] sm:text-[34px] font-semibold text-[#F2F4F7] mt-1 leading-tight">
            Olá, {firstName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            onClick={() => navigateTo('conversations')}
          >
            Nova solicitação
          </Button>
          <Button
            variant="primary"
            size="md"
            rightIcon={<ArrowRight className="w-4 h-4" />}
            onClick={() => navigateTo('approvals')}
          >
            Revisar pendências ({pendingDeliverables.length})
          </Button>
        </div>
      </div>

      {/* Top 4 Executive Summary Metrics */}
      <section aria-label="Resumo executivo" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricSummary
          featured
          label="Aguardando sua atenção"
          value={String(pendingDeliverables.length + pendingRequirements.length)}
          helper={`${pendingDeliverables.length} ${
            pendingDeliverables.length === 1 ? 'peça' : 'peças'
          } para avaliação · ${pendingRequirements.length} ${
            pendingRequirements.length === 1 ? 'solicitação' : 'solicitações'
          }`}
        />
        <MetricSummary
          label="Leads qualificados (Nov)"
          value={formatNumberBR(results.kpis.qualifiedLeads.value)}
          delta={{ text: formatPercent(results.kpis.qualifiedLeads.delta, true), positive: true }}
          helper={`Meta acordada: ${formatNumberBR(results.kpis.qualifiedLeads.target)} · CPL ${formatCurrencyBRL(results.kpis.avgCpl.value)}`}
        />
        <MetricSummary
          label="Próximas publicações"
          value={String(upcomingPublications.length)}
          helper={
            upcomingPublications.some((p) => isPublicationAtRisk(p))
              ? 'Há publicações em risco por falta de aprovação'
              : 'Calendário editorial em dia'
          }
        />
        {canSeeFinancial ? (
          <MetricSummary
            label="Financeiro em aberto"
            value={formatCurrencyBRL(openInvoices.reduce((sum, inv) => sum + inv.amount, 0))}
            helper={
              openInvoices[0]
                ? `${openInvoices[0].number} · Vence em ${formatDateShort(openInvoices[0].dueDate)}`
                : 'Nenhuma fatura em aberto'
            }
          />
        ) : (
          <MetricSummary
            label="Projetos ativos"
            value={String(activeProjects.length)}
            helper="Acesso financeiro restrito ao perfil gestor"
          />
        )}
      </section>

      {/* Primary Split: What Needs My Attention + What Agency Is Doing */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Priority Action Queue */}
        <section aria-labelledby="heading-attention" className="xl:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 id="heading-attention" className="text-[19px] font-semibold text-[#F2F4F7]">
                O que precisa da sua atenção
              </h2>
              <p className="text-[13px] text-[#A3AEBA]">
                Aprovações pendentes, ajustes em revisão e materiais solicitados pela equipe
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('approvals')}
              className="text-[13px] font-medium text-[#9FDCE6] hover:text-[#C9EEF5] whitespace-nowrap"
            >
              Ver todas
            </button>
          </div>

          <Surface className="divide-y divide-white/[0.06]">
            {pendingDeliverables.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-300 mx-auto mb-2" />
                <p className="text-[15px] font-semibold text-[#F2F4F7]">
                  Nenhuma aprovação pendente no momento
                </p>
                <p className="text-[13px] text-[#A3AEBA] mt-1">
                  Todas as entregas enviadas pela EAGLE já foram avaliadas.
                </p>
              </div>
            ) : (
              pendingDeliverables.map((del) => {
                const currentVer =
                  del.versions.find((v) => v.versionNumber === del.currentVersion) ??
                  del.versions[del.versions.length - 1];
                const thumb = currentVer?.slides[0]?.imageUrl;

                return (
                  <div
                    key={del.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.015] transition-colors"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-16 h-16 rounded-[14px] overflow-hidden shrink-0 border border-white/[0.08] bg-[#1C2129]">
                        <MediaFrame
                          src={thumb}
                          alt={del.title}
                          fallbackTitle={del.channel}
                          className="w-full h-full"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#A3AEBA]">
                          <span>{del.channel}</span>
                          <span aria-hidden="true">·</span>
                          <span>v{del.currentVersion}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Prazo {formatDateShort(del.reviewDeadline)}
                          </span>
                        </div>
                        <p className="text-[15px] font-semibold text-[#F2F4F7] mt-0.5 truncate">
                          {del.title}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3">
                          <StatusLabel status={del.status} />
                          <span className="text-[12px] text-[#A3AEBA] truncate">
                            {del.projectName}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 sm:self-center">
                      {del.status === 'waiting_approval' && canApprove && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => approveDeliverable(del.id)}
                        >
                          Aprovar v{del.currentVersion}
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => navigateTo('approvals', del.id)}
                      >
                        Avaliar
                      </Button>
                    </div>
                  </div>
                );
              })
            )}

            {/* Client Pending Information Requests */}
            {pendingRequirements.map((req) => (
              <div
                key={req.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1C2129]/35"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[12px] text-[#9FDCE6]">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Informação solicitada pela agência</span>
                    <span className="text-[#A3AEBA]">· Até {formatDateShort(req.dueDate)}</span>
                  </div>
                  <p className="text-[14px] font-semibold text-[#F2F4F7] mt-1">{req.title}</p>
                  <p className="text-[13px] text-[#A3AEBA] mt-0.5">{req.description}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigateTo('projects', req.projectId)}
                >
                  Abrir projeto
                </Button>
              </div>
            ))}
          </Surface>
        </section>

        {/* Right 5 cols: Active Projects + Financial Quick Check */}
        <div className="xl:col-span-5 space-y-6">
          <section aria-labelledby="heading-agency-work" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="heading-agency-work" className="text-[19px] font-semibold text-[#F2F4F7]">
                O que a agência está fazendo
              </h2>
              <button
                type="button"
                onClick={() => navigateTo('projects')}
                className="text-[13px] font-medium text-[#9FDCE6] hover:text-[#C9EEF5]"
              >
                Todos os projetos
              </button>
            </div>

            <div className="space-y-3">
              {activeProjects.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => navigateTo('projects', proj.id)}
                  className="w-full text-left p-5 rounded-[20px] bg-[#151922] border border-white/[0.06] hover:border-white/[0.14] transition-colors space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-[#F2F4F7]">{proj.name}</p>
                      <p className="text-[12px] text-[#A3AEBA] mt-0.5">
                        Resp. EAGLE: {proj.agencyOwner.name} · Entrega {formatDateShort(proj.dueDate)}
                      </p>
                    </div>
                    <StatusLabel status={proj.status} />
                  </div>
                  <ProgressBar value={proj.progress} label="Andamento das etapas" />
                  <p className="text-[12px] text-[#A3AEBA] truncate">
                    Próximo marco: <span className="text-[#E6E9ED]">{proj.nextMilestone.title}</span>
                  </p>
                </button>
              ))}
            </div>
          </section>

          {/* Pending Invoice Quick Card */}
          {canSeeFinancial && openInvoices.length > 0 && (
            <Surface className="p-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-[13px] font-medium text-[#A3AEBA] inline-flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#9FDCE6]" aria-hidden="true" />
                  <span>Pendência financeira</span>
                </span>
                <StatusLabel status={openInvoices[0].status} />
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="text-[15px] font-semibold text-[#F2F4F7]">
                    {openInvoices[0].number} · {openInvoices[0].periodLabel}
                  </p>
                  <p className="text-[12px] text-[#A3AEBA] mt-0.5">
                    Vencimento em {formatDateShort(openInvoices[0].dueDate)} ·{' '}
                    {openInvoices[0].fiscalNote?.status === 'issued'
                      ? `${openInvoices[0].fiscalNote.number} disponível`
                      : 'NFS-e após liquidação'}
                  </p>
                </div>
                <span className="text-[20px] font-semibold text-[#F2F4F7] tabular-nums">
                  {formatCurrencyBRL(openInvoices[0].amount)}
                </span>
              </div>
              <div className="mt-4 pt-3.5 border-t border-white/[0.06] flex items-center justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => navigateTo('financial')}>
                  Ver fatura e NF-e
                </Button>
              </div>
            </Surface>
          )}
        </div>
      </div>

      {/* Bottom Split: Upcoming Schedule + Monthly Results & Recent Updates */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upcoming Calendar */}
        <section aria-labelledby="heading-upcoming" className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 id="heading-upcoming" className="text-[18px] font-semibold text-[#F2F4F7]">
              Próximas publicações
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('calendar')}
              className="text-[13px] font-medium text-[#9FDCE6] hover:text-[#C9EEF5]"
            >
              Abrir calendário
            </button>
          </div>
          <Surface className="divide-y divide-white/[0.06]">
            {upcomingPublications.map((pub) => {
              const atRisk = isPublicationAtRisk(pub);
              return (
                <button
                  key={pub.id}
                  type="button"
                  onClick={() => navigateTo('calendar', pub.id)}
                  className="w-full text-left p-4 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[12px] text-[#A3AEBA]">
                      <CalendarClock className="w-3.5 h-3.5 text-[#9FDCE6]" aria-hidden="true" />
                      <span className="tabular-nums">
                        {formatDateShort(pub.date)} às {pub.time}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{pub.channel}</span>
                    </div>
                    <p className="text-[14px] font-semibold text-[#F2F4F7] mt-1 truncate">
                      {pub.title}
                    </p>
                    {atRisk && (
                      <p className="text-[12px] text-amber-300 mt-1 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Prazo em risco por pendência de aprovação</span>
                      </p>
                    )}
                  </div>
                  <StatusLabel status={pub.status} short />
                </button>
              );
            })}
          </Surface>
        </section>

        {/* Monthly Work Summary & Recent Feed */}
        <section aria-labelledby="heading-month-summary" className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 id="heading-month-summary" className="text-[18px] font-semibold text-[#F2F4F7]">
              Resumo do mês e atualizações
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('results')}
              className="text-[13px] font-medium text-[#9FDCE6] hover:text-[#C9EEF5]"
            >
              Ver relatório completo
            </button>
          </div>

          <Surface className="p-5 space-y-4">
            <div className="flex items-start gap-3 pb-4 border-b border-white/[0.06]">
              <TrendingUp className="w-5 h-5 text-[#9FDCE6] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-[14px] font-semibold text-[#F2F4F7]">
                  Desempenho do período · {results.periodLabel}
                </p>
                <p className="text-[13px] text-[#A3AEBA] mt-1 leading-relaxed">
                  {results.agencyAnalysis.summary}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-[12px] font-medium text-[#A3AEBA]">Atualizações recentes</p>
              {notifications.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.targetSection, item.targetItemId)}
                  className="w-full text-left flex items-start justify-between gap-3 py-1 hover:text-[#9FDCE6] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#E6E9ED] truncate">{item.title}</p>
                    <p className="text-[12px] text-[#A3AEBA] truncate">{item.description}</p>
                  </div>
                  <span className="text-[12px] text-[#A3AEBA] tabular-nums shrink-0">
                    {formatRelativeDate(item.createdAt)}
                  </span>
                </button>
              ))}
            </div>
          </Surface>
        </section>
      </div>
    </div>
  );
}
