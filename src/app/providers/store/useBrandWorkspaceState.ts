import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AssetFile,
  BrandResults,
  CalendarPublication,
  ContractDocument,
  ConversationMessage,
  ConversationThread,
  Deliverable,
  DeliverableVersion,
  InvoiceRecord,
  PortalNotification,
  Project,
} from '../../../shared/types/domain';
import {
  type BrandInviteRecord,
  type BrandMemberRecord,
  type CollectionCursorMeta,
  type PaginatedCollectionKey,
  fetchDeliverableVersions,
  fetchMoreConversationsPage,
  fetchMoreDeliverablesPage,
  fetchMoreFilesPage,
  fetchMoreInvoicesPage,
  fetchMoreNotificationsPage,
  fetchMoreProjectsPage,
  fetchOlderThreadMessages,
  subscribeToBrandInvites,
  subscribeToBrandWorkspace,
  subscribeToCalendarPeriod,
  subscribeToDeliverableVersions,
  subscribeToThreadMessages,
} from '../../supabase/portalRepository';

export function useBrandWorkspaceState(params: {
  isAuthenticated: boolean;
  activeBrandId: string;
  canViewFinancial: boolean;
  canManageTeam: boolean;
}) {
  const { isAuthenticated, activeBrandId, canViewFinancial, canManageTeam } = params;

  const [brandMembers, setBrandMembers] = useState<BrandMemberRecord[]>([]);
  const [brandInvites, setBrandInvites] = useState<BrandInviteRecord[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [rawDeliverables, setRawDeliverables] = useState<Deliverable[]>([]);
  const [activeDeliverableId, setActiveDeliverableId] = useState<string | null>(null);
  const [versionsByDeliverable, setVersionsByDeliverable] = useState<
    Record<string, DeliverableVersion[]>
  >({});
  const [calendar, setCalendar] = useState<CalendarPublication[]>([]);
  const [calendarPeriod, setCalendarPeriod] = useState<{ startIso: string; endIso: string } | null>(
    null,
  );
  const [periodCalendar, setPeriodCalendar] = useState<CalendarPublication[] | null>(null);
  const [rawConversations, setRawConversations] = useState<Omit<ConversationThread, 'messages'>[]>(
    [],
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messagesByThread, setMessagesByThread] = useState<Record<string, ConversationMessage[]>>(
    {},
  );
  const [olderMessagesByThread, setOlderMessagesByThread] = useState<
    Record<string, ConversationMessage[]>
  >({});
  const [messageMetaByThread, setMessageMetaByThread] = useState<
    Record<string, CollectionCursorMeta>
  >({});
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [cursorsByCollection, setCursorsByCollection] = useState<
    Partial<Record<PaginatedCollectionKey, CollectionCursorMeta>>
  >({});
  const [loadingCollection, setLoadingCollection] = useState<
    Partial<Record<PaginatedCollectionKey, boolean>>
  >({});
  const [extraProjects, setExtraProjects] = useState<Project[]>([]);
  const [extraDeliverables, setExtraDeliverables] = useState<Deliverable[]>([]);
  const [extraConversations, setExtraConversations] = useState<
    Omit<ConversationThread, 'messages'>[]
  >([]);
  const [extraInvoices, setExtraInvoices] = useState<InvoiceRecord[]>([]);
  const [extraFiles, setExtraFiles] = useState<AssetFile[]>([]);
  const [extraNotifications, setExtraNotifications] = useState<PortalNotification[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [contracts, setContracts] = useState<ContractDocument[]>([]);
  const [files, setFiles] = useState<AssetFile[]>([]);
  const [results, setResults] = useState<BrandResults | null>(null);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);

  const resetWorkspaceState = useCallback(() => {
    setBrandMembers([]);
    setBrandInvites([]);
    setProjects([]);
    setRawDeliverables([]);
    setActiveDeliverableId(null);
    setVersionsByDeliverable({});
    setCalendar([]);
    setPeriodCalendar(null);
    setRawConversations([]);
    setMessagesByThread({});
    setOlderMessagesByThread({});
    setMessageMetaByThread({});
    setCursorsByCollection({});
    setExtraProjects([]);
    setExtraDeliverables([]);
    setExtraConversations([]);
    setExtraInvoices([]);
    setExtraFiles([]);
    setExtraNotifications([]);
    setActiveConversationId(null);
    setInvoices([]);
    setContracts([]);
    setFiles([]);
    setResults(null);
    setNotifications([]);
  }, []);

  const resetThreadSelectionOnBrandSwitch = useCallback(() => {
    setActiveConversationId(null);
    setMessagesByThread({});
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !activeBrandId) {
      resetWorkspaceState();
      return;
    }

    setExtraProjects([]);
    setExtraDeliverables([]);
    setExtraConversations([]);
    setExtraInvoices([]);
    setExtraFiles([]);
    setExtraNotifications([]);
    setVersionsByDeliverable({});
    setOlderMessagesByThread({});
    setMessageMetaByThread({});
    setCursorsByCollection({});

    const unsubscribe = subscribeToBrandWorkspace(activeBrandId, canViewFinancial, {
      onMembers: setBrandMembers,
      onProjects: setProjects,
      onDeliverables: setRawDeliverables,
      onCalendar: setCalendar,
      onConversations: setRawConversations,
      onInvoices: setInvoices,
      onContracts: setContracts,
      onFiles: setFiles,
      onResults: setResults,
      onNotifications: setNotifications,
      onCursorUpdate: (key, meta) => {
        setCursorsByCollection((prev) => ({ ...prev, [key]: meta }));
      },
    });

    return () => unsubscribe();
  }, [isAuthenticated, activeBrandId, canViewFinancial, resetWorkspaceState]);

  useEffect(() => {
    if (!isAuthenticated || !activeBrandId || !calendarPeriod) {
      setPeriodCalendar(null);
      return;
    }
    const unsubscribe = subscribeToCalendarPeriod(
      activeBrandId,
      calendarPeriod.startIso,
      calendarPeriod.endIso,
      setPeriodCalendar,
    );
    return () => unsubscribe();
  }, [isAuthenticated, activeBrandId, calendarPeriod]);

  useEffect(() => {
    if (!isAuthenticated || !activeBrandId || !activeDeliverableId) return;
    const unsubscribe = subscribeToDeliverableVersions(
      activeBrandId,
      activeDeliverableId,
      (versions) => {
        if (versions.length > 0) {
          setVersionsByDeliverable((prev) => ({
            ...prev,
            [activeDeliverableId]: versions,
          }));
        }
      },
    );
    return () => unsubscribe();
  }, [isAuthenticated, activeBrandId, activeDeliverableId]);

  useEffect(() => {
    if (!isAuthenticated || !activeBrandId) return;
    const missing = rawDeliverables.filter(
      (d) => d.versions.length === 0 && !versionsByDeliverable[d.id],
    );
    if (missing.length === 0) return;

    let cancelled = false;
    Promise.all(
      missing.slice(0, 20).map(async (d) => {
        try {
          const versions = await fetchDeliverableVersions(activeBrandId, d.id);
          return { id: d.id, versions };
        } catch {
          return { id: d.id, versions: [] as DeliverableVersion[] };
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      setVersionsByDeliverable((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const entry of entries) {
          if (entry.versions.length > 0 && !next[entry.id]) {
            next[entry.id] = entry.versions;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, activeBrandId, rawDeliverables, versionsByDeliverable]);

  useEffect(() => {
    if (!isAuthenticated || !activeBrandId || !canManageTeam) {
      setBrandInvites([]);
      return;
    }
    const unsubscribe = subscribeToBrandInvites(activeBrandId, setBrandInvites);
    return () => unsubscribe();
  }, [isAuthenticated, activeBrandId, canManageTeam]);

  useEffect(() => {
    if (!isAuthenticated || !activeBrandId || !activeConversationId) return;
    const unsubscribe = subscribeToThreadMessages(
      activeBrandId,
      activeConversationId,
      (messages) => {
        setMessagesByThread((prev) => ({
          ...prev,
          [activeConversationId]: messages,
        }));
      },
      {
        onMeta: (meta) => {
          setMessageMetaByThread((prev) => {
            const existing = prev[activeConversationId];
            if (olderMessagesByThread[activeConversationId]?.length && existing) {
              return prev;
            }
            return { ...prev, [activeConversationId]: meta };
          });
        },
      },
    );
    return () => unsubscribe();
  }, [isAuthenticated, activeBrandId, activeConversationId]);

  const loadOlderMessages = useCallback(
    async (threadId: string) => {
      if (!activeBrandId || loadingOlderMessages) return;
      const meta = messageMetaByThread[threadId];
      if (!meta?.hasMore || !meta.lastCursor) return;
      setLoadingOlderMessages(true);
      try {
        const page = await fetchOlderThreadMessages(activeBrandId, threadId, meta.lastCursor);
        setOlderMessagesByThread((prev) => {
          const existing = prev[threadId] ?? [];
          const seen = new Set(page.items.map((m) => m.id));
          return {
            ...prev,
            [threadId]: [...page.items, ...existing.filter((m) => !seen.has(m.id))],
          };
        });
        setMessageMetaByThread((prev) => ({
          ...prev,
          [threadId]: { hasMore: page.hasMore, lastCursor: page.lastCursor },
        }));
      } finally {
        setLoadingOlderMessages(false);
      }
    },
    [activeBrandId, loadingOlderMessages, messageMetaByThread],
  );

  const hasOlderMessages = useCallback(
    (threadId: string) => Boolean(messageMetaByThread[threadId]?.hasMore),
    [messageMetaByThread],
  );

  const hasMoreCollection = useCallback(
    (key: PaginatedCollectionKey) => Boolean(cursorsByCollection[key]?.hasMore),
    [cursorsByCollection],
  );

  const loadingMoreCollection = useCallback(
    (key: PaginatedCollectionKey) => Boolean(loadingCollection[key]),
    [loadingCollection],
  );

  const loadMoreCollection = useCallback(
    async (key: PaginatedCollectionKey) => {
      if (!activeBrandId || loadingCollection[key]) return;
      const meta = cursorsByCollection[key];
      if (!meta?.hasMore || !meta.lastCursor) return;
      setLoadingCollection((prev) => ({ ...prev, [key]: true }));
      try {
        if (key === 'projects') {
          const page = await fetchMoreProjectsPage(activeBrandId, meta.lastCursor);
          setExtraProjects((prev) => [...prev, ...page.items]);
          setCursorsByCollection((prev) => ({
            ...prev,
            projects: { hasMore: page.hasMore, lastCursor: page.lastCursor },
          }));
        } else if (key === 'deliverables') {
          const page = await fetchMoreDeliverablesPage(activeBrandId, meta.lastCursor);
          setExtraDeliverables((prev) => [...prev, ...page.items]);
          setCursorsByCollection((prev) => ({
            ...prev,
            deliverables: { hasMore: page.hasMore, lastCursor: page.lastCursor },
          }));
        } else if (key === 'conversations') {
          const page = await fetchMoreConversationsPage(activeBrandId, meta.lastCursor);
          setExtraConversations((prev) => [...prev, ...page.items]);
          setCursorsByCollection((prev) => ({
            ...prev,
            conversations: { hasMore: page.hasMore, lastCursor: page.lastCursor },
          }));
        } else if (key === 'invoices') {
          const page = await fetchMoreInvoicesPage(activeBrandId, meta.lastCursor);
          setExtraInvoices((prev) => [...prev, ...page.items]);
          setCursorsByCollection((prev) => ({
            ...prev,
            invoices: { hasMore: page.hasMore, lastCursor: page.lastCursor },
          }));
        } else if (key === 'files') {
          const page = await fetchMoreFilesPage(activeBrandId, meta.lastCursor);
          setExtraFiles((prev) => [...prev, ...page.items]);
          setCursorsByCollection((prev) => ({
            ...prev,
            files: { hasMore: page.hasMore, lastCursor: page.lastCursor },
          }));
        } else if (key === 'notifications') {
          const page = await fetchMoreNotificationsPage(
            activeBrandId,
            canViewFinancial,
            meta.lastCursor,
          );
          setExtraNotifications((prev) => [...prev, ...page.items]);
          setCursorsByCollection((prev) => ({
            ...prev,
            notifications: { hasMore: page.hasMore, lastCursor: page.lastCursor },
          }));
        }
      } finally {
        setLoadingCollection((prev) => ({ ...prev, [key]: false }));
      }
    },
    [activeBrandId, canViewFinancial, cursorsByCollection, loadingCollection],
  );

  useEffect(() => {
    if (rawConversations.length === 0) return;
    if (!activeConversationId || !rawConversations.some((c) => c.id === activeConversationId)) {
      const firstOpen = rawConversations.find((c) => !c.archived) ?? rawConversations[0];
      if (firstOpen) setActiveConversationId(firstOpen.id);
    }
  }, [rawConversations, activeConversationId]);

  const mergedProjects = useMemo(() => {
    if (extraProjects.length === 0) return projects;
    const seen = new Set(projects.map((p) => p.id));
    return [...projects, ...extraProjects.filter((p) => !seen.has(p.id))];
  }, [projects, extraProjects]);

  const deliverables = useMemo<Deliverable[]>(() => {
    const allRaw =
      extraDeliverables.length === 0
        ? rawDeliverables
        : (() => {
            const seen = new Set(rawDeliverables.map((d) => d.id));
            return [...rawDeliverables, ...extraDeliverables.filter((d) => !seen.has(d.id))];
          })();
    return allRaw.map((d) => {
      const subVersions = versionsByDeliverable[d.id];
      if (subVersions && subVersions.length > 0) {
        return { ...d, versions: subVersions };
      }
      return d;
    });
  }, [rawDeliverables, extraDeliverables, versionsByDeliverable]);

  const mergedCalendar = useMemo(() => periodCalendar ?? calendar, [periodCalendar, calendar]);

  const conversations = useMemo<ConversationThread[]>(() => {
    const allThreads =
      extraConversations.length === 0
        ? rawConversations
        : (() => {
            const seen = new Set(rawConversations.map((c) => c.id));
            return [...rawConversations, ...extraConversations.filter((c) => !seen.has(c.id))];
          })();
    return allThreads.map((t) => {
      const older = olderMessagesByThread[t.id] ?? [];
      const live = messagesByThread[t.id] ?? [];
      if (older.length === 0) {
        return { ...t, messages: live };
      }
      const liveIds = new Set(live.map((m) => m.id));
      return {
        ...t,
        messages: [...older.filter((m) => !liveIds.has(m.id)), ...live],
      };
    });
  }, [rawConversations, extraConversations, olderMessagesByThread, messagesByThread]);

  const mergedInvoices = useMemo(() => {
    if (extraInvoices.length === 0) return invoices;
    const seen = new Set(invoices.map((i) => i.id));
    return [...invoices, ...extraInvoices.filter((i) => !seen.has(i.id))];
  }, [invoices, extraInvoices]);

  const mergedFiles = useMemo(() => {
    if (extraFiles.length === 0) return files;
    const seen = new Set(files.map((f) => f.id));
    return [...files, ...extraFiles.filter((f) => !seen.has(f.id))];
  }, [files, extraFiles]);

  const mergedNotifications = useMemo(() => {
    if (extraNotifications.length === 0) return notifications;
    const seen = new Set(notifications.map((n) => n.id));
    return [...notifications, ...extraNotifications.filter((n) => !seen.has(n.id))];
  }, [notifications, extraNotifications]);

  const markNotificationReadLocal = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    setNotifications((prev) => prev.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n)));
    setExtraNotifications((prev) =>
      prev.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n)),
    );
  }, []);

  const markConversationReadLocal = useCallback((threadId: string) => {
    setRawConversations((prev) =>
      prev.map((c) => (c.id === threadId ? { ...c, unreadCount: 0 } : c)),
    );
    setExtraConversations((prev) =>
      prev.map((c) => (c.id === threadId ? { ...c, unreadCount: 0 } : c)),
    );
  }, []);

  return {
    brandMembers,
    brandInvites,
    projects: mergedProjects,
    deliverables,
    activeDeliverableId,
    setActiveDeliverableId,
    calendar: mergedCalendar,
    calendarPeriod,
    setCalendarPeriod,
    conversations,
    activeConversationId,
    setActiveConversationId,
    hasOlderMessages,
    loadingOlderMessages,
    loadOlderMessages,
    hasMoreCollection,
    loadingMoreCollection,
    loadMoreCollection,
    invoices: mergedInvoices,
    contracts,
    files: mergedFiles,
    results,
    notifications: mergedNotifications,
    markNotificationReadLocal,
    markConversationReadLocal,
    resetWorkspaceState,
    resetThreadSelectionOnBrandSwitch,
  };
}
