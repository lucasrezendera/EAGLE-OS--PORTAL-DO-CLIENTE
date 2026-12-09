import { useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  Briefcase,
  CheckSquare,
  Download,
  FileText,
  Link2,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Unlink,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ConversationMessage,
  ConversationParticipant,
  ConversationThread,
  Deliverable,
  Project,
} from '../../../shared/types/domain';
import { formatDateCompact } from '../../../shared/formatters';
import { Avatar, Select, StatusIndicator } from '../../../shared/ui';
import { getDeliverableStatusDescriptor } from '../../approvals/status';
import { getConversationStatusDescriptor } from '../status';

export interface ThreadInspectorProps {
  thread: ConversationThread;
  linkedDeliverable?: Deliverable;
  linkedProject?: Project;
  projects: Project[];
  deliverables: Deliverable[];
  participants: ConversationParticipant[];
  availableParticipants: ConversationParticipant[];
  canDelete: boolean;
  onClose: () => void;
  onOpenEditThread: () => void;
  onLinkEntities: (links: {
    relatedProjectId?: string | null;
    relatedDeliverableId?: string | null;
  }) => void;
  onAddParticipant: (participantId: string) => void;
  onRemoveParticipant: (participantId: string) => void;
  onToggleArchive: () => void;
  onDeleteThread: () => void;
  onJumpToDeliverable: (deliverableId: string) => void;
  onJumpToProject: (projectId: string) => void;
  onJumpToSettings: () => void;
  onJumpToMessage: (messageId: string) => void;
  onDownloadAttachment: (message: ConversationMessage) => void;
}

export function ThreadInspector({
  thread,
  linkedDeliverable,
  linkedProject,
  projects,
  deliverables,
  participants,
  availableParticipants,
  canDelete,
  onClose,
  onOpenEditThread,
  onLinkEntities,
  onAddParticipant,
  onRemoveParticipant,
  onToggleArchive,
  onDeleteThread,
  onJumpToDeliverable,
  onJumpToProject,
  onJumpToSettings,
  onJumpToMessage,
  onDownloadAttachment,
}: ThreadInspectorProps) {
  const [linkingDeliverable, setLinkingDeliverable] = useState(false);
  const [linkingProject, setLinkingProject] = useState(false);
  const [addingParticipant, setAddingParticipant] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const pinnedMessages = thread.messages.filter((m) => m.pinned);
  const attachmentMessages = thread.messages.filter((m) => Boolean(m.attachmentName));
  const deliverableThumb = linkedDeliverable
    ? (linkedDeliverable.versions.find(
        (v) => v.versionNumber === linkedDeliverable.currentVersion,
      ) ?? linkedDeliverable.versions[0])?.slides[0]?.imageUrl
    : undefined;

  const participantIds = new Set(participants.map((p) => p.id));
  const addableParticipants = availableParticipants.filter((p) => !participantIds.has(p.id));

  return (
    <aside
      aria-label="Detalhes da conversa"
      className="w-[310px] xl:w-[332px] shrink-0 h-full border-l border-white/[0.06] bg-surface/55 flex flex-col min-h-0"
    >
      {/* Inspector Header */}
      <div className="h-[64px] px-4 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[13.5px] font-semibold text-ink-strong">Contexto da conversa</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenEditThread}
            aria-label="Editar detalhes da conversa"
            title="Editar detalhes"
            className="w-8 h-8 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel de contexto"
            className="w-8 h-8 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Status & Scope Card */}
        <div className="p-3.5 rounded-2xl bg-canvas/70 border border-white/[0.06] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
              Situação
            </span>
            <StatusIndicator descriptor={getConversationStatusDescriptor(thread.status)} />
          </div>
          <div className="flex items-center gap-2 text-[12px] text-ink-secondary pt-1 border-t border-white/[0.05]">
            <ShieldCheck className="w-3.5 h-3.5 text-accent shrink-0" />
            <span>
              {thread.outOfScope ? 'Demanda fora do escopo mensal' : 'Dentro do escopo contratado'}
            </span>
          </div>
        </div>

        {/* Linked Deliverable CRUD Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary inline-flex items-center gap-1.5">
              <CheckSquare className="w-3.5 h-3.5 text-accent" />
              <span>Entrega vinculada</span>
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLinkingDeliverable((prev) => !prev)}
                aria-label={linkedDeliverable ? 'Alterar entrega vinculada' : 'Vincular entrega'}
                className="text-[11px] font-medium text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {linkedDeliverable ? (
                  <>
                    <Link2 className="w-3 h-3" />
                    <span>Alterar</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3 h-3" />
                    <span>Vincular</span>
                  </>
                )}
              </button>
              {linkedDeliverable && (
                <button
                  type="button"
                  onClick={() => onLinkEntities({ relatedDeliverableId: null })}
                  aria-label="Desvincular entrega"
                  title="Desvincular entrega"
                  className="w-5 h-5 rounded-full hover:bg-elevated text-ink-secondary hover:text-status-danger inline-flex items-center justify-center cursor-pointer"
                >
                  <Unlink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {linkingDeliverable && (
            <div className="p-2.5 rounded-2xl bg-canvas border border-accent/35 space-y-2">
              <Select
                size="sm"
                align="right"
                aria-label="Selecionar entrega para vincular"
                value={linkedDeliverable?.id ?? ''}
                onChange={(e) => {
                  onLinkEntities({ relatedDeliverableId: e.target.value || null });
                  setLinkingDeliverable(false);
                }}
                options={[
                  { value: '', label: 'Sem entrega vinculada' },
                  ...deliverables.map((d) => ({
                    value: d.id,
                    label: `${d.title} (v${d.currentVersion})`,
                  })),
                ]}
              />
            </div>
          )}

          {linkedDeliverable ? (
            <button
              type="button"
              onClick={() => onJumpToDeliverable(linkedDeliverable.id)}
              className="group w-full text-left rounded-2xl overflow-hidden bg-canvas border border-white/[0.08] hover:border-accent/45 transition-colors cursor-pointer"
            >
              {deliverableThumb && (
                <div className="relative h-28 w-full overflow-hidden">
                  <img
                    src={deliverableThumb}
                    alt={linkedDeliverable.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/75 text-[#F2F4F7] text-[10.5px] font-semibold tabular-nums">
                    v{linkedDeliverable.currentVersion} · {linkedDeliverable.channel}
                  </span>
                </div>
              )}
              <div className="p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13px] font-medium text-ink-strong leading-snug line-clamp-2">
                    {linkedDeliverable.title}
                  </p>
                  <ArrowUpRight className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                </div>
                <StatusIndicator
                  descriptor={getDeliverableStatusDescriptor(linkedDeliverable.status)}
                />
              </div>
            </button>
          ) : (
            !linkingDeliverable && (
              <p className="text-[12px] text-ink-secondary/80 px-1">
                Nenhuma entrega conectada a esta conversa.
              </p>
            )
          )}
        </div>

        {/* Linked Project CRUD Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary inline-flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-accent" />
              <span>Projeto vinculado</span>
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLinkingProject((prev) => !prev)}
                aria-label={linkedProject ? 'Alterar projeto vinculado' : 'Vincular projeto'}
                className="text-[11px] font-medium text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {linkedProject ? (
                  <>
                    <Link2 className="w-3 h-3" />
                    <span>Alterar</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3 h-3" />
                    <span>Vincular</span>
                  </>
                )}
              </button>
              {linkedProject && (
                <button
                  type="button"
                  onClick={() => onLinkEntities({ relatedProjectId: null })}
                  aria-label="Desvincular projeto"
                  title="Desvincular projeto"
                  className="w-5 h-5 rounded-full hover:bg-elevated text-ink-secondary hover:text-status-danger inline-flex items-center justify-center cursor-pointer"
                >
                  <Unlink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {linkingProject && (
            <div className="p-2.5 rounded-2xl bg-canvas border border-accent/35 space-y-2">
              <Select
                size="sm"
                align="right"
                aria-label="Selecionar projeto para vincular"
                value={linkedProject?.id ?? ''}
                onChange={(e) => {
                  onLinkEntities({ relatedProjectId: e.target.value || null });
                  setLinkingProject(false);
                }}
                options={[
                  { value: '', label: 'Sem projeto vinculado' },
                  ...projects.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
            </div>
          )}

          {linkedProject ? (
            <button
              type="button"
              onClick={() => onJumpToProject(linkedProject.id)}
              className="w-full text-left p-3.5 rounded-2xl bg-canvas border border-white/[0.08] hover:border-accent/45 transition-colors space-y-2.5 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-medium text-ink-strong leading-snug">
                  {linkedProject.name}
                </p>
                <ArrowUpRight className="w-4 h-4 text-accent shrink-0" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-ink-secondary">
                  <span>Andamento</span>
                  <span className="font-semibold text-ink-strong tabular-nums">
                    {linkedProject.progress}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-elevated overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${linkedProject.progress}%` }}
                  />
                </div>
              </div>
              <p className="text-[11.5px] text-ink-secondary truncate">
                Marco: {linkedProject.nextMilestone.title} (
                {formatDateCompact(linkedProject.nextMilestone.date)})
              </p>
            </button>
          ) : (
            !linkingProject && (
              <p className="text-[12px] text-ink-secondary/80 px-1">
                Nenhum projeto conectado ainda.
              </p>
            )
          )}
        </div>

        {/* Real Participants CRUD Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-accent" />
              <span>Participantes ({participants.length})</span>
            </span>

            <button
              type="button"
              onClick={() => setAddingParticipant((prev) => !prev)}
              aria-label="Adicionar participante na conversa"
              className="text-[11px] font-medium text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <UserPlus className="w-3 h-3" />
              <span>Adicionar</span>
            </button>
          </div>

          {addingParticipant && (
            <div className="p-2.5 rounded-2xl bg-canvas border border-accent/35 space-y-2">
              {addableParticipants.length === 0 ? (
                <div className="space-y-1.5">
                  <p className="text-[11.5px] text-ink-secondary">
                    Todos os membros da marca e equipe EAGLE já estão nesta conversa.
                  </p>
                  <button
                    type="button"
                    onClick={onJumpToSettings}
                    className="text-[11.5px] font-medium text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Convidar novo membro em Configurações</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {addableParticipants.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => {
                        onAddParticipant(candidate.id);
                        setAddingParticipant(false);
                      }}
                      className="w-full flex items-center gap-2 p-1.5 rounded-xl hover:bg-elevated text-left transition-colors cursor-pointer"
                    >
                      <Avatar name={candidate.name} tone={candidate.organization} size="xs" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-medium text-ink-strong truncate">
                          {candidate.name}
                        </p>
                        <p className="text-[10.5px] text-ink-secondary truncate">
                          {candidate.roleLabel}
                        </p>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-accent shrink-0" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={onJumpToSettings}
                    className="w-full pt-1.5 mt-1 border-t border-white/[0.06] text-[11px] text-ink-secondary hover:text-accent text-left inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Convidar pessoa externa em Configurações</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            {participants.map((member) => {
              const isAgency = member.organization === 'agency';
              const isOwner = member.name === thread.ownerName;
              return (
                <div
                  key={member.id}
                  className={`group flex items-center justify-between gap-2 p-2 rounded-xl ${
                    isOwner ? 'bg-canvas/70 border border-white/[0.05]' : 'hover:bg-canvas/45'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      <Avatar name={member.name} tone={member.organization} size="xs" />
                      {isAgency && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-status-success ring-2 ring-surface" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-ink-strong truncate">
                        {member.name}
                      </p>
                      <p
                        className={`text-[11px] truncate inline-flex items-center gap-1 ${
                          isOwner ? 'text-accent' : 'text-ink-secondary'
                        }`}
                      >
                        {isOwner && <UserCheck className="w-2.5 h-2.5 shrink-0" />}
                        <span className="truncate">
                          {isOwner ? 'Responsável EAGLE' : member.roleLabel}
                        </span>
                      </p>
                    </div>
                  </div>

                  {participants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveParticipant(member.id)}
                      aria-label={`Remover ${member.name}`}
                      title={`Remover ${member.name}`}
                      className="opacity-55 group-hover:opacity-100 focus:opacity-100 w-6 h-6 rounded-full hover:bg-elevated text-ink-secondary hover:text-status-danger inline-flex items-center justify-center transition-all shrink-0 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Pinned Decisions */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary inline-flex items-center gap-1.5">
              <Pin className="w-3.5 h-3.5 text-accent" />
              <span>Decisões fixadas</span>
            </span>
            <span className="text-[11px] text-ink-secondary tabular-nums">
              {pinnedMessages.length}
            </span>
          </div>

          {pinnedMessages.length === 0 ? (
            <p className="text-[12px] text-ink-secondary/80 px-1">
              Fixe mensagens importantes para mantê-las em destaque aqui.
            </p>
          ) : (
            <div className="space-y-2">
              {pinnedMessages.map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => onJumpToMessage(msg.id)}
                  className="w-full text-left p-3 rounded-2xl bg-canvas/70 hover:bg-elevated border border-white/[0.06] transition-colors space-y-1 cursor-pointer"
                >
                  <p className="text-[11px] font-semibold text-accent truncate">
                    {msg.authorName.replace(' (EAGLE)', '')}
                  </p>
                  <p className="text-[12px] text-ink-primary line-clamp-3 leading-relaxed">
                    {msg.text}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Shared Files */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary inline-flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-accent" />
              <span>Arquivos da conversa</span>
            </span>
            <span className="text-[11px] text-ink-secondary tabular-nums">
              {attachmentMessages.length}
            </span>
          </div>

          {attachmentMessages.length === 0 ? (
            <p className="text-[12px] text-ink-secondary/80 px-1">
              Nenhum arquivo anexado nesta conversa ainda.
            </p>
          ) : (
            <div className="space-y-1.5">
              {attachmentMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-canvas/70 border border-white/[0.06]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {msg.attachmentPreviewUrl ? (
                      <img
                        src={msg.attachmentPreviewUrl}
                        alt={msg.attachmentName}
                        className="w-8 h-8 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-8 h-8 rounded-lg bg-accent/14 text-accent inline-flex items-center justify-center shrink-0">
                        <FileText className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-ink-strong truncate">
                        {msg.attachmentName}
                      </p>
                      <p className="text-[10.5px] text-ink-secondary">
                        {msg.attachmentSize ?? formatDateCompact(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDownloadAttachment(msg)}
                    aria-label={`Baixar ${msg.attachmentName}`}
                    className="w-7 h-7 rounded-full hover:bg-elevated text-ink-secondary hover:text-accent inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Thread Lifecycle Management */}
        <div className="pt-3 border-t border-white/[0.06] space-y-2 pb-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
            Gerenciar conversa
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenEditThread}
              className="h-8 px-3 rounded-full bg-canvas border border-white/[0.08] hover:border-accent/45 text-[12px] font-medium text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>Editar</span>
            </button>

            <button
              type="button"
              onClick={onToggleArchive}
              className="h-8 px-3 rounded-full bg-canvas border border-white/[0.08] hover:border-accent/45 text-[12px] font-medium text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {thread.archived ? (
                <>
                  <RotateCcw className="w-3 h-3" />
                  <span>Restaurar</span>
                </>
              ) : (
                <>
                  <Archive className="w-3 h-3" />
                  <span>Arquivar</span>
                </>
              )}
            </button>

            {canDelete &&
              (!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="h-8 px-3 rounded-full bg-canvas border border-white/[0.08] hover:border-status-danger/50 text-[12px] font-medium text-status-danger inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Excluir</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    onDeleteThread();
                  }}
                  className="h-8 px-3 rounded-full bg-status-danger text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Confirmar</span>
                </button>
              ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
