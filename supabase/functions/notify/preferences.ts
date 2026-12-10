import { renderPortalNotificationEmail } from '../_shared/email/index.ts';

export type NotificationCategory =
  | 'approval'
  | 'project_status'
  | 'comment'
  | 'new_version'
  | 'deadline'
  | 'report'
  | 'financial';

export interface NotificationRecord {
  id: string;
  brand_id: string;
  category: NotificationCategory;
  title: string;
  description: string;
  requires_action: boolean;
  group_key: string;
  target_section: string;
  target_item_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface NotificationPrefs {
  emailApprovals: boolean;
  emailDeadlines: boolean;
  emailReports: boolean;
  emailFinancial: boolean;
  whatsappUrgent: boolean;
  groupSimilarUpdates: boolean;
}

export const DEFAULT_PREFS: NotificationPrefs = {
  emailApprovals: true,
  emailDeadlines: true,
  emailReports: true,
  emailFinancial: true,
  whatsappUrgent: false,
  groupSimilarUpdates: true,
};

export function mergePrefs(raw: unknown): NotificationPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
  return {
    ...DEFAULT_PREFS,
    ...(raw as Partial<NotificationPrefs>),
  };
}

export function shouldSendEmail(
  category: NotificationCategory,
  prefs: NotificationPrefs,
): boolean {
  switch (category) {
    case 'approval':
    case 'new_version':
    case 'comment':
    case 'project_status':
      return Boolean(prefs.emailApprovals);
    case 'deadline':
      return Boolean(prefs.emailDeadlines);
    case 'report':
      return Boolean(prefs.emailReports);
    case 'financial':
      return Boolean(prefs.emailFinancial);
    default:
      return false;
  }
}

export function shouldSendWhatsApp(
  category: NotificationCategory,
  requiresAction: boolean,
  prefs: NotificationPrefs,
): boolean {
  if (!prefs.whatsappUrgent) return false;
  return (
    requiresAction ||
    category === 'deadline' ||
    category === 'approval' ||
    category === 'new_version' ||
    category === 'financial'
  );
}

export function canRoleReceiveCategory(
  category: NotificationCategory,
  role: string,
  isSystemAdmin: boolean,
): boolean {
  if (isSystemAdmin) return true;
  if (category === 'financial') {
    return role === 'admin' || role === 'financial';
  }
  return true;
}

/**
 * Normaliza telefone brasileiro/internacional para E.164 (ex.: +5511999999999).
 * Retorna null se não houver dígitos suficientes.
 */
export function normalizePhoneE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return null;
  if (trimmed.startsWith('+')) {
    return `+${digits}`;
  }
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    return `+55${digits}`;
  }
  return `+${digits}`;
}

export function buildNotificationEmail(
  notification: NotificationRecord,
  brandName: string,
  portalUrl: string,
): { subject: string; html: string; text: string } {
  return renderPortalNotificationEmail({
    brandName: brandName || 'Eagle OS',
    category: notification.category,
    title: notification.title,
    description: notification.description,
    requiresAction: Boolean(notification.requires_action),
    portalUrl: portalUrl.replace(/\/+$/, ''),
  });
}

export function buildNotificationWhatsAppText(
  notification: NotificationRecord,
  brandName: string,
  portalUrl: string,
): string {
  const safeBrand = brandName || 'Eagle OS';
  const link = portalUrl.replace(/\/+$/, '');
  const lines = [
    `*${safeBrand} — Portal do Cliente*`,
    notification.title,
    notification.description || '',
    link ? `Acesse: ${link}` : '',
  ].filter(Boolean);
  return lines.join('\n');
}
