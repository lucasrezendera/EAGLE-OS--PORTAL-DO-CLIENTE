import React, { useCallback, useMemo, useRef } from 'react';
import type { ClientUser, UserRole } from '../../shared/types/domain';
import { hasPermission } from '../../modules/clients/permissions';
import { createLivePortalServices } from '../services/livePortalServices';
import { buildClientUserFromProfile } from '../supabase/portalRepository';
import { useToast } from './ToastProvider';
import {
  EMPTY_USER,
  PortalStoreContext,
  type InternalStoreValue,
  type MfaTotpFactor,
} from './store/PortalStoreContext';
import { useAuthSessionState } from './store/useAuthSessionState';
import { useBrandWorkspaceState } from './store/useBrandWorkspaceState';

export { type MfaTotpFactor };
export { usePortalServices, useSession } from './store/useSessionHooks';
export { useProjectsModule } from './store/useProjectsModule';
export { useApprovalsModule } from './store/useApprovalsModule';
export { useCalendarModule } from './store/useCalendarModule';
export { useResultsModule } from './store/useResultsModule';
export { useConversationsModule } from './store/useConversationsModule';
export { useFinancialModule } from './store/useFinancialModule';
export { useFilesModule } from './store/useFilesModule';
export { useNotificationsModule } from './store/useNotificationsModule';
export { useSettingsModule } from './store/useSettingsModule';
export { usePortalSearch } from './store/usePortalSearch';

export function PortalStoreProvider({ children }: { children: React.ReactNode }) {
  const { pushToast } = useToast();
  const services = useMemo(() => createLivePortalServices(), []);

  const workspaceResetRef = useRef<() => void>(() => {});
  const brandSwitchResetRef = useRef<() => void>(() => {});

  const handleSignedOutWorkspaceReset = useCallback(() => {
    workspaceResetRef.current();
  }, []);

  const handleBrandSwitchReset = useCallback(() => {
    brandSwitchResetRef.current();
  }, []);

  const auth = useAuthSessionState({
    onSignedOutWorkspaceReset: handleSignedOutWorkspaceReset,
    onBrandSwitchReset: handleBrandSwitchReset,
  });

  // Break circular dependency between auth (activeBrand, userProfile) and workspace (brandMembers)
  // by computing activeMemberRole using a lightweight state/callback or passing brandMembers.
  // Since useBrandWorkspaceState needs canViewFinancial & canManageTeam derived from activeMemberRole,
  // we compute them from the previous brandMembers list via a ref-backed or direct hook call:
  // Note: brandMembers starts empty until activeBrand.id is set, and updates when members load.
  const [roleOverrideFromMembers, setRoleOverrideFromMembers] = React.useState<{
    brandId: string;
    role: UserRole | null;
  }>({ brandId: '', role: null });

  const activeMemberRole = useMemo<UserRole>(() => {
    if (!auth.userProfile) return 'viewer';
    if (
      roleOverrideFromMembers.brandId === auth.activeBrand.id &&
      roleOverrideFromMembers.role
    ) {
      return roleOverrideFromMembers.role;
    }
    if (auth.activeBrand.id && auth.brandRolesById[auth.activeBrand.id]) {
      return auth.brandRolesById[auth.activeBrand.id];
    }
    return auth.accessibleBrands.length > 0 ? 'viewer' : 'admin';
  }, [
    auth.userProfile,
    auth.activeBrand.id,
    auth.brandRolesById,
    auth.accessibleBrands.length,
    roleOverrideFromMembers,
  ]);

  const currentUser = useMemo<ClientUser>(() => {
    if (!auth.userProfile) return EMPTY_USER;
    return buildClientUserFromProfile(
      auth.userProfile,
      activeMemberRole,
      auth.accessibleBrands.map((b) => b.id),
      auth.mfaEnabled,
    );
  }, [auth.userProfile, activeMemberRole, auth.accessibleBrands, auth.mfaEnabled]);

  const canViewFinancial = useMemo(
    () => hasPermission(currentUser.role, 'view_financial'),
    [currentUser.role],
  );
  const canManageTeam = useMemo(
    () => hasPermission(activeMemberRole, 'manage_team'),
    [activeMemberRole],
  );

  const workspace = useBrandWorkspaceState({
    isAuthenticated: auth.isAuthenticated,
    activeBrandId: auth.activeBrand.id,
    canViewFinancial,
    canManageTeam,
  });

  workspaceResetRef.current = workspace.resetWorkspaceState;
  brandSwitchResetRef.current = workspace.resetThreadSelectionOnBrandSwitch;

  React.useEffect(() => {
    const uid = auth.userProfile?.uid;
    const brandId = auth.activeBrand.id;
    if (!uid || !brandId) {
      setRoleOverrideFromMembers({ brandId: '', role: null });
      return;
    }
    const found = workspace.brandMembers.find((m) => m.userId === uid);
    setRoleOverrideFromMembers({ brandId, role: found?.role ?? null });
  }, [auth.userProfile?.uid, auth.activeBrand.id, workspace.brandMembers]);

  const exportDocument = useCallback(
    (fileName: string, content: string, kind: string) => {
      const outcome = services.exportDocument(fileName, content, kind);
      if (!outcome.ok) {
        pushToast({
          tone: 'error',
          title: 'Falha ao exportar documento',
          description: outcome.message,
        });
        return false;
      }
      pushToast({
        tone: 'success',
        title: `${kind} exportado`,
        description: fileName,
      });
      return true;
    },
    [services, pushToast],
  );

  const value = useMemo<InternalStoreValue>(
    () => ({
      authReady: auth.authReady,
      authLoading: auth.authLoading,
      authError: auth.authError,
      pendingConfirmationEmail: auth.pendingConfirmationEmail,
      passwordRecoveryRequired: auth.passwordRecoveryRequired,
      mfaRequired: auth.mfaRequired,
      mfaEnabled: auth.mfaEnabled,
      mfaFactors: auth.mfaFactors,
      brandsLoaded: auth.brandsLoaded,
      isAuthenticated: auth.isAuthenticated,
      isSystemAdmin: auth.isSystemAdmin,
      services,
      currentUser,
      activeBrand: auth.activeBrand,
      hasBrands: auth.accessibleBrands.length > 0,
      accessibleBrands: auth.accessibleBrands,
      brandMembers: workspace.brandMembers,
      brandInvites: workspace.brandInvites,
      projects: workspace.projects,
      deliverables: workspace.deliverables,
      activeDeliverableId: workspace.activeDeliverableId,
      setActiveDeliverableId: workspace.setActiveDeliverableId,
      calendar: workspace.calendar,
      calendarPeriod: workspace.calendarPeriod,
      setCalendarPeriod: workspace.setCalendarPeriod,
      conversations: workspace.conversations,
      activeConversationId: workspace.activeConversationId,
      setActiveConversationId: workspace.setActiveConversationId,
      hasOlderMessages: workspace.hasOlderMessages,
      loadingOlderMessages: workspace.loadingOlderMessages,
      loadOlderMessages: workspace.loadOlderMessages,
      hasMoreCollection: workspace.hasMoreCollection,
      loadingMoreCollection: workspace.loadingMoreCollection,
      loadMoreCollection: workspace.loadMoreCollection,
      invoices: workspace.invoices,
      contracts: workspace.contracts,
      files: workspace.files,
      results: workspace.results,
      notifications: workspace.notifications,
      notificationPrefs: auth.notificationPrefs,
      setNotificationPrefsLocal: auth.setNotificationPrefs,
      markNotificationReadLocal: workspace.markNotificationReadLocal,
      markConversationReadLocal: workspace.markConversationReadLocal,
      signInWithGoogle: auth.signInWithGoogle,
      signInWithEmail: auth.signInWithEmail,
      registerWithEmail: auth.registerWithEmail,
      sendPasswordReset: auth.sendPasswordReset,
      resendConfirmationEmail: auth.resendConfirmationEmail,
      clearPendingConfirmation: auth.clearPendingConfirmation,
      updateRecoveryPassword: auth.updateRecoveryPassword,
      verifyMfaLogin: auth.verifyMfaLogin,
      enrollMfaTotp: auth.enrollMfaTotp,
      verifyMfaEnrollment: auth.verifyMfaEnrollment,
      unenrollMfaFactor: auth.unenrollMfaFactor,
      refreshMfaStatus: auth.refreshMfaStatus,
      clearAuthError: auth.clearAuthError,
      logout: auth.logout,
      switchBrand: auth.switchBrand,
      createBrand: auth.createBrand,
      updateBrand: auth.updateBrand,
      updateProfile: auth.updateProfile,
      exportDocument,
    }),
    [auth, services, currentUser, workspace, exportDocument],
  );

  return <PortalStoreContext.Provider value={value}>{children}</PortalStoreContext.Provider>;
}
