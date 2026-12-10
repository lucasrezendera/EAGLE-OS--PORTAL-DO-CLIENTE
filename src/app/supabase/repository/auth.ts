import type { NotificationPreferences } from '../../../shared/types/domain';
import { supabase } from '../config';
import {
  DEFAULT_NOTIFICATION_PREFS,
  mapUserProfileRow,
  type DbRow,
  type LoadedUserProfile,
} from '../mappers';
import { clampStr, throwIfError } from './shared';

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<LoadedUserProfile> {
  const safeName = clampStr(params.displayName || params.email.split('@')[0] || 'Usuário', 120);
  const safeEmail = clampStr(params.email, 200);

  const { data: existing, error: fetchErr } = await supabase
    .from('portal_user_profiles')
    .select('*')
    .eq('user_id', params.uid)
    .maybeSingle();

  throwIfError(fetchErr, 'Erro ao carregar perfil');

  if (existing) {
    return mapUserProfileRow(existing as DbRow, safeEmail);
  }

  const { data: inserted, error: insertErr } = await supabase
    .from('portal_user_profiles')
    .insert({
      user_id: params.uid,
      display_name: safeName,
      role_label: 'Direção de Conta',
      organization: 'client',
      status: 'active',
      email: safeEmail,
      phone: '',
      notification_prefs: DEFAULT_NOTIFICATION_PREFS,
    })
    .select('*')
    .single();

  throwIfError(insertErr, 'Erro ao criar perfil do usuário');
  return mapUserProfileRow(inserted as DbRow, safeEmail);
}

export async function checkSystemAdminStatus(uid: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('portal_system_admins')
    .select('active')
    .eq('user_id', uid)
    .maybeSingle();

  if (error || !data) return false;
  return Boolean((data as { active?: boolean }).active);
}

export async function updateUserProfileRecord(
  uid: string,
  patch: { displayName?: string; roleLabel?: string; phone?: string; email?: string },
): Promise<void> {
  const updateData: Record<string, unknown> = {};
  if (patch.displayName !== undefined) updateData.display_name = clampStr(patch.displayName, 120);
  if (patch.roleLabel !== undefined) updateData.role_label = clampStr(patch.roleLabel, 80);
  if (patch.phone !== undefined) updateData.phone = clampStr(patch.phone, 32);
  if (patch.email !== undefined) updateData.email = clampStr(patch.email, 200);

  if (Object.keys(updateData).length === 0) return;

  const { error } = await supabase
    .from('portal_user_profiles')
    .update(updateData)
    .eq('user_id', uid);

  throwIfError(error, 'Erro ao atualizar perfil');
}

export async function updateUserNotificationPrefs(
  uid: string,
  prefs: NotificationPreferences,
): Promise<void> {
  const { error } = await supabase
    .from('portal_user_profiles')
    .update({ notification_prefs: prefs })
    .eq('user_id', uid);

  throwIfError(error, 'Erro ao atualizar preferências de notificação');
}
