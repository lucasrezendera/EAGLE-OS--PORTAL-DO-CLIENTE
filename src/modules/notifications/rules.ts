import type { ClientUser, PortalNotification } from '../../shared/types/domain';
import { hasPermission } from '../clients/permissions';

export type NotificationFilterTab = 'all' | 'action' | 'unread';

export interface NotificationCounts {
  all: number;
  unread: number;
  action: number;
}

export interface NotificationRecencyGroups {
  today: PortalNotification[];
  earlier: PortalNotification[];
}

export function filterNotificationsForUser(
  notifications: PortalNotification[],
  user: ClientUser,
  activeBrandId: string,
): PortalNotification[] {
  const canViewFinancial = hasPermission(user.role, 'view_financial');
  return notifications.filter((item) => {
    if (item.brandId !== activeBrandId) return false;
    if (item.category === 'financial' && !canViewFinancial) return false;
    return true;
  });
}

export function filterNotificationsByTab(
  notifications: PortalNotification[],
  tab: NotificationFilterTab,
): PortalNotification[] {
  if (tab === 'unread') {
    return notifications.filter((item) => !item.read);
  }
  if (tab === 'action') {
    return notifications.filter((item) => item.requiresAction);
  }
  return notifications;
}

export function computeNotificationCounts(
  notifications: PortalNotification[],
): NotificationCounts {
  let unread = 0;
  let action = 0;
  for (const item of notifications) {
    if (!item.read) unread += 1;
    if (item.requiresAction) action += 1;
  }
  return {
    all: notifications.length,
    unread,
    action,
  };
}

export function groupNotificationsByRecency(
  notifications: PortalNotification[],
  referenceIso: string,
): NotificationRecencyGroups {
  const referenceDay = referenceIso.slice(0, 10);
  const sorted = [...notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const today: PortalNotification[] = [];
  const earlier: PortalNotification[] = [];

  for (const item of sorted) {
    if (item.createdAt.slice(0, 10) >= referenceDay) {
      today.push(item);
    } else {
      earlier.push(item);
    }
  }

  return { today, earlier };
}
