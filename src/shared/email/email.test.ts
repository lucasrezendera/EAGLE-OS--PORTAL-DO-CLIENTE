import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMAIL_SAMPLES,
  preventOrphan,
  preventOrphanHtml,
  renderApprovalDecidedEmail,
  renderApprovalNeededEmail,
  renderAuthEmailChangeEmail,
  renderAuthInviteEmail,
  renderAuthMagicLinkEmail,
  renderAuthReauthenticationEmail,
  renderAuthRecoveryEmail,
  renderAuthSignupEmail,
  renderInvoiceIssuedEmail,
  renderNewDeliveryEmail,
  renderNewMessageEmail,
  renderPaymentConfirmedEmail,
  renderPaymentOverdueEmail,
  renderPaymentReceiptEmail,
  renderPortalInviteEmail,
  renderPortalNotificationEmail,
  sendEmailViaSes,
} from '../../../supabase/functions/_shared/email/index.ts';
import {
  buildAuthHookEmails,
  buildSampleModeEmail,
  buildVerifyUrl,
  resolveSafeRedirectUrl,
  signStandardWebhookPayload,
  verifyStandardWebhook,
} from '../../../supabase/functions/send-email/hook.ts';

const LOGO_URL = 'https://portal.eagledigitalhouse.com/email/logo.png';
const TEST_HOOK_SECRET = 'v1,whsec_dGVzdC1zZWNyZXQta2V5LTMwLWJ5dGVzLTEyMzQ1Ng==';

test('todos os templates de auth, app e financeiro renderizam logo, texto e proteção dark-mode', () => {
  const templates = [
    {
      name: 'auth-signup',
      hasButton: true,
      rendered: renderAuthSignupEmail({
        recipientEmail: 'ana@cliente.com.br',
        recipientName: 'Ana',
        actionUrl: 'https://supabase-portal.eagledigitalhouse.com/auth/v1/verify?token=t1&type=signup',
      }),
    },
    {
      name: 'auth-invite',
      hasButton: true,
      rendered: renderAuthInviteEmail({
        recipientEmail: 'ana@cliente.com.br',
        actionUrl: 'https://supabase-portal.eagledigitalhouse.com/auth/v1/verify?token=t2&type=invite',
      }),
    },
    {
      name: 'auth-magiclink',
      hasButton: true,
      rendered: renderAuthMagicLinkEmail({
        recipientEmail: 'ana@cliente.com.br',
        actionUrl: 'https://supabase-portal.eagledigitalhouse.com/auth/v1/verify?token=t3&type=magiclink',
      }),
    },
    {
      name: 'auth-recovery',
      hasButton: true,
      rendered: renderAuthRecoveryEmail({
        recipientEmail: 'ana@cliente.com.br',
        actionUrl: 'https://supabase-portal.eagledigitalhouse.com/auth/v1/verify?token=t4&type=recovery',
      }),
    },
    {
      name: 'auth-email-change',
      hasButton: true,
      rendered: renderAuthEmailChangeEmail({
        recipientEmail: 'novo@cliente.com.br',
        oldEmail: 'antigo@cliente.com.br',
        newEmail: 'novo@cliente.com.br',
        actionUrl: 'https://supabase-portal.eagledigitalhouse.com/auth/v1/verify?token=t5&type=email_change',
        isNewEmailStep: true,
      }),
    },
    {
      name: 'auth-reauthentication',
      hasButton: false,
      rendered: renderAuthReauthenticationEmail({
        recipientEmail: 'ana@cliente.com.br',
        token: '654321',
      }),
    },
    {
      name: 'app-portal-invite',
      hasButton: true,
      rendered: renderPortalInviteEmail({
        brandName: 'Marca X',
        inviteeName: 'Ana',
        inviteeEmail: 'ana@cliente.com.br',
        roleLabel: 'Aprovador',
        inviteLink: 'https://portal.eagledigitalhouse.com/convite/abc',
        inviterName: 'Lucas',
      }),
    },
    {
      name: 'app-new-delivery',
      hasButton: true,
      rendered: renderNewDeliveryEmail({
        brandName: 'Marca X',
        title: 'Entrega v2',
        description: 'Nova versão publicada.',
        portalUrl: 'https://portal.eagledigitalhouse.com/aprovacoes',
      }),
    },
    {
      name: 'app-approval-needed',
      hasButton: true,
      rendered: renderApprovalNeededEmail({
        brandName: 'Marca X',
        title: 'Aprovar KV',
        deadline: '15/12/2026',
        portalUrl: 'https://portal.eagledigitalhouse.com/aprovacoes',
      }),
    },
    {
      name: 'app-approval-decided',
      hasButton: true,
      rendered: renderApprovalDecidedEmail({
        brandName: 'Marca X',
        title: 'KV Campanha',
        decision: 'approved',
        decidedBy: 'Ana',
        portalUrl: 'https://portal.eagledigitalhouse.com/aprovacoes',
      }),
    },
    {
      name: 'app-new-message',
      hasButton: true,
      rendered: renderNewMessageEmail({
        brandName: 'Marca X',
        title: 'Dúvida sobre prazo',
        senderName: 'Lucas',
        preview: 'Tudo certo para sexta!',
        portalUrl: 'https://portal.eagledigitalhouse.com/conversas',
      }),
    },
    {
      name: 'fin-invoice-issued',
      hasButton: true,
      rendered: renderInvoiceIssuedEmail({
        brandName: 'Marca X',
        invoiceNumber: 'FAT-001',
        amountFormatted: 'R$ 5.000,00',
        dueDate: '20/12/2026',
        portalUrl: 'https://portal.eagledigitalhouse.com/financeiro',
      }),
    },
    {
      name: 'fin-payment-confirmed',
      hasButton: true,
      rendered: renderPaymentConfirmedEmail({
        brandName: 'Marca X',
        invoiceNumber: 'FAT-001',
        amountFormatted: 'R$ 5.000,00',
        paymentMethod: 'Pix',
        portalUrl: 'https://portal.eagledigitalhouse.com/financeiro',
      }),
    },
    {
      name: 'fin-payment-overdue',
      hasButton: true,
      rendered: renderPaymentOverdueEmail({
        brandName: 'Marca X',
        invoiceNumber: 'FAT-001',
        amountFormatted: 'R$ 5.000,00',
        dueDate: '01/12/2026',
        portalUrl: 'https://portal.eagledigitalhouse.com/financeiro',
      }),
    },
    {
      name: 'fin-payment-receipt',
      hasButton: true,
      rendered: renderPaymentReceiptEmail({
        brandName: 'Marca X',
        invoiceNumber: 'FAT-001',
        amountFormatted: 'R$ 5.000,00',
        paymentMethod: 'Pix',
        portalUrl: 'https://portal.eagledigitalhouse.com/financeiro',
      }),
    },
  ];

  for (const item of templates) {
    assert.ok(item.rendered.subject.length > 0, `${item.name}: subject vazio`);
    assert.ok(item.rendered.text.length > 0, `${item.name}: text vazio`);
    assert.ok(item.rendered.html.includes(LOGO_URL), `${item.name}: logo ausente`);
    assert.ok(item.rendered.html.includes('color-scheme'), `${item.name}: meta color-scheme ausente`);
    if (item.hasButton) {
      assert.ok(item.rendered.html.includes('class="email-btn-link"'), `${item.name}: botão ausente`);
    } else {
      assert.ok(item.rendered.html.includes('654321'), `${item.name}: código OTP ausente`);
    }
  }
});

test('templates escapam HTML contra XSS e bloqueiam URLs javascript:', () => {
  const xssPayload = '<script>alert("xss")</script>';
  const rendered = renderPortalInviteEmail({
    brandName: `Marca ${xssPayload}`,
    inviteeName: xssPayload,
    inviteeEmail: 'teste@empresa.com.br',
    roleLabel: 'Admin',
    inviteLink: 'javascript:alert(1)',
    inviterName: 'Lucas',
  });

  assert.equal(rendered.html.includes('<script>'), false);
  assert.ok(rendered.html.includes('&lt;script&gt;'));
  assert.equal(rendered.html.includes('javascript:alert(1)'), false);

  const notif = renderPortalNotificationEmail({
    brandName: 'Eagle',
    category: 'new_version',
    title: `Entrega ${xssPayload}`,
    description: xssPayload,
    portalUrl: 'https://portal.eagledigitalhouse.com',
  });
  assert.equal(notif.html.includes('<script>'), false);
});

test('montagem de links do GoTrue respeita allow-list e mapeia email_change', () => {
  const safeRedirect = resolveSafeRedirectUrl({
    redirectTo: 'https://evil.example/phish',
    siteUrl: 'https://portal.eagledigitalhouse.com',
    publicSiteUrl: 'https://portal.eagledigitalhouse.com',
  });
  assert.equal(safeRedirect, 'https://portal.eagledigitalhouse.com');

  const allowedRedirect = resolveSafeRedirectUrl({
    redirectTo: 'https://portal.eagledigitalhouse.com/redefinir-senha',
    siteUrl: 'https://portal.eagledigitalhouse.com',
  });
  assert.equal(allowedRedirect, 'https://portal.eagledigitalhouse.com/redefinir-senha');

  const verify = buildVerifyUrl({
    supabasePublicUrl: 'https://supabase-portal.eagledigitalhouse.com/',
    tokenHash: 'hash123',
    type: 'recovery',
    redirectTo: allowedRedirect,
  });
  assert.ok(verify.startsWith('https://supabase-portal.eagledigitalhouse.com/auth/v1/verify?'));
  assert.ok(verify.includes('token=hash123'));
  assert.ok(verify.includes('type=recovery'));

  const changeBuilt = buildAuthHookEmails(
    {
      user: { email: 'antigo@eagle.com', new_email: 'novo@eagle.com' },
      email_data: {
        email_action_type: 'email_change',
        token_hash: 'hash-para-novo',
        token_hash_new: 'hash-para-antigo',
        site_url: 'https://portal.eagledigitalhouse.com',
      },
    },
    { supabasePublicUrl: 'https://supabase-portal.eagledigitalhouse.com' },
  );
  assert.equal(changeBuilt.ok, true);
  if (changeBuilt.ok) {
    assert.equal(changeBuilt.messages.length, 2);
    assert.equal(changeBuilt.messages[0]?.to, 'antigo@eagle.com');
    assert.ok(changeBuilt.messages[0]?.html.includes('hash-para-antigo'));
    assert.equal(changeBuilt.messages[1]?.to, 'novo@eagle.com');
    assert.ok(changeBuilt.messages[1]?.html.includes('hash-para-novo'));
  }
});

test('verifyStandardWebhook valida assinatura, timestamp e segredo ausente', async () => {
  const body = JSON.stringify({ user: { email: 'a@b.com' }, email_data: { email_action_type: 'signup', token_hash: 'h1' } });
  const now = 1_765_000_000;
  const webhookId = 'msg_123';
  const sig = await signStandardWebhookPayload(TEST_HOOK_SECRET, webhookId, String(now), body);

  const valid = await verifyStandardWebhook({
    rawBody: body,
    headers: {
      'webhook-id': webhookId,
      'webhook-timestamp': String(now),
      'webhook-signature': sig,
    },
    secret: TEST_HOOK_SECRET,
    nowSeconds: now + 10,
  });
  assert.equal(valid.ok, true);

  const invalidSig = await verifyStandardWebhook({
    rawBody: body,
    headers: {
      'webhook-id': webhookId,
      'webhook-timestamp': String(now),
      'webhook-signature': 'v1,AAAA',
    },
    secret: TEST_HOOK_SECRET,
    nowSeconds: now + 10,
  });
  assert.equal(invalidSig.ok, false);
  assert.equal(invalidSig.status, 401);

  const oldTs = await verifyStandardWebhook({
    rawBody: body,
    headers: {
      'webhook-id': webhookId,
      'webhook-timestamp': String(now),
      'webhook-signature': sig,
    },
    secret: TEST_HOOK_SECRET,
    nowSeconds: now + 600,
  });
  assert.equal(oldTs.ok, false);
  assert.equal(oldTs.status, 401);

  const missingSecret = await verifyStandardWebhook({
    rawBody: body,
    headers: {
      'webhook-id': webhookId,
      'webhook-timestamp': String(now),
      'webhook-signature': sig,
    },
    secret: '',
    nowSeconds: now,
  });
  assert.equal(missingSecret.ok, false);
  assert.equal(missingSecret.status, 503);
});

test('sendEmailViaSes assina requisição SESv2 com SigV4 e envia JSON esperado', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody = '';

  const mockFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    capturedUrl = String(input);
    capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
    capturedBody = String(init?.body ?? '');
    return new Response(JSON.stringify({ MessageId: 'ses-msg-001' }), { status: 200 });
  };

  const result = await sendEmailViaSes(
    {
      accessKeyId: 'AKIAEXAMPLE',
      secretAccessKey: 'secretExampleKey',
      region: 'us-east-2',
      from: 'Eagle Digital House <lucas@eagledigitalhouse.com>',
    },
    {
      to: 'destino@empresa.com.br',
      subject: 'Assunto teste',
      html: '<p>Olá</p>',
      text: 'Olá',
    },
    mockFetch,
  );

  assert.equal(result.sent, true);
  assert.equal(result.provider, 'sesv2');
  assert.equal(result.messageId, 'ses-msg-001');
  assert.equal(capturedUrl, 'https://email.us-east-2.amazonaws.com/v2/email/outbound-emails');
  assert.ok(capturedHeaders.Authorization?.startsWith('AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE/'));
  assert.ok(capturedHeaders['X-Amz-Date']);
  assert.ok(capturedHeaders['X-Amz-Content-Sha256']);
  const parsed = JSON.parse(capturedBody) as { FromEmailAddress: string; Destination: { ToAddresses: string[] } };
  assert.equal(parsed.FromEmailAddress, 'Eagle Digital House <lucas@eagledigitalhouse.com>');
  assert.deepEqual(parsed.Destination.ToAddresses, ['destino@empresa.com.br']);
});

test('EMAIL_SAMPLES cobre 15 templates com banners absolutos, alt text e headline h1 viva', () => {
  assert.equal(EMAIL_SAMPLES.length, 15);
  for (const sample of EMAIL_SAMPLES) {
    const rendered = sample.render();
    assert.ok(rendered.html.includes('<h1 '), `${sample.id}: headline <h1> ausente`);
    assert.ok(rendered.html.includes(LOGO_URL), `${sample.id}: logo ausente`);
    if (sample.banner) {
      const expectedBannerUrl = `https://portal.eagledigitalhouse.com/email/banners/${sample.banner}.jpg`;
      assert.ok(rendered.html.includes(expectedBannerUrl), `${sample.id}: banner URL ausente (${expectedBannerUrl})`);
      assert.ok(rendered.html.includes('width="600" height="200"'), `${sample.id}: dimensões do banner ausentes`);
      assert.ok(/alt="[^"]+"/.test(rendered.html), `${sample.id}: alt text do banner ausente`);
    }
  }
});

test('buildSampleModeEmail valida SAMPLE_ALLOWED_TO, template e subject_prefix', () => {
  const disabled = buildSampleModeEmail(
    { sample: { template: '14-fin-payment-overdue', to: 'lucas@eagledigitalhouse.com' } },
    '',
  );
  assert.equal(disabled.ok, false);
  if (!disabled.ok) assert.equal(disabled.status, 400);

  const deniedRecipient = buildSampleModeEmail(
    { sample: { template: '14-fin-payment-overdue', to: 'intruso@example.com' } },
    'lucas@eagledigitalhouse.com, qa@eagledigitalhouse.com',
  );
  assert.equal(deniedRecipient.ok, false);
  if (!deniedRecipient.ok) assert.equal(deniedRecipient.status, 400);

  const unknownTemplate = buildSampleModeEmail(
    { sample: { template: 'nao-existe', to: 'lucas@eagledigitalhouse.com' } },
    'lucas@eagledigitalhouse.com',
  );
  assert.equal(unknownTemplate.ok, false);
  if (!unknownTemplate.ok) assert.equal(unknownTemplate.status, 400);

  const allowed = buildSampleModeEmail(
    {
      sample: {
        template: '14-fin-payment-overdue',
        to: 'Lucas@EagleDigitalHouse.com',
        subject_prefix: '[Teste v2] ',
      },
    },
    'qa@eagledigitalhouse.com, lucas@eagledigitalhouse.com',
  );
  assert.equal(allowed.ok, true);
  if (allowed.ok) {
    assert.equal(allowed.templateId, '14-fin-payment-overdue');
    assert.equal(allowed.messages.length, 1);
    assert.equal(allowed.messages[0]?.to, 'Lucas@EagleDigitalHouse.com');
    assert.ok(allowed.messages[0]?.subject.startsWith('[Teste v2] '));
    assert.ok(allowed.messages[0]?.html.includes('overdue.jpg'));
  }
});

test('preventOrphan e preventOrphanHtml evitam palavras órfãs sem afetar URLs ou textos longos', () => {
  assert.equal(preventOrphan('Confirme seu cadastro'), 'Confirme seu&nbsp;cadastro');
  assert.equal(preventOrphan('<script>alert(1)</script> teste'), '&lt;script&gt;alert(1)&lt;/script&gt;&nbsp;teste');
  assert.equal(preventOrphan('https://portal.eagledigitalhouse.com/a b'), 'https://portal.eagledigitalhouse.com/a b');
  assert.equal(
    preventOrphanHtml('Olá, <strong>Mariana Costa</strong>.'),
    'Olá, <strong>Mariana&nbsp;Costa</strong>.',
  );
  const longText = 'palavra '.repeat(40).trim();
  assert.equal(preventOrphan(longText), longText);
});

test('títulos e parágrafos curtos dos 15 templates aplicam text-wrap: balance e &nbsp; anti-órfã', () => {
  for (const sample of EMAIL_SAMPLES) {
    const { html } = sample.render();
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
    assert.ok(h1Match, `${sample.id}: h1 não encontrado`);
    assert.ok(h1Match[0].includes('text-wrap:balance;'), `${sample.id}: h1 sem text-wrap:balance`);
    const h1Plain = h1Match[1]!.replace(/&nbsp;/g, ' ').replace(/<[^>]*>/g, '').trim();
    if (h1Plain.includes(' ')) {
      assert.ok(h1Match[1]!.includes('&nbsp;'), `${sample.id}: h1 sem &nbsp; anti-órfã (${h1Match[1]})`);
    }

    const pMatches = Array.from(html.matchAll(/<p class="email-body"[^>]*>([\s\S]*?)<\/p>/g));
    for (const p of pMatches) {
      const plain = p[1]!.replace(/&nbsp;/g, ' ').replace(/<[^>]*>/g, '').trim();
      if (plain.includes(' ') && plain.length <= 220 && !/https?:\/\//i.test(plain)) {
        assert.ok(p[0].includes('text-wrap:balance;'), `${sample.id}: parágrafo curto sem text-wrap:balance`);
        assert.ok(p[1]!.includes('&nbsp;'), `${sample.id}: parágrafo curto sem &nbsp; anti-órfã (${p[1]})`);
      }
    }
  }
});
