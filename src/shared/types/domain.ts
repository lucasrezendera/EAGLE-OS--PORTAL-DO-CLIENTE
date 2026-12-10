export type NavSection =
  | 'overview'
  | 'projects'
  | 'approvals'
  | 'calendar'
  | 'results'
  | 'conversations'
  | 'financial'
  | 'files'
  | 'settings';

export type UserRole = 'admin' | 'approver' | 'financial' | 'viewer';

export type PermissionAction =
  | 'view_portal'
  | 'approve_deliverable'
  | 'request_adjustment'
  | 'comment_deliverable'
  | 'reschedule_calendar'
  | 'view_financial'
  | 'upload_receipt'
  | 'manage_team'
  | 'create_request';

export interface OperationResult<T = undefined> {
  ok: boolean;
  data?: T;
  message?: string;
}

export interface PortalClock {
  now: () => Date;
  todayIso: () => string;
  nowIso: () => string;
  currentPeriod: () => string;
}

export interface Brand {
  id: string;
  name: string;
  segment: string;
  cnpj: string;
  monogram: string;
  planName: string;
  accountLead: PersonRef;
}

export interface PersonRef {
  id: string;
  name: string;
  roleTitle: string;
  organization: 'agency' | 'client';
  email: string;
  initials: string;
}

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  roleLabel: string;
  brandIds: string[];
  twoFactorEnabled: boolean;
  status: 'active' | 'invited';
  lastAccess?: string;
}

export type ProjectStatus =
  | 'in_production'
  | 'in_review'
  | 'waiting_client'
  | 'completed'
  | 'paused';

export interface ProjectStage {
  id: string;
  title: string;
  status: 'done' | 'active' | 'waiting_client' | 'upcoming';
  dueDate: string;
  ownerName: string;
}

export interface DeadlineChange {
  id: string;
  previousDate: string;
  newDate: string;
  reason: string;
  changedAt: string;
  changedBy: string;
}

export interface ClientRequirement {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  status: 'pending' | 'received';
}

export interface ProjectUpdateLog {
  id: string;
  date: string;
  author: string;
  summary: string;
  type: 'status' | 'delivery' | 'deadline' | 'decision';
}

export interface Project {
  id: string;
  brandId: string;
  name: string;
  objective: string;
  scope: string[];
  status: ProjectStatus;
  progress: number;
  startDate: string;
  dueDate: string;
  agencyOwner: PersonRef;
  clientOwner: PersonRef;
  stages: ProjectStage[];
  nextMilestone: { title: string; date: string };
  deadlineChanges: DeadlineChange[];
  clientRequirements: ClientRequirement[];
  decisions: { id: string; date: string; summary: string; decidedBy: string }[];
  history: ProjectUpdateLog[];
  archived: boolean;
}

export type DeliverableFormat = 'carousel' | 'video' | 'image' | 'copy' | 'document';

export type DeliverableStatus =
  | 'in_production'
  | 'waiting_approval'
  | 'adjustment_requested'
  | 'approved'
  | 'scheduled'
  | 'published';

export interface MediaSlide {
  id: string;
  label: string;
  imageUrl?: string;
  mimeType?: string;
  storagePath?: string;
  thumbnailStoragePath?: string;
  captionOverlay?: string;
  aspect: '4:3' | '3:4' | '16:9';
}

export interface DeliverableAnnotation {
  id: string;
  versionNumber: number;
  authorName: string;
  authorOrg: 'client' | 'agency';
  createdAt: string;
  text: string;
  targetType: 'image_pin' | 'carousel_slide' | 'video_timestamp' | 'copy_excerpt' | 'general';
  slideIndex?: number;
  pinX?: number;
  pinY?: number;
  videoSeconds?: number;
  excerpt?: string;
  resolved?: boolean;
}

export interface ApproverDecision {
  userId: string;
  userName: string;
  roleLabel: string;
  status: 'pending' | 'approved' | 'adjustment_requested';
  decidedAt?: string;
  versionNumber?: number;
  note?: string;
}

export interface DeliverableVersion {
  versionNumber: number;
  createdAt: string;
  createdBy: string;
  changeSummary: string;
  slides: MediaSlide[];
  videoDurationSec?: number;
  copyText?: string;
  documentOutline?: { section: string; content: string }[];
}

export interface Deliverable {
  id: string;
  brandId: string;
  projectId: string;
  projectName: string;
  title: string;
  objective: string;
  format: DeliverableFormat;
  channel: 'Instagram' | 'LinkedIn' | 'YouTube' | 'Meta Ads' | 'Site / Landing' | 'E-mail';
  campaign: string;
  status: DeliverableStatus;
  reviewDeadline: string;
  currentVersion: number;
  versions: DeliverableVersion[];
  annotations: DeliverableAnnotation[];
  approvers: ApproverDecision[];
  /** Preserved audit trail of decisions made on prior or current versions */
  decisionHistory: ApproverDecision[];
  publishedUrl?: string;
  scheduledDate?: string;
  scheduledTime?: string;
}

export interface CalendarPublication {
  id: string;
  brandId: string;
  deliverableId?: string;
  projectId: string;
  title: string;
  campaign: string;
  channel: Deliverable['channel'];
  format: DeliverableFormat;
  date: string;
  time: string;
  status: DeliverableStatus;
  caption?: string;
  previewImageUrl?: string;
  publishedUrl?: string;
  rescheduleRequest?: {
    requestedDate: string;
    requestedTime: string;
    reason: string;
    requestedBy: string;
    status: 'pending' | 'confirmed';
  };
}

export interface PerformancePoint {
  label: string;
  currentLeads: number;
  previousLeads: number;
  organicReach: number;
  paidReach: number;
  investment: number;
}

export interface ChannelResult {
  id: string;
  channel: string;
  origin: 'organic' | 'paid';
  impressions: number;
  clicks: number;
  leads: number;
  conversionRate: number;
  investment?: number;
  cpl?: number;
  deltaPercent: number;
}

export interface GoalProgressItem {
  id: string;
  label: string;
  current: number;
  target: number;
  unit: string;
  status: 'on_track' | 'attention' | 'achieved';
}

export interface MonthlyReportRecord {
  id: string;
  brandId: string;
  periodLabel: string;
  closedAt: string;
  status: 'closed' | 'continuous';
  summary: string;
  highlights: string[];
  fileSizeBytes: number;
}

export interface BrandResults {
  brandId: string;
  lastUpdatedAt: string;
  periodLabel: string;
  kpis: {
    qualifiedLeads: { value: number; delta: number; target: number };
    organicReach: {
      value: number;
      delta: number;
      paidReach?: number;
      paidReachSource?: 'instagram' | 'meta_ads_instagram';
    };
    paidInvestment: { value: number; delta: number; roas: number };
    avgCpl: { value: number; delta: number };
  };
  timeline: PerformancePoint[];
  channels: ChannelResult[];
  goals: GoalProgressItem[];
  topContent: {
    id: string;
    title: string;
    channel: string;
    origin: 'organic' | 'paid';
    metricLabel: string;
    metricValue: string;
    imageUrl?: string;
  }[];
  agencyAnalysis: {
    summary: string;
    learnings: string[];
    nextActions: string[];
  };
  unavailableMetrics: { name: string; reason: string }[];
  reports: MonthlyReportRecord[];
}

export interface MessageReaction {
  emoji: string;
  users: string[];
}

export interface MessageReplyRef {
  id: string;
  authorName: string;
  excerpt: string;
}

export interface ConversationMessage {
  id: string;
  authorName: string;
  authorOrg: 'client' | 'agency';
  createdAt: string;
  text: string;
  mentions?: string[];
  attachmentName?: string;
  attachmentType?: 'pdf' | 'image' | 'audio' | 'file';
  attachmentSize?: string;
  attachmentPreviewUrl?: string;
  audioDurationSec?: number;
  replyTo?: MessageReplyRef;
  reactions?: MessageReaction[];
  pinned?: boolean;
  edited?: boolean;
}

export interface ConversationParticipant {
  id: string;
  name: string;
  roleLabel: string;
  organization: 'agency' | 'client';
  email?: string;
}

export interface ConversationLaunchDraft {
  category: ConversationThread['category'];
  relatedProjectId?: string;
  relatedDeliverableId?: string;
  suggestedTitle?: string;
}

export interface ConversationThread {
  id: string;
  brandId: string;
  category: 'project' | 'deliverable' | 'general' | 'meeting';
  relatedId?: string;
  relatedLabel?: string;
  relatedProjectId?: string;
  relatedDeliverableId?: string;
  title: string;
  ownerName: string;
  participantIds?: string[];
  status: 'received' | 'in_progress' | 'waiting_alignment' | 'resolved';
  outOfScope?: boolean;
  pinned?: boolean;
  archived?: boolean;
  unreadCount: number;
  updatedAt: string;
  messages: ConversationMessage[];
}

export type InvoiceStatus =
  | 'open'
  | 'upcoming'
  | 'overdue'
  | 'awaiting_confirmation'
  | 'paid'
  | 'refunded'
  | 'disputed';

export interface InvoiceRecord {
  id: string;
  brandId: string;
  number: string;
  projectName: string;
  period: string;
  periodLabel: string;
  description: string;
  installmentLabel: string;
  amount: number;
  dueDate: string;
  paidAt?: string;
  status: InvoiceStatus;
  needsReview?: boolean;
  reviewReason?: string;
  paymentMethods: {
    pixCode: string;
    boletoLine: string;
    bankInstructions: string;
  };
  receipt?: {
    fileName: string;
    uploadedAt: string;
    verified: boolean;
    storagePath?: string;
    mimeType?: string;
    sizeBytes?: number;
    notes?: string;
  };
  fiscalNote?: {
    number: string;
    issuedAt: string;
    accessKey: string;
    status: 'issued' | 'pending_payment';
    pdfStoragePath?: string;
    pdfFileName?: string;
    xmlStoragePath?: string;
    xmlFileName?: string;
  };
  paymentGateway?: {
    provider: string;
    externalId?: string;
    method?: string;
    status?: string;
    amount?: number;
    currency?: string;
    idempotencyKey?: string;
    boletoUrl?: string;
    pixQrCode?: string;
    checkoutUrl?: string;
    updatedAt?: string;
  };
}

export interface ContractDocument {
  id: string;
  brandId: string;
  title: string;
  type: 'Contrato' | 'Proposta aprovada' | 'Aditivo de escopo';
  signedAt: string;
  validUntil: string;
  monthlyValue: number;
  fileSizeBytes: number;
  fileName?: string;
  mimeType?: string;
  storagePath?: string;
}

export interface AssetFile {
  id: string;
  brandId: string;
  projectId: string;
  projectName: string;
  name: string;
  category: 'Marca' | 'Entregas finais' | 'Relatórios' | 'Contratos' | 'Documentos';
  fileType: 'PDF' | 'JPG' | 'MP4' | 'PNG' | 'SVG' | 'DOCX';
  sizeBytes: number;
  version: string;
  isCurrentValid: boolean;
  updatedAt: string;
  approvedBy?: string;
  period: string;
  previewUrl?: string;
  downloadUrl?: string;
  storagePath?: string;
  thumbnailStoragePath?: string;
  mimeType?: string;
  uploadedBy?: string;
  createdAt?: string;
  previousVersions?: { version: string; updatedAt: string; note: string }[];
}

export interface PortalNotification {
  id: string;
  brandId: string;
  category:
    | 'approval'
    | 'project_status'
    | 'comment'
    | 'new_version'
    | 'deadline'
    | 'report'
    | 'financial';
  title: string;
  description: string;
  createdAt: string;
  read: boolean;
  requiresAction: boolean;
  groupKey: string;
  targetSection: NavSection;
  targetItemId?: string;
}

export interface NotificationPreferences {
  emailApprovals: boolean;
  emailDeadlines: boolean;
  emailReports: boolean;
  emailFinancial: boolean;
  whatsappUrgent: boolean;
  groupSimilarUpdates: boolean;
}

export interface PortalState {
  brands: Brand[];
  users: ClientUser[];
  projects: Project[];
  deliverables: Deliverable[];
  calendar: CalendarPublication[];
  results: Record<string, BrandResults>;
  conversations: ConversationThread[];
  invoices: InvoiceRecord[];
  contracts: ContractDocument[];
  files: AssetFile[];
  notifications: PortalNotification[];
  notificationPrefs: NotificationPreferences;
}

export interface PortalServices {
  mode: 'demo' | 'live';
  clock: PortalClock;
  exportDocument: (
    fileName: string,
    content: string,
    documentKind: string,
  ) => OperationResult<{ simulated: boolean }>;
  authenticate: (email: string, password: string, users: ClientUser[]) => {
    ok: boolean;
    user?: ClientUser;
    requiresTwoFactor?: boolean;
    error?: string;
    simulated: boolean;
  };
  verifyTwoFactor: (code: string) => { ok: boolean; error?: string; simulated: boolean };
}
