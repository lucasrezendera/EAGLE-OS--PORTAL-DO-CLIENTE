import type { ClientUser, PermissionAction, UserRole } from '../../shared/types/domain';

const ROLE_PERMISSIONS: Record<UserRole, PermissionAction[]> = {
  admin: [
    'view_portal',
    'approve_deliverable',
    'request_adjustment',
    'comment_deliverable',
    'reschedule_calendar',
    'view_financial',
    'upload_receipt',
    'manage_team',
    'create_request',
  ],
  approver: [
    'view_portal',
    'approve_deliverable',
    'request_adjustment',
    'comment_deliverable',
    'reschedule_calendar',
    'create_request',
  ],
  financial: [
    'view_portal',
    'view_financial',
    'upload_receipt',
    'create_request',
  ],
  viewer: ['view_portal', 'comment_deliverable'],
};

export interface AccessCheck {
  allowed: boolean;
  reason?: string;
}

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role].includes(action);
}

export function assertPermission(
  role: UserRole,
  action: PermissionAction,
  actionLabel: string,
): AccessCheck {
  if (hasPermission(role, action)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `Seu perfil atual (${getRoleDisplayName(role)}) não possui permissão para ${actionLabel}. Solicite liberação ao administrador da conta.`,
  };
}

export function assertBrandAccess(user: ClientUser, brandId: string): AccessCheck {
  if (!user.brandIds.includes(brandId)) {
    return {
      allowed: false,
      reason: 'Sua conta não possui acesso autorizado à marca selecionada.',
    };
  }
  return { allowed: true };
}

export function assertRecordAccess(
  user: ClientUser,
  activeBrandId: string,
  recordBrandId: string,
): AccessCheck {
  const brandCheck = assertBrandAccess(user, recordBrandId);
  if (!brandCheck.allowed) return brandCheck;

  if (recordBrandId !== activeBrandId) {
    return {
      allowed: false,
      reason: 'Este registro pertence a outra marca. Alterne o contexto da conta antes de continuar.',
    };
  }
  return { allowed: true };
}

export function getRoleDisplayName(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Administrador da conta';
    case 'approver':
      return 'Aprovador de materiais';
    case 'financial':
      return 'Gestor financeiro';
    case 'viewer':
      return 'Visualizador';
  }
}

export function getRoleCapabilitiesSummary(role: UserRole): string[] {
  switch (role) {
    case 'admin':
      return ['Acompanhar projetos', 'Aprovar materiais', 'Acessar financeiro', 'Gerenciar equipe'];
    case 'approver':
      return ['Acompanhar projetos', 'Aprovar materiais', 'Solicitar reagendamentos'];
    case 'financial':
      return ['Acompanhar projetos', 'Consultar faturas e NF-e', 'Enviar comprovantes'];
    case 'viewer':
      return ['Visualizar projetos e relatórios', 'Enviar comentários consultivos'];
  }
}
