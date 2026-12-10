import { useCallback, useMemo } from 'react';
import type { PortalState } from '../../../shared/types/domain';
import { searchPortalRecords } from '../../../modules/search/rules';
import { useInternalStore } from './PortalStoreContext';

export function usePortalSearch() {
  const {
    accessibleBrands,
    projects,
    deliverables,
    calendar,
    conversations,
    invoices,
    contracts,
    files,
    results,
    notifications,
    notificationPrefs,
    currentUser,
    activeBrand,
  } = useInternalStore();

  const snapshotState = useMemo<PortalState>(
    () => ({
      brands: accessibleBrands,
      users: [currentUser],
      projects,
      deliverables,
      calendar,
      results: results ? { [activeBrand.id]: results } : {},
      conversations,
      invoices,
      contracts,
      files,
      notifications,
      notificationPrefs,
    }),
    [
      accessibleBrands,
      currentUser,
      projects,
      deliverables,
      calendar,
      results,
      activeBrand.id,
      conversations,
      invoices,
      contracts,
      files,
      notifications,
      notificationPrefs,
    ],
  );

  const search = useCallback(
    (query: string) => searchPortalRecords(snapshotState, currentUser, activeBrand.id, query),
    [snapshotState, currentUser, activeBrand.id],
  );

  return { search };
}
