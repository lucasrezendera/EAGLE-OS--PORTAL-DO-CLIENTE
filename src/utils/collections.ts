/**
 * Shared collection helpers: search, sort, copy to clipboard, file download simulation, and draft persistence.
 */

export function searchItems<T>(
  items: T[],
  query: string,
  extractFields: (item: T) => string[],
): T[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return items;
  return items.filter((item) =>
    extractFields(item).some((field) => field.toLowerCase().includes(normalized)),
  );
}

export function sortItems<T>(
  items: T[],
  getValue: (item: T) => string | number,
  direction: 'asc' | 'desc' = 'asc',
): T[] {
  return [...items].sort((a, b) => {
    const valA = getValue(a);
    const valB = getValue(b);
    if (typeof valA === 'number' && typeof valB === 'number') {
      return direction === 'asc' ? valA - valB : valB - valA;
    }
    const comparison = String(valA).localeCompare(String(valB), 'pt-BR', {
      sensitivity: 'base',
    });
    return direction === 'asc' ? comparison : -comparison;
  });
}

export function groupBy<T, K extends string>(items: T[], getKey: (item: T) => K): Record<K, T[]> {
  return items.reduce((acc, item) => {
    const key = getKey(item);
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {} as Record<K, T[]>);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function downloadTextArtifact(fileName: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function saveDraft(key: string, value: string): void {
  try {
    localStorage.setItem(`eagle_os_draft_${key}`, value);
  } catch {
    // Ignore storage quota errors in sandboxed iframes
  }
}

export function loadDraft(key: string): string {
  try {
    return localStorage.getItem(`eagle_os_draft_${key}`) ?? '';
  } catch {
    return '';
  }
}

export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(`eagle_os_draft_${key}`);
  } catch {
    // Ignore
  }
}
