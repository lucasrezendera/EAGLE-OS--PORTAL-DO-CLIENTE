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
