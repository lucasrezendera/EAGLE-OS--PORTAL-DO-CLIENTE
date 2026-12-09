import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AssetFile,
  Brand,
  BrandResults,
  CalendarPublication,
  ClientUser,
  ContractDocument,
  ConversationMessage,
  ConversationThread,
  Deliverable,
  InvoiceRecord,
  NotificationPreferences,
  PortalNotification,
  Project,
  UserRole,
} from '../../shared/types/domain';
import { db } from './config';
import { OperationType, handleFirestoreError } from './errors';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  emailApprovals: true,
  emailDeadlines: true,
  emailReports: true,
  emailFinancial: true,
  whatsappUrgent: false,
  groupSimilarUpdates: true,
};

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${cleanPrefix}-${rand}`.slice(0, 120);
}

function clampStr(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

export function timestampToIso(value: unknown, fallback?: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) return value;
  return fallback ?? new Date().toISOString();
}

export interface LoadedUserProfile {
  uid: string;
  displayName: string;
  roleLabel: string;
  organization: 'client' | 'agency';
  status: 'active' | 'invited';
  email: string;
  phone: string;
  twoFactorEnabled: boolean;
  notificationPrefs: NotificationPreferences;
}

export interface BrandInviteRecord {
  id: string;
  brandId: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: string;
}

export interface BrandMemberRecord {
  userId: string;
  brandId: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  organization: 'client' | 'agency';
  status: 'active' | 'invited';
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// User Profile & Private PII
// ============================================================================

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<LoadedUserProfile> {
  const publicPath = `users/${params.uid}`;
  const privatePath = `users/${params.uid}/private/info`;

  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDoc(doc(db, 'users', params.uid)),
      getDoc(doc(db, 'users', params.uid, 'private', 'info')),
    ]);

    const safeName = clampStr(params.displayName || params.email.split('@')[0] || 'Usuário', 120);
    const safeEmail = clampStr(params.email, 200);

    if (!pubSnap.exists()) {
      await setDoc(doc(db, 'users', params.uid), {
        uid: params.uid,
        displayName: safeName,
        roleLabel: 'Direção de Conta',
        organization: 'client',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (!privSnap.exists()) {
      await setDoc(doc(db, 'users', params.uid, 'private', 'info'), {
        uid: params.uid,
        email: safeEmail,
        phone: '',
        twoFactorEnabled: false,
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        updatedAt: serverTimestamp(),
      });
    }

    const pub = pubSnap.exists() ? pubSnap.data() : null;
    const priv = privSnap.exists() ? privSnap.data() : null;

    return {
      uid: params.uid,
      displayName: (pub?.displayName as string) || safeName,
      roleLabel: (pub?.roleLabel as string) || 'Direção de Conta',
      organization: pub?.organization === 'agency' ? 'agency' : 'client',
      status: pub?.status === 'invited' ? 'invited' : 'active',
      email: (priv?.email as string) || safeEmail,
      phone: (priv?.phone as string) || '',
      twoFactorEnabled: Boolean(priv?.twoFactorEnabled),
      notificationPrefs: {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(priv?.notificationPrefs as Partial<NotificationPreferences> | undefined),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${publicPath} | ${privatePath}`);
  }
}

export async function updateUserProfileRecord(
  uid: string,
  patch: { displayName?: string; roleLabel?: string; phone?: string; email?: string },
): Promise<void> {
  try {
    if (patch.displayName !== undefined || patch.roleLabel !== undefined) {
      const pubPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.displayName !== undefined) pubPatch.displayName = clampStr(patch.displayName, 120);
      if (patch.roleLabel !== undefined) pubPatch.roleLabel = clampStr(patch.roleLabel, 80);
      await updateDoc(doc(db, 'users', uid), pubPatch);
    }
    if (patch.phone !== undefined || patch.email !== undefined) {
      const privPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.phone !== undefined) privPatch.phone = clampStr(patch.phone, 32);
      if (patch.email !== undefined) privPatch.email = clampStr(patch.email, 200);
      await updateDoc(doc(db, 'users', uid, 'private', 'info'), privPatch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserNotificationPrefs(
  uid: string,
  prefs: NotificationPreferences,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      notificationPrefs: prefs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function updateUserTwoFactorPref(uid: string, enabled: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      twoFactorEnabled: enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

// ============================================================================
// Brands & Master Gate Memberships
// ============================================================================

export async function fetchUserBrandsWithRoles(uid: string): Promise<{
  brands: Brand[];
  rolesByBrand: Record<string, UserRole>;
}> {
  try {
    const linksQuery = query(
      collection(db, 'userBrands'),
      where('userId', '==', uid),
      limit(25),
    );
    const linksSnap = await getDocs(linksQuery);
    const rolesByBrand: Record<string, UserRole> = {};
    const brandIds: string[] = [];

    for (const linkDoc of linksSnap.docs) {
      const data = linkDoc.data();
      const brandId = String(data.brandId ?? '');
      if (!brandId) continue;
      if (!brandIds.includes(brandId)) brandIds.push(brandId);
      const role = data.role as UserRole | undefined;
      if (role) rolesByBrand[brandId] = role;
    }

    if (brandIds.length === 0) return { brands: [], rolesByBrand: {} };

    const brandDocs = await Promise.all(
      brandIds.map(async (brandId) => {
        try {
          const snap = await getDoc(doc(db, 'brands', brandId));
          if (!snap.exists()) return null;
          const data = snap.data();
          return {
            id: snap.id,
            name: String(data.name ?? ''),
            segment: String(data.segment ?? ''),
            cnpj: String(data.cnpj ?? ''),
            monogram: String(data.monogram ?? 'EG'),
            planName: String(data.planName ?? 'EAGLE OS'),
            accountLead: (data.accountLead as Brand['accountLead']) ?? {
              id: uid,
              name: 'Gestor da Conta',
              roleTitle: 'Direção de Conta',
              organization: 'agency',
              email: '',
              initials: 'GC',
            },
          } satisfies Brand;
        } catch {
          return null;
        }
      }),
    );

    return {
      brands: brandDocs.filter((b): b is Brand => b !== null),
      rolesByBrand,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userBrands');
  }
}

export async function fetchUserBrands(uid: string): Promise<Brand[]> {
  const { brands } = await fetchUserBrandsWithRoles(uid);
  return brands;
}

export async function createBrandAtomic(params: {
  uid: string;
  creatorName: string;
  creatorRoleLabel: string;
  creatorEmail: string;
  name: string;
  segment: string;
  cnpj: string;
  planName: string;
  accountLeadName?: string;
}): Promise<Brand> {
  const brandId = generateSafeId('brand');
  const safeName = clampStr(params.name, 120);
  const words = safeName.split(/\s+/).filter(Boolean);
  const monogram =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : safeName.slice(0, 2).toUpperCase() || 'EG';

  const leadName = clampStr(params.accountLeadName || params.creatorName, 120);
  const leadWords = leadName.split(/\s+/).filter(Boolean);
  const leadInitials =
    leadWords.length >= 2
      ? `${leadWords[0][0]}${leadWords[leadWords.length - 1][0]}`.toUpperCase()
      : leadName.slice(0, 2).toUpperCase() || 'EG';

  const accountLead: Brand['accountLead'] = {
    id: params.uid,
    name: leadName,
    roleTitle: clampStr(params.creatorRoleLabel || 'Direção de Conta', 80),
    organization: 'agency',
    email: clampStr(params.creatorEmail, 200),
    initials: leadInitials,
  };

  const brandDoc = {
    id: brandId,
    ownerId: params.uid,
    name: safeName,
    segment: clampStr(params.segment || 'Marca & Performance', 120),
    cnpj: clampStr(params.cnpj, 32),
    monogram: clampStr(monogram, 4),
    planName: clampStr(params.planName || 'EAGLE OS Full Operation', 120),
    accountLead,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const memberDoc = {
    userId: params.uid,
    brandId,
    name: clampStr(params.creatorName, 120),
    role: 'admin' as UserRole,
    roleLabel: clampStr(params.creatorRoleLabel || 'Administrador', 80),
    organization: 'client' as const,
    status: 'active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const linkId = `${params.uid}_${brandId}`.slice(0, 120);
  const linkDoc = {
    userId: params.uid,
    brandId,
    role: 'admin' as UserRole,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'brands', brandId), brandDoc);
    batch.set(doc(db, 'brands', brandId, 'members', params.uid), memberDoc);
    batch.set(doc(db, 'userBrands', linkId), linkDoc);
    await batch.commit();

    return {
      id: brandId,
      name: brandDoc.name,
      segment: brandDoc.segment,
      cnpj: brandDoc.cnpj,
      monogram: brandDoc.monogram,
      planName: brandDoc.planName,
      accountLead,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${brandId}`);
  }
}

export async function updateBrandRecord(
  brandId: string,
  patch: Partial<Pick<Brand, 'name' | 'segment' | 'cnpj' | 'monogram' | 'planName' | 'accountLead'>>,
): Promise<void> {
  try {
    const payload = stripUndefined({
      name: patch.name !== undefined ? clampStr(patch.name, 120) : undefined,
      segment: patch.segment !== undefined ? clampStr(patch.segment, 120) : undefined,
      cnpj: patch.cnpj !== undefined ? clampStr(patch.cnpj, 32) : undefined,
      monogram: patch.monogram !== undefined ? clampStr(patch.monogram, 4) : undefined,
      planName: patch.planName !== undefined ? clampStr(patch.planName, 120) : undefined,
      accountLead: patch.accountLead,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'brands', brandId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `brands/${brandId}`);
  }
}

export async function addBrandMemberRecord(params: {
  uid?: string;
  brandId: string;
  invitedByUid: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  organization: 'client' | 'agency';
}): Promise<BrandMemberRecord> {
  const memberId = (params.uid ?? generateSafeId('member')).slice(0, 120);
  const inviteId = params.uid ? memberId : generateSafeId('invite');
  const linkId = `${memberId}_${params.brandId}`.slice(0, 120);
  const safeName = clampStr(params.name, 120);
  const safeRoleLabel = clampStr(params.roleLabel, 80);
  const safeEmail = clampStr(params.email, 200);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'brands', params.brandId, 'members', memberId), {
      userId: memberId,
      brandId: params.brandId,
      name: safeName,
      role: params.role,
      roleLabel: safeRoleLabel,
      organization: params.organization,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (params.uid) {
      batch.set(doc(db, 'userBrands', linkId), {
        userId: memberId,
        brandId: params.brandId,
        role: params.role,
        createdAt: serverTimestamp(),
      });
    }
    if (safeEmail) {
      batch.set(doc(db, 'brands', params.brandId, 'invites', inviteId), {
        brandId: params.brandId,
        name: safeName,
        email: safeEmail,
        role: params.role,
        roleLabel: safeRoleLabel,
        invitedBy: params.invitedByUid,
        status: params.uid ? 'accepted' : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    const now = new Date().toISOString();
    return {
      userId: memberId,
      brandId: params.brandId,
      name: safeName,
      role: params.role,
      roleLabel: safeRoleLabel,
      organization: params.organization,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${params.brandId}/members/${memberId}`);
  }
}

export async function updateBrandMemberRecord(
  brandId: string,
  memberId: string,
  patch: Partial<Pick<BrandMemberRecord, 'name' | 'role' | 'roleLabel' | 'organization' | 'status'>>,
): Promise<void> {
  try {
    const payload = stripUndefined({
      name: patch.name !== undefined ? clampStr(patch.name, 120) : undefined,
      role: patch.role,
      roleLabel: patch.roleLabel !== undefined ? clampStr(patch.roleLabel, 80) : undefined,
      organization: patch.organization,
      status: patch.status,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'brands', brandId, 'members', memberId), payload);
    if (patch.role) {
      const linkId = `${memberId}_${brandId}`.slice(0, 120);
      await updateDoc(doc(db, 'userBrands', linkId), { role: patch.role }).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `brands/${brandId}/members/${memberId}`);
  }
}

export async function removeBrandMemberRecord(brandId: string, memberId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'members', memberId));
    const linkId = `${memberId}_${brandId}`.slice(0, 120);
    await deleteDoc(doc(db, 'userBrands', linkId)).catch(() => undefined);
    await deleteDoc(doc(db, 'brands', brandId, 'invites', memberId)).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${brandId}/members/${memberId}`);
  }
}

// ============================================================================
// Projects CRUD
// ============================================================================

export async function createProjectRecord(
  brandId: string,
  createdBy: string,
  project: Omit<Project, 'id' | 'brandId'>,
): Promise<Project> {
  const id = generateSafeId('proj');
  const payload = {
    id,
    brandId,
    name: clampStr(project.name, 160),
    objective: clampStr(project.objective, 1500),
    scope: project.scope.slice(0, 30).map((s) => clampStr(s, 140)).filter(Boolean),
    status: project.status,
    progress: Math.max(0, Math.min(100, Math.round(project.progress))),
    startDate: clampStr(project.startDate, 32),
    dueDate: clampStr(project.dueDate, 32),
    agencyOwner: project.agencyOwner,
    clientOwner: project.clientOwner,
    stages: project.stages.slice(0, 30),
    nextMilestone: project.nextMilestone,
    deadlineChanges: project.deadlineChanges.slice(0, 50),
    clientRequirements: project.clientRequirements.slice(0, 50),
    decisions: project.decisions.slice(0, 100),
    history: project.history.slice(0, 200),
    archived: Boolean(project.archived),
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'brands', brandId, 'projects', id), payload);
    return { ...project, id, brandId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${brandId}/projects/${id}`);
  }
}

export async function updateProjectRecord(
  brandId: string,
  projectId: string,
  patch: Partial<Omit<Project, 'id' | 'brandId'>>,
): Promise<void> {
  try {
    const payload = stripUndefined({
      name: patch.name !== undefined ? clampStr(patch.name, 160) : undefined,
      objective: patch.objective !== undefined ? clampStr(patch.objective, 1500) : undefined,
      scope: patch.scope !== undefined ? patch.scope.slice(0, 30) : undefined,
      status: patch.status,
      progress:
        patch.progress !== undefined
          ? Math.max(0, Math.min(100, Math.round(patch.progress)))
          : undefined,
      startDate: patch.startDate !== undefined ? clampStr(patch.startDate, 32) : undefined,
      dueDate: patch.dueDate !== undefined ? clampStr(patch.dueDate, 32) : undefined,
      agencyOwner: patch.agencyOwner,
      clientOwner: patch.clientOwner,
      stages: patch.stages !== undefined ? patch.stages.slice(0, 30) : undefined,
      nextMilestone: patch.nextMilestone,
      deadlineChanges:
        patch.deadlineChanges !== undefined ? patch.deadlineChanges.slice(0, 50) : undefined,
      clientRequirements:
        patch.clientRequirements !== undefined ? patch.clientRequirements.slice(0, 50) : undefined,
      decisions: patch.decisions !== undefined ? patch.decisions.slice(0, 100) : undefined,
      history: patch.history !== undefined ? patch.history.slice(0, 200) : undefined,
      archived: patch.archived,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'brands', brandId, 'projects', projectId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `brands/${brandId}/projects/${projectId}`);
  }
}

export async function deleteProjectRecord(brandId: string, projectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${brandId}/projects/${projectId}`);
  }
}

// ============================================================================
// Deliverables CRUD
// ============================================================================

export async function createDeliverableRecord(
  brandId: string,
  createdBy: string,
  deliverable: Omit<Deliverable, 'id' | 'brandId'>,
): Promise<Deliverable> {
  const id = generateSafeId('del');
  const payload = stripUndefined({
    id,
    brandId,
    projectId: deliverable.projectId,
    projectName: clampStr(deliverable.projectName, 160),
    title: clampStr(deliverable.title, 160),
    objective: clampStr(deliverable.objective, 1500),
    format: deliverable.format,
    channel: deliverable.channel,
    campaign: clampStr(deliverable.campaign, 120),
    status: deliverable.status,
    reviewDeadline: clampStr(deliverable.reviewDeadline, 32),
    currentVersion: deliverable.currentVersion,
    versions: deliverable.versions.slice(0, 30),
    annotations: deliverable.annotations.slice(0, 200),
    approvers: deliverable.approvers.slice(0, 30),
    decisionHistory: deliverable.decisionHistory.slice(0, 100),
    publishedUrl: deliverable.publishedUrl ? clampStr(deliverable.publishedUrl, 500) : undefined,
    scheduledDate: deliverable.scheduledDate ? clampStr(deliverable.scheduledDate, 32) : undefined,
    scheduledTime: deliverable.scheduledTime ? clampStr(deliverable.scheduledTime, 16) : undefined,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'brands', brandId, 'deliverables', id), payload);
    return { ...deliverable, id, brandId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${brandId}/deliverables/${id}`);
  }
}

export async function updateDeliverableRecord(
  brandId: string,
  deliverableId: string,
  patch: Partial<Omit<Deliverable, 'id' | 'brandId' | 'projectId' | 'projectName' | 'format'>>,
): Promise<void> {
  try {
    const payload = stripUndefined({
      title: patch.title !== undefined ? clampStr(patch.title, 160) : undefined,
      objective: patch.objective !== undefined ? clampStr(patch.objective, 1500) : undefined,
      channel: patch.channel,
      campaign: patch.campaign !== undefined ? clampStr(patch.campaign, 120) : undefined,
      status: patch.status,
      reviewDeadline:
        patch.reviewDeadline !== undefined ? clampStr(patch.reviewDeadline, 32) : undefined,
      currentVersion: patch.currentVersion,
      versions: patch.versions !== undefined ? patch.versions.slice(0, 30) : undefined,
      annotations: patch.annotations !== undefined ? patch.annotations.slice(0, 200) : undefined,
      approvers: patch.approvers !== undefined ? patch.approvers.slice(0, 30) : undefined,
      decisionHistory:
        patch.decisionHistory !== undefined ? patch.decisionHistory.slice(0, 100) : undefined,
      publishedUrl:
        patch.publishedUrl !== undefined ? clampStr(patch.publishedUrl, 500) : undefined,
      scheduledDate:
        patch.scheduledDate !== undefined ? clampStr(patch.scheduledDate, 32) : undefined,
      scheduledTime:
        patch.scheduledTime !== undefined ? clampStr(patch.scheduledTime, 16) : undefined,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'brands', brandId, 'deliverables', deliverableId), payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `brands/${brandId}/deliverables/${deliverableId}`,
    );
  }
}

export async function deleteDeliverableRecord(
  brandId: string,
  deliverableId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'deliverables', deliverableId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `brands/${brandId}/deliverables/${deliverableId}`,
    );
  }
}

// ============================================================================
// Calendar Publications CRUD
// ============================================================================

export async function createPublicationRecord(
  brandId: string,
  createdBy: string,
  pub: Omit<CalendarPublication, 'id' | 'brandId'>,
): Promise<CalendarPublication> {
  const id = generateSafeId('pub');
  const payload = stripUndefined({
    id,
    brandId,
    deliverableId: pub.deliverableId ? clampStr(pub.deliverableId, 128) : undefined,
    projectId: pub.projectId,
    title: clampStr(pub.title, 160),
    campaign: clampStr(pub.campaign, 120),
    channel: pub.channel,
    format: pub.format,
    date: clampStr(pub.date, 32),
    time: clampStr(pub.time, 16),
    status: pub.status,
    caption: pub.caption ? clampStr(pub.caption, 2500) : undefined,
    previewImageUrl: pub.previewImageUrl ? clampStr(pub.previewImageUrl, 350000) : undefined,
    publishedUrl: pub.publishedUrl ? clampStr(pub.publishedUrl, 500) : undefined,
    rescheduleRequest: pub.rescheduleRequest,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'brands', brandId, 'calendar', id), payload);
    return { ...pub, id, brandId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${brandId}/calendar/${id}`);
  }
}

export async function updatePublicationRecord(
  brandId: string,
  publicationId: string,
  patch: Partial<Omit<CalendarPublication, 'id' | 'brandId'>>,
): Promise<void> {
  try {
    const payload = stripUndefined({
      deliverableId:
        patch.deliverableId !== undefined ? clampStr(patch.deliverableId, 128) : undefined,
      projectId: patch.projectId,
      title: patch.title !== undefined ? clampStr(patch.title, 160) : undefined,
      campaign: patch.campaign !== undefined ? clampStr(patch.campaign, 120) : undefined,
      channel: patch.channel,
      format: patch.format,
      date: patch.date !== undefined ? clampStr(patch.date, 32) : undefined,
      time: patch.time !== undefined ? clampStr(patch.time, 16) : undefined,
      status: patch.status,
      caption: patch.caption !== undefined ? clampStr(patch.caption, 2500) : undefined,
      previewImageUrl:
        patch.previewImageUrl !== undefined ? clampStr(patch.previewImageUrl, 350000) : undefined,
      publishedUrl:
        patch.publishedUrl !== undefined ? clampStr(patch.publishedUrl, 500) : undefined,
      rescheduleRequest: patch.rescheduleRequest,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'brands', brandId, 'calendar', publicationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `brands/${brandId}/calendar/${publicationId}`);
  }
}

export async function deletePublicationRecord(
  brandId: string,
  publicationId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'calendar', publicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${brandId}/calendar/${publicationId}`);
  }
}

// ============================================================================
// Conversations & Real-Time Messages Subcollection CRUD
// ============================================================================

export async function createConversationAtomic(params: {
  brandId: string;
  createdBy: string;
  authorName: string;
  authorOrg: 'client' | 'agency';
  thread: Omit<ConversationThread, 'id' | 'brandId' | 'messages' | 'updatedAt'>;
  firstMessageText: string;
  firstMessageMentions?: string[];
}): Promise<string> {
  const threadId = generateSafeId('conv');
  const messageId = generateSafeId('msg');

  const threadPayload = stripUndefined({
    id: threadId,
    brandId: params.brandId,
    category: params.thread.category,
    relatedId: params.thread.relatedId ? clampStr(params.thread.relatedId, 128) : undefined,
    relatedLabel: params.thread.relatedLabel ? clampStr(params.thread.relatedLabel, 180) : undefined,
    relatedProjectId: params.thread.relatedProjectId
      ? clampStr(params.thread.relatedProjectId, 128)
      : undefined,
    relatedDeliverableId: params.thread.relatedDeliverableId
      ? clampStr(params.thread.relatedDeliverableId, 128)
      : undefined,
    title: clampStr(params.thread.title, 180),
    ownerName: clampStr(params.thread.ownerName, 120),
    participantIds: (params.thread.participantIds ?? [params.createdBy]).slice(0, 50),
    status: params.thread.status,
    outOfScope: Boolean(params.thread.outOfScope),
    pinned: Boolean(params.thread.pinned),
    archived: false,
    unreadCount: 0,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const messagePayload = stripUndefined({
    id: messageId,
    threadId,
    brandId: params.brandId,
    authorId: params.createdBy,
    authorName: clampStr(params.authorName, 120),
    authorOrg: params.authorOrg,
    text: clampStr(params.firstMessageText, 4000),
    mentions: params.firstMessageMentions?.length
      ? params.firstMessageMentions.slice(0, 20)
      : undefined,
    pinned: false,
    edited: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'brands', params.brandId, 'conversations', threadId), threadPayload);
    batch.set(
      doc(db, 'brands', params.brandId, 'conversations', threadId, 'messages', messageId),
      messagePayload,
    );
    await batch.commit();
    return threadId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `brands/${params.brandId}/conversations/${threadId}`,
    );
  }
}

export async function updateConversationRecord(
  brandId: string,
  threadId: string,
  patch: Partial<{
    title: string;
    category: ConversationThread['category'];
    ownerName: string;
    status: ConversationThread['status'];
    outOfScope: boolean;
    relatedId: string;
    relatedLabel: string;
    relatedProjectId: string;
    relatedDeliverableId: string;
    participantIds: string[];
    pinned: boolean;
    archived: boolean;
    unreadCount: number;
  }>,
): Promise<void> {
  try {
    const payload = stripUndefined({
      title: patch.title !== undefined ? clampStr(patch.title, 180) : undefined,
      category: patch.category,
      ownerName: patch.ownerName !== undefined ? clampStr(patch.ownerName, 120) : undefined,
      status: patch.status,
      outOfScope: patch.outOfScope,
      relatedId: patch.relatedId !== undefined ? clampStr(patch.relatedId, 128) : undefined,
      relatedLabel:
        patch.relatedLabel !== undefined ? clampStr(patch.relatedLabel, 180) : undefined,
      relatedProjectId:
        patch.relatedProjectId !== undefined ? clampStr(patch.relatedProjectId, 128) : undefined,
      relatedDeliverableId:
        patch.relatedDeliverableId !== undefined
          ? clampStr(patch.relatedDeliverableId, 128)
          : undefined,
      participantIds:
        patch.participantIds !== undefined ? patch.participantIds.slice(0, 50) : undefined,
      pinned: patch.pinned,
      archived: patch.archived,
      unreadCount: patch.unreadCount,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'brands', brandId, 'conversations', threadId), payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `brands/${brandId}/conversations/${threadId}`,
    );
  }
}

export async function deleteConversationRecord(brandId: string, threadId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'conversations', threadId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `brands/${brandId}/conversations/${threadId}`,
    );
  }
}

export async function createMessageRecord(params: {
  brandId: string;
  threadId: string;
  authorId: string;
  authorName: string;
  authorOrg: 'client' | 'agency';
  text: string;
  mentions?: string[];
  attachmentName?: string;
  attachmentType?: 'pdf' | 'image' | 'audio' | 'file';
  attachmentSize?: string;
  attachmentPreviewUrl?: string;
  audioDurationSec?: number;
  replyTo?: ConversationMessage['replyTo'];
}): Promise<string> {
  const messageId = generateSafeId('msg');
  const payload = stripUndefined({
    id: messageId,
    threadId: params.threadId,
    brandId: params.brandId,
    authorId: params.authorId,
    authorName: clampStr(params.authorName, 120),
    authorOrg: params.authorOrg,
    text: clampStr(params.text, 4000),
    mentions: params.mentions?.length ? params.mentions.slice(0, 20) : undefined,
    attachmentName: params.attachmentName ? clampStr(params.attachmentName, 200) : undefined,
    attachmentType: params.attachmentType,
    attachmentSize: params.attachmentSize ? clampStr(params.attachmentSize, 32) : undefined,
    attachmentPreviewUrl: params.attachmentPreviewUrl
      ? clampStr(params.attachmentPreviewUrl, 350000)
      : undefined,
    audioDurationSec: params.audioDurationSec,
    replyTo: params.replyTo,
    pinned: false,
    edited: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'brands', params.brandId, 'conversations', params.threadId, 'messages', messageId),
      payload,
    );
    batch.update(doc(db, 'brands', params.brandId, 'conversations', params.threadId), {
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return messageId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `brands/${params.brandId}/conversations/${params.threadId}/messages/${messageId}`,
    );
  }
}

export async function updateMessageRecord(
  brandId: string,
  threadId: string,
  messageId: string,
  patch: Partial<Pick<ConversationMessage, 'text' | 'mentions' | 'edited' | 'reactions' | 'pinned'>>,
): Promise<void> {
  try {
    const payload = stripUndefined({
      text: patch.text !== undefined ? clampStr(patch.text, 4000) : undefined,
      mentions: patch.mentions !== undefined ? patch.mentions.slice(0, 20) : undefined,
      edited: patch.edited,
      reactions: patch.reactions !== undefined ? patch.reactions.slice(0, 30) : undefined,
      pinned: patch.pinned,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(
      doc(db, 'brands', brandId, 'conversations', threadId, 'messages', messageId),
      payload,
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `brands/${brandId}/conversations/${threadId}/messages/${messageId}`,
    );
  }
}

export async function deleteMessageRecord(
  brandId: string,
  threadId: string,
  messageId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'conversations', threadId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `brands/${brandId}/conversations/${threadId}/messages/${messageId}`,
    );
  }
}

// ============================================================================
// Financial: Invoices & Contracts CRUD
// ============================================================================

export async function createInvoiceRecord(
  brandId: string,
  createdBy: string,
  invoice: Omit<InvoiceRecord, 'id' | 'brandId'>,
): Promise<InvoiceRecord> {
  const id = generateSafeId('inv');
  const payload = stripUndefined({
    id,
    brandId,
    number: clampStr(invoice.number, 64),
    projectName: clampStr(invoice.projectName, 160),
    period: clampStr(invoice.period, 16),
    periodLabel: clampStr(invoice.periodLabel, 64),
    description: clampStr(invoice.description, 500),
    installmentLabel: clampStr(invoice.installmentLabel, 64),
    amount: Math.max(0, Number(invoice.amount) || 0),
    dueDate: clampStr(invoice.dueDate, 32),
    paidAt: invoice.paidAt ? clampStr(invoice.paidAt, 32) : undefined,
    status: invoice.status,
    paymentMethods: invoice.paymentMethods,
    receipt: invoice.receipt,
    fiscalNote: invoice.fiscalNote,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'brands', brandId, 'invoices', id), payload);
    return { ...invoice, id, brandId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${brandId}/invoices/${id}`);
  }
}

export async function updateInvoiceRecord(
  brandId: string,
  invoiceId: string,
  patch: Partial<
    Pick<
      InvoiceRecord,
      'status' | 'paidAt' | 'receipt' | 'fiscalNote' | 'dueDate' | 'amount' | 'description' | 'paymentMethods'
    >
  >,
): Promise<void> {
  try {
    const payload = stripUndefined({
      status: patch.status,
      paidAt: patch.paidAt !== undefined ? clampStr(patch.paidAt, 32) : undefined,
      receipt: patch.receipt,
      fiscalNote: patch.fiscalNote,
      dueDate: patch.dueDate !== undefined ? clampStr(patch.dueDate, 32) : undefined,
      amount: patch.amount !== undefined ? Math.max(0, Number(patch.amount) || 0) : undefined,
      description: patch.description !== undefined ? clampStr(patch.description, 500) : undefined,
      paymentMethods: patch.paymentMethods,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'brands', brandId, 'invoices', invoiceId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `brands/${brandId}/invoices/${invoiceId}`);
  }
}

export async function deleteInvoiceRecord(brandId: string, invoiceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'invoices', invoiceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${brandId}/invoices/${invoiceId}`);
  }
}

export async function createContractRecord(
  brandId: string,
  createdBy: string,
  contract: Omit<ContractDocument, 'id' | 'brandId'>,
): Promise<ContractDocument> {
  const id = generateSafeId('ctr');
  const payload = {
    id,
    brandId,
    title: clampStr(contract.title, 180),
    type: contract.type,
    signedAt: clampStr(contract.signedAt, 32),
    validUntil: clampStr(contract.validUntil, 32),
    monthlyValue: Math.max(0, Number(contract.monthlyValue) || 0),
    fileSizeBytes: Math.max(0, Number(contract.fileSizeBytes) || 0),
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'brands', brandId, 'contracts', id), payload);
    return { ...contract, id, brandId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${brandId}/contracts/${id}`);
  }
}

export async function deleteContractRecord(brandId: string, contractId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'contracts', contractId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${brandId}/contracts/${contractId}`);
  }
}

// ============================================================================
// Files / Acervo CRUD
// ============================================================================

export async function createFileRecord(
  brandId: string,
  createdBy: string,
  file: Omit<AssetFile, 'id' | 'brandId' | 'updatedAt'>,
): Promise<AssetFile> {
  const id = generateSafeId('file');
  const payload = stripUndefined({
    id,
    brandId,
    projectId: clampStr(file.projectId, 128),
    projectName: clampStr(file.projectName, 160),
    name: clampStr(file.name, 200),
    category: file.category,
    fileType: file.fileType,
    sizeBytes: Math.max(0, Number(file.sizeBytes) || 0),
    version: clampStr(file.version || 'v1', 32),
    isCurrentValid: Boolean(file.isCurrentValid),
    approvedBy: file.approvedBy ? clampStr(file.approvedBy, 120) : undefined,
    period: clampStr(file.period, 16),
    previewUrl: file.previewUrl ? clampStr(file.previewUrl, 350000) : undefined,
    previousVersions: file.previousVersions ? file.previousVersions.slice(0, 30) : undefined,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'brands', brandId, 'files', id), payload);
    return { ...file, id, brandId, updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${brandId}/files/${id}`);
  }
}

export async function deleteFileRecord(brandId: string, fileId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'brands', brandId, 'files', fileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `brands/${brandId}/files/${fileId}`);
  }
}

// ============================================================================
// Results & Reports CRUD
// ============================================================================

export async function saveBrandResultsRecord(
  brandId: string,
  createdBy: string,
  results: Omit<BrandResults, 'brandId' | 'lastUpdatedAt'>,
  existsAlready: boolean,
): Promise<void> {
  const ref = doc(db, 'brands', brandId, 'results', 'current');
  try {
    if (existsAlready) {
      await updateDoc(ref, {
        periodLabel: clampStr(results.periodLabel, 80),
        kpis: results.kpis,
        timeline: results.timeline.slice(0, 24),
        channels: results.channels.slice(0, 30),
        goals: results.goals.slice(0, 30),
        topContent: results.topContent.slice(0, 30),
        agencyAnalysis: results.agencyAnalysis,
        unavailableMetrics: results.unavailableMetrics.slice(0, 20),
        reports: results.reports.slice(0, 60),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        brandId,
        periodLabel: clampStr(results.periodLabel, 80),
        kpis: results.kpis,
        timeline: results.timeline.slice(0, 24),
        channels: results.channels.slice(0, 30),
        goals: results.goals.slice(0, 30),
        topContent: results.topContent.slice(0, 30),
        agencyAnalysis: results.agencyAnalysis,
        unavailableMetrics: results.unavailableMetrics.slice(0, 20),
        reports: results.reports.slice(0, 60),
        createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      `brands/${brandId}/results/current`,
    );
  }
}

// ============================================================================
// Notifications CRUD
// ============================================================================

export async function createNotificationRecord(
  brandId: string,
  createdBy: string,
  notif: Omit<PortalNotification, 'id' | 'brandId' | 'createdAt'>,
): Promise<void> {
  const id = generateSafeId('notif');
  const payload = stripUndefined({
    id,
    brandId,
    category: notif.category,
    title: clampStr(notif.title, 180),
    description: clampStr(notif.description, 500),
    read: Boolean(notif.read),
    requiresAction: Boolean(notif.requiresAction),
    groupKey: clampStr(notif.groupKey || id, 120),
    targetSection: notif.targetSection,
    targetItemId: notif.targetItemId ? clampStr(notif.targetItemId, 128) : undefined,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'brands', brandId, 'notifications', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `brands/${brandId}/notifications/${id}`);
  }
}

export async function markNotificationReadRecord(
  brandId: string,
  notificationId: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'brands', brandId, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `brands/${brandId}/notifications/${notificationId}`,
    );
  }
}

export async function markAllNotificationsReadBatch(
  brandId: string,
  notificationIds: string[],
): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds.slice(0, 100)) {
      batch.update(doc(db, 'brands', brandId, 'notifications', id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `brands/${brandId}/notifications`);
  }
}

// ============================================================================
// Real-Time Brand Subscriptions (Auth-Gated, Bounded, Rule-Aligned)
// ============================================================================

export interface BrandSubscriptionsCallbacks {
  onMembers: (members: BrandMemberRecord[]) => void;
  onProjects: (projects: Project[]) => void;
  onDeliverables: (deliverables: Deliverable[]) => void;
  onCalendar: (publications: CalendarPublication[]) => void;
  onConversations: (threads: Omit<ConversationThread, 'messages'>[]) => void;
  onInvoices: (invoices: InvoiceRecord[]) => void;
  onContracts: (contracts: ContractDocument[]) => void;
  onFiles: (files: AssetFile[]) => void;
  onResults: (results: BrandResults | null) => void;
  onNotifications: (notifications: PortalNotification[]) => void;
}

export function subscribeToBrandWorkspace(
  brandId: string,
  canViewFinancial: boolean,
  callbacks: BrandSubscriptionsCallbacks,
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const membersPath = `brands/${brandId}/members`;
  unsubs.push(
    onSnapshot(
      query(collection(db, membersPath), limit(100)),
      (snap) => {
        callbacks.onMembers(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              userId: String(data.userId ?? d.id),
              brandId,
              name: String(data.name ?? ''),
              role: (data.role as UserRole) ?? 'viewer',
              roleLabel: String(data.roleLabel ?? 'Membro'),
              organization: data.organization === 'agency' ? 'agency' : 'client',
              status: data.status === 'invited' ? 'invited' : 'active',
              createdAt: timestampToIso(data.createdAt),
              updatedAt: timestampToIso(data.updatedAt),
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, membersPath),
    ),
  );

  const projectsPath = `brands/${brandId}/projects`;
  unsubs.push(
    onSnapshot(
      query(collection(db, projectsPath), orderBy('updatedAt', 'desc'), limit(80)),
      (snap) => {
        callbacks.onProjects(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as Project),
              id: d.id,
              brandId,
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, projectsPath),
    ),
  );

  const deliverablesPath = `brands/${brandId}/deliverables`;
  unsubs.push(
    onSnapshot(
      query(collection(db, deliverablesPath), orderBy('updatedAt', 'desc'), limit(100)),
      (snap) => {
        callbacks.onDeliverables(
          snap.docs.map((d) => ({
            ...(d.data() as Deliverable),
            id: d.id,
            brandId,
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, deliverablesPath),
    ),
  );

  const calendarPath = `brands/${brandId}/calendar`;
  unsubs.push(
    onSnapshot(
      query(collection(db, calendarPath), limit(120)),
      (snap) => {
        callbacks.onCalendar(
          snap.docs.map((d) => ({
            ...(d.data() as CalendarPublication),
            id: d.id,
            brandId,
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, calendarPath),
    ),
  );

  const convPath = `brands/${brandId}/conversations`;
  unsubs.push(
    onSnapshot(
      query(collection(db, convPath), orderBy('updatedAt', 'desc'), limit(80)),
      (snap) => {
        callbacks.onConversations(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              brandId,
              category: data.category as ConversationThread['category'],
              relatedId: data.relatedId as string | undefined,
              relatedLabel: data.relatedLabel as string | undefined,
              relatedProjectId: data.relatedProjectId as string | undefined,
              relatedDeliverableId: data.relatedDeliverableId as string | undefined,
              title: String(data.title ?? ''),
              ownerName: String(data.ownerName ?? ''),
              participantIds: Array.isArray(data.participantIds)
                ? (data.participantIds as string[])
                : [],
              status: data.status as ConversationThread['status'],
              outOfScope: Boolean(data.outOfScope),
              pinned: Boolean(data.pinned),
              archived: Boolean(data.archived),
              unreadCount: Number(data.unreadCount ?? 0),
              updatedAt: timestampToIso(data.updatedAt),
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, convPath),
    ),
  );

  if (canViewFinancial) {
    const invoicesPath = `brands/${brandId}/invoices`;
    unsubs.push(
      onSnapshot(
        query(collection(db, invoicesPath), orderBy('updatedAt', 'desc'), limit(100)),
        (snap) => {
          callbacks.onInvoices(
            snap.docs.map((d) => ({
              ...(d.data() as InvoiceRecord),
              id: d.id,
              brandId,
            })),
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, invoicesPath),
      ),
    );

    const contractsPath = `brands/${brandId}/contracts`;
    unsubs.push(
      onSnapshot(
        query(collection(db, contractsPath), orderBy('updatedAt', 'desc'), limit(60)),
        (snap) => {
          callbacks.onContracts(
            snap.docs.map((d) => ({
              ...(d.data() as ContractDocument),
              id: d.id,
              brandId,
            })),
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, contractsPath),
      ),
    );
  } else {
    callbacks.onInvoices([]);
    callbacks.onContracts([]);
  }

  const filesPath = `brands/${brandId}/files`;
  unsubs.push(
    onSnapshot(
      query(collection(db, filesPath), orderBy('updatedAt', 'desc'), limit(120)),
      (snap) => {
        callbacks.onFiles(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as AssetFile),
              id: d.id,
              brandId,
              updatedAt: timestampToIso(data.updatedAt),
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, filesPath),
    ),
  );

  const resultsPath = `brands/${brandId}/results/current`;
  unsubs.push(
    onSnapshot(
      doc(db, 'brands', brandId, 'results', 'current'),
      (snap) => {
        if (!snap.exists()) {
          callbacks.onResults(null);
          return;
        }
        const data = snap.data();
        callbacks.onResults({
          brandId,
          lastUpdatedAt: timestampToIso(data.updatedAt),
          periodLabel: String(data.periodLabel ?? ''),
          kpis: data.kpis as BrandResults['kpis'],
          timeline: (data.timeline as BrandResults['timeline']) ?? [],
          channels: (data.channels as BrandResults['channels']) ?? [],
          goals: (data.goals as BrandResults['goals']) ?? [],
          topContent: (data.topContent as BrandResults['topContent']) ?? [],
          agencyAnalysis: (data.agencyAnalysis as BrandResults['agencyAnalysis']) ?? {
            summary: '',
            learnings: [],
            nextActions: [],
          },
          unavailableMetrics: (data.unavailableMetrics as BrandResults['unavailableMetrics']) ?? [],
          reports: (data.reports as BrandResults['reports']) ?? [],
        });
      },
      (err) => handleFirestoreError(err, OperationType.GET, resultsPath),
    ),
  );

  const notifsPath = `brands/${brandId}/notifications`;
  const notifsQuery = canViewFinancial
    ? query(collection(db, notifsPath), orderBy('createdAt', 'desc'), limit(80))
    : query(
        collection(db, notifsPath),
        where('category', 'in', [
          'approval',
          'project_status',
          'comment',
          'new_version',
          'deadline',
          'report',
        ]),
        limit(80),
      );
  unsubs.push(
    onSnapshot(
      notifsQuery,
      (snap) => {
        callbacks.onNotifications(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              brandId,
              category: data.category as PortalNotification['category'],
              title: String(data.title ?? ''),
              description: String(data.description ?? ''),
              createdAt: timestampToIso(data.createdAt),
              read: Boolean(data.read),
              requiresAction: Boolean(data.requiresAction),
              groupKey: String(data.groupKey ?? d.id),
              targetSection: data.targetSection as PortalNotification['targetSection'],
              targetItemId: data.targetItemId as string | undefined,
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, notifsPath),
    ),
  );

  return () => {
    for (const unsub of unsubs) unsub();
  };
}

export function subscribeToThreadMessages(
  brandId: string,
  threadId: string,
  onMessages: (messages: (ConversationMessage & { authorId?: string })[]) => void,
): Unsubscribe {
  const path = `brands/${brandId}/conversations/${threadId}/messages`;
  return onSnapshot(
    query(collection(db, path), orderBy('createdAt', 'asc'), limit(150)),
    (snap) => {
      onMessages(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            authorId: String(data.authorId ?? ''),
            authorName: String(data.authorName ?? ''),
            authorOrg: data.authorOrg === 'agency' ? 'agency' : 'client',
            createdAt: timestampToIso(data.createdAt),
            text: String(data.text ?? ''),
            mentions: Array.isArray(data.mentions) ? (data.mentions as string[]) : undefined,
            attachmentName: data.attachmentName as string | undefined,
            attachmentType: data.attachmentType as ConversationMessage['attachmentType'],
            attachmentSize: data.attachmentSize as string | undefined,
            attachmentPreviewUrl: data.attachmentPreviewUrl as string | undefined,
            audioDurationSec:
              typeof data.audioDurationSec === 'number' ? data.audioDurationSec : undefined,
            replyTo: data.replyTo as ConversationMessage['replyTo'],
            reactions: Array.isArray(data.reactions)
              ? (data.reactions as ConversationMessage['reactions'])
              : undefined,
            pinned: Boolean(data.pinned),
            edited: Boolean(data.edited),
          };
        }),
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export function subscribeToBrandInvites(
  brandId: string,
  onInvites: (invites: BrandInviteRecord[]) => void,
): Unsubscribe {
  const path = `brands/${brandId}/invites`;
  return onSnapshot(
    query(collection(db, path), limit(100)),
    (snap) => {
      onInvites(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            brandId,
            name: String(data.name ?? ''),
            email: String(data.email ?? ''),
            role: (data.role as UserRole) ?? 'viewer',
            roleLabel: String(data.roleLabel ?? 'Membro'),
            invitedBy: String(data.invitedBy ?? ''),
            status:
              data.status === 'accepted'
                ? 'accepted'
                : data.status === 'revoked'
                  ? 'revoked'
                  : 'pending',
            createdAt: timestampToIso(data.createdAt),
          };
        }),
      );
    },
    () => {
      onInvites([]);
    },
  );
}

export function buildClientUserFromProfile(
  profile: LoadedUserProfile,
  role: UserRole,
  brandIds: string[],
): ClientUser {
  return {
    id: profile.uid,
    name: profile.displayName,
    email: profile.email,
    phone: profile.phone,
    role,
    roleLabel: profile.roleLabel,
    brandIds,
    twoFactorEnabled: profile.twoFactorEnabled,
    status: profile.status,
    lastAccess: new Date().toISOString(),
  };
}
