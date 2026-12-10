import type { RealtimeChannel } from '@supabase/supabase-js';
import type { Brand, UserRole } from '../../../shared/types/domain';
import { sanitizeInviteErrorMessage } from '../../../modules/auth/authValidation';
import { supabase } from '../config';
import {
  mapBrandInviteRow,
  mapBrandRow,
  type BrandInviteRecord,
  type BrandMemberRecord,
  type DbRow,
} from '../mappers';
import { checkSystemAdminStatus } from './auth';
import { clampStr, generateSafeId, generateSecureToken, throwIfError } from './shared';

export async function fetchUserBrandsWithRoles(uid: string): Promise<{
  brands: Brand[];
  rolesByBrand: Record<string, UserRole>;
}> {
  const { data: memberships, error: memErr } = await supabase
    .from('portal_brand_members')
    .select('brand_id, role')
    .eq('user_id', uid)
    .eq('status', 'active')
    .limit(50);

  throwIfError(memErr, 'Erro ao carregar vínculos de marca');

  const rolesByBrand: Record<string, UserRole> = {};
  const brandIds: string[] = [];

  for (const row of memberships ?? []) {
    const brandId = String((row as DbRow).brand_id ?? '');
    if (!brandId) continue;
    if (!brandIds.includes(brandId)) brandIds.push(brandId);
    rolesByBrand[brandId] = ((row as DbRow).role as UserRole) ?? 'viewer';
  }

  const isSysAdmin = await checkSystemAdminStatus(uid);
  let brandQuery = supabase.from('portal_brands').select('*').order('created_at', { ascending: true });
  if (!isSysAdmin) {
    if (brandIds.length === 0) return { brands: [], rolesByBrand: {} };
    brandQuery = brandQuery.in('id', brandIds);
  }

  const { data: brandRows, error: brandErr } = await brandQuery;
  throwIfError(brandErr, 'Erro ao carregar marcas');

  const brands = (brandRows ?? []).map((row) => mapBrandRow(row as DbRow, uid));
  if (isSysAdmin) {
    for (const b of brands) {
      if (!rolesByBrand[b.id]) rolesByBrand[b.id] = 'admin';
    }
  }

  return { brands, rolesByBrand };
}

export async function createBrandAtomic(params: {
  uid: string;
  creatorName: string;
  creatorRoleLabel: string;
  creatorEmail: string;
  name: string;
  segment: string;
  cnpj: string;
  planName: string;
  accountLeadName?: string;
}): Promise<Brand> {
  const brandId = generateSafeId('brand');
  const safeName = clampStr(params.name, 120);
  const words = safeName.split(/\s+/).filter(Boolean);
  const monogram =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : safeName.slice(0, 2).toUpperCase() || 'EG';

  const leadName = clampStr(params.accountLeadName || params.creatorName, 120);
  const leadWords = leadName.split(/\s+/).filter(Boolean);
  const leadInitials =
    leadWords.length >= 2
      ? `${leadWords[0][0]}${leadWords[leadWords.length - 1][0]}`.toUpperCase()
      : leadName.slice(0, 2).toUpperCase() || 'EG';

  const accountLead: Brand['accountLead'] = {
    id: params.uid,
    name: leadName,
    roleTitle: clampStr(params.creatorRoleLabel || 'Direção de Conta', 80),
    organization: 'agency',
    email: clampStr(params.creatorEmail, 200),
    initials: leadInitials,
  };

  const { data, error } = await supabase.rpc('portal_create_brand', {
    p_brand_id: brandId,
    p_name: safeName,
    p_segment: clampStr(params.segment || 'Marca & Performance', 120),
    p_cnpj: clampStr(params.cnpj, 32),
    p_monogram: clampStr(monogram, 4),
    p_plan_name: clampStr(params.planName || 'EAGLE OS Full Operation', 120),
    p_account_lead: accountLead,
    p_creator_name: clampStr(params.creatorName, 120),
    p_creator_role_label: clampStr(params.creatorRoleLabel || 'Administrador', 80),
  });

  throwIfError(error, 'Erro ao criar marca');
  return mapBrandRow(data as DbRow, params.uid);
}

export async function updateBrandRecord(
  brandId: string,
  patch: Partial<Pick<Brand, 'name' | 'segment' | 'cnpj' | 'monogram' | 'planName' | 'accountLead'>>,
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = clampStr(patch.name, 120);
  if (patch.segment !== undefined) payload.segment = clampStr(patch.segment, 120);
  if (patch.cnpj !== undefined) payload.cnpj = clampStr(patch.cnpj, 32);
  if (patch.monogram !== undefined) payload.monogram = clampStr(patch.monogram, 4);
  if (patch.planName !== undefined) payload.plan_name = clampStr(patch.planName, 120);
  if (patch.accountLead !== undefined) payload.account_lead = patch.accountLead;

  const { error } = await supabase.from('portal_brands').update(payload).eq('id', brandId);
  throwIfError(error, 'Erro ao atualizar marca');
}

export async function createBrandInviteRecord(params: {
  brandId: string;
  invitedByUid: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  organization: 'client' | 'agency';
}): Promise<{ invite: BrandInviteRecord; token: string }> {
  const inviteId = generateSafeId('invite');
  const token = generateSecureToken();
  const { data, error } = await supabase
    .from('portal_invites')
    .insert({
      id: inviteId,
      brand_id: params.brandId,
      token,
      name: clampStr(params.name, 120),
      email: clampStr(params.email.toLowerCase(), 200),
      role: params.role,
      role_label: clampStr(params.roleLabel, 80),
      organization: params.organization,
      invited_by: params.invitedByUid,
      status: 'pending',
    })
    .select('*')
    .single();

  throwIfError(error, 'Erro ao gerar convite');
  return {
    invite: mapBrandInviteRow(data as DbRow),
    token,
  };
}

export async function resendBrandInviteRecord(
  inviteId: string,
): Promise<{ invite: BrandInviteRecord; token: string }> {
  const newToken = generateSecureToken();
  const { data, error } = await supabase.rpc('portal_resend_invite', {
    p_invite_id: inviteId,
    p_new_token: newToken,
  });

  throwIfError(error, 'Erro ao reenviar convite');
  return {
    invite: mapBrandInviteRow(data as DbRow),
    token: newToken,
  };
}

export async function sendInviteEmailViaEdgeFunction(params: {
  inviteId: string;
  brandId: string;
  brandName: string;
  inviteeName: string;
  inviteeEmail: string;
  roleLabel: string;
  inviteLink: string;
  inviterName: string;
}): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('send-invite-email', {
      body: params,
    });
    if (error) {
      return { sent: false, skipped: true, error: error.message };
    }
    const res = (data ?? {}) as { sent?: boolean; skipped?: boolean; error?: string };
    return {
      sent: Boolean(res.sent),
      skipped: Boolean(res.skipped),
      error: res.error,
    };
  } catch (err) {
    return {
      sent: false,
      skipped: true,
      error: err instanceof Error ? err.message : 'Edge Function indisponível',
    };
  }
}

export async function revokeBrandInviteRecord(brandId: string, inviteId: string): Promise<void> {
  const { error } = await supabase
    .from('portal_invites')
    .update({ status: 'revoked' })
    .eq('brand_id', brandId)
    .eq('id', inviteId);

  throwIfError(error, 'Erro ao revogar convite');
}

export async function acceptBrandInviteToken(
  token: string,
): Promise<{ brandId: string; role: UserRole; organization: 'client' | 'agency' }> {
  const { data, error } = await supabase.rpc('portal_accept_invite', {
    p_token: token.trim(),
  });
  if (error) {
    throw new Error(sanitizeInviteErrorMessage(error.message));
  }
  const payload = (data ?? {}) as {
    brandId?: string;
    role?: UserRole;
    organization?: 'client' | 'agency';
  };
  return {
    brandId: String(payload.brandId ?? ''),
    role: payload.role ?? 'viewer',
    organization: payload.organization === 'agency' ? 'agency' : 'client',
  };
}

export async function updateBrandMemberRecord(
  brandId: string,
  memberId: string,
  patch: Partial<Pick<BrandMemberRecord, 'name' | 'role' | 'roleLabel' | 'organization' | 'status'>>,
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = clampStr(patch.name, 120);
  if (patch.role !== undefined) payload.role = patch.role;
  if (patch.roleLabel !== undefined) payload.role_label = clampStr(patch.roleLabel, 80);
  if (patch.organization !== undefined) payload.organization = patch.organization;
  if (patch.status !== undefined) payload.status = patch.status;

  const { error } = await supabase
    .from('portal_brand_members')
    .update(payload)
    .eq('brand_id', brandId)
    .eq('user_id', memberId);

  throwIfError(error, 'Erro ao atualizar membro');
}

export async function removeBrandMemberRecord(brandId: string, memberId: string): Promise<void> {
  const { error } = await supabase
    .from('portal_brand_members')
    .delete()
    .eq('brand_id', brandId)
    .eq('user_id', memberId);

  throwIfError(error, 'Erro ao remover membro');
}

export function subscribeToBrandInvites(
  brandId: string,
  onInvites: (invites: BrandInviteRecord[]) => void,
): () => void {
  let disposed = false;

  const load = async () => {
    const { data, error } = await supabase
      .from('portal_invites')
      .select('*')
      .eq('brand_id', brandId)
      .order('created_at', { ascending: false });

    if (!disposed && !error && data) {
      onInvites(data.map((r) => mapBrandInviteRow(r as DbRow)));
    }
  };

  void load();

  const channel: RealtimeChannel = supabase
    .channel(`portal_invites_${brandId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'portal_invites',
        filter: `brand_id=eq.${brandId}`,
      },
      () => {
        void load();
      },
    )
    .subscribe();

  return () => {
    disposed = true;
    void supabase.removeChannel(channel);
  };
}
