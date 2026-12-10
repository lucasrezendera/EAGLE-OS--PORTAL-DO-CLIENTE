import { supabase } from '../config';
import type { DbRow } from '../mappers';

export type PaginatedCollectionKey =
  | 'projects'
  | 'deliverables'
  | 'conversations'
  | 'invoices'
  | 'files'
  | 'notifications';

export interface CollectionCursorMeta {
  hasMore: boolean;
  lastCursor: unknown;
}

export const PAGE_LIMIT = 40;
export const MESSAGES_PAGE_SIZE = 50;

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${cleanPrefix}-${rand}`.slice(0, 120);
}

export function generateSecureToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${crypto.randomUUID().replace(/-/g, '')}${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.slice(0, 48);
}

export function clampStr(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export function throwIfError(error: { message: string } | null, context: string): void {
  if (error) {
    throw new Error(`${context}: ${error.message}`);
  }
}

export async function fetchPaginatedTable<T>(
  table: string,
  brandId: string,
  orderCol: string,
  ascending: boolean,
  lastCursor: unknown,
  mapper: (row: DbRow) => T,
): Promise<{ items: T[]; hasMore: boolean; lastCursor: number | null }> {
  const offset = typeof lastCursor === 'number' ? lastCursor : 0;
  const { data, error } = await supabase
    .from(table)
    .select('*')
    .eq('brand_id', brandId)
    .order(orderCol, { ascending })
    .range(offset, offset + PAGE_LIMIT);

  throwIfError(error, `Erro ao paginar ${table}`);
  const rows = (data ?? []) as DbRow[];
  const hasMore = rows.length > PAGE_LIMIT;
  const sliced = hasMore ? rows.slice(0, PAGE_LIMIT) : rows;
  const nextOffset = offset + sliced.length;
  return {
    items: sliced.map(mapper),
    hasMore,
    lastCursor: hasMore ? nextOffset : null,
  };
}
