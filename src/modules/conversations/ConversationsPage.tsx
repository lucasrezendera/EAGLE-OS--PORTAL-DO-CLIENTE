import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  CalendarDays,
  CheckSquare,
  MessageSquare,
  PanelRight,
  Pencil,
  Pin,
  RotateCcw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ConversationLaunchDraft,
  ConversationMessage,
  ConversationParticipant,
  ConversationThread,
  MessageReplyRef,
} from '../../shared/types/domain';
import { formatDateCompact } from '../../shared/formatters';
import { downloadAssetFromUrl } from '../../app/supabase/mediaUtils';
import { copyTextToClipboard } from '../../shared/utils/clipboard';
import { buildScopedDraftKey, clearDraft, loadDraft, saveDraft } from '../../shared/utils/drafts';
import { Avatar, EmptyState, Select } from '../../shared/ui';
import { hasPermission } from '../clients/permissions';
import {
  useApprovalsModule,
  useConversationsModule,
  useNavigation,
  usePortalServices,
  useProjectsModule,
  useSession,
  useToast,
} from '../../app/providers';
import { filterAndSortThreads, groupMessagesByDay, type ThreadFilterTab } from './rules';
import { ThreadSidebar } from './components/ThreadSidebar';
import { MessageBubble } from './components/MessageBubble';
import { ChatComposer, type MentionCandidate } from './components/ChatComposer';
import { ThreadInspector } from './components/ThreadInspector';
import { NewRequestModal } from './components/NewRequestModal';
import { EditThreadModal } from './components/EditThreadModal';

const THREAD_STATUS_OPTIONS: { value: ConversationThread['status']; label: string }[] = [
  { value: 'in_progress', label: 'Em andamento' },
  { value: 'waiting_alignment', label: 'Em alinhamento' },
  { value: 'received', label: 'Recebida' },
  { value: 'resolved', label: 'Resolvida' },
];

function renderHeaderCategoryIcon(category: ConversationThread['category']) {
  switch (category) {
    case 'project':
      return <Briefcase className="w-3.5 h-3.5 shrink-0" />;
    case 'deliverable':
      return <CheckSquare className="w-3.5 h-3.5 shrink-0" />;
    case 'meeting':
      return <CalendarDays className="w-3.5 h-3.5 shrink-0" />;
    default:
      return <MessageSquare className="w-3.5 h-3.5 shrink-0" />;
  }
}

function formatDayDividerLabel(dayKey: string, referenceDay: string): string {
  if (dayKey === referenceDay) return 'Hoje';
  const refDate = new Date(`${referenceDay}T12:00:00`);
  const prevDate = new Date(refDate.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayKey = prevDate.toISOString().slice(0, 10);
  if (dayKey === yesterdayKey) return 'Ontem';
  return formatDateCompact(dayKey);
}

export function ConversationsPage() {
  const { currentUser, activeBrand } = useSession();
  const {
    conversations,
    availableParticipants,
    setActiveConversationId,
    hasOlderMessages,
    loadingOlderMessages,
    loadOlderMessages,
    sendMessage,
    deleteMessage,
    createRequest,
    updateThreadDetails,
    linkThreadEntities,
    addParticipant,
    removeParticipant,
    toggleReaction,
    togglePinMessage,
    editMessage,
    togglePinThread,
    toggleArchiveThread,
    deleteThread,
    updateThreadStatus,
    markThreadRead,
  } = useConversationsModule();
  const { deliverables } = useApprovalsModule();
  const { projects } = useProjectsModule();
  const { clock, exportDocument } = usePortalServices();
  const {
    focusedItemId,
    clearFocusedItem,
    conversationLaunchDraft,
    clearConversationLaunchDraft,
    navigateTo,
    layoutMode,
  } = useNavigation();
  const { pushToast } = useToast();

  const referenceDay = clock.todayIso();
  const canCreate = hasPermission(currentUser.role, 'create_request');

  const [filter, setFilter] = useState<ThreadFilterTab>('all');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(conversations[0]?.id ?? '');
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');

  const [desktopInspectorOpen, setDesktopInspectorOpen] = useState(true);
  const [compactInspectorOpen, setCompactInspectorOpen] = useState(false);

  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState('');
  const [replyTo, setReplyTo] = useState<MessageReplyRef | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [pendingLaunchDraft, setPendingLaunchDraft] = useState<ConversationLaunchDraft | null>(
    null,
  );
  const [editModalOpen, setEditModalOpen] = useState(false);

  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const highlightTimerRef = useRef<number | null>(null);

  // Consume cross-module "open new conversation for this project/deliverable" draft
  useEffect(() => {
    if (!conversationLaunchDraft) return;
    setPendingLaunchDraft(conversationLaunchDraft);
    setNewModalOpen(true);
    clearConversationLaunchDraft();
  }, [conversationLaunchDraft, clearConversationLaunchDraft]);

  // Sync deep-link focus & brand changes
  useEffect(() => {
    if (focusedItemId && conversations.some((c) => c.id === focusedItemId)) {
      const target = conversations.find((c) => c.id === focusedItemId);
      if (target?.archived) {
        setFilter('archived');
      } else if (filter === 'archived') {
        setFilter('all');
      }
      setSelectedId(focusedItemId);
      setMobileView('chat');
      clearFocusedItem();
      return;
    }
    if (!conversations.some((c) => c.id === selectedId)) {
      setSelectedId(conversations.find((c) => !c.archived)?.id ?? conversations[0]?.id ?? '');
    }
  }, [focusedItemId, conversations, selectedId, filter, clearFocusedItem]);

  const visibleThreads = useMemo(
    () => filterAndSortThreads(conversations, filter, sidebarSearch),
    [conversations, filter, sidebarSearch],
  );

  const totalUnread = useMemo(
    () => conversations.filter((t) => !t.archived).reduce((sum, thread) => sum + thread.unreadCount, 0),
    [conversations],
  );

  const archivedCount = useMemo(
    () => conversations.filter((t) => Boolean(t.archived)).length,
    [conversations],
  );

  const activeThread = useMemo(
    () =>
      visibleThreads.find((c) => c.id === selectedId) ??
      conversations.find((c) => c.id === selectedId) ??
      visibleThreads[0] ??
      null,
    [conversations, visibleThreads, selectedId],
  );

  // Subscribe to real-time messages for the active thread
  useEffect(() => {
    setActiveConversationId(activeThread?.id ?? null);
  }, [activeThread?.id, setActiveConversationId]);

  // Automatically clear unread counter on the active thread
  useEffect(() => {
    if (activeThread && activeThread.unreadCount > 0) {
      void markThreadRead(activeThread.id);
    }
  }, [activeThread, markThreadRead]);

  // Scoped draft persistence per user + brand + thread
  const draftKey = buildScopedDraftKey({
    userId: currentUser.id,
    brandId: activeBrand.id,
    scope: 'conversation_reply',
    entityId: activeThread?.id ?? 'none',
  });

  const [draftText, setDraftText] = useState(() => loadDraft(draftKey));

  useEffect(() => {
    setDraftText(loadDraft(draftKey));
    setReplyTo(null);
    setInChatQuery('');
    setInChatSearchOpen(false);
  }, [draftKey]);

  // Auto-scroll ONLY the inner timeline container to newest message
  const messageCount = activeThread?.messages.length ?? 0;
  useEffect(() => {
    const container = timelineScrollRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [activeThread?.id, messageCount]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Resolve real linked entities strictly by explicit ID (zero fake fallback)
  const linkedDeliverable = useMemo(() => {
    if (!activeThread) return undefined;
    const delId =
      activeThread.relatedDeliverableId ??
      (activeThread.category === 'deliverable' ? activeThread.relatedId : undefined);
    if (!delId) return undefined;
    return deliverables.find((d) => d.id === delId);
  }, [activeThread, deliverables]);

  const linkedProject = useMemo(() => {
    if (!activeThread) return undefined;
    const projId =
      activeThread.relatedProjectId ??
      linkedDeliverable?.projectId ??
      (activeThread.category === 'project' ? activeThread.relatedId : undefined);
    if (!projId) return undefined;
    return projects.find((p) => p.id === projId);
  }, [activeThread, linkedDeliverable, projects]);

  // Resolve real thread participants from participantIds against unified directory
  const activeParticipants = useMemo<ConversationParticipant[]>(() => {
    if (!activeThread) return [];
    const byId = new Map(availableParticipants.map((p) => [p.id, p]));
    const resolved: ConversationParticipant[] = [];
    const seen = new Set<string>();

    for (const id of activeThread.participantIds ?? []) {
      const match = byId.get(id);
      if (match && !seen.has(match.id)) {
        seen.add(match.id);
        resolved.push(match);
      }
    }

    // Fallback for legacy threads without participantIds: include owner + current user
    if (resolved.length === 0) {
      const ownerMatch = availableParticipants.find((p) => p.name === activeThread.ownerName);
      if (ownerMatch) resolved.push(ownerMatch);
      const selfMatch = byId.get(currentUser.id);
      if (selfMatch && !resolved.some((p) => p.id === selfMatch.id)) {
        resolved.push(selfMatch);
      }
    }

    return resolved;
  }, [activeThread, availableParticipants, currentUser.id]);

  // Mention candidates come dynamically from real thread participants
  const mentionCandidates = useMemo<MentionCandidate[]>(() => {
    return activeParticipants.map((p) => ({
      name: p.name,
      role: p.roleLabel,
      org: p.organization,
    }));
  }, [activeParticipants]);

  const dayGroups = useMemo(
    () => (activeThread ? groupMessagesByDay(activeThread.messages) : []),
    [activeThread],
  );

  const pinnedMessages = useMemo(
    () => (activeThread ? activeThread.messages.filter((m) => m.pinned) : []),
    [activeThread],
  );

  const inChatMatchCount = useMemo(() => {
    const q = inChatQuery.trim().toLowerCase();
    if (!activeThread || q.length < 2) return 0;
    return activeThread.messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        (m.attachmentName?.toLowerCase().includes(q) ?? false),
    ).length;
  }, [activeThread, inChatQuery]);

  const handleSelectThread = useCallback(
    (threadId: string) => {
      setSelectedId(threadId);
      setMobileView('chat');
      markThreadRead(threadId);
    },
    [markThreadRead],
  );

  const handleDraftChange = useCallback(
    (val: string) => {
      setDraftText(val);
      if (val.trim()) saveDraft(draftKey, val);
      else clearDraft(draftKey);
    },
    [draftKey],
  );

  const handleJumpToMessage = useCallback((messageId: string) => {
    const container = timelineScrollRef.current;
    const node = document.getElementById(`chat-msg-${messageId}`);
    if (container && node) {
      const targetTop = Math.max(0, node.offsetTop - container.clientHeight / 3);
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
    setHighlightedMessageId(messageId);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMessageId(null);
    }, 1800);
  }, []);

  const handleCopyMessageText = useCallback(
    async (text: string) => {
      const result = await copyTextToClipboard(text);
      if (result.ok) {
        pushToast({ tone: 'info', title: 'Mensagem copiada' });
      }
    },
    [pushToast],
  );

  const handleDownloadAttachment = useCallback(
    (message: ConversationMessage) => {
      if (!message.attachmentName) return;
      if (message.attachmentPreviewUrl) {
        void downloadAssetFromUrl(message.attachmentPreviewUrl, message.attachmentName);
        return;
      }
      exportDocument(
        message.attachmentName,
        [
          `Conversa: ${activeThread?.title ?? activeBrand.name}`,
          `Marca: ${activeBrand.name}`,
          `Arquivo: ${message.attachmentName}`,
          `Enviado por: ${message.authorName}`,
          `Data: ${message.createdAt}`,
          `Contexto: ${message.text}`,
        ].join('\n'),
        'Anexo da conversa',
      );
    },
    [exportDocument, activeThread?.title, activeBrand.name],
  );

  const handleJumpToRelatedContext = useCallback(() => {
    if (!activeThread) return;
    if (linkedDeliverable) {
      navigateTo('approvals', linkedDeliverable.id);
    } else if (linkedProject) {
      navigateTo('projects', linkedProject.id);
    } else if (activeThread.category === 'deliverable') {
      navigateTo('approvals');
    } else if (activeThread.category === 'project') {
      navigateTo('projects');
    } else if (activeThread.category === 'meeting') {
      navigateTo('calendar');
    }
  }, [activeThread, linkedDeliverable, linkedProject, navigateTo]);

  const handleToggleInspector = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1180) {
      setCompactInspectorOpen((prev) => !prev);
    } else {
      setDesktopInspectorOpen((prev) => !prev);
    }
  };

  const handleDeleteActiveThread = useCallback(async () => {
    if (!activeThread) return;
    const res = await deleteThread(activeThread.id);
    if (res.ok) {
      const nextThread = conversations.find((c) => c.id !== activeThread.id && !c.archived);
      setSelectedId(nextThread?.id ?? '');
      setMobileView('list');
    }
  }, [activeThread, deleteThread, conversations]);

  const isDockMode = layoutMode === 'dock';
  const sidebarBottomClearance = isDockMode ? 'pb-[84px]' : 'pb-[72px] lg:pb-0';
  const composerBottomClearance = isDockMode ? 'pb-[90px] md:pb-[96px]' : 'pb-[76px] lg:pb-3.5';

  const inspectorProps = activeThread
    ? {
        thread: activeThread,
        linkedDeliverable,
        linkedProject,
        projects,
        deliverables,
        participants: activeParticipants,
        availableParticipants,
        canDelete: canCreate,
        onOpenEditThread: () => setEditModalOpen(true),
        onLinkEntities: (links: {
          relatedProjectId?: string | null;
          relatedDeliverableId?: string | null;
        }) => linkThreadEntities(activeThread.id, links),
        onAddParticipant: (participantId: string) =>
          addParticipant(activeThread.id, participantId),
        onRemoveParticipant: (participantId: string) =>
          removeParticipant(activeThread.id, participantId),
        onToggleArchive: () => toggleArchiveThread(activeThread.id),
        onDeleteThread: handleDeleteActiveThread,
        onDownloadAttachment: handleDownloadAttachment,
      }
    : null;

  if (conversations.length === 0) {
    return (
      <div className="flex-1 w-full h-full flex items-center justify-center p-6 bg-canvas">
        <EmptyState
          icon={<MessageSquare className="w-5 h-5" />}
          title="Nenhuma conversa iniciada"
          description={`Abra uma solicitação para alinhar entregas, aprovações ou prazos de ${activeBrand.name} com a equipe EAGLE.`}
          actionLabel={canCreate ? 'Nova conversa' : undefined}
          onAction={
            canCreate
              ? () => {
                  setPendingLaunchDraft(null);
                  setNewModalOpen(true);
                }
              : undefined
          }
        />
        <NewRequestModal
          open={newModalOpen}
          brandName={activeBrand.name}
          defaultOwnerName={activeBrand.accountLead.name}
          currentUserId={currentUser.id}
          projects={projects}
          deliverables={deliverables}
          availableParticipants={availableParticipants}
          initialDraft={pendingLaunchDraft}
          onClose={() => {
            setNewModalOpen(false);
            setPendingLaunchDraft(null);
          }}
          onSubmit={async (input) => {
            const res = await createRequest(input);
            if (res.ok && res.threadId) {
              setFilter('all');
              setSelectedId(res.threadId);
              setMobileView('chat');
            }
            return res;
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 w-full h-full min-h-0 flex overflow-hidden bg-canvas relative">
      {/* LEFT PANE: Full-Height Thread Sidebar */}
      <div
        className={`${
          mobileView === 'chat' ? 'hidden lg:flex' : 'flex w-full lg:w-auto'
        } h-full min-h-0 shrink-0`}
      >
        <ThreadSidebar
          threads={visibleThreads}
          totalUnread={totalUnread}
          archivedCount={archivedCount}
          selectedId={activeThread?.id ?? ''}
          filter={filter}
          searchQuery={sidebarSearch}
          canCreate={canCreate}
          referenceDay={referenceDay}
          onSelectThread={handleSelectThread}
          onChangeFilter={setFilter}
          onChangeSearch={setSidebarSearch}
          onOpenNewRequest={() => {
            setPendingLaunchDraft(null);
            setNewModalOpen(true);
          }}
          bottomClearanceClass={sidebarBottomClearance}
        />
      </div>

      {/* CENTER PANE: Full-Bleed Chat Workspace */}
      {activeThread ? (
        <section
          aria-label={`Conversa ${activeThread.title}`}
          className={`${
            mobileView === 'list' ? 'hidden lg:flex' : 'flex'
          } flex-1 min-w-0 h-full min-h-0 flex-col bg-canvas`}
        >
          {/* Flush Top Chat Header */}
          <header className="h-[64px] px-4 sm:px-6 border-b border-white/[0.06] bg-surface/50 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileView('list')}
                aria-label="Voltar para lista de conversas"
                className="lg:hidden w-8 h-8 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div className="relative shrink-0 hidden sm:block">
                <Avatar name={activeThread.ownerName} tone="agency" size="sm" />
                <span
                  title="Equipe EAGLE online"
                  className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-status-success ring-2 ring-surface"
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[15px] sm:text-[16px] font-semibold text-ink-strong truncate tracking-tight">
                    {activeThread.title}
                  </h2>
                  {activeThread.outOfScope && (
                    <span className="hidden xl:inline-flex px-2 py-0.5 rounded-full bg-status-warning/15 text-status-warning text-[10.5px] font-semibold shrink-0">
                      Fora do escopo
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-[12px] text-ink-secondary min-w-0">
                  <span className="inline-flex items-center gap-1 text-accent shrink-0">
                    <UserCheck className="w-3 h-3" />
                    <span className="font-medium">{activeThread.ownerName}</span>
                  </span>
                  {(linkedDeliverable || linkedProject || activeThread.relatedLabel) && (
                    <>
                      <span aria-hidden="true" className="opacity-40">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={handleJumpToRelatedContext}
                        className="inline-flex items-center gap-1 text-ink-secondary hover:text-accent transition-colors truncate cursor-pointer"
                      >
                        {renderHeaderCategoryIcon(activeThread.category)}
                        <span className="truncate">
                          {linkedDeliverable?.title ??
                            linkedProject?.name ??
                            activeThread.relatedLabel}
                        </span>
                        <ArrowUpRight className="w-3 h-3 shrink-0" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Right Chat Header Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Thread Status Selector */}
              <div className="hidden sm:block w-[164px]">
                <Select
                  size="sm"
                  variant="subtle"
                  align="right"
                  aria-label="Alterar situação da conversa"
                  value={activeThread.status}
                  onChange={(e) =>
                    updateThreadStatus(
                      activeThread.id,
                      e.target.value as ConversationThread['status'],
                    )
                  }
                  options={THREAD_STATUS_OPTIONS}
                />
              </div>

              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                aria-label="Editar conversa"
                title="Editar assunto, vínculos e opções"
                className="w-8 h-8 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setInChatSearchOpen((prev) => !prev)}
                aria-label="Buscar nesta conversa"
                title="Buscar nesta conversa"
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  inChatSearchOpen
                    ? 'bg-accent/18 text-accent'
                    : 'hover:bg-elevated text-ink-secondary hover:text-ink-strong'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => togglePinThread(activeThread.id)}
                aria-label={activeThread.pinned ? 'Desafixar conversa' : 'Fixar conversa no topo'}
                title={activeThread.pinned ? 'Desafixar conversa' : 'Fixar conversa no topo'}
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  activeThread.pinned
                    ? 'bg-accent/18 text-accent'
                    : 'hover:bg-elevated text-ink-secondary hover:text-ink-strong'
                }`}
              >
                <Pin className={`w-4 h-4 ${activeThread.pinned ? 'rotate-45' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleToggleInspector}
                aria-label="Alternar painel de contexto"
                title="Contexto da conversa"
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  desktopInspectorOpen || compactInspectorOpen
                    ? 'bg-elevated text-ink-strong'
                    : 'hover:bg-elevated text-ink-secondary hover:text-ink-strong'
                }`}
              >
                <PanelRight className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Archived Notice Bar */}
          {activeThread.archived && (
            <div className="px-4 sm:px-6 py-2 border-b border-white/[0.06] bg-status-warning/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-[12px] text-ink-strong min-w-0">
                <Archive className="w-3.5 h-3.5 text-status-warning shrink-0" />
                <span className="truncate">
                  Esta conversa está arquivada. Enviar uma nova mensagem ou clicar em restaurar a traz de volta.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  toggleArchiveThread(activeThread.id);
                  setFilter('all');
                }}
                className="h-7 px-3 rounded-full bg-contrast text-ink-on-accent text-[11.5px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restaurar</span>
              </button>
            </div>
          )}

          {/* Expandable In-Chat Search Strip */}
          {inChatSearchOpen && (
            <div className="px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-surface/40 flex items-center gap-2.5 shrink-0">
              <Search className="w-4 h-4 text-accent shrink-0" />
              <input
                type="text"
                autoFocus
                value={inChatQuery}
                onChange={(e) => setInChatQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setInChatQuery('');
                    setInChatSearchOpen(false);
                  }
                }}
                placeholder="Pesquisar palavras ou anexos nesta conversa..."
                aria-label="Pesquisar mensagens nesta conversa"
                className="flex-1 bg-transparent text-[13px] text-ink-strong placeholder:text-ink-secondary/70 focus:outline-none"
              />
              {inChatQuery.trim().length >= 2 && (
                <span className="px-2 py-0.5 rounded-full bg-elevated text-[11px] font-medium text-ink-secondary tabular-nums shrink-0">
                  {inChatMatchCount} {inChatMatchCount === 1 ? 'resultado' : 'resultados'}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setInChatQuery('');
                  setInChatSearchOpen(false);
                }}
                aria-label="Fechar busca na conversa"
                className="w-7 h-7 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Subtle Pinned Decision Banner */}
          {pinnedMessages.length > 0 && (
            <button
              type="button"
              onClick={() => handleJumpToMessage(pinnedMessages[pinnedMessages.length - 1].id)}
              className="w-full px-4 sm:px-6 py-2 border-b border-white/[0.06] bg-accent/[0.05] hover:bg-accent/[0.09] transition-colors flex items-center justify-between gap-3 text-left shrink-0 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Pin className="w-3.5 h-3.5 text-accent rotate-45 shrink-0" />
                <span className="text-[11.5px] font-semibold text-accent uppercase tracking-wider shrink-0">
                  Decisão fixada
                </span>
                <span className="text-[12.5px] text-ink-primary truncate">
                  {pinnedMessages[pinnedMessages.length - 1].text}
                </span>
              </div>
              {pinnedMessages.length > 1 && (
                <span className="text-[11px] font-medium text-ink-secondary tabular-nums shrink-0">
                  +{pinnedMessages.length - 1}
                </span>
              )}
            </button>
          )}

          {/* Full-Bleed Scrollable Message Timeline */}
          <div ref={timelineScrollRef} className="relative flex-1 overflow-y-auto px-4 sm:px-7 py-5">
            <div className="max-w-[920px] mx-auto pb-2">
              {hasOlderMessages(activeThread.id) && (
                <div className="flex justify-center mb-4">
                  <button
                    type="button"
                    disabled={loadingOlderMessages}
                    onClick={() => loadOlderMessages(activeThread.id)}
                    className="h-8 px-4 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[12px] font-medium text-ink-secondary hover:text-ink-strong transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {loadingOlderMessages ? 'Carregando...' : 'Carregar mensagens anteriores'}
                  </button>
                </div>
              )}
              {dayGroups.map((group) => (
                <div key={group.dayKey} className="mb-4 last:mb-0">
                  {/* Day Divider */}
                  <div className="flex items-center gap-3 my-4">
                    <span className="flex-1 h-px bg-white/[0.06]" aria-hidden="true" />
                    <span className="px-3 py-0.5 rounded-full bg-surface border border-white/[0.07] text-[11px] font-medium text-ink-secondary tracking-wide">
                      {formatDayDividerLabel(group.dayKey, referenceDay)}
                    </span>
                    <span className="flex-1 h-px bg-white/[0.06]" aria-hidden="true" />
                  </div>

                  {/* Day Messages */}
                  {group.messages.map((msg, idx) => {
                    const prev = idx > 0 ? group.messages[idx - 1] : undefined;
                    const groupedWithPrev = Boolean(
                      prev &&
                        prev.authorName === msg.authorName &&
                        prev.authorOrg === msg.authorOrg,
                    );

                    return (
                      <MessageBubble
                        key={msg.id}
                        message={msg}
                        groupedWithPrev={groupedWithPrev}
                        currentUserName={currentUser.name}
                        highlightQuery={inChatSearchOpen ? inChatQuery : undefined}
                        highlighted={highlightedMessageId === msg.id}
                        onReply={(target) =>
                          setReplyTo({
                            id: target.id,
                            authorName: target.authorName,
                            excerpt: target.text,
                          })
                        }
                        onToggleReaction={(messageId, emoji) =>
                          toggleReaction(activeThread.id, messageId, emoji)
                        }
                        onTogglePin={(messageId) => togglePinMessage(activeThread.id, messageId)}
                        onEditMessage={(messageId, newText) =>
                          editMessage(activeThread.id, messageId, newText)
                        }
                        onDeleteMessage={(messageId) => deleteMessage(activeThread.id, messageId)}
                        onCopyText={handleCopyMessageText}
                        onDownloadAttachment={handleDownloadAttachment}
                        onJumpToMessage={handleJumpToMessage}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Flush Bottom Composer */}
          <ChatComposer
            value={draftText}
            onChange={handleDraftChange}
            onSend={async (payload) => {
              const res = await sendMessage(activeThread.id, payload.text, {
                attachment: payload.attachment,
                replyTo: payload.replyTo,
              });
              if (res.ok) {
                clearDraft(draftKey);
                setDraftText('');
              }
              return res;
            }}
            replyTo={replyTo}
            onClearReply={() => setReplyTo(null)}
            mentionCandidates={mentionCandidates}
            bottomClearanceClass={composerBottomClearance}
          />
        </section>
      ) : (
        <div className="flex-1 flex items-center justify-center p-6">
          <EmptyState
            icon={<MessageSquare className="w-5 h-5" />}
            title="Selecione uma conversa"
            description="Escolha uma conversa na coluna lateral ou crie uma nova solicitação conectada aos seus projetos."
            actionLabel={canCreate ? 'Nova conversa' : undefined}
            onAction={
              canCreate
                ? () => {
                    setPendingLaunchDraft(null);
                    setNewModalOpen(true);
                  }
                : undefined
            }
          />
        </div>
      )}

      {/* RIGHT PANE: Container-Aware Docked Context Inspector (Desktop Wide) */}
      {inspectorProps && desktopInspectorOpen && (
        <div className="hidden @[1120px]:flex h-full min-h-0 shrink-0">
          <ThreadInspector
            {...inspectorProps}
            onClose={() => setDesktopInspectorOpen(false)}
            onJumpToDeliverable={(id) => navigateTo('approvals', id)}
            onJumpToProject={(id) => navigateTo('projects', id)}
            onJumpToSettings={() => navigateTo('settings')}
            onJumpToMessage={handleJumpToMessage}
          />
        </div>
      )}

      {/* Compact Viewport Context Inspector Sheet (when toggled on <1120px container) */}
      {inspectorProps && compactInspectorOpen && (
        <div className="@[1120px]:hidden absolute inset-0 z-30 flex justify-end bg-black/45 backdrop-blur-xs">
          <button
            type="button"
            aria-label="Fechar contexto"
            onClick={() => setCompactInspectorOpen(false)}
            className="flex-1 cursor-default"
          />
          <div className="h-full bg-surface shadow-[var(--shadow-floating)]">
            <ThreadInspector
              {...inspectorProps}
              onClose={() => setCompactInspectorOpen(false)}
              onJumpToDeliverable={(id) => {
                setCompactInspectorOpen(false);
                navigateTo('approvals', id);
              }}
              onJumpToProject={(id) => {
                setCompactInspectorOpen(false);
                navigateTo('projects', id);
              }}
              onJumpToSettings={() => {
                setCompactInspectorOpen(false);
                navigateTo('settings');
              }}
              onJumpToMessage={(msgId) => {
                setCompactInspectorOpen(false);
                handleJumpToMessage(msgId);
              }}
            />
          </div>
        </div>
      )}

      <NewRequestModal
        open={newModalOpen}
        brandName={activeBrand.name}
        defaultOwnerName={activeBrand.accountLead.name}
        currentUserId={currentUser.id}
        projects={projects}
        deliverables={deliverables}
        availableParticipants={availableParticipants}
        initialDraft={pendingLaunchDraft}
        onClose={() => {
          setNewModalOpen(false);
          setPendingLaunchDraft(null);
        }}
        onSubmit={async (input) => {
          const res = await createRequest(input);
          if (res.ok && res.threadId) {
            setFilter('all');
            setSelectedId(res.threadId);
            setMobileView('chat');
          }
          return res;
        }}
      />

      {activeThread && (
        <EditThreadModal
          open={editModalOpen}
          thread={activeThread}
          projects={projects}
          deliverables={deliverables}
          availableParticipants={availableParticipants}
          canDelete={canCreate}
          onClose={() => setEditModalOpen(false)}
          onSave={(patch) => updateThreadDetails(activeThread.id, patch)}
          onToggleArchive={() => toggleArchiveThread(activeThread.id)}
          onDelete={handleDeleteActiveThread}
        />
      )}
    </div>
  );
}
