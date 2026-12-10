import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  BellOff,
  Briefcase,
  Check,
  CheckCheck,
  Layers,
  MessageSquare,
  PanelRightClose,
  Receipt,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react';
import type { PortalNotification } from '../../shared/types/domain';
import { formatCurrencyBRL, formatRelativeDate } from '../../shared/formatters';
import { Avatar } from '../../shared/ui';
import {
  computeNotificationCounts,
  filterNotificationsByTab,
  groupNotificationsByRecency,
  type NotificationFilterTab,
} from '../../modules/notifications/rules';
import {
  useApprovalsModule,
  useFinancialModule,
  useNavigation,
  useNotificationsModule,
  usePortalServices,
  useProjectsModule,
} from '../providers';

export interface NotificationsPanelProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORY_META: Record<
  PortalNotification['category'],
  {
    label: string;
    cta: string;
    toneClass: string;
    badgeBgClass: string;
  }
> = {
  new_version: {
    label: 'Nova versão',
    cta: 'Revisar peça',
    toneClass: 'text-accent',
    badgeBgClass: 'bg-accent/14 text-accent',
  },
  approval: {
    label: 'Aprovação',
    cta: 'Abrir aprovação',
    toneClass: 'text-accent',
    badgeBgClass: 'bg-accent/14 text-accent',
  },
  deadline: {
    label: 'Prazo crítico',
    cta: 'Ver agenda',
    toneClass: 'text-status-warning',
    badgeBgClass: 'bg-status-warning/15 text-status-warning',
  },
  comment: {
    label: 'Mensagem',
    cta: 'Responder',
    toneClass: 'text-ink-strong',
    badgeBgClass: 'bg-elevated text-ink-primary',
  },
  financial: {
    label: 'Financeiro',
    cta: 'Ver fatura',
    toneClass: 'text-status-success',
    badgeBgClass: 'bg-status-success/14 text-status-success',
  },
  report: {
    label: 'Relatório',
    cta: 'Abrir resultados',
    toneClass: 'text-accent',
    badgeBgClass: 'bg-accent/14 text-accent',
  },
  project_status: {
    label: 'Projeto',
    cta: 'Abrir projeto',
    toneClass: 'text-accent',
    badgeBgClass: 'bg-elevated text-ink-primary',
  },
};

function PanelContent({ onClose }: { onClose: () => void }) {
  const { navigateTo } = useNavigation();
  const {
    notifications,
    unreadCount,
    hasMore,
    loadingMore,
    loadMore,
    markNotificationRead,
    markAllNotificationsRead,
  } = useNotificationsModule();
  const { deliverables } = useApprovalsModule();
  const { projects } = useProjectsModule();
  const { invoices } = useFinancialModule();
  const { clock } = usePortalServices();

  const [tab, setTab] = useState<NotificationFilterTab>('all');

  const counts = useMemo(() => computeNotificationCounts(notifications), [notifications]);
  const filtered = useMemo(
    () => filterNotificationsByTab(notifications, tab),
    [notifications, tab],
  );
  const groups = useMemo(
    () => groupNotificationsByRecency(filtered, clock.nowIso()),
    [filtered, clock],
  );

  const handleOpenNotification = (notif: PortalNotification) => {
    markNotificationRead(notif.id);
    navigateTo(notif.targetSection, notif.targetItemId ?? null);
    // On mobile/tablet close overlay sheet automatically; on desktop keep docked panel calm
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onClose();
    }
  };

  const renderCard = (notif: PortalNotification) => {
    const meta = CATEGORY_META[notif.category];
    const matchedDeliverable =
      notif.targetItemId && (notif.category === 'new_version' || notif.category === 'approval')
        ? deliverables.find((d) => d.id === notif.targetItemId)
        : undefined;
    const deliverableThumb = matchedDeliverable
      ? (matchedDeliverable.versions.find(
          (v) => v.versionNumber === matchedDeliverable.currentVersion,
        ) ?? matchedDeliverable.versions[0])?.slides[0]?.imageUrl
      : undefined;

    const matchedInvoice =
      notif.category === 'financial'
        ? invoices.find((inv) => inv.id === notif.targetItemId) ??
          invoices.find((inv) => inv.status === 'open' || inv.status === 'overdue')
        : undefined;

    const matchedProject =
      notif.category === 'project_status' && notif.targetItemId
        ? projects.find((p) => p.id === notif.targetItemId)
        : undefined;

    const isDeadline = notif.category === 'deadline';
    const isComment = notif.category === 'comment';

    return (
      <div
        key={notif.id}
        role="button"
        tabIndex={0}
        onClick={() => handleOpenNotification(notif)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpenNotification(notif);
          }
        }}
        className={`group relative rounded-[20px] p-3.5 border transition-all duration-150 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-accent ${
          isDeadline
            ? 'border-status-warning/30 bg-status-warning/[0.06] hover:bg-status-warning/[0.10]'
            : !notif.read
              ? 'bg-elevated/75 border-accent/25 hover:border-accent/45 hover:bg-elevated'
              : 'bg-canvas/55 border-white/[0.06] hover:border-white/[0.14] hover:bg-elevated/45'
        }`}
      >
        {/* Top Meta Strip: Category Badge + Relative Time + Quick Mark-Read */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {!notif.read && (
              <span
                aria-label="Não lida"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isDeadline ? 'bg-status-warning' : 'bg-accent'
                }`}
              />
            )}
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold tracking-wide ${meta.badgeBgClass}`}
            >
              {notif.category === 'new_version' || notif.category === 'approval' ? (
                <Layers className="w-3 h-3" />
              ) : isDeadline ? (
                <AlertTriangle className="w-3 h-3" />
              ) : isComment ? (
                <MessageSquare className="w-3 h-3" />
              ) : notif.category === 'financial' ? (
                <Receipt className="w-3 h-3" />
              ) : notif.category === 'report' ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <Briefcase className="w-3 h-3" />
              )}
              <span>{meta.label}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-ink-secondary tabular-nums">
              {formatRelativeDate(notif.createdAt, new Date(clock.nowIso()))}
            </span>
            {!notif.read && (
              <button
                type="button"
                aria-label="Marcar notificação como lida"
                title="Marcar como lida"
                onClick={(e) => {
                  e.stopPropagation();
                  markNotificationRead(notif.id);
                }}
                className="w-6 h-6 rounded-full bg-surface/90 border border-white/[0.08] text-ink-secondary hover:text-accent hover:border-accent/40 inline-flex items-center justify-center opacity-80 group-hover:opacity-100 transition-all cursor-pointer"
              >
                <Check className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Category-Specific Body Anatomy */}
        {deliverableThumb && matchedDeliverable ? (
          <div className="flex items-start gap-3">
            <div className="relative w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-white/[0.1] bg-canvas">
              <img
                src={deliverableThumb}
                alt={matchedDeliverable.title}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/75 text-[#F2F4F7] text-[9.5px] font-semibold tabular-nums">
                v{matchedDeliverable.currentVersion}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium text-ink-strong leading-snug line-clamp-2">
                {notif.title}
              </p>
              <p className="text-[12px] text-ink-secondary mt-1 line-clamp-2 leading-relaxed">
                {notif.description}
              </p>
            </div>
          </div>
        ) : isComment ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <Avatar name="Marina Costa" tone="agency" size="xs" />
              <p className="text-[13px] font-medium text-ink-strong leading-snug truncate">
                {notif.title}
              </p>
            </div>
            <p className="text-[12px] text-ink-primary bg-surface/90 border border-white/[0.06] border-l-2 border-l-accent rounded-xl px-3 py-2 leading-relaxed line-clamp-2">
              {notif.description}
            </p>
          </div>
        ) : (
          <div>
            <p className="text-[13.5px] font-medium text-ink-strong leading-snug">
              {notif.title}
            </p>
            <p className="text-[12px] text-ink-secondary mt-1 leading-relaxed">
              {notif.description}
            </p>
          </div>
        )}

        {/* Contextual Live Data Strip for Financial / Project / Report */}
        {matchedInvoice && (
          <div className="mt-2.5 px-3 py-2 rounded-xl bg-surface border border-white/[0.06] flex items-center justify-between gap-2 text-[11.5px]">
            <span className="font-mono text-ink-secondary truncate">{matchedInvoice.number}</span>
            <span className="font-semibold text-ink-strong tabular-nums shrink-0">
              {formatCurrencyBRL(matchedInvoice.amount)}
              {matchedInvoice.fiscalNote?.number ? ' · NFS-e' : ''}
            </span>
          </div>
        )}

        {matchedProject && (
          <div className="mt-2.5 flex items-center gap-2.5">
            <div className="flex-1 h-1.5 rounded-full bg-surface overflow-hidden">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${matchedProject.progress}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-ink-secondary tabular-nums">
              {matchedProject.progress}%
            </span>
          </div>
        )}

        {/* Action Footer Row */}
        <div className="mt-3 pt-2.5 border-t border-white/[0.05] flex items-center justify-between gap-2">
          <span
            className={`text-[11.5px] font-medium inline-flex items-center gap-1 ${
              notif.requiresAction ? meta.toneClass : 'text-ink-secondary group-hover:text-ink-strong'
            }`}
          >
            <span>{meta.cta}</span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>

          {notif.requiresAction && (
            <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-contrast text-ink-on-accent">
              Ação
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-white/[0.06] shrink-0 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-[17px] font-semibold text-ink-strong tracking-tight">
              Notificações
            </h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-accent text-ink-on-accent text-[11px] font-bold tabular-nums">
                {unreadCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                title="Marcar todas como lidas"
                aria-label="Marcar todas como lidas"
                className="h-8 px-2.5 rounded-full text-[11.5px] font-medium text-ink-secondary hover:text-accent hover:bg-white/[0.05] inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ler todas</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Recolher painel de notificações"
              title="Recolher painel"
              className="w-8 h-8 rounded-full bg-elevated/70 hover:bg-elevated border border-white/[0.06] inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer"
            >
              <PanelRightClose className="w-4 h-4 hidden lg:block" />
              <X className="w-4 h-4 lg:hidden" />
            </button>
          </div>
        </div>

        {/* Filter Segmented Strip */}
        <div
          role="tablist"
          aria-label="Filtrar notificações"
          className="grid grid-cols-3 gap-1 p-1 rounded-full bg-canvas border border-white/[0.06]"
        >
          {(
            [
              { id: 'all', label: 'Todas', count: counts.all },
              { id: 'action', label: 'Ação', count: counts.action },
              { id: 'unread', label: 'Não lidas', count: counts.unread },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`h-8 rounded-full text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-contrast text-ink-on-accent font-semibold shadow-sm'
                    : 'text-ink-secondary hover:text-ink-strong'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`text-[10.5px] tabular-nums ${
                    active ? 'text-ink-on-accent/70' : 'text-ink-secondary/75'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {filtered.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-3">
            <span className="w-11 h-11 rounded-2xl bg-elevated text-ink-secondary inline-flex items-center justify-center mx-auto">
              <BellOff className="w-5 h-5" />
            </span>
            <div>
              <p className="text-[14px] font-medium text-ink-strong">Tudo em dia por aqui</p>
              <p className="text-[12.5px] text-ink-secondary mt-1">
                {tab === 'unread'
                  ? 'Nenhuma notificação não lida nesta marca.'
                  : tab === 'action'
                    ? 'Nenhuma ação pendente aguardando sua resposta.'
                    : 'As atualizações da EAGLE aparecerão aqui em tempo real.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {groups.today.length > 0 && (
              <section aria-label="Notificações de hoje" className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-secondary">
                    Hoje
                  </span>
                  <span className="text-[11px] text-ink-secondary tabular-nums">
                    {groups.today.length}
                  </span>
                </div>
                <div className="space-y-2.5">{groups.today.map(renderCard)}</div>
              </section>
            )}

            {groups.earlier.length > 0 && (
              <section aria-label="Notificações anteriores" className="space-y-2.5">
                <div className="flex items-center justify-between px-1 pt-1">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-secondary">
                    Anteriores
                  </span>
                  <span className="text-[11px] text-ink-secondary tabular-nums">
                    {groups.earlier.length}
                  </span>
                </div>
                <div className="space-y-2.5">{groups.earlier.map(renderCard)}</div>
              </section>
            )}

            {hasMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={loadMore}
                  className="h-8 px-4 rounded-full bg-elevated hover:bg-canvas border border-white/[0.08] text-[12px] font-medium text-ink-secondary hover:text-ink-strong transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {loadingMore ? 'Carregando...' : 'Carregar anteriores'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Compact Footer */}
      <div className="px-5 py-3.5 border-t border-white/[0.06] bg-canvas/45 flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11.5px] text-ink-secondary tabular-nums">
          {counts.action > 0
            ? `${counts.action} ${counts.action === 1 ? 'ação pendente' : 'ações pendentes'}`
            : 'Sem ações pendentes'}
        </span>
        <button
          type="button"
          onClick={() => {
            navigateTo('settings');
            if (typeof window !== 'undefined' && window.innerWidth < 1024) {
              onClose();
            }
          }}
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary hover:text-accent transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Preferências</span>
        </button>
      </div>
    </div>
  );
}

export function NotificationsPanel({ open, onClose }: NotificationsPanelProps) {
  return (
    <>
      {/* Desktop (lg+): True Push-Shell Docked Right Panel (ZERO backdrop overlay) */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            key="desktop-notifications-rail"
            aria-label="Central de notificações acoplada"
            initial={{ width: 0, opacity: 0, marginRight: 0 }}
            animate={{ width: 368, opacity: 1, marginRight: 16 }}
            exit={{ width: 0, opacity: 0, marginRight: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="hidden lg:block shrink-0 overflow-hidden self-stretch z-30"
          >
            <div className="w-[368px] sticky top-4 h-[calc(100vh-32px)] my-4 rounded-[28px] bg-surface border border-white/[0.08] shadow-[var(--shadow-floating)] overflow-hidden">
              <PanelContent onClose={onClose} />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile & Tablet (< lg): Clean Floating Right Sheet */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="mobile-notifications-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
            className="lg:hidden fixed inset-0 z-[60] flex justify-end p-3 bg-[var(--surface-backdrop)] backdrop-blur-sm"
          >
            <motion.aside
              aria-label="Central de notificações"
              initial={{ x: '100%', opacity: 0.9 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0.9 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-[min(392px,calc(100vw-24px))] h-full rounded-[28px] bg-surface border border-white/[0.1] shadow-[var(--shadow-floating)] overflow-hidden"
            >
              <PanelContent onClose={onClose} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
