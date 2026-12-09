import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseAuthProfile,
} from 'firebase/auth';
import type {
  AssetFile,
  Brand,
  BrandResults,
  CalendarPublication,
  ClientUser,
  ContractDocument,
  ConversationMessage,
  ConversationParticipant,
  ConversationThread,
  Deliverable,
  DeliverableAnnotation,
  DeliverableVersion,
  InvoiceRecord,
  MediaSlide,
  MessageReplyRef,
  MonthlyReportRecord,
  NotificationPreferences,
  PortalNotification,
  PortalServices,
  PortalState,
  Project,
  ProjectStage,
  UserRole,
} from '../../shared/types/domain';
import {
  FIREBASE_CONFIG_META,
  auth,
  createMemberAuthAccount,
  googleProvider,
} from '../firebase/config';
import { mapFirebaseAuthError } from '../../modules/auth/authValidation';
import {
  DEFAULT_NOTIFICATION_PREFS,
  type BrandInviteRecord,
  type BrandMemberRecord,
  type LoadedUserProfile,
  addBrandMemberRecord,
  buildClientUserFromProfile,
  createBrandAtomic,
  createContractRecord,
  createConversationAtomic,
  createDeliverableRecord,
  createFileRecord,
  createInvoiceRecord,
  createMessageRecord,
  createNotificationRecord,
  createProjectRecord,
  createPublicationRecord,
  deleteContractRecord,
  deleteConversationRecord,
  deleteDeliverableRecord,
  deleteFileRecord,
  deleteInvoiceRecord,
  deleteMessageRecord,
  deleteProjectRecord,
  deletePublicationRecord,
  ensureUserProfile,
  fetchUserBrandsWithRoles,
  generateSafeId,
  markAllNotificationsReadBatch,
  markNotificationReadRecord,
  removeBrandMemberRecord,
  saveBrandResultsRecord,
  subscribeToBrandInvites,
  subscribeToBrandWorkspace,
  subscribeToThreadMessages,
  updateBrandMemberRecord,
  updateBrandRecord,
  updateConversationRecord,
  updateDeliverableRecord,
  updateInvoiceRecord,
  updateMessageRecord,
  updateProjectRecord,
  updatePublicationRecord,
  updateUserNotificationPrefs,
  updateUserProfileRecord,
  updateUserTwoFactorPref,
} from '../firebase/portalRepository';
import { createLivePortalServices } from '../services/livePortalServices';
import type { SendMessageAttachment } from '../../modules/conversations/rules';
import { countDeliverablesByActionState } from '../../modules/approvals/rules';
import { filterNotificationsForUser } from '../../modules/notifications/rules';
import { searchPortalRecords } from '../../modules/search/rules';
import { getRoleDisplayName, hasPermission } from '../../modules/clients/permissions';
import { inferAssetFileType } from '../firebase/mediaUtils';
import { useToast } from './ToastProvider';
import { useNavigation } from './NavigationProvider';

function validateDeliverableAction(
  target: Deliverable,
  expectedVersion: number,
  action: 'approve' | 'request_adjustment',
): { allowed: boolean; reason?: string } {
  if (expectedVersion !== target.currentVersion) {
    return {
      allowed: false,
      reason: `Selecione a versão vigente (v${target.currentVersion}) para concluir esta ação.`,
    };
  }
  if (target.status === 'published') {
    return { allowed: false, reason: 'Materiais já publicados não aceitam novas decisões.' };
  }
  if (action === 'approve' && target.status === 'adjustment_requested') {
    return {
      allowed: false,
      reason: 'Este material está em ajuste. Envie uma nova versão antes de aprovar.',
    };
  }
  return { allowed: true };
}

const EMPTY_BRAND: Brand = {
  id: '',
  name: 'EAGLE',
  segment: '',
  cnpj: '',
  monogram: 'EG',
  planName: 'EAGLE OS',
  accountLead: {
    id: '',
    name: 'Equipe EAGLE',
    roleTitle: 'Direção de Conta',
    organization: 'agency',
    email: '',
    initials: 'EG',
  },
};

const EMPTY_USER: ClientUser = {
  id: '',
  name: '',
  email: '',
  phone: '',
  role: 'viewer',
  roleLabel: '',
  brandIds: [],
  twoFactorEnabled: false,
  status: 'active',
  lastAccess: '',
};

const ACTIVE_BRAND_STORAGE_KEY = 'eagle_active_brand_id';

function extractMentions(text: string): string[] {
  const matches = text.match(/@([\p{L}0-9_.-]+(?:\s+[\p{L}0-9_.-]+)?)/gu);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.slice(1).trim()))).slice(0, 15);
}

interface InternalStoreValue {
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  brandsLoaded: boolean;
  isAuthenticated: boolean;
  services: PortalServices;
  currentUser: ClientUser;
  activeBrand: Brand;
  hasBrands: boolean;
  accessibleBrands: Brand[];
  brandMembers: BrandMemberRecord[];
  brandInvites: BrandInviteRecord[];
  projects: Project[];
  deliverables: Deliverable[];
  calendar: CalendarPublication[];
  conversations: ConversationThread[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  invoices: InvoiceRecord[];
  contracts: ContractDocument[];
  files: AssetFile[];
  results: BrandResults | null;
  notifications: PortalNotification[];
  notificationPrefs: NotificationPreferences;
  setNotificationPrefsLocal: (prefs: NotificationPreferences) => void;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerWithEmail: (input: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  clearAuthError: () => void;
  logout: () => Promise<void>;
  switchBrand: (brandId: string) => void;
  createBrand: (input: {
    name: string;
    segment: string;
    cnpj: string;
    planName: string;
    accountLeadName?: string;
  }) => Promise<{ ok: boolean; brand?: Brand; error?: string }>;
  updateBrand: (
    patch: Partial<Pick<Brand, 'name' | 'segment' | 'cnpj' | 'monogram' | 'planName'>>,
  ) => Promise<{ ok: boolean; error?: string }>;
  updateProfile: (
    patch: Partial<Pick<ClientUser, 'name' | 'phone' | 'roleLabel'>>,
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleTwoFactor: (enabled: boolean) => Promise<void>;
  exportDocument: (fileName: string, content: string, kind: string) => boolean;
}

const PortalStoreContext = createContext<InternalStoreValue | null>(null);

export function PortalStoreProvider({ children }: { children: React.ReactNode }) {
  const { pushToast } = useToast();
  const { navigateTo } = useNavigation();

  const services = useMemo(() => createLivePortalServices(), []);

  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<LoadedUserProfile | null>(null);
  const [accessibleBrands, setAccessibleBrands] = useState<Brand[]>([]);
  const [brandRolesById, setBrandRolesById] = useState<Record<string, UserRole>>({});
  const [brandsLoaded, setBrandsLoaded] = useState(false);
  const pendingRegistrationNameRef = useRef<string | null>(null);
  const [activeBrandId, setActiveBrandId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(ACTIVE_BRAND_STORAGE_KEY) ?? '';
  });

  // Live Firestore collections for the active brand
  const [brandMembers, setBrandMembers] = useState<BrandMemberRecord[]>([]);
  const [brandInvites, setBrandInvites] = useState<BrandInviteRecord[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [calendar, setCalendar] = useState<CalendarPublication[]>([]);
  const [rawConversations, setRawConversations] = useState<Omit<ConversationThread, 'messages'>[]>(
    [],
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messagesByThread, setMessagesByThread] = useState<Record<string, ConversationMessage[]>>(
    {},
  );
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [contracts, setContracts] = useState<ContractDocument[]>([]);
  const [files, setFiles] = useState<AssetFile[]>([]);
  const [results, setResults] = useState<BrandResults | null>(null);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFS,
  );

  // Firebase Auth Listener
  useEffect(() => {
    let mounted = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!mounted) return;
      if (!firebaseUser) {
        setUserProfile(null);
        setAccessibleBrands([]);
        setBrandRolesById({});
        setBrandMembers([]);
        setBrandInvites([]);
        setProjects([]);
        setDeliverables([]);
        setCalendar([]);
        setRawConversations([]);
        setMessagesByThread({});
        setActiveConversationId(null);
        setInvoices([]);
        setContracts([]);
        setFiles([]);
        setResults(null);
        setNotifications([]);
        setBrandsLoaded(true);
        setAuthReady(true);
        return;
      }

      try {
        const preferredName =
          pendingRegistrationNameRef.current ||
          firebaseUser.displayName ||
          firebaseUser.email?.split('@')[0] ||
          'Usuário';
        pendingRegistrationNameRef.current = null;

        const profile = await ensureUserProfile({
          uid: firebaseUser.uid,
          displayName: preferredName,
          email: firebaseUser.email ?? '',
        });
        if (!mounted) return;
        setUserProfile(profile);
        setNotificationPrefs(profile.notificationPrefs);

        const { brands, rolesByBrand } = await fetchUserBrandsWithRoles(firebaseUser.uid);
        if (!mounted) return;
        setAccessibleBrands(brands);
        setBrandRolesById(rolesByBrand);
        setActiveBrandId((prev) => {
          if (prev && brands.some((b) => b.id === prev)) return prev;
          return brands[0]?.id ?? '';
        });
        setBrandsLoaded(true);
        setAuthReady(true);
      } catch (err) {
        if (!mounted) return;
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar seu perfil no servidor.',
        );
        setBrandsLoaded(true);
        setAuthReady(true);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const isAuthenticated = Boolean(userProfile);

  const activeBrand = useMemo<Brand>(() => {
    if (accessibleBrands.length === 0) return EMPTY_BRAND;
    return accessibleBrands.find((b) => b.id === activeBrandId) ?? accessibleBrands[0];
  }, [accessibleBrands, activeBrandId]);

  const activeMemberRole = useMemo<UserRole>(() => {
    if (!userProfile) return 'viewer';
    const membership = brandMembers.find((m) => m.userId === userProfile.uid);
    if (membership) return membership.role;
    if (activeBrand.id && brandRolesById[activeBrand.id]) {
      return brandRolesById[activeBrand.id];
    }
    return accessibleBrands.length > 0 ? 'viewer' : 'admin';
  }, [userProfile, brandMembers, activeBrand.id, brandRolesById, accessibleBrands.length]);

  const currentUser = useMemo<ClientUser>(() => {
    if (!userProfile) return EMPTY_USER;
    return buildClientUserFromProfile(
      userProfile,
      activeMemberRole,
      accessibleBrands.map((b) => b.id),
    );
  }, [userProfile, activeMemberRole, accessibleBrands]);

  const canViewFinancial = useMemo(
    () => hasPermission(currentUser.role, 'view_financial'),
    [currentUser.role],
  );

  // Real-time Brand Workspace Subscriptions
  useEffect(() => {
    if (!isAuthenticated || !activeBrand.id) {
      setBrandMembers([]);
      setProjects([]);
      setDeliverables([]);
      setCalendar([]);
      setRawConversations([]);
      setMessagesByThread({});
      setInvoices([]);
      setContracts([]);
      setFiles([]);
      setResults(null);
      setNotifications([]);
      return;
    }

    const unsubscribe = subscribeToBrandWorkspace(activeBrand.id, canViewFinancial, {
      onMembers: setBrandMembers,
      onProjects: setProjects,
      onDeliverables: setDeliverables,
      onCalendar: setCalendar,
      onConversations: setRawConversations,
      onInvoices: setInvoices,
      onContracts: setContracts,
      onFiles: setFiles,
      onResults: setResults,
      onNotifications: setNotifications,
    });

    return () => unsubscribe();
  }, [isAuthenticated, activeBrand.id, canViewFinancial]);

  const canManageTeam = hasPermission(activeMemberRole, 'manage_team');

  // Admin-only Invites Subscription (exposes registered member emails only to brand admins)
  useEffect(() => {
    if (!isAuthenticated || !activeBrand.id || !canManageTeam) {
      setBrandInvites([]);
      return;
    }
    const unsubscribe = subscribeToBrandInvites(activeBrand.id, setBrandInvites);
    return () => unsubscribe();
  }, [isAuthenticated, activeBrand.id, canManageTeam]);

  // Real-time Active Conversation Messages Subscription
  useEffect(() => {
    if (!isAuthenticated || !activeBrand.id || !activeConversationId) return;
    const unsubscribe = subscribeToThreadMessages(
      activeBrand.id,
      activeConversationId,
      (messages) => {
        setMessagesByThread((prev) => ({
          ...prev,
          [activeConversationId]: messages,
        }));
      },
    );
    return () => unsubscribe();
  }, [isAuthenticated, activeBrand.id, activeConversationId]);

  // Keep active conversation ID valid when threads arrive
  useEffect(() => {
    if (rawConversations.length === 0) return;
    if (!activeConversationId || !rawConversations.some((c) => c.id === activeConversationId)) {
      const firstOpen = rawConversations.find((c) => !c.archived) ?? rawConversations[0];
      if (firstOpen) setActiveConversationId(firstOpen.id);
    }
  }, [rawConversations, activeConversationId]);

  const conversations = useMemo<ConversationThread[]>(() => {
    return rawConversations.map((t) => ({
      ...t,
      messages: messagesByThread[t.id] ?? [],
    }));
  }, [rawConversations, messagesByThread]);

  // Auth Actions
  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthLoading(false);
      return { ok: true };
    } catch (err) {
      setAuthLoading(false);
      const code = (err as { code?: string })?.code;
      const message = mapFirebaseAuthError(code, FIREBASE_CONFIG_META.projectId);
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      setAuthLoading(false);
      return { ok: true };
    } catch (err) {
      setAuthLoading(false);
      const code = (err as { code?: string })?.code;
      const message = mapFirebaseAuthError(code, FIREBASE_CONFIG_META.projectId);
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const registerWithEmail = useCallback(
    async (input: { fullName: string; email: string; password: string }) => {
      setAuthLoading(true);
      setAuthError(null);
      const cleanName = input.fullName.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      pendingRegistrationNameRef.current = cleanName;
      try {
        const credential = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
        await updateFirebaseAuthProfile(credential.user, { displayName: cleanName });
        await updateUserProfileRecord(credential.user.uid, { displayName: cleanName }).catch(
          () => undefined,
        );
        setUserProfile((prev) => (prev ? { ...prev, displayName: cleanName } : prev));
        setAuthLoading(false);
        return { ok: true };
      } catch (err) {
        pendingRegistrationNameRef.current = null;
        setAuthLoading(false);
        const code = (err as { code?: string })?.code;
        const message = mapFirebaseAuthError(code, FIREBASE_CONFIG_META.projectId);
        setAuthError(message);
        return { ok: false, error: message };
      }
    },
    [],
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      setAuthLoading(false);
      return { ok: true };
    } catch (err) {
      setAuthLoading(false);
      const code = (err as { code?: string })?.code;
      const message = mapFirebaseAuthError(code, FIREBASE_CONFIG_META.projectId);
      setAuthError(message);
      return { ok: false, error: message };
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    navigateTo('overview');
  }, [navigateTo]);

  const switchBrand = useCallback(
    (brandId: string) => {
      const next = accessibleBrands.find((b) => b.id === brandId);
      if (!next) return;
      setActiveBrandId(brandId);
      setActiveConversationId(null);
      setMessagesByThread({});
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ACTIVE_BRAND_STORAGE_KEY, brandId);
      }
      pushToast({
        tone: 'info',
        title: `Marca ativa: ${next.name}`,
        description: 'Todos os módulos foram sincronizados com este workspace.',
      });
    },
    [accessibleBrands, pushToast],
  );

  const createBrand = useCallback(
    async (input: {
      name: string;
      segment: string;
      cnpj: string;
      planName: string;
      accountLeadName?: string;
    }) => {
      if (!userProfile) return { ok: false, error: 'Sessão não autenticada.' };
      if (!input.name.trim()) {
        return { ok: false, error: 'Informe o nome da marca ou empresa.' };
      }
      try {
        const brand = await createBrandAtomic({
          uid: userProfile.uid,
          creatorName: userProfile.displayName,
          creatorRoleLabel: userProfile.roleLabel || 'Administrador',
          creatorEmail: userProfile.email,
          name: input.name,
          segment: input.segment,
          cnpj: input.cnpj,
          planName: input.planName,
          accountLeadName: input.accountLeadName,
        });
        setAccessibleBrands((prev) => [...prev, brand]);
        setBrandRolesById((prev) => ({ ...prev, [brand.id]: 'admin' }));
        setActiveBrandId(brand.id);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(ACTIVE_BRAND_STORAGE_KEY, brand.id);
        }
        pushToast({
          tone: 'success',
          title: `Workspace ${brand.name} criado`,
          description: 'Sua operação real já está pronta no banco de dados.',
        });
        return { ok: true, brand };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao criar marca.';
        pushToast({ tone: 'error', title: 'Erro ao criar marca', description: message });
        return { ok: false, error: message };
      }
    },
    [userProfile, pushToast],
  );

  const updateBrand = useCallback(
    async (patch: Partial<Pick<Brand, 'name' | 'segment' | 'cnpj' | 'monogram' | 'planName'>>) => {
      if (!activeBrand.id) return { ok: false, error: 'Nenhuma marca selecionada.' };
      try {
        await updateBrandRecord(activeBrand.id, patch);
        setAccessibleBrands((prev) =>
          prev.map((b) => (b.id === activeBrand.id ? { ...b, ...patch } : b)),
        );
        pushToast({ tone: 'success', title: 'Dados da marca atualizados' });
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao atualizar marca.';
        pushToast({ tone: 'error', title: 'Erro ao atualizar marca', description: message });
        return { ok: false, error: message };
      }
    },
    [activeBrand.id, pushToast],
  );

  const updateProfile = useCallback(
    async (patch: Partial<Pick<ClientUser, 'name' | 'phone' | 'roleLabel'>>) => {
      if (!userProfile) return { ok: false, error: 'Sessão não autenticada.' };
      try {
        await updateUserProfileRecord(userProfile.uid, {
          displayName: patch.name,
          roleLabel: patch.roleLabel,
          phone: patch.phone,
        });
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: patch.name ?? prev.displayName,
                roleLabel: patch.roleLabel ?? prev.roleLabel,
                phone: patch.phone ?? prev.phone,
              }
            : prev,
        );
        if (activeBrand.id && (patch.name || patch.roleLabel)) {
          await updateBrandMemberRecord(activeBrand.id, userProfile.uid, {
            name: patch.name,
            roleLabel: patch.roleLabel,
          }).catch(() => {});
        }
        pushToast({ tone: 'success', title: 'Perfil atualizado com sucesso' });
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao atualizar perfil.';
        pushToast({ tone: 'error', title: 'Erro ao salvar perfil', description: message });
        return { ok: false, error: message };
      }
    },
    [userProfile, activeBrand.id, pushToast],
  );

  const toggleTwoFactor = useCallback(
    async (enabled: boolean) => {
      if (!userProfile) return;
      try {
        await updateUserTwoFactorPref(userProfile.uid, enabled);
        setUserProfile((prev) => (prev ? { ...prev, twoFactorEnabled: enabled } : prev));
        pushToast({
          tone: 'success',
          title: enabled ? 'Preferência de 2FA ativada' : 'Preferência de 2FA desativada',
          description: 'A verificação adicional segue as configurações da sua Conta Google.',
        });
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao atualizar segurança',
          description: err instanceof Error ? err.message : undefined,
        });
      }
    },
    [userProfile, pushToast],
  );

  const exportDocument = useCallback(
    (fileName: string, content: string, kind: string) => {
      const outcome = services.exportDocument(fileName, content, kind);
      if (!outcome.ok) {
        pushToast({
          tone: 'error',
          title: 'Falha ao exportar documento',
          description: outcome.message,
        });
        return false;
      }
      pushToast({
        tone: 'success',
        title: `${kind} exportado`,
        description: fileName,
      });
      return true;
    },
    [services, pushToast],
  );

  const value = useMemo<InternalStoreValue>(
    () => ({
      authReady,
      authLoading,
      authError,
      brandsLoaded,
      isAuthenticated,
      services,
      currentUser,
      activeBrand,
      hasBrands: accessibleBrands.length > 0,
      accessibleBrands,
      brandMembers,
      brandInvites,
      projects,
      deliverables,
      calendar,
      conversations,
      activeConversationId,
      setActiveConversationId,
      invoices,
      contracts,
      files,
      results,
      notifications,
      notificationPrefs,
      setNotificationPrefsLocal: setNotificationPrefs,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      clearAuthError,
      logout,
      switchBrand,
      createBrand,
      updateBrand,
      updateProfile,
      toggleTwoFactor,
      exportDocument,
    }),
    [
      authReady,
      authLoading,
      authError,
      brandsLoaded,
      isAuthenticated,
      services,
      currentUser,
      activeBrand,
      accessibleBrands,
      brandMembers,
      brandInvites,
      projects,
      deliverables,
      calendar,
      conversations,
      activeConversationId,
      invoices,
      contracts,
      files,
      results,
      notifications,
      notificationPrefs,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      clearAuthError,
      logout,
      switchBrand,
      createBrand,
      updateBrand,
      updateProfile,
      toggleTwoFactor,
      exportDocument,
    ],
  );

  return <PortalStoreContext.Provider value={value}>{children}</PortalStoreContext.Provider>;
}

function useInternalStore(): InternalStoreValue {
  const ctx = useContext(PortalStoreContext);
  if (!ctx) throw new Error('Portal hooks must be used within PortalStoreProvider');
  return ctx;
}

export function useSession() {
  const {
    authReady,
    authLoading,
    authError,
    brandsLoaded,
    isAuthenticated,
    currentUser,
    activeBrand,
    hasBrands,
    accessibleBrands,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    clearAuthError,
    logout,
    switchBrand,
    createBrand,
    updateBrand,
    updateProfile,
    toggleTwoFactor,
  } = useInternalStore();

  return {
    authReady,
    authLoading,
    authError,
    brandsLoaded,
    isAuthenticated,
    currentUser,
    activeBrand,
    hasBrands,
    accessibleBrands,
    isDemoMode: false,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    clearAuthError,
    logout,
    switchBrand,
    createBrand,
    updateBrand,
    updateProfile,
    toggleTwoFactor,
  };
}

export function usePortalServices() {
  const { services, exportDocument } = useInternalStore();
  return {
    services,
    clock: services.clock,
    isDemoMode: false,
    exportDocument,
  };
}

// ============================================================================
// Projects Module Hook
// ============================================================================

export function useProjectsModule() {
  const { projects, currentUser, activeBrand, services } = useInternalStore();
  const { pushToast } = useToast();

  const createProject = useCallback(
    async (input: {
      name: string;
      objective: string;
      scope: string[];
      startDate: string;
      dueDate: string;
      agencyOwnerName: string;
      clientOwnerName: string;
      stages?: ProjectStage[];
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!input.name.trim()) return { ok: false, error: 'Informe o nome do projeto.' };

      const nowIso = services.clock.now().toISOString();
      const initials = (name: string) =>
        name
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? '')
          .join('') || 'EG';

      const ownerAgencyName = input.agencyOwnerName.trim() || activeBrand.accountLead.name;
      const defaultStages: ProjectStage[] =
        input.stages && input.stages.length > 0
          ? input.stages
          : [
              {
                id: generateSafeId('stg'),
                title: 'Briefing & Descoberta',
                status: 'active',
                dueDate: input.startDate,
                ownerName: ownerAgencyName,
              },
              {
                id: generateSafeId('stg'),
                title: 'Produção Criativa',
                status: 'upcoming',
                dueDate: input.dueDate,
                ownerName: ownerAgencyName,
              },
              {
                id: generateSafeId('stg'),
                title: 'Aprovação & Entrega',
                status: 'upcoming',
                dueDate: input.dueDate,
                ownerName: input.clientOwnerName.trim() || currentUser.name,
              },
            ];

      try {
        const created = await createProjectRecord(activeBrand.id, currentUser.id, {
          name: input.name.trim(),
          objective: input.objective.trim() || 'Escopo operacional em andamento.',
          scope: input.scope.length > 0 ? input.scope : ['Planejamento estratégico'],
          status: 'in_production',
          progress: 10,
          startDate: input.startDate,
          dueDate: input.dueDate,
          agencyOwner: {
            id: activeBrand.accountLead.id || currentUser.id,
            name: ownerAgencyName,
            roleTitle: 'Direção de Conta',
            organization: 'agency',
            email: activeBrand.accountLead.email || currentUser.email,
            initials: initials(ownerAgencyName),
          },
          clientOwner: {
            id: currentUser.id,
            name: input.clientOwnerName.trim() || currentUser.name,
            roleTitle: currentUser.roleLabel || 'Responsável',
            organization: 'client',
            email: currentUser.email,
            initials: initials(input.clientOwnerName || currentUser.name),
          },
          stages: defaultStages,
          nextMilestone: {
            title: defaultStages[0].title,
            date: defaultStages[0].dueDate,
          },
          deadlineChanges: [],
          clientRequirements: [],
          decisions: [],
          history: [
            {
              id: generateSafeId('evt'),
              date: nowIso,
              author: currentUser.name,
              summary: `Projeto criado por ${currentUser.name}.`,
              type: 'status',
            },
          ],
          archived: false,
        });

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'project_status',
          title: `Novo projeto: ${created.name}`,
          description: `Criado por ${currentUser.name} com entrega prevista para ${created.dueDate}.`,
          read: false,
          requiresAction: false,
          groupKey: `proj-${created.id}`,
          targetSection: 'projects',
          targetItemId: created.id,
        }).catch(() => {});

        pushToast({ tone: 'success', title: `Projeto "${created.name}" criado` });
        return { ok: true, project: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao criar projeto.';
        pushToast({ tone: 'error', title: 'Erro ao criar projeto', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand, currentUser, services.clock, pushToast],
  );

  const updateProject = useCallback(
    async (
      projectId: string,
      patch: Partial<
        Pick<
          Project,
          | 'name'
          | 'objective'
          | 'scope'
          | 'status'
          | 'progress'
          | 'startDate'
          | 'dueDate'
          | 'stages'
          | 'nextMilestone'
          | 'archived'
        >
      >,
    ) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await updateProjectRecord(activeBrand.id, projectId, patch);
        pushToast({ tone: 'success', title: 'Projeto atualizado' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao atualizar projeto',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const toggleProjectStage = useCallback(
    async (projectId: string, stageId: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project || !activeBrand.id) return;
      const nextStatusMap: Record<ProjectStage['status'], ProjectStage['status']> = {
        upcoming: 'active',
        active: 'done',
        waiting_client: 'done',
        done: 'upcoming',
      };
      const updatedStages = project.stages.map((s) =>
        s.id === stageId ? { ...s, status: nextStatusMap[s.status] } : s,
      );
      const doneCount = updatedStages.filter((s) => s.status === 'done').length;
      const progress =
        updatedStages.length > 0 ? Math.round((doneCount / updatedStages.length) * 100) : project.progress;
      const nextActive = updatedStages.find((s) => s.status !== 'done') ?? updatedStages[updatedStages.length - 1];
      const status: Project['status'] =
        doneCount === updatedStages.length && updatedStages.length > 0
          ? 'completed'
          : project.status === 'completed'
            ? 'in_production'
            : project.status;

      await updateProjectRecord(activeBrand.id, projectId, {
        stages: updatedStages,
        progress,
        status,
        nextMilestone: nextActive
          ? { title: nextActive.title, date: nextActive.dueDate }
          : project.nextMilestone,
      });
    },
    [projects, activeBrand.id],
  );

  const addRequirement = useCallback(
    async (projectId: string, title: string, description: string, dueDate: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project || !activeBrand.id || !title.trim()) return { ok: false };
      const req = {
        id: generateSafeId('req'),
        title: title.trim(),
        description: description.trim() || 'Insumo solicitado para avanço do projeto.',
        dueDate: dueDate || project.dueDate,
        status: 'pending' as const,
      };
      await updateProjectRecord(activeBrand.id, projectId, {
        clientRequirements: [...project.clientRequirements, req],
      });
      pushToast({ tone: 'success', title: 'Pendência adicionada ao projeto' });
      return { ok: true };
    },
    [projects, activeBrand.id, pushToast],
  );

  const markRequirementSent = useCallback(
    async (projectId: string, requirementId: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project || !activeBrand.id) return false;
      const req = project.clientRequirements.find((r) => r.id === requirementId);
      if (!req) return false;

      const isAlreadyReceived = req.status === 'received';
      const updatedReqs = project.clientRequirements.map((r) =>
        r.id === requirementId
          ? { ...r, status: (isAlreadyReceived ? 'pending' : 'received') as 'pending' | 'received' }
          : r,
      );
      const nextHistory = [
        {
          id: generateSafeId('evt'),
          date: services.clock.now().toISOString(),
          author: currentUser.name,
          summary: isAlreadyReceived
            ? `Pendência reaberta: ${req.title}`
            : `Material enviado: ${req.title}`,
          type: 'delivery' as const,
        },
        ...project.history,
      ];

      await updateProjectRecord(activeBrand.id, projectId, {
        clientRequirements: updatedReqs,
        history: nextHistory,
      });
      pushToast({
        tone: 'success',
        title: isAlreadyReceived ? 'Pendência reaberta' : 'Pendência marcada como enviada',
      });
      return true;
    },
    [projects, activeBrand.id, currentUser.name, services.clock, pushToast],
  );

  const addDecision = useCallback(
    async (projectId: string, summary: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project || !activeBrand.id || !summary.trim()) return { ok: false };
      const decision = {
        id: generateSafeId('dec'),
        date: services.clock.now().toISOString(),
        summary: summary.trim(),
        decidedBy: currentUser.name,
      };
      await updateProjectRecord(activeBrand.id, projectId, {
        decisions: [decision, ...project.decisions],
      });
      pushToast({ tone: 'success', title: 'Decisão registrada no histórico' });
      return { ok: true };
    },
    [projects, activeBrand.id, currentUser.name, services.clock, pushToast],
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteProjectRecord(activeBrand.id, projectId);
        pushToast({ tone: 'info', title: 'Projeto excluído permanentemente' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível excluir o projeto',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  return {
    projects,
    createProject,
    updateProject,
    toggleProjectStage,
    addRequirement,
    markRequirementSent,
    addDecision,
    deleteProject,
  };
}

// ============================================================================
// Approvals Module Hook
// ============================================================================

export function useApprovalsModule() {
  const { deliverables, projects, calendar, currentUser, activeBrand, services } = useInternalStore();
  const { pushToast } = useToast();

  const counts = useMemo(() => countDeliverablesByActionState(deliverables), [deliverables]);

  const createDeliverable = useCallback(
    async (input: {
      projectId: string;
      title: string;
      objective: string;
      format: Deliverable['format'];
      channel: Deliverable['channel'];
      campaign: string;
      reviewDeadline: string;
      caption?: string;
      previewImageUrl?: string;
      documentContent?: string;
      scheduledDate?: string;
      scheduledTime?: string;
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      const project = projects.find((p) => p.id === input.projectId);
      if (!project) return { ok: false, error: 'Selecione um projeto válido.' };
      if (!input.title.trim()) return { ok: false, error: 'Informe o título da entrega.' };

      const nowIso = services.clock.now().toISOString();
      const aspect: MediaSlide['aspect'] =
        input.format === 'video' ? '16:9' : input.format === 'carousel' ? '3:4' : '4:3';
      const slides: MediaSlide[] = input.previewImageUrl
        ? [
            {
              id: generateSafeId('sld'),
              label: 'Peça principal',
              imageUrl: input.previewImageUrl,
              aspect,
            },
          ]
        : [
            {
              id: generateSafeId('sld'),
              label: 'Capa',
              captionOverlay: input.title.trim(),
              aspect,
            },
          ];

      const firstVersion: DeliverableVersion = {
        versionNumber: 1,
        createdAt: nowIso,
        createdBy: currentUser.name,
        changeSummary: 'Versão inicial enviada para aprovação.',
        slides,
        copyText: input.caption?.trim() || undefined,
        documentOutline: input.documentContent?.trim()
          ? [{ section: 'Conteúdo', content: input.documentContent.trim() }]
          : undefined,
      };

      try {
        const created = await createDeliverableRecord(activeBrand.id, currentUser.id, {
          projectId: project.id,
          projectName: project.name,
          title: input.title.trim(),
          objective: input.objective.trim() || project.objective,
          format: input.format,
          channel: input.channel,
          campaign: input.campaign.trim() || project.name,
          status: 'waiting_approval',
          reviewDeadline: input.reviewDeadline || services.clock.todayIso(),
          currentVersion: 1,
          versions: [firstVersion],
          annotations: [],
          approvers: [
            {
              userId: currentUser.id,
              userName: currentUser.name,
              roleLabel: currentUser.roleLabel || getRoleDisplayName(currentUser.role),
              status: 'pending',
            },
          ],
          decisionHistory: [],
          scheduledDate: input.scheduledDate || undefined,
          scheduledTime: input.scheduledTime || undefined,
        });

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'approval',
          title: `Nova entrega para aprovar: ${created.title}`,
          description: `${project.name} · v1 aguardando revisão.`,
          read: false,
          requiresAction: true,
          groupKey: `del-${created.id}`,
          targetSection: 'approvals',
          targetItemId: created.id,
        }).catch(() => {});

        pushToast({ tone: 'success', title: `Entrega "${created.title}" criada` });
        return { ok: true, deliverable: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao criar entrega.';
        pushToast({ tone: 'error', title: 'Erro ao criar entrega', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, projects, currentUser, services.clock, pushToast],
  );

  const publishNewVersion = useCallback(
    async (
      deliverableId: string,
      input: { summary: string; previewImageUrl?: string; caption?: string; documentContent?: string },
    ) => {
      const target = deliverables.find((d) => d.id === deliverableId);
      if (!target || !activeBrand.id) return { ok: false, error: 'Entrega não encontrada.' };
      if (target.status === 'published') {
        return { ok: false, error: 'Entregas já publicadas não aceitam novas versões.' };
      }

      const nowIso = services.clock.now().toISOString();
      const nextVersionNum = target.currentVersion + 1;
      const prevVersion = target.versions[target.versions.length - 1];
      const nextSlides: MediaSlide[] = input.previewImageUrl
        ? [
            {
              id: generateSafeId('sld'),
              label: `Versão v${nextVersionNum}`,
              imageUrl: input.previewImageUrl,
              aspect: prevVersion?.slides[0]?.aspect ?? '4:3',
            },
          ]
        : prevVersion?.slides ?? [];

      const newVersion: DeliverableVersion = {
        versionNumber: nextVersionNum,
        createdAt: nowIso,
        createdBy: currentUser.name,
        changeSummary: input.summary.trim() || `Revisão v${nextVersionNum} enviada.`,
        slides: nextSlides,
        copyText: input.caption !== undefined ? input.caption : prevVersion?.copyText,
        documentOutline:
          input.documentContent !== undefined && input.documentContent.trim()
            ? [{ section: `Revisão v${nextVersionNum}`, content: input.documentContent.trim() }]
            : prevVersion?.documentOutline,
      };

      const resetApprovers = target.approvers.map((a) => ({
        ...a,
        status: 'pending' as const,
        decidedAt: undefined,
        note: undefined,
      }));

      try {
        await updateDeliverableRecord(activeBrand.id, deliverableId, {
          status: 'waiting_approval',
          currentVersion: nextVersionNum,
          versions: [...target.versions, newVersion],
          approvers: resetApprovers,
        });

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'new_version',
          title: `Nova versão v${nextVersionNum}: ${target.title}`,
          description: newVersion.changeSummary,
          read: false,
          requiresAction: true,
          groupKey: `del-ver-${target.id}`,
          targetSection: 'approvals',
          targetItemId: target.id,
        }).catch(() => {});

        pushToast({ tone: 'success', title: `Versão v${nextVersionNum} publicada para aprovação` });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao enviar nova versão.';
        pushToast({ tone: 'error', title: 'Erro ao publicar versão', description: error });
        return { ok: false, error };
      }
    },
    [deliverables, activeBrand.id, currentUser, services.clock, pushToast],
  );

  const approveDeliverable = useCallback(
    async (deliverableId: string, expectedVersion: number, note?: string) => {
      const target = deliverables.find((d) => d.id === deliverableId);
      if (!target || !activeBrand.id) return { ok: false, error: 'Entrega não encontrada.' };
      const check = validateDeliverableAction(target, expectedVersion, 'approve');
      if (!check.allowed) {
        pushToast({ tone: 'warning', title: 'Ação bloqueada', description: check.reason });
        return { ok: false, error: check.reason };
      }

      const nowIso = services.clock.now().toISOString();
      const decisionRecord = {
        userId: currentUser.id,
        userName: currentUser.name,
        roleLabel: currentUser.roleLabel || getRoleDisplayName(currentUser.role),
        status: 'approved' as const,
        decidedAt: nowIso,
        versionNumber: target.currentVersion,
        note: note?.trim() || `Aprovado na v${target.currentVersion}.`,
      };

      const updatedApprovers = target.approvers.some((a) => a.userId === currentUser.id)
        ? target.approvers.map((a) => (a.userId === currentUser.id ? decisionRecord : a))
        : [...target.approvers, decisionRecord];

      try {
        await updateDeliverableRecord(activeBrand.id, deliverableId, {
          status: 'approved',
          approvers: updatedApprovers,
          decisionHistory: [decisionRecord, ...target.decisionHistory],
        });

        const linkedPub = calendar.find((c) => c.deliverableId === deliverableId);
        if (linkedPub && linkedPub.status === 'waiting_approval') {
          await updatePublicationRecord(activeBrand.id, linkedPub.id, { status: 'scheduled' }).catch(
            () => {},
          );
        }

        const latestVer = target.versions[target.versions.length - 1];
        const previewImg = latestVer?.slides[0]?.imageUrl;
        await createFileRecord(activeBrand.id, currentUser.id, {
          projectId: target.projectId,
          projectName: target.projectName,
          name: `${target.title} (v${target.currentVersion})`,
          category: 'Entregas finais',
          fileType: previewImg ? 'JPG' : 'PDF',
          sizeBytes: previewImg ? previewImg.length : 12000,
          version: `v${target.currentVersion}`,
          isCurrentValid: true,
          approvedBy: currentUser.name,
          period: nowIso.slice(0, 7),
          previewUrl: previewImg,
        }).catch(() => {});

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'approval',
          title: `Aprovado: ${target.title}`,
          description: `${currentUser.name} aprovou a v${target.currentVersion}.`,
          read: false,
          requiresAction: false,
          groupKey: `del-app-${target.id}`,
          targetSection: 'approvals',
          targetItemId: target.id,
        }).catch(() => {});

        pushToast({
          tone: 'success',
          title: `"${target.title}" aprovada`,
          description: 'Versão registrada no histórico e arquivada em Arquivos.',
        });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao aprovar entrega.';
        pushToast({ tone: 'error', title: 'Erro ao aprovar', description: error });
        return { ok: false, error };
      }
    },
    [deliverables, calendar, activeBrand.id, currentUser, services.clock, pushToast],
  );

  const requestAdjustment = useCallback(
    async (
      deliverableId: string,
      expectedVersion: number,
      feedback: string,
      opts?: { slideIndex?: number; videoSeconds?: number },
    ) => {
      const target = deliverables.find((d) => d.id === deliverableId);
      if (!target || !activeBrand.id) return { ok: false, error: 'Entrega não encontrada.' };
      const check = validateDeliverableAction(target, expectedVersion, 'request_adjustment');
      if (!check.allowed) {
        pushToast({ tone: 'warning', title: 'Ação bloqueada', description: check.reason });
        return { ok: false, error: check.reason };
      }
      if (!feedback.trim()) return { ok: false, error: 'Descreva o ajuste solicitado.' };

      const nowIso = services.clock.now().toISOString();
      const targetType: DeliverableAnnotation['targetType'] =
        opts?.videoSeconds !== undefined
          ? 'video_timestamp'
          : opts?.slideIndex !== undefined
            ? 'carousel_slide'
            : 'general';

      const newAnnotation: DeliverableAnnotation = {
        id: generateSafeId('ann'),
        versionNumber: target.currentVersion,
        authorName: currentUser.name,
        authorOrg: 'client',
        createdAt: nowIso,
        text: feedback.trim(),
        targetType,
        slideIndex: opts?.slideIndex,
        videoSeconds: opts?.videoSeconds,
      };

      const decisionRecord = {
        userId: currentUser.id,
        userName: currentUser.name,
        roleLabel: currentUser.roleLabel || getRoleDisplayName(currentUser.role),
        status: 'adjustment_requested' as const,
        decidedAt: nowIso,
        versionNumber: target.currentVersion,
        note: feedback.trim(),
      };

      try {
        await updateDeliverableRecord(activeBrand.id, deliverableId, {
          status: 'adjustment_requested',
          annotations: [...target.annotations, newAnnotation],
          decisionHistory: [decisionRecord, ...target.decisionHistory],
        });

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'comment',
          title: `Ajustes solicitados: ${target.title}`,
          description: feedback.trim().slice(0, 140),
          read: false,
          requiresAction: true,
          groupKey: `del-adj-${target.id}`,
          targetSection: 'approvals',
          targetItemId: target.id,
        }).catch(() => {});

        pushToast({
          tone: 'info',
          title: 'Solicitação de ajuste registrada',
          description: `Feedback anexado à v${target.currentVersion}.`,
        });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao solicitar ajuste.';
        pushToast({ tone: 'error', title: 'Erro ao salvar ajuste', description: error });
        return { ok: false, error };
      }
    },
    [deliverables, activeBrand.id, currentUser, services.clock, pushToast],
  );

  const addAnnotation = useCallback(
    async (
      deliverableId: string,
      annotation: Omit<DeliverableAnnotation, 'id' | 'authorName' | 'authorOrg' | 'createdAt'>,
    ) => {
      const target = deliverables.find((d) => d.id === deliverableId);
      if (!target || !activeBrand.id) return { ok: false, error: 'Entrega não encontrada.' };
      if (!annotation.text.trim()) return { ok: false, error: 'Informe o comentário.' };

      const created: DeliverableAnnotation = {
        ...annotation,
        id: generateSafeId('ann'),
        authorName: currentUser.name,
        authorOrg: 'client',
        createdAt: services.clock.now().toISOString(),
        text: annotation.text.trim(),
      };

      try {
        await updateDeliverableRecord(activeBrand.id, deliverableId, {
          annotations: [...target.annotations, created],
        });
        pushToast({ tone: 'success', title: 'Marcação salva na peça' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar marcação.';
        pushToast({ tone: 'error', title: 'Erro ao salvar marcação', description: error });
        return { ok: false, error };
      }
    },
    [deliverables, activeBrand.id, currentUser.name, services.clock, pushToast],
  );

  const deleteDeliverable = useCallback(
    async (deliverableId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteDeliverableRecord(activeBrand.id, deliverableId);
        pushToast({ tone: 'info', title: 'Entrega removida' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao excluir entrega',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  return {
    deliverables,
    counts,
    createDeliverable,
    publishNewVersion,
    approveDeliverable,
    requestAdjustment,
    addAnnotation,
    deleteDeliverable,
  };
}

// ============================================================================
// Calendar Module Hook
// ============================================================================

export function useCalendarModule() {
  const { calendar, currentUser, activeBrand, services } = useInternalStore();
  const { pushToast } = useToast();

  const publications = useMemo(
    () =>
      [...calendar].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [calendar],
  );

  const createPublication = useCallback(
    async (input: {
      projectId: string;
      deliverableId?: string;
      title: string;
      campaign: string;
      channel: CalendarPublication['channel'];
      format: CalendarPublication['format'];
      date: string;
      time: string;
      status: CalendarPublication['status'];
      caption?: string;
      previewImageUrl?: string;
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!input.projectId) return { ok: false, error: 'Selecione um projeto vinculado.' };
      if (!input.title.trim()) return { ok: false, error: 'Informe o título da publicação.' };
      try {
        const created = await createPublicationRecord(activeBrand.id, currentUser.id, input);
        pushToast({ tone: 'success', title: `Publicação "${created.title}" agendada` });
        return { ok: true, publication: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao agendar publicação.';
        pushToast({ tone: 'error', title: 'Erro ao criar publicação', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser.id, pushToast],
  );

  const updatePublication = useCallback(
    async (
      publicationId: string,
      patch: Partial<Pick<CalendarPublication, 'date' | 'time' | 'status' | 'caption' | 'publishedUrl'>>,
    ) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await updatePublicationRecord(activeBrand.id, publicationId, patch);
        pushToast({ tone: 'success', title: 'Publicação atualizada' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao atualizar publicação',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const requestReschedule = useCallback(
    async (publicationId: string, date: string, time: string, reason: string) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!date || !reason.trim()) {
        return { ok: false, error: 'Informe a nova data e o motivo do reagendamento.' };
      }
      try {
        await updatePublicationRecord(activeBrand.id, publicationId, {
          date,
          time: time || '10:00',
          rescheduleRequest: {
            requestedDate: date,
            requestedTime: time || '10:00',
            reason: reason.trim(),
            requestedBy: currentUser.name,
            status: 'confirmed',
          },
        });
        pushToast({ tone: 'success', title: 'Reagendamento salvo no calendário' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao reagendar.';
        pushToast({ tone: 'error', title: 'Erro ao reagendar', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser.name, services.clock, pushToast],
  );

  const deletePublication = useCallback(
    async (publicationId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deletePublicationRecord(activeBrand.id, publicationId);
        pushToast({ tone: 'info', title: 'Publicação removida do calendário' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao remover publicação',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  return {
    publications,
    referenceDate: services.clock.now(),
    todayIso: services.clock.todayIso(),
    createPublication,
    updatePublication,
    requestReschedule,
    deletePublication,
  };
}

// ============================================================================
// Results Module Hook
// ============================================================================

export function useResultsModule() {
  const { results, currentUser, activeBrand } = useInternalStore();
  const { pushToast } = useToast();

  const saveResults = useCallback(
    async (next: Omit<BrandResults, 'brandId' | 'lastUpdatedAt'>) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      try {
        await saveBrandResultsRecord(activeBrand.id, currentUser.id, next, Boolean(results));
        pushToast({ tone: 'success', title: 'Indicadores de performance atualizados' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar resultados.';
        pushToast({ tone: 'error', title: 'Erro ao salvar indicadores', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser.id, results, pushToast],
  );

  const addMonthlyReport = useCallback(
    async (report: Omit<MonthlyReportRecord, 'id' | 'brandId'>) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      const created: MonthlyReportRecord = {
        ...report,
        id: generateSafeId('rep'),
        brandId: activeBrand.id,
      };
      const base: Omit<BrandResults, 'brandId' | 'lastUpdatedAt'> = results
        ? {
            periodLabel: results.periodLabel,
            kpis: results.kpis,
            timeline: results.timeline,
            channels: results.channels,
            goals: results.goals,
            topContent: results.topContent,
            agencyAnalysis: results.agencyAnalysis,
            unavailableMetrics: results.unavailableMetrics,
            reports: [created, ...results.reports],
          }
        : {
            periodLabel: report.periodLabel,
            kpis: {
              qualifiedLeads: { value: 0, delta: 0, target: 100 },
              organicReach: { value: 0, delta: 0 },
              paidInvestment: { value: 0, delta: 0, roas: 0 },
              avgCpl: { value: 0, delta: 0 },
            },
            timeline: [],
            channels: [],
            goals: [],
            topContent: [],
            agencyAnalysis: {
              summary: report.summary,
              learnings: report.highlights,
              nextActions: [],
            },
            unavailableMetrics: [],
            reports: [created],
          };

      try {
        await saveBrandResultsRecord(activeBrand.id, currentUser.id, base, Boolean(results));
        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'report',
          title: `Novo relatório: ${report.periodLabel}`,
          description: report.summary.slice(0, 140),
          read: false,
          requiresAction: false,
          groupKey: `rep-${created.id}`,
          targetSection: 'results',
        }).catch(() => {});
        pushToast({ tone: 'success', title: 'Relatório publicado no histórico' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar relatório.';
        pushToast({ tone: 'error', title: 'Erro ao salvar relatório', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser.id, results, pushToast],
  );

  return { results, saveResults, addMonthlyReport };
}

// ============================================================================
// Conversations Module Hook
// ============================================================================

export function useConversationsModule() {
  const {
    conversations,
    brandMembers,
    projects,
    deliverables,
    activeConversationId,
    setActiveConversationId,
    currentUser,
    activeBrand,
    services,
  } = useInternalStore();
  const { pushToast } = useToast();

  const availableParticipants = useMemo<ConversationParticipant[]>(() => {
    const list: ConversationParticipant[] = brandMembers.map((m) => ({
      id: m.userId,
      name: m.name,
      roleLabel: m.roleLabel,
      organization: m.organization,
    }));
    if (!list.some((p) => p.id === currentUser.id) && currentUser.id) {
      list.unshift({
        id: currentUser.id,
        name: currentUser.name,
        roleLabel: currentUser.roleLabel,
        organization: 'client',
        email: currentUser.email,
      });
    }
    return list;
  }, [brandMembers, currentUser]);

  const sendMessage = useCallback(
    async (
      threadId: string,
      text: string,
      options?: {
        attachmentName?: string;
        attachment?: SendMessageAttachment;
        replyTo?: MessageReplyRef;
      },
    ) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      const att = options?.attachment;
      const attName = att?.name ?? options?.attachmentName;
      if (!text.trim() && !attName) {
        return { ok: false, error: 'Escreva uma mensagem ou anexe um arquivo.' };
      }

      const mentions = extractMentions(text);
      try {
        await createMessageRecord({
          brandId: activeBrand.id,
          threadId,
          authorId: currentUser.id,
          authorName: currentUser.name,
          authorOrg: 'client',
          text: text.trim() || (attName ? `Anexo enviado: ${attName}` : ''),
          mentions,
          attachmentName: attName,
          attachmentType: att?.type,
          attachmentSize: att?.size,
          attachmentPreviewUrl: att?.previewUrl,
          audioDurationSec: att?.audioDurationSec,
          replyTo: options?.replyTo,
        });

        // Also index attachment in Files if it's a real uploaded asset
        if (attName && att?.type !== 'audio') {
          const thread = conversations.find((t) => t.id === threadId);
          const linkedProject = projects.find((p) => p.id === thread?.relatedProjectId);
          await createFileRecord(activeBrand.id, currentUser.id, {
            projectId: linkedProject?.id ?? '',
            projectName: linkedProject?.name ?? thread?.title ?? 'Conversas',
            name: attName,
            category: 'Documentos',
            fileType: inferAssetFileType(attName),
            sizeBytes: att?.previewUrl ? att.previewUrl.length : 10240,
            version: 'v1',
            isCurrentValid: true,
            period: services.clock.todayIso().slice(0, 7),
            previewUrl: att?.previewUrl,
          }).catch(() => {});
        }

        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao enviar mensagem.';
        pushToast({ tone: 'error', title: 'Erro ao enviar mensagem', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser, conversations, projects, services.clock, pushToast],
  );

  const deleteMessage = useCallback(
    async (threadId: string, messageId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteMessageRecord(activeBrand.id, threadId, messageId);
        pushToast({ tone: 'info', title: 'Mensagem excluída' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível excluir a mensagem',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const toggleReaction = useCallback(
    async (threadId: string, messageId: string, emoji: string) => {
      if (!activeBrand.id) return;
      const thread = conversations.find((t) => t.id === threadId);
      const msg = thread?.messages.find((m) => m.id === messageId);
      if (!msg) return;

      const existing = msg.reactions ?? [];
      const found = existing.find((r) => r.emoji === emoji);
      let nextReactions;
      if (found) {
        const hasMine = found.users.includes(currentUser.name);
        const nextUsers = hasMine
          ? found.users.filter((u) => u !== currentUser.name)
          : [...found.users, currentUser.name];
        nextReactions =
          nextUsers.length === 0
            ? existing.filter((r) => r.emoji !== emoji)
            : existing.map((r) => (r.emoji === emoji ? { ...r, users: nextUsers } : r));
      } else {
        nextReactions = [...existing, { emoji, users: [currentUser.name] }];
      }

      await updateMessageRecord(activeBrand.id, threadId, messageId, { reactions: nextReactions });
    },
    [activeBrand.id, conversations, currentUser.name],
  );

  const togglePinMessage = useCallback(
    async (threadId: string, messageId: string) => {
      if (!activeBrand.id) return;
      const thread = conversations.find((t) => t.id === threadId);
      const msg = thread?.messages.find((m) => m.id === messageId);
      if (!msg) return;
      await updateMessageRecord(activeBrand.id, threadId, messageId, { pinned: !msg.pinned });
      pushToast({
        tone: 'info',
        title: msg.pinned ? 'Mensagem desafixada' : 'Mensagem fixada na conversa',
      });
    },
    [activeBrand.id, conversations, pushToast],
  );

  const editMessage = useCallback(
    async (threadId: string, messageId: string, newText: string) => {
      if (!activeBrand.id || !newText.trim()) return { ok: false };
      try {
        await updateMessageRecord(activeBrand.id, threadId, messageId, {
          text: newText.trim(),
          mentions: extractMentions(newText),
          edited: true,
        });
        pushToast({ tone: 'success', title: 'Mensagem editada' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao editar mensagem',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const togglePinThread = useCallback(
    async (threadId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id) return;
      await updateConversationRecord(activeBrand.id, threadId, { pinned: !thread.pinned });
      pushToast({ tone: 'info', title: thread.pinned ? 'Conversa desafixada' : 'Conversa fixada' });
    },
    [conversations, activeBrand.id, pushToast],
  );

  const toggleArchiveThread = useCallback(
    async (threadId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id) return;
      await updateConversationRecord(activeBrand.id, threadId, { archived: !thread.archived });
      pushToast({
        tone: 'info',
        title: thread.archived ? 'Conversa restaurada' : 'Conversa arquivada',
      });
    },
    [conversations, activeBrand.id, pushToast],
  );

  const deleteThread = useCallback(
    async (threadId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteConversationRecord(activeBrand.id, threadId);
        if (activeConversationId === threadId) setActiveConversationId(null);
        pushToast({ tone: 'info', title: 'Conversa excluída' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao excluir conversa',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, activeConversationId, setActiveConversationId, pushToast],
  );

  const updateThreadStatus = useCallback(
    async (threadId: string, status: ConversationThread['status']) => {
      if (!activeBrand.id) return;
      await updateConversationRecord(activeBrand.id, threadId, { status });
      pushToast({ tone: 'success', title: 'Status da conversa atualizado' });
    },
    [activeBrand.id, pushToast],
  );

  const updateThreadDetails = useCallback(
    async (
      threadId: string,
      patch: {
        title?: string;
        category?: ConversationThread['category'];
        ownerName?: string;
        status?: ConversationThread['status'];
        outOfScope?: boolean;
        relatedProjectId?: string | null;
        relatedDeliverableId?: string | null;
      },
    ) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (patch.title !== undefined && !patch.title.trim()) {
        return { ok: false, error: 'O título da conversa não pode ficar vazio.' };
      }
      const proj = patch.relatedProjectId
        ? projects.find((p) => p.id === patch.relatedProjectId)
        : undefined;
      const del = patch.relatedDeliverableId
        ? deliverables.find((d) => d.id === patch.relatedDeliverableId)
        : undefined;

      try {
        await updateConversationRecord(activeBrand.id, threadId, {
          title: patch.title,
          category: patch.category,
          ownerName: patch.ownerName,
          status: patch.status,
          outOfScope: patch.outOfScope,
          relatedProjectId:
            patch.relatedProjectId === null ? '' : patch.relatedProjectId ?? undefined,
          relatedDeliverableId:
            patch.relatedDeliverableId === null ? '' : patch.relatedDeliverableId ?? undefined,
          relatedLabel: del?.title ?? proj?.name ?? undefined,
          relatedId: del?.id ?? proj?.id ?? undefined,
        });
        pushToast({ tone: 'success', title: 'Detalhes da conversa salvos' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar detalhes.';
        pushToast({ tone: 'error', title: 'Erro ao atualizar conversa', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, projects, deliverables, pushToast],
  );

  const linkThreadEntities = useCallback(
    async (
      threadId: string,
      links: { relatedProjectId?: string | null; relatedDeliverableId?: string | null },
    ) => {
      if (!activeBrand.id) return { ok: false };
      const proj = links.relatedProjectId
        ? projects.find((p) => p.id === links.relatedProjectId)
        : undefined;
      const del = links.relatedDeliverableId
        ? deliverables.find((d) => d.id === links.relatedDeliverableId)
        : undefined;

      await updateConversationRecord(activeBrand.id, threadId, {
        relatedProjectId: links.relatedProjectId === null ? '' : links.relatedProjectId ?? undefined,
        relatedDeliverableId:
          links.relatedDeliverableId === null ? '' : links.relatedDeliverableId ?? undefined,
        relatedLabel: del?.title ?? proj?.name ?? '',
        relatedId: del?.id ?? proj?.id ?? '',
      });
      pushToast({ tone: 'success', title: 'Vínculo atualizado' });
      return { ok: true };
    },
    [activeBrand.id, projects, deliverables, pushToast],
  );

  const addParticipant = useCallback(
    async (threadId: string, participantId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id) return { ok: false };
      const existing = thread.participantIds ?? [];
      if (existing.includes(participantId)) return { ok: true };
      await updateConversationRecord(activeBrand.id, threadId, {
        participantIds: [...existing, participantId],
      });
      pushToast({ tone: 'success', title: 'Participante adicionado à conversa' });
      return { ok: true };
    },
    [conversations, activeBrand.id, pushToast],
  );

  const removeParticipant = useCallback(
    async (threadId: string, participantId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id) return { ok: false };
      const existing = thread.participantIds ?? [];
      await updateConversationRecord(activeBrand.id, threadId, {
        participantIds: existing.filter((id) => id !== participantId),
      });
      pushToast({ tone: 'info', title: 'Participante removido da conversa' });
      return { ok: true };
    },
    [conversations, activeBrand.id, pushToast],
  );

  const markThreadRead = useCallback(
    async (threadId: string) => {
      const thread = conversations.find((t) => t.id === threadId);
      if (!thread || !activeBrand.id || thread.unreadCount === 0) return;
      await updateConversationRecord(activeBrand.id, threadId, { unreadCount: 0 }).catch(() => {});
    },
    [conversations, activeBrand.id],
  );

  const createRequest = useCallback(
    async (input: {
      title: string;
      category: ConversationThread['category'];
      description: string;
      outOfScope: boolean;
      ownerName?: string;
      relatedProjectId?: string;
      relatedDeliverableId?: string;
      participantIds?: string[];
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!input.title.trim()) return { ok: false, error: 'Informe um título para a conversa.' };
      if (!input.description.trim()) {
        return { ok: false, error: 'Escreva a mensagem inicial da conversa.' };
      }

      const proj = input.relatedProjectId
        ? projects.find((p) => p.id === input.relatedProjectId)
        : undefined;
      const del = input.relatedDeliverableId
        ? deliverables.find((d) => d.id === input.relatedDeliverableId)
        : undefined;

      const participants = Array.from(
        new Set([currentUser.id, ...(input.participantIds ?? [])]),
      );

      try {
        const threadId = await createConversationAtomic({
          brandId: activeBrand.id,
          createdBy: currentUser.id,
          authorName: currentUser.name,
          authorOrg: 'client',
          thread: {
            category: input.category,
            relatedId: del?.id ?? proj?.id,
            relatedLabel: del?.title ?? proj?.name,
            relatedProjectId: proj?.id,
            relatedDeliverableId: del?.id,
            title: input.title.trim(),
            ownerName: input.ownerName?.trim() || activeBrand.accountLead.name || currentUser.name,
            participantIds: participants,
            status: 'received',
            outOfScope: input.outOfScope,
            pinned: false,
            archived: false,
            unreadCount: 0,
          },
          firstMessageText: input.description.trim(),
          firstMessageMentions: extractMentions(input.description),
        });

        setActiveConversationId(threadId);
        pushToast({ tone: 'success', title: 'Conversa criada com sucesso' });
        return { ok: true, threadId };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao criar conversa.';
        pushToast({ tone: 'error', title: 'Erro ao abrir conversa', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand, currentUser, projects, deliverables, setActiveConversationId, pushToast],
  );

  return {
    conversations,
    availableParticipants,
    activeConversationId,
    setActiveConversationId,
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
  };
}

// ============================================================================
// Financial Module Hook
// ============================================================================

export function useFinancialModule() {
  const { invoices, contracts, currentUser, activeBrand, services } = useInternalStore();
  const { pushToast } = useToast();

  const canViewFinancial = hasPermission(currentUser.role, 'view_financial');
  const canUploadReceipt = hasPermission(currentUser.role, 'upload_receipt');

  const createInvoice = useCallback(
    async (input: {
      number: string;
      projectName: string;
      period: string;
      periodLabel: string;
      description: string;
      installmentLabel: string;
      amount: number;
      dueDate: string;
      pixCode?: string;
      boletoBarcode?: string;
    }) => {
      if (!activeBrand.id || !canViewFinancial) {
        return { ok: false, error: 'Sem permissão financeira.' };
      }
      if (!input.number.trim() || !input.description.trim() || input.amount <= 0) {
        return { ok: false, error: 'Preencha número, descrição e valor válido.' };
      }

      try {
        const created = await createInvoiceRecord(activeBrand.id, currentUser.id, {
          number: input.number.trim(),
          projectName: input.projectName.trim() || activeBrand.name,
          period: input.period || services.clock.todayIso().slice(0, 7),
          periodLabel: input.periodLabel.trim() || input.period,
          description: input.description.trim(),
          installmentLabel: input.installmentLabel.trim() || 'Parcela única',
          amount: input.amount,
          dueDate: input.dueDate,
          status: 'open',
          paymentMethods: {
            pixCode: input.pixCode?.trim() || '',
            boletoLine: input.boletoBarcode?.trim() || '',
            bankInstructions: 'Transferência ou Pix conforme dados bancários cadastrados no contrato.',
          },
        });
        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'financial',
          title: `Nova cobrança: ${created.number}`,
          description: `${created.description} · Vencimento ${created.dueDate}`,
          read: false,
          requiresAction: true,
          groupKey: `inv-${created.id}`,
          targetSection: 'financial',
          targetItemId: created.id,
        }).catch(() => {});
        pushToast({ tone: 'success', title: `Fatura ${created.number} lançada` });
        return { ok: true, invoice: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao criar fatura.';
        pushToast({ tone: 'error', title: 'Erro ao lançar fatura', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand, canViewFinancial, currentUser.id, services.clock, pushToast],
  );

  const uploadReceipt = useCallback(
    async (invoiceId: string, fileName: string) => {
      if (!activeBrand.id || !canUploadReceipt) {
        return { ok: false, error: 'Sem permissão para enviar comprovante.' };
      }
      if (!fileName.trim()) return { ok: false, error: 'Selecione um arquivo válido.' };
      try {
        await updateInvoiceRecord(activeBrand.id, invoiceId, {
          status: 'awaiting_confirmation',
          receipt: {
            fileName: fileName.trim(),
            uploadedAt: services.clock.now().toISOString(),
            verified: false,
          },
        });
        pushToast({
          tone: 'success',
          title: 'Comprovante anexado',
          description: 'Fatura marcada como aguardando confirmação.',
        });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao enviar comprovante.';
        pushToast({ tone: 'error', title: 'Erro ao anexar comprovante', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, canUploadReceipt, services.clock, pushToast],
  );

  const confirmInvoicePaid = useCallback(
    async (invoiceId: string, fiscalNoteNumber?: string) => {
      if (!activeBrand.id || !canViewFinancial) return { ok: false };
      const nowIso = services.clock.todayIso();
      try {
        await updateInvoiceRecord(activeBrand.id, invoiceId, {
          status: 'paid',
          paidAt: nowIso,
          fiscalNote: fiscalNoteNumber?.trim()
            ? {
                number: fiscalNoteNumber.trim(),
                issuedAt: nowIso,
                accessKey: `NFSE-${fiscalNoteNumber.trim().replace(/\W+/g, '').toUpperCase()}`,
                status: 'issued',
              }
            : undefined,
        });
        pushToast({ tone: 'success', title: 'Pagamento confirmado e baixado' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao confirmar pagamento',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, canViewFinancial, services.clock, pushToast],
  );

  const deleteInvoice = useCallback(
    async (invoiceId: string) => {
      if (!activeBrand.id || !canViewFinancial) return { ok: false };
      try {
        await deleteInvoiceRecord(activeBrand.id, invoiceId);
        pushToast({ tone: 'info', title: 'Fatura removida' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível excluir a fatura',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, canViewFinancial, pushToast],
  );

  const createContract = useCallback(
    async (input: Omit<ContractDocument, 'id' | 'brandId'>) => {
      if (!activeBrand.id || !canViewFinancial) {
        return { ok: false, error: 'Sem permissão financeira.' };
      }
      if (!input.title.trim()) return { ok: false, error: 'Informe o título do contrato.' };
      try {
        const created = await createContractRecord(activeBrand.id, currentUser.id, input);
        pushToast({ tone: 'success', title: `Contrato "${created.title}" registrado` });
        return { ok: true, contract: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao cadastrar contrato.';
        pushToast({ tone: 'error', title: 'Erro ao salvar contrato', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, canViewFinancial, currentUser.id, pushToast],
  );

  const deleteContract = useCallback(
    async (contractId: string) => {
      if (!activeBrand.id || !canViewFinancial) return { ok: false };
      try {
        await deleteContractRecord(activeBrand.id, contractId);
        pushToast({ tone: 'info', title: 'Contrato removido' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao remover contrato',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, canViewFinancial, pushToast],
  );

  return {
    canViewFinancial,
    canUploadReceipt,
    invoices,
    contracts,
    createInvoice,
    uploadReceipt,
    confirmInvoicePaid,
    deleteInvoice,
    createContract,
    deleteContract,
  };
}

// ============================================================================
// Files Module Hook
// ============================================================================

export function useFilesModule() {
  const { files, projects, currentUser, activeBrand, services } = useInternalStore();
  const { pushToast } = useToast();
  const canViewFinancial = hasPermission(currentUser.role, 'view_financial');

  const visibleFiles = useMemo(
    () =>
      files.filter((f) => {
        if (f.category === 'Contratos' && !canViewFinancial) return false;
        return true;
      }),
    [files, canViewFinancial],
  );

  const uploadFile = useCallback(
    async (input: {
      name: string;
      category: AssetFile['category'];
      projectId?: string;
      sizeBytes: number;
      version?: string;
      previewUrl?: string;
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!input.name.trim()) return { ok: false, error: 'Informe o nome do arquivo.' };
      const proj = input.projectId ? projects.find((p) => p.id === input.projectId) : undefined;
      try {
        const created = await createFileRecord(activeBrand.id, currentUser.id, {
          projectId: proj?.id ?? '',
          projectName: proj?.name ?? 'Acervo Geral',
          name: input.name.trim(),
          category: input.category,
          fileType: inferAssetFileType(input.name),
          sizeBytes: input.sizeBytes,
          version: input.version?.trim() || 'v1',
          isCurrentValid: true,
          period: services.clock.todayIso().slice(0, 7),
          previewUrl: input.previewUrl,
        });
        pushToast({ tone: 'success', title: `Arquivo "${created.name}" salvo no acervo` });
        return { ok: true, file: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao enviar arquivo.';
        pushToast({ tone: 'error', title: 'Erro ao salvar arquivo', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, projects, currentUser.id, services.clock, pushToast],
  );

  const deleteFile = useCallback(
    async (fileId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteFileRecord(activeBrand.id, fileId);
        pushToast({ tone: 'info', title: 'Arquivo removido do acervo' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao excluir arquivo',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  return { files: visibleFiles, uploadFile, deleteFile };
}

// ============================================================================
// Notifications Module Hook
// ============================================================================

export function useNotificationsModule() {
  const {
    notifications,
    notificationPrefs,
    setNotificationPrefsLocal,
    currentUser,
    activeBrand,
  } = useInternalStore();
  const { pushToast } = useToast();

  const visibleNotifications = useMemo(
    () => filterNotificationsForUser(notifications, currentUser, activeBrand.id),
    [notifications, currentUser, activeBrand.id],
  );

  const unreadCount = useMemo(
    () => visibleNotifications.filter((n) => !n.read).length,
    [visibleNotifications],
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!activeBrand.id) return;
      await markNotificationReadRecord(activeBrand.id, id).catch(() => {});
    },
    [activeBrand.id],
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!activeBrand.id) return;
    const unreadIds = visibleNotifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    await markAllNotificationsReadBatch(activeBrand.id, unreadIds).catch(() => {});
    pushToast({ tone: 'info', title: 'Notificações marcadas como lidas' });
  }, [activeBrand.id, visibleNotifications, pushToast]);

  const updateNotificationPrefs = useCallback(
    async (patch: Partial<NotificationPreferences>) => {
      if (!currentUser.id) return;
      const next = { ...notificationPrefs, ...patch };
      setNotificationPrefsLocal(next);
      await updateUserNotificationPrefs(currentUser.id, next).catch(() => {});
      pushToast({ tone: 'success', title: 'Preferências de notificação salvas' });
    },
    [currentUser.id, notificationPrefs, setNotificationPrefsLocal, pushToast],
  );

  return {
    notifications: visibleNotifications,
    unreadCount,
    notificationPrefs,
    markNotificationRead,
    markAllNotificationsRead,
    updateNotificationPrefs,
  };
}

// ============================================================================
// Settings & Team Module Hook
// ============================================================================

export function useSettingsModule() {
  const { brandMembers, brandInvites, currentUser, activeBrand } = useInternalStore();
  const { pushToast } = useToast();

  const teamMembers = useMemo<ClientUser[]>(() => {
    const emailByMemberId = new Map<string, string>();
    for (const inv of brandInvites) {
      if (inv.email) {
        emailByMemberId.set(inv.id, inv.email);
      }
    }
    return brandMembers.map((m) => ({
      id: m.userId,
      name: m.name,
      email:
        m.userId === currentUser.id
          ? currentUser.email
          : emailByMemberId.get(m.userId) ?? '',
      phone: m.userId === currentUser.id ? currentUser.phone : '',
      role: m.role,
      roleLabel: m.roleLabel,
      brandIds: [activeBrand.id],
      twoFactorEnabled: m.userId === currentUser.id ? currentUser.twoFactorEnabled : false,
      status: m.status,
      lastAccess: m.updatedAt,
    }));
  }, [brandMembers, brandInvites, currentUser, activeBrand.id]);

  const inviteTeamMember = useCallback(
    async (member: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      role: UserRole;
      roleLabel: string;
      organization?: 'client' | 'agency';
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!hasPermission(currentUser.role, 'manage_team')) {
        return { ok: false, error: 'Apenas administradores podem cadastrar membros na equipe.' };
      }
      const cleanName = member.name.trim();
      const cleanEmail = member.email.trim().toLowerCase();
      if (!cleanName) return { ok: false, error: 'Informe o nome completo do membro.' };
      if (!cleanEmail) return { ok: false, error: 'Informe o e-mail de acesso.' };
      if (!member.password || member.password.length < 6) {
        return { ok: false, error: 'A senha inicial deve ter no mínimo 6 caracteres.' };
      }

      try {
        const provisioned = await createMemberAuthAccount({
          fullName: cleanName,
          email: cleanEmail,
          password: member.password,
        });

        await addBrandMemberRecord({
          uid: provisioned.uid,
          brandId: activeBrand.id,
          invitedByUid: currentUser.id,
          name: cleanName,
          email: provisioned.email,
          role: member.role,
          roleLabel: member.roleLabel || getRoleDisplayName(member.role),
          organization: member.organization ?? 'client',
        });

        pushToast({
          tone: 'success',
          title: `Conta criada para ${cleanName}`,
          description: `Acesso liberado com e-mail e senha (${getRoleDisplayName(member.role)}).`,
        });
        return { ok: true };
      } catch (err) {
        const code = (err as { code?: string })?.code;
        const error = code
          ? mapFirebaseAuthError(code, FIREBASE_CONFIG_META.projectId)
          : err instanceof Error
            ? err.message
            : 'Erro ao cadastrar membro.';
        pushToast({ tone: 'error', title: 'Erro ao cadastrar membro', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, currentUser, pushToast],
  );

  const updateTeamMemberRole = useCallback(
    async (memberId: string, role: UserRole) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await updateBrandMemberRecord(activeBrand.id, memberId, { role });
        pushToast({ tone: 'success', title: `Permissão atualizada para ${getRoleDisplayName(role)}` });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao atualizar permissão',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const removeTeamMember = useCallback(
    async (memberId: string) => {
      if (!activeBrand.id) return { ok: false };
      if (memberId === currentUser.id) {
        pushToast({ tone: 'warning', title: 'Você não pode remover a si mesmo' });
        return { ok: false };
      }
      try {
        await removeBrandMemberRecord(activeBrand.id, memberId);
        pushToast({ tone: 'info', title: 'Membro removido da marca' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao remover membro',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, currentUser.id, pushToast],
  );

  return { teamMembers, inviteTeamMember, updateTeamMemberRole, removeTeamMember };
}

// ============================================================================
// Portal Global Search Hook
// ============================================================================

export function usePortalSearch() {
  const {
    accessibleBrands,
    projects,
    deliverables,
    calendar,
    conversations,
    invoices,
    contracts,
    files,
    results,
    notifications,
    notificationPrefs,
    currentUser,
    activeBrand,
  } = useInternalStore();

  const snapshotState = useMemo<PortalState>(
    () => ({
      brands: accessibleBrands,
      users: [currentUser],
      projects,
      deliverables,
      calendar,
      results: results ? { [activeBrand.id]: results } : {},
      conversations,
      invoices,
      contracts,
      files,
      notifications,
      notificationPrefs,
    }),
    [
      accessibleBrands,
      currentUser,
      projects,
      deliverables,
      calendar,
      results,
      activeBrand.id,
      conversations,
      invoices,
      contracts,
      files,
      notifications,
      notificationPrefs,
    ],
  );

  const search = useCallback(
    (query: string) => searchPortalRecords(snapshotState, currentUser, activeBrand.id, query),
    [snapshotState, currentUser, activeBrand.id],
  );

  return { search };
}
