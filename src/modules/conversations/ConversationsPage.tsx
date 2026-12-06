import React, { useState, useEffect, useMemo } from 'react';
import {
  MessageSquare,
  Plus,
  Send,
  Paperclip,
  AlertTriangle,
  AtSign,
  CheckCircle2,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { ConversationThread } from '../../types/portal';
import { Avatar, EmptyState, StatusLabel, Surface } from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import {
  SearchInput,
  SegmentedControl,
  Select,
  TextInput,
  Textarea,
  ToggleSwitch,
} from '../../components/ui/Input';
import { Modal } from '../../components/ui/Overlay';
import { formatDateTime, formatRelativeDate, getInitials } from '../../utils/formatters';
import { searchItems } from '../../utils/collections';
import { hasPermission } from '../../utils/permissions';
import { validateMinLength, validateRequired } from '../../utils/validators';

export function ConversationsPage() {
  const {
    conversations,
    projects,
    activeBrand,
    currentUser,
    focusedItemId,
    clearFocusedItem,
    sendMessageInThread,
    createConversationRequest,
  } = usePortal();

  const [categoryFilter, setCategoryFilter] = useState<'all' | ConversationThread['category']>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(conversations[0]?.id ?? null);
  const [replyText, setReplyText] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<string | undefined>();

  // New request modal
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqCategory, setReqCategory] = useState<ConversationThread['category']>('general');
  const [reqProjectLabel, setReqProjectLabel] = useState(projects[0]?.name ?? '');
  const [reqText, setReqText] = useState('');
  const [reqOutOfScope, setReqOutOfScope] = useState(false);
  const [reqError, setReqError] = useState<string | undefined>();

  useEffect(() => {
    if (focusedItemId) {
      const match = conversations.find((c) => c.id === focusedItemId);
      if (match) setSelectedId(match.id);
      clearFocusedItem();
    } else if (!conversations.some((c) => c.id === selectedId)) {
      setSelectedId(conversations[0]?.id ?? null);
    }
  }, [focusedItemId, conversations, selectedId, clearFocusedItem]);

  const filtered = useMemo(() => {
    const byCat =
      categoryFilter === 'all'
        ? conversations
        : conversations.filter((c) => c.category === categoryFilter);
    return searchItems(byCat, query, (c) => [c.title, c.relatedLabel ?? '', c.ownerName]);
  }, [conversations, categoryFilter, query]);

  const activeThread = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? filtered[0] ?? null,
    [conversations, selectedId, filtered],
  );

  const canCreate = hasPermission(currentUser.role, 'create_request');

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    sendMessageInThread(activeThread.id, replyText, replyAttachment);
    setReplyText('');
    setReplyAttachment(undefined);
  };

  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const titleCheck = validateRequired(reqTitle, 'o assunto da solicitação');
    const bodyCheck = validateMinLength(reqText, 12, 'A descrição');
    if (!titleCheck.valid || !bodyCheck.valid) {
      setReqError(titleCheck.message ?? bodyCheck.message);
      return;
    }
    const res = createConversationRequest({
      title: reqTitle,
      category: reqCategory,
      relatedLabel: reqCategory === 'project' ? reqProjectLabel : undefined,
      text: reqText,
      outOfScope: reqOutOfScope,
    });
    if (res.ok) {
      setReqTitle('');
      setReqText('');
      setReqOutOfScope(false);
      setReqError(undefined);
      setNewModalOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold text-[#F2F4F7]">Conversas e solicitações</h1>
          <p className="text-[14px] text-[#A3AEBA] mt-1">
            Comunicação organizada por projeto, entrega, solicitações gerais e decisões de reunião.
          </p>
        </div>
        <Button
          variant="primary"
          disabled={!canCreate}
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => setNewModalOpen(true)}
        >
          Nova solicitação
        </Button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Filtrar conversas por tipo"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: 'all', label: 'Todas', count: conversations.length },
            { value: 'project', label: 'Projetos' },
            { value: 'deliverable', label: 'Entregas' },
            { value: 'meeting', label: 'Atas e decisões' },
            { value: 'general', label: 'Assuntos gerais' },
          ]}
        />
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Buscar assunto ou responsável..."
          className="md:w-72"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="w-5 h-5" />}
          title="Nenhuma conversa encontrada"
          description="Inicie uma nova solicitação ou limpe os filtros para consultar o histórico com a equipe EAGLE."
          actionLabel="Abrir nova solicitação"
          onAction={() => setNewModalOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Threads Column */}
          <Surface className="lg:col-span-5 divide-y divide-white/[0.06] overflow-hidden">
            {filtered.map((th) => {
              const selected = activeThread?.id === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setSelectedId(th.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    selected ? 'bg-[#1C2129]' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12px] text-[#A3AEBA]">
                    <span className="truncate">
                      {th.category === 'meeting'
                        ? 'Ata de reunião'
                        : th.relatedLabel ?? 'Assunto geral'}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {formatRelativeDate(th.updatedAt)}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2 mt-1">
                    <p className="text-[14px] font-semibold text-[#F2F4F7] leading-snug">
                      {th.title}
                    </p>
                    {th.unreadCount > 0 && (
                      <span className="text-[11px] font-bold text-[#0F1115] bg-[#9FDCE6] px-1.5 py-0.5 rounded-full tabular-nums shrink-0">
                        {th.unreadCount}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <StatusLabel status={th.status} className="text-[12px]" />
                    <span className="text-[12px] text-[#A3AEBA]">Resp.: {th.ownerName}</span>
                  </div>
                </button>
              );
            })}
          </Surface>

          {/* Active Thread View */}
          {activeThread && (
            <Surface className="lg:col-span-7 flex flex-col min-h-[520px] overflow-hidden">
              <div className="p-5 border-b border-white/[0.06] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusLabel status={activeThread.status} />
                  <span className="text-[12px] text-[#A3AEBA]">
                    Responsável EAGLE: <strong className="text-[#E6E9ED]">{activeThread.ownerName}</strong>
                  </span>
                </div>
                <h2 className="text-[18px] font-semibold text-[#F2F4F7]">{activeThread.title}</h2>
                {activeThread.outOfScope && (
                  <div className="p-3 rounded-[12px] bg-amber-500/10 border border-amber-400/25 text-[12px] text-amber-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>
                      Pedido adicional ao escopo contratado — sujeito a alinhamento de prazo e valor
                      antes da execução.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[420px]">
                {activeThread.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-3 ${
                      msg.authorOrg === 'client' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <Avatar
                      initials={getInitials(msg.authorName)}
                      size="sm"
                      tone={msg.authorOrg === 'agency' ? 'cyan' : 'default'}
                    />
                    <div
                      className={`max-w-[82%] p-4 rounded-[16px] space-y-1.5 ${
                        msg.authorOrg === 'client'
                          ? 'bg-[#1C2129] border border-[#9FDCE6]/20'
                          : 'bg-[#0F1115]/75 border border-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-[12px]">
                        <span className="font-semibold text-[#F2F4F7]">{msg.authorName}</span>
                        <span className="text-[#A3AEBA] tabular-nums">
                          {formatDateTime(msg.createdAt)}
                        </span>
                      </div>
                      <p className="text-[14px] text-[#E6E9ED] whitespace-pre-line leading-relaxed">
                        {msg.text}
                      </p>
                      {msg.attachmentName && (
                        <div className="pt-1.5 flex items-center gap-1.5 text-[12px] text-[#9FDCE6]">
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>{msg.attachmentName}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSendReply}
                className="p-4 border-t border-white/[0.06] bg-[#0F1115]/40 space-y-2.5"
              >
                {replyAttachment && (
                  <div className="flex items-center justify-between text-[12px] text-[#9FDCE6] px-3 py-1.5 rounded-[10px] bg-[#9FDCE6]/10">
                    <span className="inline-flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{replyAttachment}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyAttachment(undefined)}
                      className="text-[#E6E9ED] hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    aria-label="Responder nesta conversa"
                    placeholder="Escreva uma resposta ou mencione @responsável..."
                    className="flex-1 h-10 px-3.5 rounded-[12px] bg-[#1C2129] border border-white/[0.08] text-[14px] text-[#F2F4F7] placeholder:text-[#A3AEBA]/55 focus:border-[#9FDCE6] focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    aria-label="Mencionar diretora de conta"
                    onClick={() =>
                      setReplyText((prev) => `${prev}${prev ? ' ' : ''}@${activeBrand.accountLead.name} `)
                    }
                  >
                    <AtSign className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    aria-label="Anexar arquivo demonstrativo"
                    onClick={() => setReplyAttachment('Referencia_Briefing_Cliente.pdf')}
                  >
                    <Paperclip className="w-4 h-4" />
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={!replyText.trim()}
                    leftIcon={<Send className="w-4 h-4" />}
                  >
                    Enviar
                  </Button>
                </div>
              </form>
            </Surface>
          )}
        </div>
      )}

      {/* New Request Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="Nova solicitação ou mensagem"
        subtitle="Toda solicitação recebe confirmação imediata, responsável e acompanhamento de andamento."
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={handleCreateRequest}>
              Registrar solicitação
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateRequest} className="space-y-4">
          <TextInput
            label="Assunto"
            required
            value={reqTitle}
            onValueChange={(v) => {
              setReqTitle(v);
              setReqError(undefined);
            }}
            placeholder="Ex.: Nova landing page para campanha de verão"
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <Select
              label="Categoria"
              value={reqCategory}
              onChange={(e) => setReqCategory(e.target.value as ConversationThread['category'])}
              options={[
                { value: 'general', label: 'Assunto geral / Nova demanda' },
                { value: 'project', label: 'Relacionado a um projeto' },
                { value: 'deliverable', label: 'Dúvida sobre entrega' },
              ]}
            />
            {reqCategory === 'project' && (
              <Select
                label="Projeto"
                value={reqProjectLabel}
                onChange={(e) => setReqProjectLabel(e.target.value)}
                options={projects.map((p) => ({ value: p.name, label: p.name }))}
              />
            )}
          </div>
          <Textarea
            label="Detalhes da solicitação"
            required
            value={reqText}
            onChange={(e) => {
              setReqText(e.target.value);
              setReqError(undefined);
            }}
            error={reqError}
            placeholder="Descreva objetivo, prazo desejado e referências..."
          />
          <div className="p-3.5 rounded-[14px] bg-[#1C2129] border border-white/[0.06]">
            <ToggleSwitch
              checked={reqOutOfScope}
              onChange={setReqOutOfScope}
              label="Pedido adicional ao escopo contratado"
              description="Sinaliza para a EAGLE enviar estimativa de prazo e valor para aprovação prévia."
            />
          </div>
          <p className="text-[12px] text-[#A3AEBA] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#9FDCE6]" />
            <span>Responsável padrão: {activeBrand.accountLead.name}</span>
          </p>
        </form>
      </Modal>
    </div>
  );
}
