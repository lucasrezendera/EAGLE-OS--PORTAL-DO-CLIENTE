import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  AlertTriangle,
  MessageSquare,
  FileCheck2,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { Project } from '../../types/portal';
import {
  Avatar,
  EmptyState,
  ProgressBar,
  StatusLabel,
  Surface,
} from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import { SearchInput, SegmentedControl } from '../../components/ui/Input';
import { SideDrawer } from '../../components/ui/Overlay';
import { formatDateFull, formatDateShort, formatDateTime } from '../../utils/formatters';
import { searchItems } from '../../utils/collections';

export function ProjectsPage() {
  const {
    projects,
    deliverables,
    conversations,
    focusedItemId,
    clearFocusedItem,
    navigateTo,
    markRequirementSent,
  } = usePortal();

  const [scopeTab, setScopeTab] = useState<'active' | 'archived'>('active');
  const [query, setQuery] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  useEffect(() => {
    if (focusedItemId) {
      const target = projects.find((p) => p.id === focusedItemId);
      if (target) {
        setScopeTab(target.archived ? 'archived' : 'active');
        setSelectedProjectId(target.id);
      }
      clearFocusedItem();
    }
  }, [focusedItemId, projects, clearFocusedItem]);

  const filtered = useMemo(() => {
    const byTab = projects.filter((p) => (scopeTab === 'active' ? !p.archived : p.archived));
    return searchItems(byTab, query, (p) => [p.name, p.objective, p.agencyOwner.name]);
  }, [projects, scopeTab, query]);

  const selectedProject: Project | null = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const projectDeliverables = useMemo(
    () =>
      selectedProject ? deliverables.filter((d) => d.projectId === selectedProject.id) : [],
    [deliverables, selectedProject],
  );

  const projectThreads = useMemo(
    () =>
      selectedProject
        ? conversations.filter((c) => c.relatedId === selectedProject.id)
        : [],
    [conversations, selectedProject],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#F2F4F7]">Projetos</h1>
          <p className="text-[14px] text-[#A3AEBA] mt-1">
            Escopo contratado, responsáveis, etapas, prazos e histórico completo das frentes de trabalho.
          </p>
        </div>
        <Button variant="secondary" onClick={() => navigateTo('conversations')}>
          Solicitar novo projeto
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Filtrar projetos por situação"
          value={scopeTab}
          onChange={setScopeTab}
          options={[
            { value: 'active', label: 'Projetos ativos', count: projects.filter((p) => !p.archived).length },
            { value: 'archived', label: 'Encerrados', count: projects.filter((p) => p.archived).length },
          ]}
        />
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Buscar por nome, objetivo ou responsável..."
          className="sm:w-80"
        />
      </div>

      {/* Project List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title="Nenhum projeto encontrado"
          description="Não há projetos que correspondam aos filtros atuais. Limpe a busca ou alterne entre ativos e encerrados."
          actionLabel="Limpar filtros"
          onAction={() => {
            setQuery('');
            setScopeTab('active');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((proj) => {
            const linkedCount = deliverables.filter((d) => d.projectId === proj.id).length;
            const pendingReqs = proj.clientRequirements.filter((r) => r.status === 'pending').length;

            return (
              <Surface
                key={proj.id}
                className="p-6 flex flex-col justify-between gap-5 hover:border-white/[0.14] transition-colors"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <StatusLabel status={proj.status} />
                      <h2 className="text-[18px] font-semibold text-[#F2F4F7] mt-1.5">
                        {proj.name}
                      </h2>
                    </div>
                    <span className="text-[12px] text-[#A3AEBA] tabular-nums shrink-0">
                      Previsão {formatDateShort(proj.dueDate)}
                    </span>
                  </div>

                  <p className="text-[14px] text-[#A3AEBA] leading-relaxed">{proj.objective}</p>

                  {proj.deadlineChanges.length > 0 && (
                    <div className="p-3 rounded-[12px] bg-amber-500/8 border border-amber-400/20 text-[12px] text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
                      <span>
                        Prazo ajustado de {formatDateShort(proj.deadlineChanges[0].previousDate)} para{' '}
                        <strong>{formatDateShort(proj.deadlineChanges[0].newDate)}</strong>:{' '}
                        {proj.deadlineChanges[0].reason}
                      </span>
                    </div>
                  )}

                  <ProgressBar value={proj.progress} label="Progresso geral" />

                  <div className="grid grid-cols-2 gap-3 pt-1 text-[13px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar initials={proj.agencyOwner.initials} size="sm" tone="cyan" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#A3AEBA]">Agência EAGLE</p>
                        <p className="text-[#F2F4F7] font-medium truncate">{proj.agencyOwner.name}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar initials={proj.clientOwner.initials} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#A3AEBA]">Responsável cliente</p>
                        <p className="text-[#F2F4F7] font-medium truncate">{proj.clientOwner.name}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-[12px] text-[#A3AEBA]">
                    <span>{linkedCount} entregas</span>
                    <span aria-hidden="true">·</span>
                    <span className={pendingReqs > 0 ? 'text-[#9FDCE6] font-medium' : ''}>
                      {pendingReqs > 0
                        ? `${pendingReqs} pendência(s) do cliente`
                        : 'Sem pendências do cliente'}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={() => setSelectedProjectId(proj.id)}
                  >
                    Ver detalhes
                  </Button>
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      {/* Project Detail Side Drawer */}
      <SideDrawer
        open={Boolean(selectedProject)}
        onClose={() => setSelectedProjectId(null)}
        title={selectedProject?.name ?? ''}
        subtitle={
          selectedProject
            ? `Início ${formatDateFull(selectedProject.startDate)} · Previsão ${formatDateFull(
                selectedProject.dueDate,
              )}`
            : undefined
        }
        widthClass="max-w-2xl"
      >
        {selectedProject && (
          <div className="space-y-7">
            {/* Status & Objective */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <StatusLabel status={selectedProject.status} />
                <span className="text-[13px] text-[#A3AEBA] tabular-nums">
                  {selectedProject.progress}% concluído
                </span>
              </div>
              <ProgressBar value={selectedProject.progress} />
              <p className="text-[14px] text-[#E6E9ED] leading-relaxed">
                {selectedProject.objective}
              </p>
            </div>

            {/* Scope */}
            <div>
              <h3 className="text-[14px] font-semibold text-[#F2F4F7] mb-2.5">
                Escopo contratado
              </h3>
              <ul className="space-y-1.5 text-[14px] text-[#A3AEBA]">
                {selectedProject.scope.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="text-[#9FDCE6] mt-1">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Deadline Changes */}
            {selectedProject.deadlineChanges.length > 0 && (
              <div className="p-4 rounded-[16px] bg-amber-500/8 border border-amber-400/20 space-y-1.5">
                <p className="text-[13px] font-semibold text-amber-200 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-amber-300" />
                  <span>Histórico de alteração de prazo</span>
                </p>
                {selectedProject.deadlineChanges.map((dc) => (
                  <div key={dc.id} className="text-[13px] text-amber-100/85 space-y-0.5">
                    <p>
                      Previsão alterada de {formatDateFull(dc.previousDate)} para{' '}
                      <strong>{formatDateFull(dc.newDate)}</strong> ({dc.changedBy})
                    </p>
                    <p className="text-amber-200/75">Motivo: {dc.reason}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Stages & Milestones */}
            <div>
              <h3 className="text-[14px] font-semibold text-[#F2F4F7] mb-3">
                Etapas e marcos do cronograma
              </h3>
              <div className="space-y-2.5">
                {selectedProject.stages.map((stage) => (
                  <div
                    key={stage.id}
                    className="p-3.5 rounded-[14px] bg-[#1C2129] border border-white/[0.06] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {stage.status === 'done' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                      ) : stage.status === 'waiting_client' ? (
                        <Clock className="w-4 h-4 text-[#9FDCE6] shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-[#A3AEBA] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[#F2F4F7] truncate">
                          {stage.title}
                        </p>
                        <p className="text-[12px] text-[#A3AEBA]">Responsável: {stage.ownerName}</p>
                      </div>
                    </div>
                    <span className="text-[12px] text-[#A3AEBA] tabular-nums shrink-0">
                      {formatDateShort(stage.dueDate)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Client Requirements */}
            {selectedProject.clientRequirements.length > 0 && (
              <div>
                <h3 className="text-[14px] font-semibold text-[#F2F4F7] mb-3">
                  Materiais e informações necessários do cliente
                </h3>
                <div className="space-y-2.5">
                  {selectedProject.clientRequirements.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-[14px] bg-[#1C2129] border border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[#F2F4F7]">{req.title}</p>
                        <p className="text-[12px] text-[#A3AEBA] mt-0.5">
                          {req.description} · Até {formatDateShort(req.dueDate)}
                        </p>
                      </div>
                      {req.status === 'received' ? (
                        <span className="text-[12px] text-emerald-300 font-medium shrink-0 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Recebido
                        </span>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => markRequirementSent(selectedProject.id, req.id)}
                        >
                          Confirmar envio
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Related Deliverables */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[14px] font-semibold text-[#F2F4F7]">
                  Entregas vinculadas ({projectDeliverables.length})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(null);
                    navigateTo('approvals');
                  }}
                  className="text-[12px] text-[#9FDCE6] hover:text-[#C9EEF5] font-medium"
                >
                  Ir para aprovações
                </button>
              </div>
              {projectDeliverables.length === 0 ? (
                <p className="text-[13px] text-[#A3AEBA]">Nenhuma entrega vinculada ainda.</p>
              ) : (
                <div className="space-y-2">
                  {projectDeliverables.map((del) => (
                    <button
                      key={del.id}
                      type="button"
                      onClick={() => {
                        setSelectedProjectId(null);
                        navigateTo('approvals', del.id);
                      }}
                      className="w-full p-3.5 rounded-[14px] bg-[#1C2129] hover:bg-[#242B36] border border-white/[0.06] flex items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[#F2F4F7] truncate">
                          {del.title}
                        </p>
                        <p className="text-[12px] text-[#A3AEBA]">
                          {del.channel} · v{del.currentVersion}
                        </p>
                      </div>
                      <StatusLabel status={del.status} short />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Decisions & Linked Conversations */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-[16px] bg-[#1C2129]/60 border border-white/[0.06] space-y-2.5">
                <h3 className="text-[13px] font-semibold text-[#F2F4F7] flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#9FDCE6]" />
                  <span>Decisões registradas</span>
                </h3>
                {selectedProject.decisions.map((dec) => (
                  <div key={dec.id} className="text-[12px] text-[#A3AEBA] leading-relaxed">
                    <p className="text-[#E6E9ED]">{dec.summary}</p>
                    <p className="mt-0.5 text-[#A3AEBA]/80">
                      {formatDateShort(dec.date)} · {dec.decidedBy}
                    </p>
                  </div>
                ))}
              </div>
              <div className="p-4 rounded-[16px] bg-[#1C2129]/60 border border-white/[0.06] space-y-2.5">
                <h3 className="text-[13px] font-semibold text-[#F2F4F7] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#9FDCE6]" />
                  <span>Conversas do projeto</span>
                </h3>
                {projectThreads.length === 0 ? (
                  <p className="text-[12px] text-[#A3AEBA]">Nenhuma conversa aberta.</p>
                ) : (
                  projectThreads.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => {
                        setSelectedProjectId(null);
                        navigateTo('conversations', th.id);
                      }}
                      className="block w-full text-left text-[12px] hover:text-[#9FDCE6]"
                    >
                      <p className="text-[#E6E9ED] font-medium">{th.title}</p>
                      <p className="text-[#A3AEBA]">{th.messages.length} mensagens</p>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Update History */}
            <div>
              <h3 className="text-[14px] font-semibold text-[#F2F4F7] mb-3">
                Histórico de atualizações
              </h3>
              <div className="space-y-3 border-l border-white/[0.08] pl-4">
                {selectedProject.history.map((h) => (
                  <div key={h.id} className="text-[13px]">
                    <p className="text-[#E6E9ED]">{h.summary}</p>
                    <p className="text-[12px] text-[#A3AEBA] mt-0.5 tabular-nums">
                      {h.author} · {formatDateTime(h.date)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
