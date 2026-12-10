import { createContext, useContext } from 'react';
import type {
  AssetFile,
  Brand,
  BrandResults,
  CalendarPublication,
  ClientUser,
  ContractDocument,
  ConversationThread,
  Deliverable,
  InvoiceRecord,
  NotificationPreferences,
  PortalNotification,
  PortalServices,
  Project,
} from '../../../shared/types/domain';
import type {
  BrandInviteRecord,
  BrandMemberRecord,
  PaginatedCollectionKey,
} from '../../supabase/portalRepository';

export interface MfaTotpFactor {
  id: string;
  friendlyName: string;
  status: 'verified' | 'unverified';
  createdAt: string;
}

export const EMPTY_BRAND: Brand = {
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

export const EMPTY_USER: ClientUser = {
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

export const ACTIVE_BRAND_STORAGE_KEY = 'eagle_active_brand_id';
export const PENDING_INVITE_STORAGE_KEY = 'eagle_pending_invite_token';

export function getPendingInviteRedirectUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const pendingToken = window.localStorage.getItem(PENDING_INVITE_STORAGE_KEY)?.trim();
  if (pendingToken) {
    return `${window.location.origin}/?invite=${encodeURIComponent(pendingToken)}`;
  }
  return window.location.origin;
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([\p{L}0-9_.-]+(?:\s+[\p{L}0-9_.-]+)?)/gu);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.slice(1).trim()))).slice(0, 15);
}

export function validateDeliverableAction(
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

export interface InternalStoreValue {
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  pendingConfirmationEmail: string | null;
  passwordRecoveryRequired: boolean;
  mfaRequired: boolean;
  mfaEnabled: boolean;
  mfaFactors: MfaTotpFactor[];
  brandsLoaded: boolean;
  isAuthenticated: boolean;
  isSystemAdmin: boolean;
  services: PortalServices;
  currentUser: ClientUser;
  activeBrand: Brand;
  hasBrands: boolean;
  accessibleBrands: Brand[];
  brandMembers: BrandMemberRecord[];
  brandInvites: BrandInviteRecord[];
  projects: Project[];
  deliverables: Deliverable[];
  activeDeliverableId: string | null;
  setActiveDeliverableId: (id: string | null) => void;
  calendar: CalendarPublication[];
  calendarPeriod: { startIso: string; endIso: string } | null;
  setCalendarPeriod: (period: { startIso: string; endIso: string } | null) => void;
  conversations: ConversationThread[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  hasOlderMessages: (threadId: string) => boolean;
  loadingOlderMessages: boolean;
  loadOlderMessages: (threadId: string) => Promise<void>;
  hasMoreCollection: (key: PaginatedCollectionKey) => boolean;
  loadingMoreCollection: (key: PaginatedCollectionKey) => boolean;
  loadMoreCollection: (key: PaginatedCollectionKey) => Promise<void>;
  invoices: InvoiceRecord[];
  contracts: ContractDocument[];
  files: AssetFile[];
  results: BrandResults | null;
  notifications: PortalNotification[];
  notificationPrefs: NotificationPreferences;
  setNotificationPrefsLocal: (prefs: NotificationPreferences) => void;
  markNotificationReadLocal: (ids: string[]) => void;
  markConversationReadLocal: (threadId: string) => void;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signInWithEmail: (
    email: string,
    password: string,
    captchaToken?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  registerWithEmail: (input: {
    fullName: string;
    email: string;
    password: string;
    captchaToken?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  sendPasswordReset: (
    email: string,
    captchaToken?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  resendConfirmationEmail: (email: string) => Promise<{ ok: boolean; error?: string }>;
  clearPendingConfirmation: () => void;
  updateRecoveryPassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  verifyMfaLogin: (code: string) => Promise<{ ok: boolean; error?: string }>;
  enrollMfaTotp: (friendlyName?: string) => Promise<{
    ok: boolean;
    factorId?: string;
    qrCode?: string;
    secret?: string;
    uri?: string;
    error?: string;
  }>;
  verifyMfaEnrollment: (factorId: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  unenrollMfaFactor: (factorId: string) => Promise<{ ok: boolean; error?: string }>;
  refreshMfaStatus: () => Promise<void>;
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
  exportDocument: (fileName: string, content: string, kind: string) => boolean;
}

export const PortalStoreContext = createContext<InternalStoreValue | null>(null);

export function useInternalStore(): InternalStoreValue {
  const ctx = useContext(PortalStoreContext);
  if (!ctx) throw new Error('Portal hooks must be used within PortalStoreProvider');
  return ctx;
}
