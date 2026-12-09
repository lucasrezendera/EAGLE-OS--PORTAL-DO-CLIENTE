import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  Inbox,
  Layers,
  ListChecks,
  MessageSquare,
  Plus,
} from 'lucide-react';
import type { ConversationThread, Project, ProjectStage } from '../../../shared/types/domain';
import { formatDateCompact, formatDateFull, formatDateTime } from '../../../shared/formatters';
import { Button, StatusIndicator, Surface } from '../../../shared/ui';
import { getConversationStatusDescriptor } from '../../conversations/status';
import { CollapsibleSection } from './CollapsibleSection';

export interface ProjectOverviewTabProps {
  project: Project;
  relatedConversations: ConversationThread[];
  onMarkRequirementSent: (projectId: string, requirementId: string) => void;
  onToggleStage?: (stageId: string) => void;
  onAddRequirement?: (title: string, description: string, dueDate: string) => void;
  onOpenConversation: (threadId?: string) => void;
}

function getStageMeta(status: ProjectStage['status']) {
  switch (status) {
    case 'done':
      return {
        label: 'Concluída',
        icon: <CheckCircle2 className="w-4 h-4 text-status-success" />,
        pillClass: 'text-status-success',
      };
    case 'waiting_client':
      return {
        label: 'Sua ação',
        icon: <Clock className="w-4 h-4 text-accent" />,
        pillClass: 'text-accent',
      };
    case 'active':
      return {
        label: 'Atual',
        icon: <Clock className="w-4 h-4 text-ink-strong" />,
        pillClass: 'text-ink-strong',
      };
    default:
      return {
        label: 'Próxima',
        icon: <Circle className="w-3.5 h-3.5 text-ink-secondary/50" />,
        pillClass: 'text-ink-secondary',
      };
  }
}

export function ProjectOverviewTab({
  project,
  relatedConversations,
  onMarkRequirementSent,
  onToggleStage,
  onAddRequirement,
  onOpenConversation,
}: ProjectOverviewTabProps) {
  const [expandedStageId, setExpandedStageId] = useState<string | null>(null);
  const [expandedReqId, setExpandedReqId] = useState<string | null>(null);
  const [addingReq, setAddingReq] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [reqDue, setReqDue] = useState(project.dueDate);

  const pendingReqs = project.clientRequirements.filter((r) => r.status === 'pending').length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Main Column: Expandable Stages & Requirements */}
      <div className="lg:col-span-7 space-y-4">
        {/* Compact Expandable Stages */}
        <Surface padding="md" className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[15px] font-medium text-ink-strong inline-flex items-center gap-2">
              <Layers className="w-4 h-4 text-accent" />
              <span>Cronograma</span>
            </h2>
            <span className="text-[12px] text-ink-secondary tabular-nums">
              {project.stages.filter((s) => s.status === 'done').length}/{project.stages.length}
            </span>
          </div>

          <div className="divide-y divide-white/[0.05]">
            {project.stages.map((stage) => {
              const meta = getStageMeta(stage.status);
              const isOpen = expandedStageId === stage.id;
              return (
                <div key={stage.id} className="py-1 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setExpandedStageId(isOpen ? null : stage.id)}
                    aria-expanded={isOpen}
                    className="w-full px-2.5 py-2.5 rounded-xl hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0">{meta.icon}</span>
                      <span
                        className={`text-[13.5px] truncate ${
                          stage.status === 'done'
                            ? 'text-ink-secondary'
                            : 'text-ink-strong font-medium'
                        }`}
                      >
                        {stage.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {(stage.status === 'waiting_client' || stage.status === 'active') && (
                        <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-[11px] font-medium">
                          {meta.label}
                        </span>
                      )}
                      <span className="text-[12px] text-ink-secondary tabular-nums">
                        {formatDateCompact(stage.dueDate)}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-ink-secondary/70 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-9 pb-2.5 pt-1 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-secondary">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>Responsável: {stage.ownerName}</span>
                        <span>·</span>
                        <span className={meta.pillClass}>{meta.label}</span>
                        <span>·</span>
                        <span className="tabular-nums">Previsão: {formatDateFull(stage.dueDate)}</span>
                      </div>
                      {onToggleStage && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onToggleStage(stage.id)}
                        >
                          {stage.status === 'done'
                            ? 'Reabrir etapa'
                            : stage.status === 'upcoming'
                              ? 'Iniciar etapa'
                              : 'Concluir etapa'}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Surface>

        {/* Compact Expandable Client Requirements */}
        <Surface padding="md" className="space-y-3">
          <div className="flex items-center justify-between px-1 gap-2">
            <h2 className="text-[15px] font-medium text-ink-strong inline-flex items-center gap-2">
              <Inbox className="w-4 h-4 text-accent" />
              <span>Insumos solicitados</span>
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-ink-secondary tabular-nums">
                {pendingReqs === 0 ? 'Tudo enviado' : `${pendingReqs} pendentes`}
              </span>
              {onAddRequirement && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setAddingReq((v) => !v)}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Adicionar
                </Button>
              )}
            </div>
          </div>

          {addingReq && onAddRequirement && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!reqTitle.trim()) return;
                onAddRequirement(reqTitle, reqDesc, reqDue);
                setReqTitle('');
                setReqDesc('');
                setAddingReq(false);
              }}
              className="p-3 rounded-2xl bg-canvas border border-white/[0.08] space-y-2.5"
            >
              <input
                type="text"
                placeholder="Título do insumo (ex.: Logo em vetor)"
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-surface border border-white/[0.08] text-[13px] text-ink-strong focus:outline-none focus:border-accent"
                required
              />
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Detalhes (opcional)"
                  value={reqDesc}
                  onChange={(e) => setReqDesc(e.target.value)}
                  className="flex-1 min-w-[160px] h-9 px-3 rounded-xl bg-surface border border-white/[0.08] text-[13px] text-ink-strong focus:outline-none focus:border-accent"
                />
                <input
                  type="date"
                  value={reqDue}
                  onChange={(e) => setReqDue(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-surface border border-white/[0.08] text-[13px] text-ink-strong focus:outline-none focus:border-accent"
                />
                <Button size="sm" type="submit">
                  Salvar
                </Button>
              </div>
            </form>
          )}

          {project.clientRequirements.length === 0 ? (
            <p className="text-[13px] text-ink-secondary px-2 py-2">
              Nenhum insumo pendente.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {project.clientRequirements.map((req) => {
                const isOpen = expandedReqId === req.id;
                return (
                  <div key={req.id} className="py-1.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-white/[0.025] transition-colors">
                      <button
                        type="button"
                        onClick={() => setExpandedReqId(isOpen ? null : req.id)}
                        aria-expanded={isOpen}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        {req.status === 'received' ? (
                          <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-accent shrink-0" />
                        )}
                        <span
                          className={`text-[13.5px] truncate ${
                            req.status === 'received'
                              ? 'text-ink-secondary'
                              : 'text-ink-strong font-medium'
                          }`}
                        >
                          {req.title}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-ink-secondary/60 shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[12px] text-ink-secondary tabular-nums hidden sm:inline">
                          {formatDateCompact(req.dueDate)}
                        </span>
                        {req.status === 'received' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-status-success/12 text-status-success text-[11.5px] font-medium">
                            <Check className="w-3 h-3" />
                            <span>Recebido</span>
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onMarkRequirementSent(project.id, req.id)}
                          >
                            Marcar enviado
                          </Button>
                        )}
                      </div>
                    </div>

                    {isOpen && (
                      <div className="px-9 pb-2 pt-1 space-y-1 text-[12.5px] text-ink-secondary">
                        <p className="leading-relaxed">{req.description}</p>
                        <p className="text-[11.5px] text-ink-secondary/75 tabular-nums">
                          Prazo sugerido: {formatDateFull(req.dueDate)}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Surface>
      </div>

      {/* Right Column: Progressive Disclosure Collapsible Cards */}
      <div className="lg:col-span-5 space-y-3.5">
        <CollapsibleSection
          title="Escopo contratado"
          icon={<ListChecks className="w-4 h-4 text-accent" />}
          badge={
            <span className="text-[12px] text-ink-secondary tabular-nums">
              {project.scope.length} itens
            </span>
          }
          defaultOpen
        >
          <ul className="space-y-2.5 pt-2.5">
            {project.scope.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13px] text-ink-primary">
                <span className="w-4 h-4 rounded-full bg-accent/15 text-accent flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-2.5 h-2.5" />
                </span>
                <span className="leading-snug">{item}</span>
              </li>
            ))}
          </ul>
        </CollapsibleSection>

        {project.deadlineChanges.length > 0 && (
          <CollapsibleSection
            title="Alterações de prazo"
            icon={<AlertTriangle className="w-4 h-4 text-status-warning" />}
            tone="warning"
            badge={
              <span className="text-[12px] font-medium text-status-warning tabular-nums">
                {formatDateCompact(project.deadlineChanges[0].previousDate)} →{' '}
                {formatDateCompact(project.deadlineChanges[0].newDate)}
              </span>
            }
          >
            <div className="space-y-3 pt-2.5">
              {project.deadlineChanges.map((dc) => (
                <div key={dc.id} className="space-y-1 text-[12.5px]">
                  <p className="font-medium text-status-warning tabular-nums">
                    {formatDateCompact(dc.previousDate)} → {formatDateCompact(dc.newDate)}
                  </p>
                  <p className="text-ink-primary leading-relaxed">{dc.reason}</p>
                  <p className="text-[11px] text-ink-secondary">
                    {dc.changedBy} · {formatDateTime(dc.changedAt)}
                  </p>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        <CollapsibleSection
          title="Conversas do projeto"
          icon={<MessageSquare className="w-4 h-4 text-accent" />}
          badge={
            <span className="text-[12px] text-ink-secondary tabular-nums">
              {relatedConversations.length}
            </span>
          }
        >
          <div className="pt-2.5 space-y-2">
            {relatedConversations.length === 0 ? (
              <p className="text-[12.5px] text-ink-secondary">
                Nenhuma conversa vinculada.
              </p>
            ) : (
              relatedConversations.map((thread) => (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => onOpenConversation(thread.id)}
                  className="w-full text-left p-3 rounded-xl bg-elevated/60 hover:bg-elevated flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[13px] font-medium text-ink-strong truncate">
                      {thread.title}
                    </p>
                    <div className="flex items-center gap-2">
                      <StatusIndicator descriptor={getConversationStatusDescriptor(thread.status)} />
                      <span className="text-[11px] text-ink-secondary">
                        · {thread.messages.length} msgs
                      </span>
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-ink-secondary shrink-0" />
                </button>
              ))
            )}
          </div>
        </CollapsibleSection>
      </div>
    </div>
  );
}
