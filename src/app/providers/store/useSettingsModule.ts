import { useCallback, useMemo } from 'react';
import type { ClientUser, UserRole } from '../../../shared/types/domain';
import { getRoleDisplayName, hasPermission } from '../../../modules/clients/permissions';
import {
  type BrandInviteRecord,
  createBrandInviteRecord,
  removeBrandMemberRecord,
  resendBrandInviteRecord,
  revokeBrandInviteRecord,
  sendInviteEmailViaEdgeFunction,
  updateBrandMemberRecord,
} from '../../supabase/portalRepository';
import { useToast } from '../ToastProvider';
import { useInternalStore } from './PortalStoreContext';

export function useSettingsModule() {
  const { brandMembers, brandInvites, currentUser, activeBrand, isSystemAdmin } = useInternalStore();
  const { pushToast } = useToast();

  const teamMembers = useMemo<ClientUser[]>(() => {
    const emailByMemberId = new Map<string, string>();
    for (const inv of brandInvites) {
      if (inv.email) {
        emailByMemberId.set(inv.id, inv.email);
      }
    }
    return brandMembers.map((m) => ({
      id: m.userId,
      name: m.name,
      email:
        m.userId === currentUser.id
          ? currentUser.email
          : emailByMemberId.get(m.userId) ?? '',
      phone: m.userId === currentUser.id ? currentUser.phone : '',
      role: m.role,
      roleLabel: m.roleLabel,
      brandIds: [activeBrand.id],
      twoFactorEnabled: m.userId === currentUser.id ? currentUser.twoFactorEnabled : false,
      status: m.status,
      lastAccess: m.updatedAt,
    }));
  }, [brandMembers, brandInvites, currentUser, activeBrand.id]);

  const inviteTeamMember = useCallback(
    async (member: {
      name: string;
      email: string;
      phone?: string;
      role: UserRole;
      roleLabel: string;
      organization?: 'client' | 'agency';
    }): Promise<{
      ok: boolean;
      error?: string;
      inviteId?: string;
      inviteLink?: string;
      emailSent?: boolean;
    }> => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!hasPermission(currentUser.role, 'manage_team')) {
        return { ok: false, error: 'Apenas administradores podem convidar membros na equipe.' };
      }
      const cleanName = member.name.trim();
      const cleanEmail = member.email.trim().toLowerCase();
      if (!cleanName) return { ok: false, error: 'Informe o nome completo do membro.' };
      if (!cleanEmail) return { ok: false, error: 'Informe o e-mail de acesso.' };

      try {
        const { invite, token } = await createBrandInviteRecord({
          brandId: activeBrand.id,
          invitedByUid: currentUser.id,
          name: cleanName,
          email: cleanEmail,
          role: member.role,
          roleLabel: member.roleLabel || getRoleDisplayName(member.role),
          organization: isSystemAdmin && member.organization === 'agency' ? 'agency' : 'client',
        });

        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const inviteLink = `${origin}/?invite=${encodeURIComponent(token)}`;

        const emailOutcome = await sendInviteEmailViaEdgeFunction({
          inviteId: invite.id,
          brandId: activeBrand.id,
          brandName: activeBrand.name,
          inviteeName: cleanName,
          inviteeEmail: cleanEmail,
          roleLabel: member.roleLabel || getRoleDisplayName(member.role),
          inviteLink,
          inviterName: currentUser.name,
        });

        pushToast({
          tone: 'success',
          title: `Convite gerado para ${cleanName}`,
          description: emailOutcome.sent
            ? `E-mail de convite enviado para ${cleanEmail}. Você também pode copiar o link.`
            : `Compartilhe o link de acesso com ${cleanEmail} (${getRoleDisplayName(member.role)}).`,
        });
        return { ok: true, inviteId: invite.id, inviteLink, emailSent: emailOutcome.sent };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao gerar convite.';
        pushToast({ tone: 'error', title: 'Erro ao gerar convite', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, activeBrand.name, currentUser, isSystemAdmin, pushToast],
  );

  const resendInvite = useCallback(
    async (
      invite: BrandInviteRecord,
    ): Promise<{ ok: boolean; inviteLink?: string; emailSent?: boolean; error?: string }> => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!hasPermission(currentUser.role, 'manage_team')) {
        return { ok: false, error: 'Apenas administradores podem reenviar convites.' };
      }
      try {
        const { token } = await resendBrandInviteRecord(invite.id);
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const inviteLink = `${origin}/?invite=${encodeURIComponent(token)}`;

        const emailOutcome = await sendInviteEmailViaEdgeFunction({
          inviteId: invite.id,
          brandId: activeBrand.id,
          brandName: activeBrand.name,
          inviteeName: invite.name,
          inviteeEmail: invite.email,
          roleLabel: invite.roleLabel || getRoleDisplayName(invite.role),
          inviteLink,
          inviterName: currentUser.name,
        });

        pushToast({
          tone: 'success',
          title: `Convite renovado para ${invite.name}`,
          description: emailOutcome.sent
            ? `Novo link enviado por e-mail para ${invite.email}.`
            : 'Novo link gerado e validade estendida por 14 dias. Copie e envie ao convidado.',
        });
        return { ok: true, inviteLink, emailSent: emailOutcome.sent };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao reenviar convite.';
        pushToast({ tone: 'error', title: 'Erro ao reenviar convite', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, activeBrand.name, currentUser, pushToast],
  );

  const revokeInvite = useCallback(
    async (inviteId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await revokeBrandInviteRecord(activeBrand.id, inviteId);
        pushToast({ tone: 'info', title: 'Convite revogado' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao revogar convite',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const updateTeamMemberRole = useCallback(
    async (memberId: string, role: UserRole) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await updateBrandMemberRecord(activeBrand.id, memberId, { role });
        pushToast({ tone: 'success', title: `Permissão atualizada para ${getRoleDisplayName(role)}` });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao atualizar permissão',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const removeTeamMember = useCallback(
    async (memberId: string) => {
      if (!activeBrand.id) return { ok: false };
      if (memberId === currentUser.id) {
        pushToast({ tone: 'warning', title: 'Você não pode remover a si mesmo' });
        return { ok: false };
      }
      try {
        await removeBrandMemberRecord(activeBrand.id, memberId);
        pushToast({ tone: 'info', title: 'Membro removido da marca' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao remover membro',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, currentUser.id, pushToast],
  );

  const pendingInvites = useMemo(
    () => brandInvites.filter((inv) => inv.status === 'pending'),
    [brandInvites],
  );

  return {
    teamMembers,
    pendingInvites,
    inviteTeamMember,
    resendInvite,
    revokeInvite,
    updateTeamMemberRole,
    removeTeamMember,
  };
}
