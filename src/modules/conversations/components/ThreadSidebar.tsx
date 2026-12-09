import {
  Briefcase,
  CalendarDays,
  CheckSquare,
  MessageSquare,
  Paperclip,
  Pin,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { ConversationThread } from '../../../shared/types/domain';
import { formatDateCompact } from '../../../shared/formatters';
import { Avatar } from '../../../shared/ui';
import type { ThreadFilterTab } from '../rules';
import { getConversationStatusDescriptor } from '../status';

export interface ThreadSidebarProps {
  threads: ConversationThread[];
  totalUnread: number;
  archivedCount: number;
  selectedId: string;
  filter: ThreadFilterTab;
  searchQuery: string;
  canCreate: boolean;
  referenceDay: string;
  onSelectThread: (threadId: string) => void;
  onChangeFilter: (filter: ThreadFilterTab) => void;
  onChangeSearch: (query: string) => void;
  onOpenNewRequest: () => void;
  bottomClearanceClass?: string;
}

function formatThreadTime(isoDateTime: string, referenceDay: string): string {
  const day = isoDateTime.slice(0, 10);
  if (day >= referenceDay) {
    return isoDateTime.slice(11, 16);
  }
  return formatDateCompact(isoDateTime);
}

function renderCategoryMiniIcon(category: ConversationThread['category']) {
  switch (category) {
    case 'project':
      return <Briefcase className="w-3 h-3 shrink-0" />;
    case 'deliverable':
      return <CheckSquare className="w-3 h-3 shrink-0" />;
    case 'meeting':
      return <CalendarDays className="w-3 h-3 shrink-0" />;
    default:
      return <MessageSquare className="w-3 h-3 shrink-0" />;
  }
}

const FILTER_OPTIONS: { id: ThreadFilterTab; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'unread', label: 'Não lidas' },
  { id: 'pinned', label: 'Fixadas' },
  { id: 'deliverable', label: 'Entregas' },
  { id: 'project', label: 'Projetos' },
  { id: 'archived', label: 'Arquivadas' },
];

export function ThreadSidebar({
  threads,
  totalUnread,
  archivedCount,
  selectedId,
  filter,
  searchQuery,
  canCreate,
  referenceDay,
  onSelectThread,
  onChangeFilter,
  onChangeSearch,
  onOpenNewRequest,
  bottomClearanceClass = '',
}: ThreadSidebarProps) {
  return (
    <aside
      aria-label="Lista de conversas"
      className={`w-full lg:w-[320px] xl:w-[356px] shrink-0 h-full border-r border-white/[0.06] bg-surface/55 flex flex-col min-h-0 ${bottomClearanceClass}`}
    >
      {/* Top Rail Header */}
      <div className="px-4 pt-4 pb-3 border-b border-white/[0.06] space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-[20px] font-semibold text-ink-strong tracking-tight">
              Conversas
            </h1>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-accent text-ink-on-accent text-[11px] font-bold tabular-nums">
                {totalUnread}
              </span>
            )}
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={onOpenNewRequest}
              aria-label="Nova solicitação"
              title="Nova solicitação"
              className="h-9 px-3 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-opacity cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova</span>
            </button>
          )}
        </div>

        {/* Flush Search Box */}
        <div className="relative">
          <Search className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Buscar conversas ou mensagens..."
            aria-label="Buscar conversas"
            className="w-full h-9 pl-9 pr-8 rounded-full bg-canvas border border-white/[0.08] text-[13px] text-ink-strong placeholder:text-ink-secondary/70 focus:outline-none focus:border-accent transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearch('')}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full hover:bg-elevated inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.filter((opt) => opt.id !== 'archived' || archivedCount > 0 || filter === 'archived').map(
            (opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeFilter(opt.id)}
                  className={`h-7 px-2.5 rounded-full text-[11.5px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'bg-contrast text-ink-on-accent'
                      : 'bg-canvas/70 text-ink-secondary hover:text-ink-strong border border-white/[0.06]'
                  }`}
                >
                  {opt.label}
                  {opt.id === 'archived' && archivedCount > 0 ? ` (${archivedCount})` : ''}
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Scrollable Thread List */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
        {threads.length === 0 ? (
          <div className="py-12 px-5 text-center space-y-1.5">
            <p className="text-[13.5px] font-medium text-ink-strong">Nenhuma conversa encontrada</p>
            <p className="text-[12px] text-ink-secondary">
              Ajuste o filtro ou inicie uma nova solicitação com a EAGLE.
            </p>
          </div>
        ) : (
          threads.map((thread) => {
            const active = thread.id === selectedId;
            const lastMsg = thread.messages[thread.messages.length - 1];
            const statusDesc = getConversationStatusDescriptor(thread.status);
            const hasUnread = thread.unreadCount > 0;
            const statusDotClass =
              statusDesc.tone === 'success'
                ? 'bg-status-success'
                : statusDesc.tone === 'warning'
                  ? 'bg-status-warning'
                  : statusDesc.tone === 'accent'
                    ? 'bg-accent'
                    : 'bg-ink-secondary/60';

            return (
              <button
                key={thread.id}
                type="button"
                onClick={() => onSelectThread(thread.id)}
                className={`relative w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start gap-3 ${
                  active
                    ? 'bg-elevated/85'
                    : 'hover:bg-white/[0.03]'
                }`}
              >
                {/* Active Edge Accent Indicator */}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-accent"
                  />
                )}

                {/* Owner Avatar with Live Agency Presence Dot */}
                <div className="relative shrink-0 mt-0.5">
                  <Avatar name={thread.ownerName} tone="agency" size="sm" />
                  <span
                    title="Equipe EAGLE online"
                    className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-status-success ring-2 ring-surface"
                  />
                </div>

                {/* Thread Content */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary min-w-0">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`} />
                      <span className="text-accent shrink-0">
                        {renderCategoryMiniIcon(thread.category)}
                      </span>
                      <span className="truncate">{thread.ownerName}</span>
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {thread.pinned && (
                        <Pin className="w-3 h-3 text-accent rotate-45" aria-label="Fixada" />
                      )}
                      <span
                        className={`text-[11px] tabular-nums ${
                          hasUnread ? 'text-accent font-semibold' : 'text-ink-secondary'
                        }`}
                      >
                        {formatThreadTime(thread.updatedAt, referenceDay)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-[13.5px] leading-snug truncate ${
                        hasUnread || active
                          ? 'font-semibold text-ink-strong'
                          : 'font-medium text-ink-primary'
                      }`}
                    >
                      {thread.title}
                    </p>
                    {hasUnread && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-ink-on-accent text-[10px] font-bold tabular-nums inline-flex items-center justify-center shrink-0">
                        {thread.unreadCount}
                      </span>
                    )}
                  </div>

                  {lastMsg && (
                    <p className="text-[12px] text-ink-secondary truncate flex items-center gap-1">
                      {lastMsg.attachmentName && (
                        <Paperclip className="w-3 h-3 text-accent shrink-0" />
                      )}
                      <span className="truncate">
                        {lastMsg.authorOrg === 'client' ? 'Você: ' : ''}
                        {lastMsg.text}
                      </span>
                    </p>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
