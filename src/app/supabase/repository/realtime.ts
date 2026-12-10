import type {
  ApproverDecision,
  AssetFile,
  BrandResults,
  CalendarPublication,
  ContractDocument,
  ConversationThread,
  Deliverable,
  DeliverableVersion,
  InvoiceRecord,
  PortalNotification,
  Project,
} from '../../../shared/types/domain';
import { supabase } from '../config';
import {
  mapBrandMemberRow,
  mapBrandResultsRow,
  mapCalendarRow,
  mapContractRow,
  mapDeliverableDecisionRow,
  mapDeliverableRow,
  mapDeliverableVersionRow,
  mapInvoiceRow,
  mapFileRow,
  mapProjectRow,
  type BrandMemberRecord,
  type DbRow,
} from '../mappers';
import { fetchMoreConversationsPage } from './conversations';
import { fetchMoreNotificationsPage } from './notifications';
import {
  PAGE_LIMIT,
  fetchPaginatedTable,
  type CollectionCursorMeta,
  type PaginatedCollectionKey,
} from './shared';

export function subscribeToBrandWorkspace(
  brandId: string,
  canViewFinancial: boolean,
  callbacks: {
    onMembers: (members: BrandMemberRecord[]) => void;
    onProjects: (projects: Project[]) => void;
    onDeliverables: (deliverables: Deliverable[]) => void;
    onCalendar: (calendar: CalendarPublication[]) => void;
    onConversations: (conversations: ConversationThread[]) => void;
    onInvoices: (invoices: InvoiceRecord[]) => void;
    onContracts: (contracts: ContractDocument[]) => void;
    onFiles: (files: AssetFile[]) => void;
    onResults: (results: BrandResults | null) => void;
    onNotifications: (notifications: PortalNotification[]) => void;
    onCursorUpdate?: (key: PaginatedCollectionKey, meta: CollectionCursorMeta) => void;
  },
): () => void {
  let disposed = false;

  const loadMembers = async () => {
    const { data, error } = await supabase
      .from('portal_brand_members')
      .select('*')
      .eq('brand_id', brandId);
    if (!disposed && !error && data) {
      callbacks.onMembers(data.map((r) => mapBrandMemberRow(r as DbRow)));
    }
  };

  const loadProjects = async () => {
    const res = await fetchPaginatedTable(
      'portal_projects',
      brandId,
      'updated_at',
      false,
      0,
      mapProjectRow,
    ).catch(() => null);
    if (!disposed && res) {
      callbacks.onProjects(res.items);
      callbacks.onCursorUpdate?.('projects', { hasMore: res.hasMore, lastCursor: res.lastCursor });
    }
  };

  const loadDeliverables = async () => {
    const { data, error } = await supabase
      .from('portal_deliverables')
      .select('*')
      .eq('brand_id', brandId)
      .order('updated_at', { ascending: false })
      .range(0, PAGE_LIMIT);

    if (disposed || error || !data) return;
    const hasMore = data.length > PAGE_LIMIT;
    const sliced = hasMore ? data.slice(0, PAGE_LIMIT) : data;
    const ids = sliced.map((r) => String((r as DbRow).id));

    const [versionsRes, decisionsRes] = await Promise.all([
      ids.length > 0
        ? supabase
            .from('portal_deliverable_versions')
            .select('*')
            .eq('brand_id', brandId)
            .in('deliverable_id', ids)
            .order('version_number', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      ids.length > 0
        ? supabase
            .from('portal_deliverable_decisions')
            .select('*')
            .eq('brand_id', brandId)
            .in('deliverable_id', ids)
            .order('decided_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (disposed) return;

    const versionsMap = new Map<string, DeliverableVersion[]>();
    for (const row of versionsRes.data ?? []) {
      const delId = String((row as DbRow).deliverable_id);
      const list = versionsMap.get(delId) ?? [];
      list.push(mapDeliverableVersionRow(row as DbRow));
      versionsMap.set(delId, list);
    }

    const decisionsMap = new Map<string, ApproverDecision[]>();
    for (const row of decisionsRes.data ?? []) {
      const delId = String((row as DbRow).deliverable_id);
      const list = decisionsMap.get(delId) ?? [];
      list.push(mapDeliverableDecisionRow(row as DbRow));
      decisionsMap.set(delId, list);
    }

    callbacks.onDeliverables(
      sliced.map((row) => {
        const id = String((row as DbRow).id);
        return mapDeliverableRow(
          row as DbRow,
          versionsMap.get(id) ?? [],
          decisionsMap.get(id) ?? [],
        );
      }),
    );
    callbacks.onCursorUpdate?.('deliverables', {
      hasMore,
      lastCursor: hasMore ? sliced.length : null,
    });
  };

  const loadCalendar = async () => {
    const { data, error } = await supabase
      .from('portal_calendar_publications')
      .select('*')
      .eq('brand_id', brandId)
      .order('date', { ascending: true });
    if (!disposed && !error && data) {
      callbacks.onCalendar(data.map((r) => mapCalendarRow(r as DbRow)));
    }
  };

  const loadConversations = async () => {
    const res = await fetchMoreConversationsPage(brandId, 0).catch(() => null);
    if (!disposed && res) {
      callbacks.onConversations(res.items);
      callbacks.onCursorUpdate?.('conversations', {
        hasMore: res.hasMore,
        lastCursor: res.lastCursor,
      });
    }
  };

  const loadInvoices = async () => {
    if (!canViewFinancial) {
      callbacks.onInvoices([]);
      return;
    }
    const res = await fetchPaginatedTable(
      'portal_invoices',
      brandId,
      'due_date',
      false,
      0,
      mapInvoiceRow,
    ).catch(() => null);
    if (!disposed && res) {
      callbacks.onInvoices(res.items);
      callbacks.onCursorUpdate?.('invoices', { hasMore: res.hasMore, lastCursor: res.lastCursor });
    }
  };

  const loadContracts = async () => {
    if (!canViewFinancial) {
      callbacks.onContracts([]);
      return;
    }
    const { data, error } = await supabase
      .from('portal_contracts')
      .select('*')
      .eq('brand_id', brandId)
      .order('signed_at', { ascending: false });
    if (!disposed && !error && data) {
      callbacks.onContracts(data.map((r) => mapContractRow(r as DbRow)));
    }
  };

  const loadFiles = async () => {
    const res = await fetchPaginatedTable(
      'portal_files',
      brandId,
      'updated_at',
      false,
      0,
      mapFileRow,
    ).catch(() => null);
    if (!disposed && res) {
      callbacks.onFiles(res.items);
      callbacks.onCursorUpdate?.('files', { hasMore: res.hasMore, lastCursor: res.lastCursor });
    }
  };

  const loadResults = async () => {
    const { data, error } = await supabase
      .from('portal_brand_results')
      .select('*')
      .eq('brand_id', brandId)
      .maybeSingle();
    if (!disposed && !error) {
      callbacks.onResults(data ? mapBrandResultsRow(data as DbRow) : null);
    }
  };

  const loadNotifications = async () => {
    const res = await fetchMoreNotificationsPage(brandId, canViewFinancial, 0).catch(() => null);
    if (!disposed && res) {
      callbacks.onNotifications(res.items);
      callbacks.onCursorUpdate?.('notifications', {
        hasMore: res.hasMore,
        lastCursor: res.lastCursor,
      });
    }
  };

  void Promise.all([
    loadMembers(),
    loadProjects(),
    loadDeliverables(),
    loadCalendar(),
    loadConversations(),
    loadInvoices(),
    loadContracts(),
    loadFiles(),
    loadResults(),
    loadNotifications(),
  ]);

  const channel = supabase
    .channel(`portal_workspace_${brandId}_${canViewFinancial ? 'fin' : 'nofin'}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_brand_members', filter: `brand_id=eq.${brandId}` },
      () => void loadMembers(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_projects', filter: `brand_id=eq.${brandId}` },
      () => void loadProjects(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_deliverables', filter: `brand_id=eq.${brandId}` },
      () => void loadDeliverables(),
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'portal_deliverable_decisions',
        filter: `brand_id=eq.${brandId}`,
      },
      () => void loadDeliverables(),
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'portal_calendar_publications',
        filter: `brand_id=eq.${brandId}`,
      },
      () => void loadCalendar(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_conversations', filter: `brand_id=eq.${brandId}` },
      () => void loadConversations(),
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'portal_messages', filter: `brand_id=eq.${brandId}` },
      () => void loadConversations(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_conversation_reads' },
      () => void loadConversations(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_files', filter: `brand_id=eq.${brandId}` },
      () => void loadFiles(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_brand_results', filter: `brand_id=eq.${brandId}` },
      () => void loadResults(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_notifications', filter: `brand_id=eq.${brandId}` },
      () => void loadNotifications(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'portal_notification_reads' },
      () => void loadNotifications(),
    );

  if (canViewFinancial) {
    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'portal_invoices', filter: `brand_id=eq.${brandId}` },
        () => void loadInvoices(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'portal_contracts', filter: `brand_id=eq.${brandId}` },
        () => void loadContracts(),
      );
  }

  channel.subscribe();

  return () => {
    disposed = true;
    void supabase.removeChannel(channel);
  };
}
