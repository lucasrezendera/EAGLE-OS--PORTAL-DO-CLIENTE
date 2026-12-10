import { useCallback, useMemo } from 'react';
import type { NotificationPreferences } from '../../../shared/types/domain';
import { filterNotificationsForUser } from '../../../modules/notifications/rules';
import {
  markAllNotificationsReadBatch,
  markNotificationReadRecord,
  updateUserNotificationPrefs,
} from '../../supabase/portalRepository';
import { useToast } from '../ToastProvider';
import { useInternalStore } from './PortalStoreContext';

export function useNotificationsModule() {
  const {
    notifications,
    notificationPrefs,
    setNotificationPrefsLocal,
    markNotificationReadLocal,
    hasMoreCollection,
    loadingMoreCollection,
    loadMoreCollection,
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
      markNotificationReadLocal([id]);
      await markNotificationReadRecord(activeBrand.id, id).catch(() => {});
    },
    [activeBrand.id, markNotificationReadLocal],
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!activeBrand.id) return;
    const unreadIds = visibleNotifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    markNotificationReadLocal(unreadIds);
    await markAllNotificationsReadBatch(activeBrand.id, unreadIds).catch(() => {});
    pushToast({ tone: 'info', title: 'Notificações marcadas como lidas' });
  }, [activeBrand.id, visibleNotifications, markNotificationReadLocal, pushToast]);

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
    hasMore: hasMoreCollection('notifications'),
    loadingMore: loadingMoreCollection('notifications'),
    loadMore: () => loadMoreCollection('notifications'),
    markNotificationRead,
    markAllNotificationsRead,
    updateNotificationPrefs,
  };
}
