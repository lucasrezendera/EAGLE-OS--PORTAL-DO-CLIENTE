import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  buildNotificationEmail,
  buildNotificationWhatsAppText,
  canRoleReceiveCategory,
  mergePrefs,
  normalizePhoneE164,
  shouldSendEmail,
  shouldSendWhatsApp,
  type NotificationRecord,
} from './preferences.ts';
import {
  createEmailProviderFromEnv,
  createWhatsAppProviderFromEnv,
} from './providers.ts';
import { runNotifyPrechecks } from './auth.ts';

interface WebhookPayload {
  type?: string;
  table?: string;
  schema?: string;
  record?: NotificationRecord;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  const precheck = await runNotifyPrechecks(req, (key) => Deno.env.get(key));
  if (!precheck.proceed) {
    return jsonResponse(precheck.body, precheck.status);
  }

  let payload: WebhookPayload;
  try {
    payload = (await req.json()) as WebhookPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const record = payload.record;
  if (!record?.id || !record.brand_id || !record.category) {
    return jsonResponse({ error: 'Missing notification record' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY' }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const emailProvider = createEmailProviderFromEnv();
  const whatsappProvider = createWhatsAppProviderFromEnv();
  const portalUrl = Deno.env.get('PORTAL_PUBLIC_URL') ?? '';

  // 1. Buscar nome da marca e membros ativos
  const [{ data: brand }, { data: members }, { data: admins }] = await Promise.all([
    supabase
      .from('portal_brands')
      .select('id, name')
      .eq('id', record.brand_id)
      .maybeSingle(),
    supabase
      .from('portal_brand_members')
      .select('user_id, role, status')
      .eq('brand_id', record.brand_id)
      .eq('status', 'active'),
    supabase
      .from('portal_system_admins')
      .select('user_id')
      .eq('active', true),
  ]);

  const adminIds = new Set<string>(
    (admins ?? []).map((a) => String((a as { user_id: string }).user_id)),
  );

  const eligibleUserIds = new Set<string>();
  for (const m of members ?? []) {
    const member = m as { user_id: string; role: string };
    if (member.user_id === record.created_by) continue;
    if (canRoleReceiveCategory(record.category, member.role, adminIds.has(member.user_id))) {
      eligibleUserIds.add(member.user_id);
    }
  }

  if (eligibleUserIds.size === 0) {
    return jsonResponse({ ok: true, processed: 0, reason: 'No eligible recipients' });
  }

  const userIds = Array.from(eligibleUserIds);
  const [{ data: profiles }, { data: existingDeliveries }] = await Promise.all([
    supabase
      .from('portal_user_profiles')
      .select('user_id, email, phone, notification_prefs')
      .in('user_id', userIds),
    supabase
      .from('portal_notification_deliveries')
      .select('user_id, channel')
      .eq('notification_id', record.id),
  ]);

  const alreadySent = new Set<string>(
    (existingDeliveries ?? []).map((d) => {
      const row = d as { user_id: string; channel: string };
      return `${row.user_id}:${row.channel}`;
    }),
  );

  const brandName = (brand as { name?: string } | null)?.name ?? 'Eagle OS';
  const results: { userId: string; channel: string; status: string; provider: string }[] = [];

  for (const rawProfile of profiles ?? []) {
    const profile = rawProfile as {
      user_id: string;
      email: string;
      phone: string;
      notification_prefs: unknown;
    };
    const prefs = mergePrefs(profile.notification_prefs);

    // Canal: E-mail
    if (
      emailProvider.name !== 'disabled' &&
      profile.email &&
      shouldSendEmail(record.category, prefs) &&
      !alreadySent.has(`${profile.user_id}:email`)
    ) {
      const emailMsg = buildNotificationEmail(record, brandName, portalUrl);
      const outcome = await emailProvider.send({
        to: profile.email,
        subject: emailMsg.subject,
        html: emailMsg.html,
        text: emailMsg.text,
      });

      await supabase.from('portal_notification_deliveries').upsert(
        {
          notification_id: record.id,
          user_id: profile.user_id,
          channel: 'email',
          provider: outcome.provider,
          status: outcome.status,
          error_message: outcome.errorMessage ?? null,
        },
        { onConflict: 'notification_id,user_id,channel', ignoreDuplicates: true },
      );

      results.push({
        userId: profile.user_id,
        channel: 'email',
        status: outcome.status,
        provider: outcome.provider,
      });
    }

    // Canal: WhatsApp
    const e164 = normalizePhoneE164(profile.phone);
    if (
      whatsappProvider.name !== 'disabled' &&
      e164 &&
      shouldSendWhatsApp(record.category, Boolean(record.requires_action), prefs) &&
      !alreadySent.has(`${profile.user_id}:whatsapp`)
    ) {
      const waText = buildNotificationWhatsAppText(record, brandName, portalUrl);
      const outcome = await whatsappProvider.send({
        toE164: e164,
        text: waText,
      });

      await supabase.from('portal_notification_deliveries').upsert(
        {
          notification_id: record.id,
          user_id: profile.user_id,
          channel: 'whatsapp',
          provider: outcome.provider,
          status: outcome.status,
          error_message: outcome.errorMessage ?? null,
        },
        { onConflict: 'notification_id,user_id,channel', ignoreDuplicates: true },
      );

      results.push({
        userId: profile.user_id,
        channel: 'whatsapp',
        status: outcome.status,
        provider: outcome.provider,
      });
    }
  }

  return jsonResponse({
    ok: true,
    notificationId: record.id,
    processed: results.length,
    results,
  });
});
