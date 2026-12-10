import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  CORS_HEADERS,
  processCreateCharge,
  type CreateChargeDbClient,
} from '../_shared/payments/create-charge-core.ts';

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  const env = (key: string) => Deno.env.get(key);
  const supabaseUrl = env('SUPABASE_URL') ?? '';
  const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, error: 'Missing Supabase server configuration' }, 500);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const db: CreateChargeDbClient = {
    async getUserFromJwt(jwt: string) {
      const { data, error } = await supabaseAdmin.auth.getUser(jwt);
      if (error || !data?.user) return null;
      return { id: data.user.id, email: data.user.email ?? undefined };
    },

    async getInvoice(invoiceId: string) {
      const { data, error } = await supabaseAdmin
        .from('portal_invoices')
        .select('id, brand_id, number, description, amount, due_date, status, payment_methods, payment_gateway')
        .eq('id', invoiceId)
        .maybeSingle();
      if (error) throw new Error(`getInvoice failed: ${error.message}`);
      if (!data) return null;
      return {
        id: data.id,
        brandId: data.brand_id,
        number: data.number,
        description: data.description ?? '',
        amount: Number(data.amount),
        dueDate: data.due_date,
        status: data.status,
        paymentMethods: (data.payment_methods as Record<string, unknown>) ?? {},
        paymentGateway: (data.payment_gateway as Record<string, unknown> | null) ?? null,
      };
    },

    async canUserManageBilling(userId: string, brandId: string) {
      const [{ data: sysAdmin, error: sysErr }, { data: membership, error: memErr }] =
        await Promise.all([
          supabaseAdmin
            .from('portal_system_admins')
            .select('active')
            .eq('user_id', userId)
            .maybeSingle(),
          supabaseAdmin
            .from('portal_brand_members')
            .select('role, status')
            .eq('brand_id', brandId)
            .eq('user_id', userId)
            .maybeSingle(),
        ]);

      if (sysErr) throw new Error(`sysAdmin check failed: ${sysErr.message}`);
      if (memErr) throw new Error(`membership check failed: ${memErr.message}`);

      return (
        Boolean(sysAdmin?.active) ||
        (membership?.status === 'active' &&
          (membership?.role === 'admin' || membership?.role === 'financial'))
      );
    },

    async getBrand(brandId: string) {
      const { data, error } = await supabaseAdmin
        .from('portal_brands')
        .select('name, cnpj')
        .eq('id', brandId)
        .maybeSingle();
      if (error) throw new Error(`getBrand failed: ${error.message}`);
      if (!data) return null;
      return { name: data.name, cnpj: data.cnpj ?? undefined };
    },

    async getPaymentConfig(brandId: string) {
      const { data, error } = await supabaseAdmin
        .from('portal_payment_configs')
        .select('provider, enabled, environment, allowed_methods')
        .eq('brand_id', brandId)
        .maybeSingle();
      if (error) throw new Error(`getPaymentConfig failed: ${error.message}`);
      if (!data) return null;
      return {
        provider: data.provider,
        enabled: Boolean(data.enabled),
        environment: (data.environment === 'production' ? 'production' : 'sandbox') as
          | 'sandbox'
          | 'production',
        allowedMethods: Array.isArray(data.allowed_methods) ? data.allowed_methods : [],
      };
    },

    async attachCharge({ invoiceId, paymentMethods, paymentGateway }) {
      const { error } = await supabaseAdmin.rpc('portal_payment_attach_charge', {
        p_invoice_id: invoiceId,
        p_payment_methods: paymentMethods,
        p_payment_gateway: paymentGateway,
      });
      if (error) {
        throw new Error(`portal_payment_attach_charge failed: ${error.message}`);
      }
    },
  };

  return processCreateCharge(req, {
    env,
    fetchFn: fetch,
    db,
  });
});
