import type {
  ApproverDecision,
  AssetFile,
  Brand,
  BrandResults,
  CalendarPublication,
  ClientUser,
  ContractDocument,
  ConversationMessage,
  ConversationThread,
  Deliverable,
  DeliverableAnnotation,
  DeliverableVersion,
  InvoiceRecord,
  NotificationPreferences,
  PortalNotification,
  Project,
  UserRole,
} from '../../shared/types/domain';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  emailApprovals: true,
  emailDeadlines: true,
  emailReports: true,
  emailFinancial: true,
  whatsappUrgent: false,
  groupSimilarUpdates: true,
};

export interface LoadedUserProfile {
  uid: string;
  displayName: string;
  roleLabel: string;
  organization: 'client' | 'agency';
  status: 'active' | 'invited';
  email: string;
  phone: string;
  notificationPrefs: NotificationPreferences;
}

export interface BrandInviteRecord {
  id: string;
  brandId: string;
  token: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  organization: 'client' | 'agency';
  invitedBy: string;
  status: 'pending' | 'accepted' | 'revoked';
  expiresAt: string;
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

export type DbRow = Record<string, unknown>;

export function toIso(value: unknown, fallback?: string): string {
  if (typeof value === 'string' && value.length > 0) return value;
  return fallback ?? new Date().toISOString();
}

export function mapUserProfileRow(row: DbRow, fallbackEmail = ''): LoadedUserProfile {
  return {
    uid: String(row.user_id ?? ''),
    displayName: String(row.display_name ?? 'Usuário'),
    roleLabel: String(row.role_label ?? 'Direção de Conta'),
    organization: row.organization === 'agency' ? 'agency' : 'client',
    status: row.status === 'invited' ? 'invited' : 'active',
    email: String(row.email ?? fallbackEmail),
    phone: String(row.phone ?? ''),
    notificationPrefs: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...(row.notification_prefs as Partial<NotificationPreferences> | null),
    },
  };
}

export function buildClientUserFromProfile(
  profile: LoadedUserProfile,
  role: UserRole,
  brandIds: string[],
  twoFactorEnabled = false,
): ClientUser {
  return {
    id: profile.uid,
    name: profile.displayName,
    email: profile.email,
    phone: profile.phone,
    role,
    roleLabel: profile.roleLabel,
    brandIds,
    twoFactorEnabled,
    status: profile.status,
    lastAccess: new Date().toISOString(),
  };
}

export function mapBrandRow(row: DbRow, fallbackLeadId = ''): Brand {
  const lead = (row.account_lead as Brand['accountLead'] | null) ?? null;
  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    segment: String(row.segment ?? ''),
    cnpj: String(row.cnpj ?? ''),
    monogram: String(row.monogram ?? 'EG'),
    planName: String(row.plan_name ?? 'EAGLE OS'),
    accountLead:
      lead && typeof lead === 'object' && lead.name
        ? lead
        : {
            id: fallbackLeadId,
            name: 'Gestor da Conta',
            roleTitle: 'Direção de Conta',
            organization: 'agency',
            email: '',
            initials: 'GC',
          },
  };
}

export function mapBrandMemberRow(row: DbRow): BrandMemberRecord {
  return {
    userId: String(row.user_id ?? ''),
    brandId: String(row.brand_id ?? ''),
    name: String(row.name ?? ''),
    role: (row.role as UserRole) ?? 'viewer',
    roleLabel: String(row.role_label ?? ''),
    organization: row.organization === 'agency' ? 'agency' : 'client',
    status: row.status === 'invited' ? 'invited' : 'active',
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export function mapBrandInviteRow(row: DbRow): BrandInviteRecord {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    token: String(row.token ?? ''),
    name: String(row.name ?? ''),
    email: String(row.email ?? ''),
    role: (row.role as UserRole) ?? 'viewer',
    roleLabel: String(row.role_label ?? ''),
    organization: row.organization === 'agency' ? 'agency' : 'client',
    invitedBy: String(row.invited_by ?? ''),
    status: (row.status as BrandInviteRecord['status']) ?? 'pending',
    expiresAt: toIso(row.expires_at),
    createdAt: toIso(row.created_at),
  };
}

export function mapProjectRow(row: DbRow): Project {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    name: String(row.name ?? ''),
    objective: String(row.objective ?? ''),
    scope: Array.isArray(row.scope) ? (row.scope as string[]) : [],
    status: (row.status as Project['status']) ?? 'in_production',
    progress: Number(row.progress ?? 0),
    startDate: String(row.start_date ?? ''),
    dueDate: String(row.due_date ?? ''),
    agencyOwner: (row.agency_owner as Project['agencyOwner']) ?? {
      id: '',
      name: 'Equipe EAGLE',
      roleTitle: 'Direção de Conta',
      organization: 'agency',
      email: '',
      initials: 'EG',
    },
    clientOwner: (row.client_owner as Project['clientOwner']) ?? {
      id: '',
      name: 'Responsável Cliente',
      roleTitle: 'Cliente',
      organization: 'client',
      email: '',
      initials: 'CL',
    },
    stages: Array.isArray(row.stages) ? (row.stages as Project['stages']) : [],
    nextMilestone: (row.next_milestone as Project['nextMilestone']) ?? {
      title: '',
      date: '',
    },
    deadlineChanges: Array.isArray(row.deadline_changes)
      ? (row.deadline_changes as Project['deadlineChanges'])
      : [],
    clientRequirements: Array.isArray(row.client_requirements)
      ? (row.client_requirements as Project['clientRequirements'])
      : [],
    decisions: Array.isArray(row.decisions)
      ? (row.decisions as Project['decisions'])
      : [],
    history: Array.isArray(row.history)
      ? (row.history as Project['history'])
      : [],
    archived: Boolean(row.archived),
  };
}

export function mapDeliverableVersionRow(row: DbRow): DeliverableVersion {
  return {
    versionNumber: Number(row.version_number ?? 1),
    createdAt: toIso(row.created_at),
    createdBy: String(row.created_by ?? ''),
    changeSummary: String(row.change_summary ?? ''),
    slides: Array.isArray(row.slides) ? (row.slides as DeliverableVersion['slides']) : [],
    videoDurationSec:
      row.video_duration_sec !== null && row.video_duration_sec !== undefined
        ? Number(row.video_duration_sec)
        : undefined,
    copyText: row.copy_text !== null && row.copy_text !== undefined ? String(row.copy_text) : undefined,
    documentOutline: Array.isArray(row.document_outline)
      ? (row.document_outline as DeliverableVersion['documentOutline'])
      : undefined,
  };
}

export function mapDeliverableDecisionRow(row: DbRow): ApproverDecision {
  return {
    userId: String(row.user_id ?? ''),
    userName: String(row.user_name ?? ''),
    roleLabel: String(row.role_label ?? ''),
    status: (row.status as ApproverDecision['status']) ?? 'pending',
    decidedAt: toIso(row.decided_at),
    versionNumber: Number(row.version_number ?? 1),
    note: row.note !== null && row.note !== undefined ? String(row.note) : undefined,
  };
}

export function mapDeliverableRow(
  row: DbRow,
  versions: DeliverableVersion[] = [],
  decisionHistory: ApproverDecision[] = [],
): Deliverable {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    projectId: String(row.project_id ?? ''),
    projectName: String(row.project_name ?? ''),
    title: String(row.title ?? ''),
    objective: String(row.objective ?? ''),
    format: (row.format as Deliverable['format']) ?? 'image',
    channel: (row.channel as Deliverable['channel']) ?? 'Instagram',
    campaign: String(row.campaign ?? ''),
    status: (row.status as Deliverable['status']) ?? 'in_production',
    reviewDeadline: String(row.review_deadline ?? ''),
    currentVersion: Number(row.current_version ?? 1),
    versions,
    annotations: Array.isArray(row.annotations)
      ? (row.annotations as DeliverableAnnotation[])
      : [],
    approvers: Array.isArray(row.approvers)
      ? (row.approvers as ApproverDecision[])
      : [],
    decisionHistory,
    publishedUrl: row.published_url ? String(row.published_url) : undefined,
    scheduledDate: row.scheduled_date ? String(row.scheduled_date) : undefined,
    scheduledTime: row.scheduled_time ? String(row.scheduled_time) : undefined,
  };
}

export function mapCalendarRow(row: DbRow): CalendarPublication {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    deliverableId: row.deliverable_id ? String(row.deliverable_id) : undefined,
    projectId: String(row.project_id ?? ''),
    title: String(row.title ?? ''),
    campaign: String(row.campaign ?? ''),
    channel: (row.channel as CalendarPublication['channel']) ?? 'Instagram',
    format: (row.format as CalendarPublication['format']) ?? 'image',
    date: String(row.date ?? ''),
    time: String(row.time ?? '10:00'),
    status: (row.status as CalendarPublication['status']) ?? 'scheduled',
    caption: row.caption ? String(row.caption) : undefined,
    previewImageUrl: row.preview_image_url ? String(row.preview_image_url) : undefined,
    publishedUrl: row.published_url ? String(row.published_url) : undefined,
    rescheduleRequest:
      (row.reschedule_request as CalendarPublication['rescheduleRequest']) ?? undefined,
  };
}

function toFiniteNum(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function normalizeBrandResultsKpis(raw: unknown): BrandResults['kpis'] {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const ql =
    obj.qualifiedLeads && typeof obj.qualifiedLeads === 'object'
      ? (obj.qualifiedLeads as Record<string, unknown>)
      : {};
  const or =
    obj.organicReach && typeof obj.organicReach === 'object'
      ? (obj.organicReach as Record<string, unknown>)
      : {};
  const pi =
    obj.paidInvestment && typeof obj.paidInvestment === 'object'
      ? (obj.paidInvestment as Record<string, unknown>)
      : {};
  const ac =
    obj.avgCpl && typeof obj.avgCpl === 'object'
      ? (obj.avgCpl as Record<string, unknown>)
      : {};

  return {
    qualifiedLeads: {
      value: toFiniteNum(ql.value),
      delta: toFiniteNum(ql.delta),
      target: toFiniteNum(ql.target),
    },
    organicReach: {
      value: toFiniteNum(or.value),
      delta: toFiniteNum(or.delta),
      ...(typeof or.paidReach === 'number' && Number.isFinite(or.paidReach)
        ? { paidReach: Math.round(or.paidReach) }
        : {}),
      ...(or.paidReachSource === 'instagram' || or.paidReachSource === 'meta_ads_instagram'
        ? { paidReachSource: or.paidReachSource }
        : {}),
    },
    paidInvestment: {
      value: toFiniteNum(pi.value),
      delta: toFiniteNum(pi.delta),
      roas: toFiniteNum(pi.roas),
    },
    avgCpl: {
      value: toFiniteNum(ac.value),
      delta: toFiniteNum(ac.delta),
    },
  };
}

export function normalizeAgencyAnalysis(raw: unknown): BrandResults['agencyAnalysis'] {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    summary: typeof obj.summary === 'string' ? obj.summary : '',
    learnings: Array.isArray(obj.learnings) ? obj.learnings.map((item) => String(item)) : [],
    nextActions: Array.isArray(obj.nextActions) ? obj.nextActions.map((item) => String(item)) : [],
  };
}

export function normalizeBrandResultsTimeline(raw: unknown): BrandResults['timeline'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((pt) => ({
      label: String(pt.label ?? ''),
      currentLeads: toFiniteNum(pt.currentLeads ?? pt.leads),
      previousLeads: toFiniteNum(pt.previousLeads),
      organicReach: toFiniteNum(pt.organicReach ?? pt.reach),
      paidReach: toFiniteNum(pt.paidReach),
      investment: toFiniteNum(pt.investment),
    }));
}

export function mapBrandResultsRow(row: DbRow): BrandResults {
  return {
    brandId: String(row.brand_id ?? ''),
    lastUpdatedAt: toIso(row.last_updated_at),
    periodLabel: String(row.period_label ?? ''),
    kpis: normalizeBrandResultsKpis(row.kpis),
    timeline: normalizeBrandResultsTimeline(row.timeline),
    channels: Array.isArray(row.channels) ? (row.channels as BrandResults['channels']) : [],
    goals: Array.isArray(row.goals) ? (row.goals as BrandResults['goals']) : [],
    topContent: Array.isArray(row.top_content) ? (row.top_content as BrandResults['topContent']) : [],
    agencyAnalysis: normalizeAgencyAnalysis(row.agency_analysis),
    unavailableMetrics: Array.isArray(row.unavailable_metrics)
      ? (row.unavailable_metrics as BrandResults['unavailableMetrics'])
      : [],
    reports: Array.isArray(row.reports) ? (row.reports as BrandResults['reports']) : [],
  };
}

export function mapConversationRow(row: DbRow): ConversationThread {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    category: (row.category as ConversationThread['category']) ?? 'general',
    relatedId: row.related_id ? String(row.related_id) : undefined,
    relatedLabel: row.related_label ? String(row.related_label) : undefined,
    relatedProjectId: row.related_project_id ? String(row.related_project_id) : undefined,
    relatedDeliverableId: row.related_deliverable_id
      ? String(row.related_deliverable_id)
      : undefined,
    title: String(row.title ?? ''),
    ownerName: String(row.owner_name ?? ''),
    participantIds: Array.isArray(row.participant_ids)
      ? (row.participant_ids as string[])
      : [],
    status: (row.status as ConversationThread['status']) ?? 'received',
    outOfScope: Boolean(row.out_of_scope),
    pinned: Boolean(row.pinned),
    archived: Boolean(row.archived),
    unreadCount: Number(row.unread_count ?? 0),
    updatedAt: toIso(row.updated_at),
    messages: [],
  };
}

export function mapMessageRow(row: DbRow): ConversationMessage {
  return {
    id: String(row.id ?? ''),
    authorName: String(row.author_name ?? ''),
    authorOrg: row.author_org === 'agency' ? 'agency' : 'client',
    createdAt: toIso(row.created_at),
    text: String(row.text ?? ''),
    mentions: Array.isArray(row.mentions) ? (row.mentions as string[]) : undefined,
    attachmentName: row.attachment_name ? String(row.attachment_name) : undefined,
    attachmentType:
      (row.attachment_type as ConversationMessage['attachmentType']) ?? undefined,
    attachmentSize: row.attachment_size ? String(row.attachment_size) : undefined,
    attachmentPreviewUrl: row.attachment_preview_url
      ? String(row.attachment_preview_url)
      : undefined,
    audioDurationSec:
      row.audio_duration_sec !== null && row.audio_duration_sec !== undefined
        ? Number(row.audio_duration_sec)
        : undefined,
    replyTo: (row.reply_to as ConversationMessage['replyTo']) ?? undefined,
    reactions: Array.isArray(row.reactions)
      ? (row.reactions as ConversationMessage['reactions'])
      : undefined,
    pinned: Boolean(row.pinned),
    edited: Boolean(row.edited),
  };
}

export function mapInvoiceRow(row: DbRow): InvoiceRecord {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    number: String(row.number ?? ''),
    projectName: String(row.project_name ?? ''),
    period: String(row.period ?? ''),
    periodLabel: String(row.period_label ?? ''),
    description: String(row.description ?? ''),
    installmentLabel: String(row.installment_label ?? ''),
    amount: Number(row.amount ?? 0),
    dueDate: String(row.due_date ?? ''),
    paidAt: row.paid_at ? String(row.paid_at) : undefined,
    status: (row.status as InvoiceRecord['status']) ?? 'open',
    needsReview: Boolean(row.needs_review),
    reviewReason: row.review_reason ? String(row.review_reason) : undefined,
    paymentMethods: (row.payment_methods as InvoiceRecord['paymentMethods']) ?? {
      pixCode: '',
      boletoLine: '',
      bankInstructions: '',
    },
    receipt: (row.receipt as InvoiceRecord['receipt']) ?? undefined,
    fiscalNote: (row.fiscal_note as InvoiceRecord['fiscalNote']) ?? undefined,
    paymentGateway: (row.payment_gateway as InvoiceRecord['paymentGateway']) ?? undefined,
  };
}

export function mapContractRow(row: DbRow): ContractDocument {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    title: String(row.title ?? ''),
    type: (row.type as ContractDocument['type']) ?? 'Contrato',
    signedAt: String(row.signed_at ?? ''),
    validUntil: String(row.valid_until ?? ''),
    monthlyValue: Number(row.monthly_value ?? 0),
    fileSizeBytes: Number(row.file_size_bytes ?? 0),
    fileName: row.file_name ? String(row.file_name) : undefined,
    mimeType: row.mime_type ? String(row.mime_type) : undefined,
    storagePath: row.storage_path ? String(row.storage_path) : undefined,
  };
}

export function mapFileRow(row: DbRow): AssetFile {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    projectId: String(row.project_id ?? ''),
    projectName: String(row.project_name ?? ''),
    name: String(row.name ?? ''),
    category: (row.category as AssetFile['category']) ?? 'Documentos',
    fileType: (row.file_type as AssetFile['fileType']) ?? 'PDF',
    sizeBytes: Number(row.size_bytes ?? 0),
    version: String(row.version ?? 'v1'),
    isCurrentValid: Boolean(row.is_current_valid),
    updatedAt: toIso(row.updated_at),
    approvedBy: row.approved_by ? String(row.approved_by) : undefined,
    period: String(row.period ?? ''),
    previewUrl: row.preview_url ? String(row.preview_url) : undefined,
    downloadUrl: row.download_url ? String(row.download_url) : undefined,
    storagePath: row.storage_path ? String(row.storage_path) : undefined,
    thumbnailStoragePath: row.thumbnail_storage_path
      ? String(row.thumbnail_storage_path)
      : undefined,
    mimeType: row.mime_type ? String(row.mime_type) : undefined,
    uploadedBy: row.uploaded_by ? String(row.uploaded_by) : undefined,
    createdAt: toIso(row.created_at),
    previousVersions: Array.isArray(row.previous_versions)
      ? (row.previous_versions as AssetFile['previousVersions'])
      : undefined,
  };
}

export function mapNotificationRow(row: DbRow, isRead: boolean): PortalNotification {
  return {
    id: String(row.id ?? ''),
    brandId: String(row.brand_id ?? ''),
    category: (row.category as PortalNotification['category']) ?? 'comment',
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    createdAt: toIso(row.created_at),
    read: isRead,
    requiresAction: Boolean(row.requires_action),
    groupKey: String(row.group_key ?? ''),
    targetSection: (row.target_section as PortalNotification['targetSection']) ?? 'overview',
    targetItemId: row.target_item_id ? String(row.target_item_id) : undefined,
  };
}
