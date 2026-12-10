import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import type { IntegrationRoleDb } from './roles.ts';

export function createAdminClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createIntegrationRoleDb(supabaseAdmin: SupabaseClient): IntegrationRoleDb {
  return {
    async getUserFromJwt(jwt: string) {
      const { data, error } = await supabaseAdmin.auth.getUser(jwt);
      if (error || !data?.user) return null;
      return {
        id: data.user.id,
        email: data.user.email ?? undefined,
        email_confirmed_at: data.user.email_confirmed_at ?? null,
        app_metadata: (data.user.app_metadata as Record<string, unknown> | undefined) ?? undefined,
      };
    },

    async getUserById(userId: string) {
      const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (error || !data?.user) return null;
      return {
        id: data.user.id,
        email: data.user.email ?? undefined,
        email_confirmed_at: data.user.email_confirmed_at ?? null,
        app_metadata: (data.user.app_metadata as Record<string, unknown> | undefined) ?? undefined,
      };
    },

    async hasVerifiedTotpFactor(userId: string) {
      const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (error || !data?.user) return false;
      const factors = (data.user as { factors?: Array<{ factor_type?: string; status?: string }> })
        .factors;
      if (!Array.isArray(factors)) return false;
      return factors.some((f) => f.factor_type === 'totp' && f.status === 'verified');
    },

    async isSystemAdmin(userId: string) {
      const { data, error } = await supabaseAdmin
        .from('portal_system_admins')
        .select('active')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error(`sysAdmin check failed: ${error.message}`);
      return Boolean(data?.active);
    },

    async getBrandMembership(userId: string, brandId: string) {
      const { data, error } = await supabaseAdmin
        .from('portal_brand_members')
        .select('role, status')
        .eq('brand_id', brandId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error(`membership check failed: ${error.message}`);
      if (!data) return null;
      return { role: String(data.role), status: String(data.status) };
    },
  };
}
