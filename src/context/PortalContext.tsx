import React, { createContext, useContext, useMemo, useState, useCallback } from 'react';
import {
  AssetFile,
  Brand,
  BrandResults,
  CalendarPublication,
  ClientUser,
  ContractDocument,
  ConversationThread,
  Deliverable,
  DeliverableAnnotation,
  InvoiceRecord,
  NavSection,
  NotificationPreferences,
  PortalNotification,
  Project,
  ToastMessage,
  UserRole,
} from '../types/portal';
import {
  DEFAULT_NOTIFICATION_PREFS,
  DEMO_BRANDS,
  DEMO_CALENDAR,
  DEMO_CONTRACTS,
  DEMO_CONVERSATIONS,
  DEMO_DELIVERABLES,
  DEMO_FILES,
  DEMO_INVOICES,
  DEMO_NOTIFICATIONS,
  DEMO_PROJECTS,
  DEMO_RESULTS,
  DEMO_USERS,
} from '../data/demoData';
import {
  applyDeliverableAdjustmentRequest,
  applyDeliverableApproval,
  createRevisedVersion,
} from '../utils/approvalWorkflow';
import { assertPermission } from '../utils/permissions';

interface PortalContextValue {
  isAuthenticated: boolean;
  loginAsUser: (email: string) => void;
  logout: () => void;

  activeSection: NavSection;
  navigateTo: (section: NavSection, itemId?: string) => void;
  focusedItemId: string | null;
  clearFocusedItem: () => void;

  brands: Brand[];
  activeBrand: Brand;
  switchBrand: (brandId: string) => void;

  users: ClientUser[];
  currentUser: ClientUser;
  switchDemoRole: (role: UserRole) => void;
  inviteUser: (payload: { name: string; email: string; phone: string; role: UserRole }) => { ok: boolean; error?: string };
  toggleTwoFactor: () => void;

  // Brand-scoped views
  projects: Project[];
  deliverables: Deliverable[];
  calendarItems: CalendarPublication[];
  results: BrandResults;
  conversations: ConversationThread[];
  invoices: InvoiceRecord[];
  contracts: ContractDocument[];
  files: AssetFile[];
  notifications: PortalNotification[];
  notificationPrefs: NotificationPreferences;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => void;

  // Interactive mutations (all guarded by RBAC)
  approveDeliverable: (deliverableId: string, note?: string) => { ok: boolean; error?: string };
  requestDeliverableAdjustment: (deliverableId: string, reason: string) => { ok: boolean; error?: string };
  simulateAgencyNewVersion: (deliverableId: string, summary: string) => void;
  addDeliverableAnnotation: (
    deliverableId: string,
    annotation: Omit<DeliverableAnnotation, 'id' | 'authorName' | 'authorOrg' | 'createdAt'>,
  ) => { ok: boolean; error?: string };
  requestCalendarReschedule: (
    pubId: string,
    newDate: string,
    newTime: string,
    reason: string,
  ) => { ok: boolean; error?: string };
  markRequirementSent: (projectId: string, reqId: string) => void;
  sendMessageInThread: (threadId: string, text: string, attachmentName?: string) => void;
  createConversationRequest: (payload: {
    title: string;
    category: ConversationThread['category'];
    relatedLabel?: string;
    text: string;
    outOfScope?: boolean;
    attachmentName?: string;
  }) => { ok: boolean; error?: string };
  uploadInvoiceReceipt: (invoiceId: string, fileName: string) => { ok: boolean; error?: string };
  markNotificationRead: (notifId: string) => void;
  markAllNotificationsRead: () => void;

  // Global UI simulation & toasts
  simulatedViewState: 'normal' | 'loading' | 'error';
  setSimulatedViewState: (state: 'normal' | 'loading' | 'error') => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

function getInitialAuth(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(getInitialAuth);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);

  const [users, setUsers] = useState<ClientUser[]>(DEMO_USERS);
  const [currentUserId, setCurrentUserId] = useState<string>(DEMO_USERS[0].id);
  const [activeBrandId, setActiveBrandId] = useState<string>(DEMO_BRANDS[0].id);

  const [allProjects, setAllProjects] = useState<Project[]>(DEMO_PROJECTS);
  const [allDeliverables, setAllDeliverables] = useState<Deliverable[]>(DEMO_DELIVERABLES);
  const [allCalendar, setAllCalendar] = useState<CalendarPublication[]>(DEMO_CALENDAR);
  const [allConversations, setAllConversations] = useState<ConversationThread[]>(DEMO_CONVERSATIONS);
  const [allInvoices, setAllInvoices] = useState<InvoiceRecord[]>(DEMO_INVOICES);
  const [allFiles, setAllFiles] = useState<AssetFile[]>(DEMO_FILES);
  const [allNotifications, setAllNotifications] = useState<PortalNotification[]>(DEMO_NOTIFICATIONS);
  const [notificationPrefs, setNotificationPrefs] =
    useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFS);

  const [simulatedViewState, setSimulatedViewState] = useState<'normal' | 'loading' | 'error'>('normal');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) ?? users[0],
    [users, currentUserId],
  );

  const availableBrands = useMemo(
    () => DEMO_BRANDS.filter((b) => currentUser.brandIds.includes(b.id)),
    [currentUser],
  );

  const activeBrand = useMemo(
    () => availableBrands.find((b) => b.id === activeBrandId) ?? availableBrands[0] ?? DEMO_BRANDS[0],
    [availableBrands, activeBrandId],
  );

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addNotification = useCallback(
    (payload: Omit<PortalNotification, 'id' | 'createdAt' | 'read'>) => {
      const next: PortalNotification = {
        ...payload,
        id: `notif-${Date.now()}`,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setAllNotifications((prev) => [next, ...prev]);
    },
    [],
  );

  const navigateTo = useCallback((section: NavSection, itemId?: string) => {
    setActiveSection(section);
    setFocusedItemId(itemId ?? null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearFocusedItem = useCallback(() => setFocusedItemId(null), []);

  const loginAsUser = useCallback(
    (email: string) => {
      const match = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (match) {
        setCurrentUserId(match.id);
        setActiveBrandId(match.brandIds[0]);
      }
      setIsAuthenticated(true);
      setActiveSection('overview');
      pushToast({
        tone: 'success',
        title: 'Sessão iniciada com segurança',
        description: `Bem-vinda ao portal EAGLE OS${match ? `, ${match.name.split(' ')[0]}` : ''}.`,
      });
    },
    [users, pushToast],
  );

  const logout = useCallback(() => {
    setIsAuthenticated(false);
    setFocusedItemId(null);
  }, []);

  const switchBrand = useCallback(
    (brandId: string) => {
      if (!currentUser.brandIds.includes(brandId)) return;
      setActiveBrandId(brandId);
      setFocusedItemId(null);
      const brand = DEMO_BRANDS.find((b) => b.id === brandId);
      if (brand) {
        pushToast({
          tone: 'info',
          title: `Ambiente alternado para ${brand.name}`,
          description: 'Projetos, aprovações, resultados e financeiro atualizados.',
        });
      }
    },
    [currentUser, pushToast],
  );

  const switchDemoRole = useCallback(
    (role: UserRole) => {
      setUsers((prev) =>
        prev.map((u) => (u.id === currentUser.id ? { ...u, role } : u)),
      );
      pushToast({
        tone: 'info',
        title: 'Perfil de permissão atualizado (simulação)',
        description: 'As regras de acesso foram aplicadas em todas as ações do portal.',
      });
    },
    [currentUser.id, pushToast],
  );

  const inviteUser = useCallback(
    (payload: { name: string; email: string; phone: string; role: UserRole }) => {
      const check = assertPermission(currentUser.role, 'manage_team', 'convidar pessoas para a equipe');
      if (!check.allowed) {
        pushToast({ tone: 'error', title: 'Acesso restrito', description: check.reason });
        return { ok: false, error: check.reason };
      }
      const newUser: ClientUser = {
        id: `user-${Date.now()}`,
        name: payload.name.trim(),
        email: payload.email.trim().toLowerCase(),
        phone: payload.phone,
        role: payload.role,
        roleLabel:
          payload.role === 'admin'
            ? 'Administrador'
            : payload.role === 'approver'
              ? 'Aprovador de materiais'
              : payload.role === 'financial'
                ? 'Financeiro'
                : 'Visualizador',
        brandIds: [activeBrand.id],
        twoFactorEnabled: false,
        status: 'invited',
      };
      setUsers((prev) => [...prev, newUser]);
      pushToast({
        tone: 'success',
        title: 'Convite de acesso enviado',
        description: `${newUser.name} receberá um link seguro para definir senha e ativar a conta.`,
      });
      return { ok: true };
    },
    [currentUser.role, activeBrand.id, pushToast],
  );

  const toggleTwoFactor = useCallback(() => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === currentUser.id ? { ...u, twoFactorEnabled: !u.twoFactorEnabled } : u,
      ),
    );
    pushToast({
      tone: 'success',
      title: currentUser.twoFactorEnabled
        ? 'Verificação em duas etapas desativada'
        : 'Verificação em duas etapas ativada',
      description: 'Preferência de segurança atualizada para sua conta.',
    });
  }, [currentUser, pushToast]);

  const approveDeliverable = useCallback(
    (deliverableId: string, note?: string) => {
      const target = allDeliverables.find((d) => d.id === deliverableId);
      if (!target) return { ok: false, error: 'Entrega não encontrada.' };

      const nowIso = new Date().toISOString();
      const result = applyDeliverableApproval(
        target,
        { id: currentUser.id, name: currentUser.name, role: currentUser.role },
        nowIso,
        note,
      );

      if (!result.ok || !result.data) {
        pushToast({ tone: 'error', title: 'Não foi possível aprovar', description: result.error });
        return { ok: false, error: result.error };
      }

      const updated = result.data;
      setAllDeliverables((prev) => prev.map((d) => (d.id === deliverableId ? updated : d)));

      if (updated.status === 'approved') {
        // Sync linked calendar item
        setAllCalendar((prev) =>
          prev.map((c) =>
            c.deliverableId === deliverableId ? { ...c, status: 'approved' } : c,
          ),
        );
        // Add approved deliverable to client asset archive
        const newAsset: AssetFile = {
          id: `file-approved-${deliverableId}-v${updated.currentVersion}`,
          brandId: updated.brandId,
          projectId: updated.projectId,
          projectName: updated.projectName,
          name: `${updated.title.replace(/[^a-zA-Z0-9]+/g, '_')}_v${updated.currentVersion}_Aprovado.${
            updated.format === 'video' ? 'mp4' : updated.format === 'document' ? 'pdf' : 'jpg'
          }`,
          category: 'Entregas finais',
          fileType: updated.format === 'video' ? 'MP4' : updated.format === 'document' ? 'PDF' : 'JPG',
          sizeBytes: updated.format === 'video' ? 18_400_000 : 3_200_000,
          version: `v${updated.currentVersion}.0`,
          isCurrentValid: true,
          updatedAt: nowIso.slice(0, 10),
          approvedBy: currentUser.name,
          period: '2026-12',
          previewUrl: updated.versions[updated.versions.length - 1]?.slides[0]?.imageUrl,
        };
        setAllFiles((prev) => [newAsset, ...prev.filter((f) => f.id !== newAsset.id)]);
      }

      addNotification({
        brandId: updated.brandId,
        category: 'approval',
        title:
          updated.status === 'approved'
            ? `Entrega aprovada: ${updated.title}`
            : `Aprovação parcial registrada em ${updated.title}`,
        description:
          updated.status === 'approved'
            ? `Versão v${updated.currentVersion} liberada por ${currentUser.name} e arquivada no acervo. Aguardando agendamento.`
            : `${currentUser.name} aprovou a v${updated.currentVersion}. Aguardando demais aprovadores.`,
        requiresAction: false,
        groupKey: `approvals-${updated.brandId}`,
        targetSection: 'approvals',
        targetItemId: updated.id,
      });

      pushToast({
        tone: 'success',
        title:
          updated.status === 'approved'
            ? 'Material aprovado e arquivado no acervo'
            : 'Sua aprovação foi registrada',
        description:
          updated.status === 'approved'
            ? 'A peça saiu da fila de pendências e aguarda agendamento pela agência.'
            : 'Aguardando decisão dos demais aprovadores definidos para esta peça.',
      });

      return { ok: true };
    },
    [allDeliverables, currentUser, addNotification, pushToast],
  );

  const requestDeliverableAdjustment = useCallback(
    (deliverableId: string, reason: string) => {
      const target = allDeliverables.find((d) => d.id === deliverableId);
      if (!target) return { ok: false, error: 'Entrega não encontrada.' };

      const nowIso = new Date().toISOString();
      const result = applyDeliverableAdjustmentRequest(
        target,
        { id: currentUser.id, name: currentUser.name, role: currentUser.role },
        reason,
        nowIso,
      );

      if (!result.ok || !result.data) {
        pushToast({ tone: 'error', title: 'Ajuste não registrado', description: result.error });
        return { ok: false, error: result.error };
      }

      const updated = result.data;
      setAllDeliverables((prev) => prev.map((d) => (d.id === deliverableId ? updated : d)));
      setAllCalendar((prev) =>
        prev.map((c) =>
          c.deliverableId === deliverableId ? { ...c, status: 'adjustment_requested' } : c,
        ),
      );

      addNotification({
        brandId: updated.brandId,
        category: 'approval',
        title: `Ajuste solicitado na v${updated.currentVersion}`,
        description: `${updated.title} retornou para a criação da EAGLE com suas observações.`,
        requiresAction: false,
        groupKey: `approvals-${updated.brandId}`,
        targetSection: 'approvals',
        targetItemId: updated.id,
      });

      pushToast({
        tone: 'warning',
        title: 'Solicitação de ajuste enviada à EAGLE',
        description: 'Assim que a nova versão for publicada, você receberá uma notificação vinculada a esta peça.',
      });

      return { ok: true };
    },
    [allDeliverables, currentUser, addNotification, pushToast],
  );

  const simulateAgencyNewVersion = useCallback(
    (deliverableId: string, summary: string) => {
      const target = allDeliverables.find((d) => d.id === deliverableId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const revised = createRevisedVersion(target, summary, 'Camila Salles (EAGLE)', nowIso);
      setAllDeliverables((prev) => prev.map((d) => (d.id === deliverableId ? revised : d)));
      setAllCalendar((prev) =>
        prev.map((c) =>
          c.deliverableId === deliverableId ? { ...c, status: 'waiting_approval' } : c,
        ),
      );
      addNotification({
        brandId: revised.brandId,
        category: 'new_version',
        title: `Nova versão v${revised.currentVersion} disponível`,
        description: `${revised.title}: ${summary}`,
        requiresAction: true,
        groupKey: `approvals-${revised.brandId}`,
        targetSection: 'approvals',
        targetItemId: revised.id,
      });
      pushToast({
        tone: 'info',
        title: `Versão v${revised.currentVersion} publicada pela agência`,
        description: 'Você já pode comparar as alterações e aprovar esta nova versão.',
      });
    },
    [allDeliverables, addNotification, pushToast],
  );

  const addDeliverableAnnotation = useCallback(
    (
      deliverableId: string,
      annotation: Omit<DeliverableAnnotation, 'id' | 'authorName' | 'authorOrg' | 'createdAt'>,
    ) => {
      const check = assertPermission(currentUser.role, 'comment_deliverable', 'comentar em materiais');
      if (!check.allowed) {
        pushToast({ tone: 'error', title: 'Acesso restrito', description: check.reason });
        return { ok: false, error: check.reason };
      }

      const full: DeliverableAnnotation = {
        ...annotation,
        id: `ann-${Date.now()}`,
        authorName: currentUser.name,
        authorOrg: 'client',
        createdAt: new Date().toISOString(),
      };
      setAllDeliverables((prev) =>
        prev.map((d) =>
          d.id === deliverableId ? { ...d, annotations: [...d.annotations, full] } : d,
        ),
      );
      pushToast({ tone: 'success', title: 'Comentário registrado na peça' });
      return { ok: true };
    },
    [currentUser, pushToast],
  );

  const requestCalendarReschedule = useCallback(
    (pubId: string, newDate: string, newTime: string, reason: string) => {
      const check = assertPermission(
        currentUser.role,
        'reschedule_calendar',
        'solicitar alteração de data no calendário',
      );
      if (!check.allowed) {
        pushToast({ tone: 'error', title: 'Acesso restrito', description: check.reason });
        return { ok: false, error: check.reason };
      }

      setAllCalendar((prev) =>
        prev.map((c) =>
          c.id === pubId
            ? {
                ...c,
                rescheduleRequest: {
                  requestedDate: newDate,
                  requestedTime: newTime,
                  reason,
                  requestedBy: currentUser.name,
                  status: 'pending',
                },
              }
            : c,
        ),
      );
      pushToast({
        tone: 'success',
        title: 'Alteração de data solicitada',
        description: 'A equipe de atendimento da EAGLE confirmará a nova janela de publicação.',
      });
      return { ok: true };
    },
    [currentUser, pushToast],
  );

  const markRequirementSent = useCallback(
    (projectId: string, reqId: string) => {
      setAllProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                clientRequirements: p.clientRequirements.map((r) =>
                  r.id === reqId ? { ...r, status: 'received' } : r,
                ),
                history: [
                  {
                    id: `hist-${Date.now()}`,
                    date: new Date().toISOString(),
                    author: currentUser.name,
                    summary: 'Confirmou envio de material pendente solicitado pela agência.',
                    type: 'status',
                  },
                  ...p.history,
                ],
              }
            : p,
        ),
      );
      pushToast({
        tone: 'success',
        title: 'Pendência marcada como enviada',
        description: 'A responsável pelo projeto foi notificada.',
      });
    },
    [currentUser.name, pushToast],
  );

  const sendMessageInThread = useCallback(
    (threadId: string, text: string, attachmentName?: string) => {
      const nowIso = new Date().toISOString();
      setAllConversations((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? {
                ...t,
                unreadCount: 0,
                updatedAt: nowIso,
                messages: [
                  ...t.messages,
                  {
                    id: `msg-${Date.now()}`,
                    authorName: currentUser.name,
                    authorOrg: 'client',
                    createdAt: nowIso,
                    text: text.trim(),
                    attachmentName,
                  },
                ],
              }
            : t,
        ),
      );
      pushToast({ tone: 'success', title: 'Mensagem enviada' });
    },
    [currentUser.name, pushToast],
  );

  const createConversationRequest = useCallback(
    (payload: {
      title: string;
      category: ConversationThread['category'];
      relatedLabel?: string;
      text: string;
      outOfScope?: boolean;
      attachmentName?: string;
    }) => {
      const check = assertPermission(currentUser.role, 'create_request', 'abrir novas solicitações');
      if (!check.allowed) {
        pushToast({ tone: 'error', title: 'Acesso restrito', description: check.reason });
        return { ok: false, error: check.reason };
      }
      const nowIso = new Date().toISOString();
      const nextThread: ConversationThread = {
        id: `conv-${Date.now()}`,
        brandId: activeBrand.id,
        category: payload.category,
        relatedLabel: payload.relatedLabel,
        title: payload.title.trim(),
        ownerName: activeBrand.accountLead.name,
        status: payload.outOfScope ? 'waiting_alignment' : 'received',
        outOfScope: payload.outOfScope,
        unreadCount: 0,
        updatedAt: nowIso,
        messages: [
          {
            id: `msg-${Date.now()}`,
            authorName: currentUser.name,
            authorOrg: 'client',
            createdAt: nowIso,
            text: payload.text.trim(),
            attachmentName: payload.attachmentName,
          },
          {
            id: `msg-auto-${Date.now() + 1}`,
            authorName: `${activeBrand.accountLead.name} (EAGLE)`,
            authorOrg: 'agency',
            createdAt: nowIso,
            text: payload.outOfScope
              ? 'Recebimento confirmado. Identificamos este pedido como adicional ao escopo contratado e retornaremos com prazo e estimativa para alinhamento antes de executar.'
              : 'Recebimento confirmado. Sua solicitação já está sob minha responsabilidade e retornaremos com a atualização neste mesmo tópico.',
          },
        ],
      };
      setAllConversations((prev) => [nextThread, ...prev]);
      pushToast({
        tone: 'success',
        title: 'Solicitação registrada com confirmação de recebimento',
        description: `Responsável atribuído: ${activeBrand.accountLead.name}.`,
      });
      return { ok: true };
    },
    [currentUser, activeBrand, pushToast],
  );

  const uploadInvoiceReceipt = useCallback(
    (invoiceId: string, fileName: string) => {
      const check = assertPermission(
        currentUser.role,
        'upload_receipt',
        'enviar comprovantes financeiros',
      );
      if (!check.allowed) {
        pushToast({ tone: 'error', title: 'Acesso restrito', description: check.reason });
        return { ok: false, error: check.reason };
      }

      const nowIso = new Date().toISOString();
      setAllInvoices((prev) =>
        prev.map((inv) =>
          inv.id === invoiceId
            ? {
                ...inv,
                status: 'awaiting_confirmation',
                receipt: {
                  fileName,
                  uploadedAt: nowIso,
                  verified: false,
                },
              }
            : inv,
        ),
      );
      addNotification({
        brandId: activeBrand.id,
        category: 'financial',
        title: 'Comprovante recebido — aguardando confirmação',
        description: `Arquivo ${fileName} enviado para conferência financeira da EAGLE.`,
        requiresAction: false,
        groupKey: `financial-${activeBrand.id}`,
        targetSection: 'financial',
      });
      pushToast({
        tone: 'success',
        title: 'Comprovante enviado com sucesso',
        description: 'Situação atualizada para "Aguardando confirmação" até a conferência bancária.',
      });
      return { ok: true };
    },
    [currentUser.role, activeBrand.id, addNotification, pushToast],
  );

  const markNotificationRead = useCallback((notifId: string) => {
    setAllNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)),
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setAllNotifications((prev) =>
      prev.map((n) => (n.brandId === activeBrand.id ? { ...n, read: true } : n)),
    );
  }, [activeBrand.id]);

  const updateNotificationPrefs = useCallback(
    (patch: Partial<NotificationPreferences>) => {
      setNotificationPrefs((prev) => ({ ...prev, ...patch }));
      pushToast({ tone: 'success', title: 'Preferências de notificação salvas' });
    },
    [pushToast],
  );

  const value: PortalContextValue = {
    isAuthenticated,
    loginAsUser,
    logout,
    activeSection,
    navigateTo,
    focusedItemId,
    clearFocusedItem,
    brands: availableBrands,
    activeBrand,
    switchBrand,
    users: users.filter((u) => u.brandIds.includes(activeBrand.id)),
    currentUser,
    switchDemoRole,
    inviteUser,
    toggleTwoFactor,
    projects: allProjects.filter((p) => p.brandId === activeBrand.id),
    deliverables: allDeliverables.filter((d) => d.brandId === activeBrand.id),
    calendarItems: allCalendar.filter((c) => c.brandId === activeBrand.id),
    results: DEMO_RESULTS[activeBrand.id] ?? DEMO_RESULTS['brand-vertice'],
    conversations: allConversations.filter((c) => c.brandId === activeBrand.id),
    invoices: allInvoices.filter((i) => i.brandId === activeBrand.id),
    contracts: DEMO_CONTRACTS.filter((c) => c.brandId === activeBrand.id),
    files: allFiles.filter((f) => f.brandId === activeBrand.id),
    notifications: allNotifications.filter((n) => n.brandId === activeBrand.id),
    notificationPrefs,
    updateNotificationPrefs,
    approveDeliverable,
    requestDeliverableAdjustment,
    simulateAgencyNewVersion,
    addDeliverableAnnotation,
    requestCalendarReschedule,
    markRequirementSent,
    sendMessageInThread,
    createConversationRequest,
    uploadInvoiceReceipt,
    markNotificationRead,
    markAllNotificationsRead,
    simulatedViewState,
    setSimulatedViewState,
    toasts,
    pushToast,
    dismissToast,
  };

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal deve ser usado dentro de PortalProvider');
  return ctx;
}
