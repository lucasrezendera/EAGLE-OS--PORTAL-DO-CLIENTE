import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutGrid,
  FolderKanban,
  CheckSquare,
  CalendarDays,
  LineChart,
  MessageSquare,
  Receipt,
  FolderArchive,
  Settings,
  Layers,
  Bell,
  HelpCircle,
  Search,
  ChevronDown,
  LogOut,
  Menu,
  X,
  ArrowUpRight,
  Check,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { NavSection } from '../../types/portal';
import { Avatar, ToastContainer } from '../ui/DataDisplay';
import { Button, IconButton } from '../ui/Button';
import { Modal, SideDrawer } from '../ui/Overlay';
import { SearchInput } from '../ui/Input';
import { formatRelativeDate, getInitials } from '../../utils/formatters';
import { getRoleDisplayName } from '../../utils/permissions';

interface NavItemConfig {
  id: NavSection;
  label: string;
  shortLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItemConfig[] = [
  { id: 'overview', label: 'Visão geral', shortLabel: 'Início', Icon: LayoutGrid },
  { id: 'projects', label: 'Projetos', shortLabel: 'Projetos', Icon: FolderKanban },
  { id: 'approvals', label: 'Entregas e aprovações', shortLabel: 'Aprovar', Icon: CheckSquare },
  { id: 'calendar', label: 'Calendário', shortLabel: 'Agenda', Icon: CalendarDays },
  { id: 'results', label: 'Resultados', shortLabel: 'Resultados', Icon: LineChart },
  { id: 'conversations', label: 'Conversas', shortLabel: 'Conversas', Icon: MessageSquare },
  { id: 'financial', label: 'Financeiro', shortLabel: 'Financeiro', Icon: Receipt },
  { id: 'files', label: 'Arquivos', shortLabel: 'Arquivos', Icon: FolderArchive },
];

export function EagleMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 10.5L16.5 6L27 10.5L17.5 14.5L24.5 17.5L11.5 24.5L14.5 16.5L5 10.5Z"
        fill="#9FDCE6"
      />
      <path d="M8.5 18L13.5 16.5L11.5 24.5L8.5 18Z" fill="#F2F4F7" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activeSection,
    navigateTo,
    brands,
    activeBrand,
    switchBrand,
    currentUser,
    logout,
    deliverables,
    projects,
    invoices,
    files,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    toasts,
    dismissToast,
  } = usePortal();

  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');

  const pendingApprovalsCount = useMemo(
    () =>
      deliverables.filter(
        (d) => d.status === 'waiting_approval' || d.status === 'adjustment_requested',
      ).length,
    [deliverables],
  );

  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setBrandMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentSectionTitle = useMemo(() => {
    if (activeSection === 'settings') return 'Conta e configurações';
    if (activeSection === 'catalog') return 'Biblioteca de componentes';
    return PRIMARY_NAV.find((n) => n.id === activeSection)?.label ?? 'Visão geral';
  }, [activeSection]);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { label: string; meta: string; section: NavSection; itemId?: string }[] = [];
    projects.forEach((p) => {
      if (p.name.toLowerCase().includes(q)) {
        results.push({ label: p.name, meta: 'Projeto', section: 'projects', itemId: p.id });
      }
    });
    deliverables.forEach((d) => {
      if (d.title.toLowerCase().includes(q) || d.campaign.toLowerCase().includes(q)) {
        results.push({ label: d.title, meta: `Entrega · ${d.channel}`, section: 'approvals', itemId: d.id });
      }
    });
    invoices.forEach((inv) => {
      if (inv.number.toLowerCase().includes(q) || inv.periodLabel.toLowerCase().includes(q)) {
        results.push({ label: `${inv.number} · ${inv.periodLabel}`, meta: 'Fatura', section: 'financial' });
      }
    });
    files.forEach((f) => {
      if (f.name.toLowerCase().includes(q)) {
        results.push({ label: f.name, meta: `Arquivo · ${f.category}`, section: 'files' });
      }
    });
    return results.slice(0, 8);
  }, [globalQuery, projects, deliverables, invoices, files]);

  return (
    <div className="min-h-screen bg-[#0F1115] text-[#E6E9ED] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[256px] lg:shrink-0 border-r border-white/[0.06] bg-[#151922] sticky top-0 h-screen">
        <div className="px-5 h-16 flex items-center gap-2.5 border-b border-white/[0.06]">
          <EagleMark className="w-6 h-6 shrink-0" />
          <span className="text-[17px] font-bold tracking-tight text-[#F2F4F7] whitespace-nowrap">
            EAGLE OS
          </span>
        </div>

        {/* Brand Switcher */}
        <div className="p-3 border-b border-white/[0.06] relative">
          <button
            type="button"
            aria-expanded={brandMenuOpen}
            aria-label="Alternar empresa ou marca"
            onClick={() => setBrandMenuOpen((prev) => !prev)}
            className="w-full px-3 py-2.5 rounded-[14px] bg-[#1C2129] hover:bg-[#222833] border border-white/[0.07] flex items-center justify-between gap-2.5 transition-colors text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-[10px] bg-[#9FDCE6]/15 text-[#9FDCE6] font-semibold text-[12px] flex items-center justify-center shrink-0">
                {activeBrand.monogram}
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#F2F4F7] truncate">
                  {activeBrand.name}
                </p>
                <p className="text-[11px] text-[#A3AEBA] truncate">{activeBrand.planName}</p>
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-[#A3AEBA] shrink-0" aria-hidden="true" />
          </button>

          {brandMenuOpen && (
            <div className="absolute left-3 right-3 top-[68px] z-30 rounded-[16px] bg-[#1C2129] border border-white/[0.1] shadow-2xl p-1.5">
              <p className="px-2.5 py-1.5 text-[11px] text-[#A3AEBA]">
                Marcas vinculadas à sua conta
              </p>
              {brands.map((brand) => {
                const selected = brand.id === activeBrand.id;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    onClick={() => {
                      switchBrand(brand.id);
                      setBrandMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-[11px] flex items-center justify-between gap-2 text-left transition-colors ${
                      selected
                        ? 'bg-[#9FDCE6]/14 text-[#F2F4F7]'
                        : 'text-[#A3AEBA] hover:bg-white/[0.05] hover:text-[#F2F4F7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium truncate">{brand.name}</p>
                      <p className="text-[11px] text-[#A3AEBA] truncate">{brand.segment}</p>
                    </div>
                    {selected && <Check className="w-4 h-4 text-[#9FDCE6] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {PRIMARY_NAV.map(({ id, label, Icon }) => {
            const active = activeSection === id;
            const badgeCount = id === 'approvals' ? pendingApprovalsCount : 0;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigateTo(id)}
                className={`w-full px-3.5 h-10 rounded-[12px] flex items-center justify-between gap-2.5 text-[14px] font-medium ${
                  active
                    ? 'bg-[#F2F4F7] text-[#0F1115]'
                    : 'text-[#A3AEBA] hover:text-[#F2F4F7] hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`text-[12px] font-semibold tabular-nums ${
                      active ? 'text-[#0F1115]' : 'text-[#9FDCE6]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Links */}
        <div className="p-3 border-t border-white/[0.06] space-y-1">
          <button
            type="button"
            onClick={() => navigateTo('settings')}
            aria-current={activeSection === 'settings' ? 'page' : undefined}
            className={`w-full px-3.5 h-9 rounded-[11px] flex items-center gap-2.5 text-[13px] font-medium transition-colors ${
              activeSection === 'settings'
                ? 'bg-[#1C2129] text-[#F2F4F7]'
                : 'text-[#A3AEBA] hover:text-[#F2F4F7] hover:bg-white/[0.04]'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Conta e permissões</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('catalog')}
            aria-current={activeSection === 'catalog' ? 'page' : undefined}
            className={`w-full px-3.5 h-9 rounded-[11px] flex items-center gap-2.5 text-[13px] font-medium transition-colors ${
              activeSection === 'catalog'
                ? 'bg-[#1C2129] text-[#F2F4F7]'
                : 'text-[#A3AEBA] hover:text-[#F2F4F7] hover:bg-white/[0.04]'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Biblioteca UI</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Clean Single-Row Header */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 border-b border-white/[0.06] eagle-glass flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Abrir menu de navegação"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-9 h-9 rounded-full bg-[#1C2129] text-[#E6E9ED] flex items-center justify-center shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-[14px] min-w-0">
              <span className="text-[#A3AEBA] hidden sm:inline truncate">{activeBrand.name}</span>
              <span className="text-[#A3AEBA]/40 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-[#F2F4F7] truncate">{currentSectionTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Abrir busca global"
              className="h-9 px-3 rounded-full bg-[#1C2129] border border-white/[0.07] hover:border-white/[0.14] text-[#A3AEBA] hover:text-[#F2F4F7] flex items-center gap-2 text-[13px] transition-colors"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Buscar no portal</span>
              <span className="hidden lg:inline text-[11px] text-[#A3AEBA]/60 font-mono">⌘K</span>
            </button>

            <div className="relative">
              <IconButton
                label={`Notificações${unreadNotifsCount > 0 ? ` (${unreadNotifsCount} não lidas)` : ''}`}
                onClick={() => setNotifOpen(true)}
              >
                <Bell className="w-4 h-4" />
              </IconButton>
              {unreadNotifsCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#9FDCE6] text-[#0F1115] text-[10px] font-bold flex items-center justify-center tabular-nums"
                >
                  {unreadNotifsCount}
                </span>
              )}
            </div>

            <IconButton label="Ajuda e atendimento" onClick={() => setHelpOpen(true)}>
              <HelpCircle className="w-4 h-4" />
            </IconButton>

            {/* User Menu */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={userMenuOpen}
                aria-label="Menu da conta"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full hover:bg-white/[0.05] transition-colors"
              >
                <Avatar initials={getInitials(currentUser.name)} name={currentUser.name} size="sm" tone="cyan" />
                <span className="hidden xl:inline text-[13px] font-medium text-[#E6E9ED] max-w-[130px] truncate">
                  {currentUser.name.split(' ')[0]}
                </span>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-[18px] bg-[#1C2129] border border-white/[0.1] shadow-2xl p-2 z-30">
                  <div className="px-3 py-2.5 border-b border-white/[0.06]">
                    <p className="text-[14px] font-semibold text-[#F2F4F7]">{currentUser.name}</p>
                    <p className="text-[12px] text-[#A3AEBA] truncate">{currentUser.email}</p>
                    <p className="text-[12px] text-[#9FDCE6] mt-1">
                      {getRoleDisplayName(currentUser.role)}
                    </p>
                  </div>
                  <div className="pt-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        navigateTo('settings');
                      }}
                      className="w-full px-3 py-2 rounded-[10px] text-[13px] text-[#E6E9ED] hover:bg-white/[0.06] flex items-center gap-2 text-left"
                    >
                      <Settings className="w-4 h-4 text-[#A3AEBA]" />
                      <span>Configurações e segurança</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        logout();
                      }}
                      className="w-full px-3 py-2 rounded-[10px] text-[13px] text-red-300 hover:bg-red-500/10 flex items-center gap-2 text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Encerrar sessão</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Subtle Demonstrative Context Line */}
        <div className="px-4 sm:px-6 lg:px-8 py-2 border-b border-white/[0.04] bg-[#151922]/50 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#A3AEBA]">
          <span>
            Ambiente demonstrativo EAGLE OS · Empresa fictícia:{' '}
            <strong className="text-[#E6E9ED] font-medium">{activeBrand.name}</strong> · Atendimento:{' '}
            {activeBrand.accountLead.name}
          </span>
          <button
            type="button"
            onClick={() => navigateTo('settings')}
            className="text-[#9FDCE6] hover:text-[#C9EEF5] font-medium transition-colors"
          >
            Perfil ativo: {getRoleDisplayName(currentUser.role)}
          </button>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (<= 15% viewport height) */}
      <nav
        aria-label="Navegação rápida mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-20 h-16 eagle-glass border-t border-white/[0.08] px-2 grid grid-cols-5 items-center"
      >
        {(['overview', 'approvals', 'calendar', 'results', 'financial'] as NavSection[]).map((id) => {
          const item = PRIMARY_NAV.find((n) => n.id === id)!;
          const Icon = item.Icon;
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigateTo(id)}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-[12px] text-[11px] font-medium ${
                active ? 'text-[#9FDCE6]' : 'text-[#A3AEBA]'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-[280px] max-w-[85vw] h-full bg-[#151922] border-r border-white/[0.08] flex flex-col p-4">
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <EagleMark className="w-6 h-6" />
                <span className="font-bold text-[#F2F4F7]">EAGLE OS</span>
              </div>
              <IconButton label="Fechar menu" variant="subtle" size="sm" onClick={() => setMobileMenuOpen(false)}>
                <X className="w-4 h-4" />
              </IconButton>
            </div>

            <div className="py-3 border-b border-white/[0.06] space-y-1.5">
              <p className="text-[11px] text-[#A3AEBA] px-2">Alternar marca</p>
              {brands.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    switchBrand(b.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-[10px] text-left text-[13px] flex items-center justify-between ${
                    b.id === activeBrand.id ? 'bg-[#9FDCE6]/15 text-[#F2F4F7]' : 'text-[#A3AEBA]'
                  }`}
                >
                  <span>{b.name}</span>
                  {b.id === activeBrand.id && <Check className="w-4 h-4 text-[#9FDCE6]" />}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              {PRIMARY_NAV.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    navigateTo(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full px-3 h-10 rounded-[12px] flex items-center gap-2.5 text-[14px] font-medium ${
                    activeSection === id
                      ? 'bg-[#F2F4F7] text-[#0F1115]'
                      : 'text-[#A3AEBA] hover:text-[#F2F4F7]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  navigateTo('settings');
                  setMobileMenuOpen(false);
                }}
                className="w-full px-3 h-10 rounded-[12px] flex items-center gap-2.5 text-[14px] text-[#A3AEBA]"
              >
                <Settings className="w-4 h-4" />
                <span>Conta e permissões</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  navigateTo('catalog');
                  setMobileMenuOpen(false);
                }}
                className="w-full px-3 h-10 rounded-[12px] flex items-center gap-2.5 text-[14px] text-[#A3AEBA]"
              >
                <Layers className="w-4 h-4" />
                <span>Biblioteca UI</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notifications Drawer */}
      <SideDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Central de notificações"
        subtitle={`Atualizações automáticas de ${activeBrand.name}`}
      >
        <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-white/[0.06]">
          <span className="text-[13px] text-[#A3AEBA] tabular-nums">
            {unreadNotifsCount} não lidas · {notifications.filter((n) => n.requiresAction).length}{' '}
            exigem sua ação
          </span>
          <div className="flex items-center gap-2">
            {unreadNotifsCount > 0 && (
              <Button variant="ghost" size="sm" onClick={markAllNotificationsRead}>
                Marcar tudo como lido
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {notifications.map((notif) => (
            <button
              key={notif.id}
              type="button"
              onClick={() => {
                markNotificationRead(notif.id);
                setNotifOpen(false);
                navigateTo(notif.targetSection, notif.targetItemId);
              }}
              className={`w-full text-left p-4 rounded-[16px] border transition-colors ${
                notif.read
                  ? 'bg-[#151922] border-white/[0.05] hover:border-white/[0.12]'
                  : 'bg-[#1C2129] border-[#9FDCE6]/25 hover:border-[#9FDCE6]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[12px] text-[#A3AEBA] mb-1">
                <span className={notif.requiresAction ? 'text-[#9FDCE6] font-medium' : ''}>
                  {notif.requiresAction ? 'Ação necessária' : 'Atualização de status'}
                </span>
                <span className="tabular-nums">{formatRelativeDate(notif.createdAt)}</span>
              </div>
              <p className="text-[14px] font-semibold text-[#F2F4F7]">{notif.title}</p>
              <p className="text-[13px] text-[#A3AEBA] mt-1 leading-relaxed">{notif.description}</p>
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#9FDCE6] mt-2.5">
                <span>Abrir item relacionado</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>

        <div className="mt-6 pt-4 border-t border-white/[0.06] flex justify-end">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setNotifOpen(false);
              navigateTo('settings');
            }}
          >
            Configurar canais de alerta
          </Button>
        </div>
      </SideDrawer>

      {/* Global Search / Command Modal */}
      <Modal
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          setGlobalQuery('');
        }}
        title="Busca rápida no portal"
        subtitle="Encontre projetos, peças para aprovação, faturas ou arquivos"
      >
        <SearchInput
          value={globalQuery}
          onChange={setGlobalQuery}
          placeholder="Digite o nome de um projeto, peça, fatura ou arquivo..."
          ariaLabel="Busca rápida no portal"
        />
        <div className="mt-4 space-y-1.5">
          {globalQuery.trim() === '' ? (
            <div className="space-y-2 pt-2">
              <p className="text-[12px] text-[#A3AEBA]">Atalhos frequentes</p>
              <div className="grid grid-cols-2 gap-2">
                {PRIMARY_NAV.map((nav) => (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => {
                      navigateTo(nav.id);
                      setSearchOpen(false);
                    }}
                    className="px-3 py-2.5 rounded-[12px] bg-[#1C2129] hover:bg-[#232934] text-left text-[13px] text-[#E6E9ED] flex items-center gap-2"
                  >
                    <nav.Icon className="w-4 h-4 text-[#9FDCE6]" />
                    <span>{nav.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : searchResults.length === 0 ? (
            <p className="py-8 text-center text-[14px] text-[#A3AEBA]">
              Nenhum item encontrado para "{globalQuery}".
            </p>
          ) : (
            searchResults.map((res, idx) => (
              <button
                key={`${res.label}-${idx}`}
                type="button"
                onClick={() => {
                  navigateTo(res.section, res.itemId);
                  setSearchOpen(false);
                  setGlobalQuery('');
                }}
                className="w-full px-3.5 py-2.5 rounded-[12px] bg-[#1C2129] hover:bg-[#242B36] flex items-center justify-between gap-3 text-left"
              >
                <span className="text-[14px] text-[#F2F4F7] truncate">{res.label}</span>
                <span className="text-[12px] text-[#A3AEBA] shrink-0">{res.meta}</span>
              </button>
            ))
          )}
        </div>
      </Modal>

      {/* Help Modal */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Ajuda e atendimento EAGLE"
        subtitle="Canal direto com o squad dedicado da sua marca"
        footer={
          <>
            <Button variant="ghost" onClick={() => setHelpOpen(false)}>
              Fechar
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setHelpOpen(false);
                navigateTo('conversations');
              }}
            >
              Abrir conversa com a equipe
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-[14px]">
          <div className="p-4 rounded-[16px] bg-[#1C2129] border border-white/[0.06]">
            <p className="text-[12px] text-[#A3AEBA]">Responsável pela sua conta</p>
            <p className="text-[15px] font-semibold text-[#F2F4F7] mt-0.5">
              {activeBrand.accountLead.name}
            </p>
            <p className="text-[13px] text-[#A3AEBA]">
              {activeBrand.accountLead.roleTitle} · {activeBrand.accountLead.email}
            </p>
          </div>
          <div className="space-y-2.5 text-[#A3AEBA] leading-relaxed">
            <p className="text-[#F2F4F7] font-medium">Prazos padrão de atendimento</p>
            <p>
              • Ajustes em peças criativas: retorno em até 24h úteis após registro no estúdio de aprovação.
            </p>
            <p>
              • Solicitações fora do escopo mensal: envio de estimativa de prazo e valor antes da execução.
            </p>
            <p>• Conferência financeira e emissão de NFS-e: até 1 dia útil após envio do comprovante.</p>
          </div>
        </div>
      </Modal>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
