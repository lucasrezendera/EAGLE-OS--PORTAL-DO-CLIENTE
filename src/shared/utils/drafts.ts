export interface ScopedDraftParams {
  userId: string;
  brandId: string;
  scope: string;
  entityId: string;
  version?: string | number;
}

/**
 * Generates an isolated storage key scoped by user, active brand, entity, and version
 * so drafts never leak across sessions, brands, items, or deliverable versions.
 */
export function buildScopedDraftKey({
  userId,
  brandId,
  scope,
  entityId,
  version,
}: ScopedDraftParams): string {
  const versionPart = version !== undefined ? `v${String(version)}` : 'base';
  return `eagle_os_draft::${userId}::${brandId}::${scope}::${entityId}::${versionPart}`;
}

export function saveDraft(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage quota / sandbox errors
  }
}
