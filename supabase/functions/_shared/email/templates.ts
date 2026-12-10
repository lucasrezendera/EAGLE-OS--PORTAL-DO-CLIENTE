import {
  escapeHtml,
  joinTextParagraphs,
  renderBannerHero,
  renderBulletproofButton,
  renderCodeBlock,
  renderEmailLayout,
  renderEmailShell,
  renderEyebrow,
  renderHeading,
  renderNoticeBox,
  renderParagraphs,
  renderPaymentMethodsStrip,
  renderQuoteBubble,
  renderStatusBadge,
  renderSummaryCard,
  renderTimelineSteps,
  sanitizeUrl,
} from './layout.ts';
import type { RenderedEmail } from './types.ts';

function greeting(name?: string | null): string {
  const clean = (name ?? '').trim();
  return clean ? `Olá, <strong>${escapeHtml(clean)}</strong>.` : 'Olá.';
}

function greetingText(name?: string | null): string {
  const clean = (name ?? '').trim();
  return clean ? `Olá, ${clean}.` : 'Olá.';
}

// ── Auth (GoTrue Send Email Hook) ───────────────────────────────────────────

export function renderAuthSignupEmail(input: {
  recipientEmail: string;
  recipientName?: string;
  actionUrl: string;
}): RenderedEmail {
  const url = sanitizeUrl(input.actionUrl);
  const subject = 'Confirme seu cadastro — Portal Eagle OS';
  const heading = 'Confirme seu cadastro';
  const bodyHtml = [
    renderStatusBadge('Boas-vindas · Ativação', 'accent'),
    renderHeading(heading),
    renderParagraphs([
      greeting(input.recipientName),
      `Sua conta no <strong>Portal Eagle OS</strong> foi criada com o e-mail <strong>${escapeHtml(input.recipientEmail)}</strong>. Falta só confirmar o endereço para liberar o acesso.`,
    ]),
    renderBulletproofButton({ label: 'Confirmar meu e-mail', url, tone: 'primary' }),
    renderTimelineSteps('O que você faz por lá', [
      { title: 'Acompanhe entregas em tempo real', description: 'Visualize arquivos, vídeos e versões publicadas.' },
      { title: 'Aprove ou peça ajustes com 1 clique', description: 'Tudo registrado com histórico e prazo.' },
      { title: 'Converse e acesse o financeiro', description: 'Mensagens, faturas e recibos em um só lugar.' },
    ]),
  ].join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: 'Confirme seu e-mail para ativar o acesso ao Portal Eagle OS.',
    headerTag: 'Cadastro',
    bannerHtml: renderBannerHero({ banner: 'welcome', alt: heading }),
    bodyHtml,
    footnote: 'Se você não criou uma conta no Portal Eagle OS, ignore este e-mail com segurança.',
  });

  const text = joinTextParagraphs([
    greetingText(input.recipientName),
    `Confirme seu cadastro no Portal Eagle OS para o e-mail ${input.recipientEmail}.`,
    `Confirmar acesso: ${url}`,
    'Depois de confirmar, você poderá acompanhar entregas, aprovar materiais e acessar o financeiro.',
    'Se você não solicitou este cadastro, ignore este e-mail.',
  ]);
  return { subject, html, text };
}

export function renderAuthInviteEmail(input: {
  recipientEmail: string;
  recipientName?: string;
  actionUrl: string;
}): RenderedEmail {
  const url = sanitizeUrl(input.actionUrl);
  const subject = 'Você foi convidado para o Portal Eagle OS';
  const heading = 'Ative seu acesso ao portal';
  const bodyHtml = [
    renderStatusBadge('Convite de acesso', 'accent'),
    renderHeading(heading),
    renderParagraphs([
      greeting(input.recipientName),
      `Preparamos seu acesso ao <strong>Portal Eagle OS</strong> com o e-mail <strong>${escapeHtml(input.recipientEmail)}</strong>.`,
    ]),
    renderTimelineSteps('Primeiros passos', [
      { title: 'Aceite o convite abaixo', description: 'O link leva direto para a criação da sua senha.' },
      { title: 'Entre no seu workspace', description: 'Veja projetos ativos e entregas recentes.' },
      { title: 'Revise e aprove', description: 'Comente direto nas peças e acompanhe prazos.' },
    ]),
    renderBulletproofButton({ label: 'Aceitar convite e entrar', url, tone: 'accent' }),
  ].join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: 'Aceite o convite para ativar sua conta no Portal Eagle OS.',
    headerTag: 'Convite',
    bannerHtml: renderBannerHero({ banner: 'welcome', alt: heading }),
    bodyHtml,
    footnote: 'Este link é pessoal e expira automaticamente após o uso ou vencimento.',
  });

  const text = joinTextParagraphs([
    greetingText(input.recipientName),
    `Você foi convidado para o Portal Eagle OS (${input.recipientEmail}).`,
    `Aceitar convite: ${url}`,
  ]);
  return { subject, html, text };
}

export function renderAuthMagicLinkEmail(input: {
  recipientEmail: string;
  recipientName?: string;
  actionUrl: string;
}): RenderedEmail {
  const url = sanitizeUrl(input.actionUrl);
  const subject = 'Seu link de acesso — Portal Eagle OS';
  const heading = 'Entrar sem senha';
  const bodyHtml = [
    renderStatusBadge('Link de uso único', 'accent'),
    renderHeading(heading),
    renderParagraphs([
      greeting(input.recipientName),
      `Use o botão abaixo para acessar o <strong>Portal Eagle OS</strong> com a conta <strong>${escapeHtml(input.recipientEmail)}</strong>.`,
    ]),
    renderBulletproofButton({ label: 'Entrar no Portal Eagle OS', url, tone: 'primary' }),
    renderNoticeBox({
      title: 'Não foi você?',
      body: 'Este link vale apenas para um único acesso e expira em poucos minutos. Se você não pediu para entrar, pode ignorar esta mensagem.',
      tone: 'neutral',
    }),
  ].join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: 'Use este link único para entrar no Portal Eagle OS.',
    headerMode: 'security',
    headerTag: 'Acesso rápido',
    bodyHtml,
  });

  const text = joinTextParagraphs([
    greetingText(input.recipientName),
    `Use este link único para entrar no Portal Eagle OS (${input.recipientEmail}):`,
    url,
    'Se não foi você quem solicitou, ignore este e-mail.',
  ]);
  return { subject, html, text };
}

export function renderAuthRecoveryEmail(input: {
  recipientEmail: string;
  recipientName?: string;
  actionUrl: string;
}): RenderedEmail {
  const url = sanitizeUrl(input.actionUrl);
  const subject = 'Redefinição de senha — Portal Eagle OS';
  const heading = 'Redefinir sua senha';
  const bodyHtml = [
    renderEyebrow('Segurança da conta', 'neutral'),
    renderHeading(heading),
    renderParagraphs([
      greeting(input.recipientName),
      `Recebemos um pedido para trocar a senha da conta <strong>${escapeHtml(input.recipientEmail)}</strong> no Portal Eagle OS.`,
      'Clique abaixo para escolher uma nova senha. Por segurança, o link expira após o uso.',
    ]),
    renderBulletproofButton({ label: 'Criar nova senha', url, tone: 'primary' }),
    renderNoticeBox({
      title: 'Não pediu a troca de senha?',
      body: 'Fique tranquilo: sua senha atual continua funcionando normalmente. Basta ignorar este e-mail.',
      tone: 'warning',
    }),
  ].join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: 'Recebemos um pedido para redefinir sua senha no Portal Eagle OS.',
    headerMode: 'security',
    headerTag: 'Recuperação',
    bodyHtml,
  });

  const text = joinTextParagraphs([
    greetingText(input.recipientName),
    `Recebemos um pedido para redefinir a senha de ${input.recipientEmail} no Portal Eagle OS.`,
    `Redefinir senha: ${url}`,
    'Se você não pediu a redefinição, ignore este e-mail.',
  ]);
  return { subject, html, text };
}

export function renderAuthEmailChangeEmail(input: {
  recipientEmail: string;
  oldEmail?: string;
  newEmail?: string;
  recipientName?: string;
  actionUrl: string;
  isNewEmailStep?: boolean;
}): RenderedEmail {
  const url = sanitizeUrl(input.actionUrl);
  const oldAddr = input.oldEmail ?? input.recipientEmail;
  const newAddr = input.newEmail ?? input.recipientEmail;
  const subject = 'Confirme a alteração de e-mail — Portal Eagle OS';
  const heading = 'Confirme a troca de e-mail';
  const rows =
    oldAddr && newAddr && oldAddr !== newAddr
      ? [
          { label: 'E-mail atual', value: oldAddr },
          { label: 'Novo e-mail', value: newAddr },
        ]
      : [{ label: 'E-mail da conta', value: newAddr || oldAddr }];

  const stepCopy = input.isNewEmailStep
    ? 'Confirme o novo endereço abaixo para concluir a atualização da sua conta.'
    : 'Recebemos uma solicitação para alterar o e-mail de acesso da sua conta no Portal Eagle OS.';

  const bodyHtml = [
    renderStatusBadge('Alteração de cadastro', 'warning'),
    renderHeading(heading),
    renderParagraphs([greeting(input.recipientName), stepCopy]),
    renderSummaryCard({ rows, tone: 'neutral' }),
    renderBulletproofButton({ label: 'Confirmar alteração', url, tone: 'primary' }),
    renderNoticeBox({
      title: 'Não reconhece esta alteração?',
      body: 'Não clique no botão acima e revise sua senha imediatamente dentro do portal.',
      tone: 'danger',
    }),
  ].join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: 'Confirme a alteração do endereço de e-mail da sua conta.',
    headerMode: 'security',
    headerTag: 'Troca de e-mail',
    bodyHtml,
  });

  const text = joinTextParagraphs([
    greetingText(input.recipientName),
    stepCopy,
    oldAddr && newAddr && oldAddr !== newAddr ? `E-mail atual: ${oldAddr}\nNovo e-mail: ${newAddr}` : null,
    `Confirmar alteração: ${url}`,
    'Se você não reconhece esta alteração, ignore este e-mail e revise sua senha.',
  ]);
  return { subject, html, text };
}

export function renderAuthReauthenticationEmail(input: {
  recipientEmail: string;
  recipientName?: string;
  token: string;
  actionUrl?: string;
}): RenderedEmail {
  const subject = `Código de verificação: ${input.token} — Portal Eagle OS`;
  const heading = 'Seu código de confirmação';
  const url = input.actionUrl ? sanitizeUrl(input.actionUrl) : undefined;
  const bodyHtml = [
    renderEyebrow('Verificação em duas etapas', 'accent'),
    renderHeading(heading),
    renderParagraphs([
      greeting(input.recipientName),
      `Digite o código abaixo para confirmar sua identidade na conta <strong>${escapeHtml(input.recipientEmail)}</strong>.`,
    ]),
    renderCodeBlock(input.token, 'Válido por poucos minutos · Uso único'),
    url && url !== '#' ? renderBulletproofButton({ label: 'Confirmar no portal', url, tone: 'primary' }) : '',
    renderNoticeBox({
      title: 'Não foi você?',
      body: 'Nunca compartilhe este código com terceiros. Se você não solicitou esta verificação, ignore este e-mail.',
      tone: 'neutral',
    }),
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `Seu código de verificação é ${input.token}.`,
    headerMode: 'security',
    headerTag: 'Código OTP',
    bodyHtml,
  });

  const text = joinTextParagraphs([
    greetingText(input.recipientName),
    `Código de verificação para ${input.recipientEmail}: ${input.token}`,
    url && url !== '#' ? `Link de confirmação: ${url}` : null,
    'Se você não solicitou este código, ignore este e-mail.',
  ]);
  return { subject, html, text };
}

// ── App (Portal do Cliente) ─────────────────────────────────────────────────

export function renderPortalInviteEmail(input: {
  brandName: string;
  inviteeName?: string;
  inviteeEmail: string;
  roleLabel: string;
  inviteLink: string;
  inviterName: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Portal Eagle OS').trim();
  const url = sanitizeUrl(input.inviteLink);
  const subject = `Convite para acessar ${brand} no Portal Eagle OS`;
  const heading = `Convite para ${brand}`;

  const bodyHtml = [
    renderStatusBadge(`Workspace · ${brand}`, 'accent'),
    renderHeading(heading),
    renderParagraphs([
      greeting(input.inviteeName),
      `<strong>${escapeHtml(input.inviterName)}</strong> convidou você para acompanhar entregas, aprovações e conversas de <strong>${escapeHtml(brand)}</strong> no Portal Eagle OS.`,
    ]),
    renderSummaryCard({
      rows: [
        { label: 'Workspace', value: brand },
        { label: 'Perfil de acesso', value: input.roleLabel },
        { label: 'E-mail convidado', value: input.inviteeEmail },
        { label: 'Validade', value: '14 dias (uso único)' },
      ],
    }),
    renderTimelineSteps('Como funciona em 3 passos', [
      { title: 'Aceite o convite', description: `Entre ou crie sua senha usando ${input.inviteeEmail}.` },
      { title: 'Acompanhe o que está em produção', description: 'Acesse entregas, calendário e arquivos aprovados.' },
      { title: 'Aprove e centralize retornos', description: 'Deixe comentários direto nas peças sem perder histórico.' },
    ]),
    renderBulletproofButton({ label: 'Aceitar convite', url, tone: 'accent' }),
  ].join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `${input.inviterName} convidou você para o workspace ${brand}.`,
    headerTag: 'Convite',
    bannerHtml: renderBannerHero({ banner: 'welcome', alt: heading }),
    bodyHtml,
    footnote: `Ao criar sua conta ou entrar, utilize este mesmo e-mail (${escapeHtml(input.inviteeEmail)}).`,
  });

  const text = joinTextParagraphs([
    greetingText(input.inviteeName),
    `${input.inviterName} convidou você para acessar ${brand} no Portal Eagle OS com o perfil ${input.roleLabel}.`,
    `Aceitar convite (válido por 14 dias): ${url}`,
    `Use este mesmo e-mail (${input.inviteeEmail}) ao entrar ou criar sua conta.`,
  ]);
  return { subject, html, text };
}

export function renderNewDeliveryEmail(input: {
  brandName: string;
  title: string;
  description?: string;
  itemName?: string;
  itemType?: string;
  versionLabel?: string;
  portalUrl: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.portalUrl);
  const subject = `[${brand}] Nova entrega disponível: ${input.title}`;
  const heading = input.title;

  const rows = [
    { label: 'Workspace', value: brand },
    ...(input.itemName ? [{ label: 'Entrega', value: input.itemName }] : []),
    ...(input.itemType ? [{ label: 'Formato', value: input.itemType }] : []),
    ...(input.versionLabel ? [{ label: 'Versão', value: input.versionLabel }] : []),
  ];

  const bodyHtml = [
    renderStatusBadge('Nova entrega publicada', 'accent'),
    renderHeading(heading),
    renderParagraphs([
      `Subimos uma nova entrega em <strong>${escapeHtml(brand)}</strong> pronta para você visualizar no portal.`,
      input.description ? escapeHtml(input.description) : '',
    ]),
    renderSummaryCard({
      label: 'Resumo da entrega',
      rows,
      tone: 'accent',
    }),
    url !== '#' ? renderBulletproofButton({ label: 'Visualizar entrega no portal', url, tone: 'primary' }) : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `Nova entrega publicada em ${brand}: ${input.title}`,
    headerTag: 'Entregas',
    bannerHtml: renderBannerHero({ banner: 'new-delivery', alt: `Nova entrega: ${heading}` }),
    bodyHtml,
  });

  const text = joinTextParagraphs([
    `${brand} — Nova entrega disponível`,
    input.title,
    input.description,
    input.itemName ? `Item: ${input.itemName}` : null,
    url !== '#' ? `Acesse: ${url}` : null,
  ]);
  return { subject, html, text };
}

export function renderApprovalNeededEmail(input: {
  brandName: string;
  title: string;
  description?: string;
  deadline?: string;
  itemType?: string;
  portalUrl: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.portalUrl);
  const subject = `[${brand}] Aprovação necessária: ${input.title}`;
  const heading = input.title;

  const rows = [
    { label: 'Workspace', value: brand },
    ...(input.itemType ? [{ label: 'Tipo', value: input.itemType }] : []),
    ...(input.deadline ? [{ label: 'Prazo sugerido', value: input.deadline }] : []),
  ];

  const bodyHtml = [
    renderStatusBadge('Aguardando sua aprovação', 'warning'),
    renderHeading(heading),
    renderParagraphs([
      `Esta entrega está esperando sua revisão em <strong>${escapeHtml(brand)}</strong> para seguirmos com os próximos passos.`,
      input.description ? escapeHtml(input.description) : '',
    ]),
    renderSummaryCard({
      label: input.deadline ? 'Prazo para decisão' : 'Detalhes da entrega',
      highlightValue: input.deadline || undefined,
      tone: 'warning',
      rows,
    }),
    url !== '#' ? renderBulletproofButton({ label: 'Revisar e aprovar', url, tone: 'primary', fullWidth: true }) : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `Sua aprovação é necessária em ${brand}: ${input.title}`,
    headerTag: 'Aprovação',
    bannerHtml: renderBannerHero({ banner: 'approval-needed', alt: `Aprovação necessária: ${heading}` }),
    bodyHtml,
    footnote: 'No portal você pode aprovar a peça ou registrar ajustes pontuais direto no material.',
  });

  const text = joinTextParagraphs([
    `${brand} — Aprovação necessária`,
    input.title,
    input.description,
    input.deadline ? `Prazo: ${input.deadline}` : null,
    url !== '#' ? `Revisar no portal: ${url}` : null,
  ]);
  return { subject, html, text };
}

export function renderApprovalDecidedEmail(input: {
  brandName: string;
  title: string;
  decision: 'approved' | 'changes_requested';
  decidedBy?: string;
  comment?: string;
  portalUrl: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.portalUrl);
  const approved = input.decision === 'approved';
  const statusLabel = approved ? 'Aprovada' : 'Ajustes solicitados';
  const tone = approved ? 'success' : 'warning';
  const subject = `[${brand}] ${approved ? 'Aprovação concluída' : 'Ajustes solicitados'}: ${input.title}`;
  const heading = input.title;

  const nextStepsTitle = approved ? 'Próximos passos' : 'Como seguimos agora';
  const nextStepsBody = approved
    ? 'O material foi liberado e segue para a etapa de finalização, agendamento ou publicação prevista.'
    : 'Nossa equipe recebeu os apontamentos e já vai trabalhar na nova versão da entrega.';

  const bodyHtml = [
    renderStatusBadge(statusLabel, tone),
    renderHeading(heading),
    renderSummaryCard({
      tone,
      rows: [
        { label: 'Decisão', value: statusLabel },
        { label: 'Workspace', value: brand },
        ...(input.decidedBy ? [{ label: 'Registrado por', value: input.decidedBy }] : []),
      ],
    }),
    input.comment
      ? renderQuoteBubble({
          senderName: input.decidedBy || brand,
          contextLabel: 'Comentário registrado na decisão',
          message: input.comment,
        })
      : '',
    renderNoticeBox({
      title: nextStepsTitle,
      body: nextStepsBody,
      tone,
    }),
    url !== '#' ? renderBulletproofButton({ label: 'Abrir no portal', url, tone: 'primary' }) : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `${statusLabel} em ${brand}: ${input.title}`,
    headerTag: 'Decisão',
    bannerHtml: renderBannerHero({ banner: 'approval-decided', alt: `${statusLabel}: ${heading}` }),
    bodyHtml,
  });

  const text = joinTextParagraphs([
    `${brand} — ${statusLabel}`,
    input.title,
    input.decidedBy ? `Responsável: ${input.decidedBy}` : null,
    input.comment ? `Comentário: ${input.comment}` : null,
    nextStepsBody,
    url !== '#' ? `Abrir no portal: ${url}` : null,
  ]);
  return { subject, html, text };
}

export function renderNewMessageEmail(input: {
  brandName: string;
  title: string;
  senderName?: string;
  preview?: string;
  portalUrl: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.portalUrl);
  const subject = `[${brand}] Nova mensagem: ${input.title}`;
  const heading = input.title;
  const sender = (input.senderName || 'Equipe Eagle').trim();

  const bodyHtml = [
    renderEyebrow(`${brand} · Conversas`, 'accent'),
    renderHeading(heading),
    input.preview
      ? renderQuoteBubble({
          senderName: sender,
          contextLabel: `Nova mensagem em ${brand}`,
          message: input.preview,
        })
      : renderParagraphs([
          `<strong>${escapeHtml(sender)}</strong> enviou uma nova mensagem em <strong>${escapeHtml(brand)}</strong>.`,
        ]),
    url !== '#' ? renderBulletproofButton({ label: 'Responder no portal', url, tone: 'accent' }) : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: input.preview || `Nova mensagem em ${brand}: ${input.title}`,
    headerTag: 'Conversas',
    bodyHtml,
    footnote: 'Responda diretamente pelo portal para manter todo o histórico da conversa organizado.',
  });

  const text = joinTextParagraphs([
    `${brand} — Nova mensagem`,
    input.senderName ? `${input.senderName}: ${input.title}` : input.title,
    input.preview,
    url !== '#' ? `Responder no portal: ${url}` : null,
  ]);
  return { subject, html, text };
}

// ── Financial ───────────────────────────────────────────────────────────────

export function renderInvoiceIssuedEmail(input: {
  brandName: string;
  invoiceNumber?: string;
  amountFormatted: string;
  dueDate?: string;
  description?: string;
  portalUrl: string;
  paymentUrl?: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.paymentUrl || input.portalUrl);
  const numLabel = input.invoiceNumber ? ` (${input.invoiceNumber})` : '';
  const subject = `[${brand}] Fatura emitida${numLabel}`;
  const heading = `Nova fatura emitida${numLabel}`;

  const rows = [
    ...(input.invoiceNumber ? [{ label: 'Nº da fatura', value: input.invoiceNumber }] : []),
    { label: 'Cliente / Marca', value: brand },
    ...(input.dueDate ? [{ label: 'Vencimento', value: input.dueDate }] : []),
    ...(input.description ? [{ label: 'Referente a', value: input.description }] : []),
  ];

  const bodyHtml = [
    renderStatusBadge('Fatura em aberto', 'accent'),
    renderHeading(heading),
    renderParagraphs([
      `Emitimos uma nova cobrança para <strong>${escapeHtml(brand)}</strong>. Confira os dados abaixo:`,
    ]),
    renderSummaryCard({
      label: 'Valor da fatura',
      highlightValue: input.amountFormatted,
      highlightCaption: input.dueDate ? `Vencimento em ${input.dueDate}` : undefined,
      tone: 'accent',
      rows,
    }),
    renderPaymentMethodsStrip(),
    url !== '#' ? renderBulletproofButton({ label: 'Ver fatura e pagar', url, tone: 'primary' }) : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `Nova fatura de ${input.amountFormatted} disponível no Portal Eagle OS.`,
    headerTag: 'Financeiro',
    bannerHtml: renderBannerHero({ banner: 'invoice', alt: heading }),
    bodyHtml,
    footnote: 'O PDF da fatura e a nota fiscal (quando aplicável) ficam disponíveis no módulo Financeiro.',
  });

  const text = joinTextParagraphs([
    `${brand} — Nova fatura emitida${numLabel}`,
    `Valor: ${input.amountFormatted}`,
    input.dueDate ? `Vencimento: ${input.dueDate}` : null,
    input.description,
    'Formas de pagamento aceitas: Pix, Boleto bancário, Cartão de crédito.',
    url !== '#' ? `Acessar fatura: ${url}` : null,
  ]);
  return { subject, html, text };
}

export function renderPaymentConfirmedEmail(input: {
  brandName: string;
  invoiceNumber?: string;
  amountFormatted: string;
  paidAt?: string;
  paymentMethod?: string;
  portalUrl: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.portalUrl);
  const numLabel = input.invoiceNumber ? ` (${input.invoiceNumber})` : '';
  const subject = `[${brand}] Pagamento confirmado${numLabel}`;
  const heading = `Pagamento confirmado${numLabel}`;

  const rows = [
    ...(input.invoiceNumber ? [{ label: 'Fatura', value: input.invoiceNumber }] : []),
    { label: 'Cliente / Marca', value: brand },
    ...(input.paymentMethod ? [{ label: 'Forma de pagamento', value: input.paymentMethod }] : []),
    ...(input.paidAt ? [{ label: 'Confirmado em', value: input.paidAt }] : []),
  ];

  const bodyHtml = [
    renderStatusBadge('Pago', 'success'),
    renderHeading(heading),
    renderParagraphs([
      `Tudo certo! Recebemos o pagamento referente a <strong>${escapeHtml(brand)}</strong> e a fatura já consta como quitada.`,
    ]),
    renderSummaryCard({
      label: 'Valor confirmado',
      highlightValue: input.amountFormatted,
      tone: 'success',
      dashedTop: true,
      rows,
    }),
    url !== '#' ? renderBulletproofButton({ label: 'Ver histórico financeiro', url, tone: 'success' }) : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `Pagamento de ${input.amountFormatted} confirmado para ${brand}.`,
    headerTag: 'Financeiro',
    bannerHtml: renderBannerHero({ banner: 'payment-confirmed', alt: heading }),
    bodyHtml,
  });

  const text = joinTextParagraphs([
    `${brand} — Pagamento confirmado${numLabel}`,
    `Valor pago: ${input.amountFormatted}`,
    input.paymentMethod ? `Forma de pagamento: ${input.paymentMethod}` : null,
    input.paidAt ? `Confirmado em: ${input.paidAt}` : null,
    url !== '#' ? `Acessar portal: ${url}` : null,
  ]);
  return { subject, html, text };
}

export function renderPaymentOverdueEmail(input: {
  brandName: string;
  invoiceNumber?: string;
  amountFormatted: string;
  dueDate?: string;
  daysOverdue?: number;
  portalUrl: string;
  paymentUrl?: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.paymentUrl || input.portalUrl);
  const numLabel = input.invoiceNumber ? ` (${input.invoiceNumber})` : '';
  const subject = `[${brand}] Não recebemos o pagamento${numLabel}`;
  const heading = 'Não recebemos o pagamento';

  const rows = [
    ...(input.invoiceNumber ? [{ label: 'Fatura', value: input.invoiceNumber }] : []),
    { label: 'Cliente / Marca', value: brand },
    ...(input.dueDate ? [{ label: 'Vencimento original', value: input.dueDate }] : []),
    ...(typeof input.daysOverdue === 'number' && input.daysOverdue > 0
      ? [{ label: 'Dias em atraso', value: `${input.daysOverdue} ${input.daysOverdue === 1 ? 'dia' : 'dias'}` }]
      : []),
  ];

  const bodyHtml = [
    renderStatusBadge('Fatura em atraso', 'danger'),
    renderHeading(heading),
    renderParagraphs([
      `Ainda não identificamos a compensação da fatura abaixo para <strong>${escapeHtml(brand)}</strong>.`,
      'Se você já realizou o pagamento nos últimos dias, pode desconsiderar este aviso.',
    ]),
    renderSummaryCard({
      label: 'Valor em aberto',
      highlightValue: input.amountFormatted,
      highlightCaption: input.dueDate ? `Venceu em ${input.dueDate}` : undefined,
      tone: 'danger',
      rows,
    }),
    url !== '#' ? renderBulletproofButton({ label: 'Regularizar agora', url, tone: 'danger', fullWidth: true }) : '',
    renderNoticeBox({
      title: 'Precisa de segunda via ou prazo?',
      body: 'Você pode gerar um novo Pix/boleto direto pelo portal ou falar com nossa equipe pelo módulo de Conversas.',
      tone: 'neutral',
    }),
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `Fatura${numLabel} de ${input.amountFormatted} em aberto para ${brand}.`,
    headerTag: 'Cobrança',
    bannerHtml: renderBannerHero({ banner: 'overdue', alt: heading }),
    bodyHtml,
  });

  const text = joinTextParagraphs([
    `${brand} — Não recebemos o pagamento${numLabel}`,
    `Valor em aberto: ${input.amountFormatted}`,
    input.dueDate ? `Vencimento original: ${input.dueDate}` : null,
    typeof input.daysOverdue === 'number' && input.daysOverdue > 0 ? `Dias em atraso: ${input.daysOverdue}` : null,
    url !== '#' ? `Regularizar agora: ${url}` : null,
    'Se você já realizou o pagamento recentemente, desconsidere este aviso.',
  ]);
  return { subject, html, text };
}

export function renderPaymentReceiptEmail(input: {
  brandName: string;
  invoiceNumber?: string;
  amountFormatted: string;
  paidAt?: string;
  paymentMethod?: string;
  receiptUrl?: string;
  portalUrl: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.receiptUrl || input.portalUrl);
  const numLabel = input.invoiceNumber ? ` (${input.invoiceNumber})` : '';
  const subject = `[${brand}] Recibo de pagamento${numLabel}`;
  const heading = `Recibo de pagamento${numLabel}`;

  const rows = [
    ...(input.invoiceNumber ? [{ label: 'Referência', value: input.invoiceNumber }] : []),
    { label: 'Pagador / Marca', value: brand },
    { label: 'Emissor', value: 'Eagle Digital House' },
    ...(input.paymentMethod ? [{ label: 'Meio de pagamento', value: input.paymentMethod }] : []),
    ...(input.paidAt ? [{ label: 'Data da quitação', value: input.paidAt }] : []),
  ];

  const bodyHtml = [
    renderStatusBadge('Comprovante de quitação', 'success'),
    renderHeading(heading),
    renderParagraphs([
      `Este e-mail registra a quitação integral da cobrança vinculada a <strong>${escapeHtml(brand)}</strong>.`,
    ]),
    renderSummaryCard({
      label: 'Valor quitado',
      highlightValue: input.amountFormatted,
      tone: 'success',
      dashedTop: true,
      rows,
    }),
    url !== '#' ? renderBulletproofButton({ label: 'Baixar recibo em PDF', url, tone: 'primary' }) : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = renderEmailShell({
    title: heading,
    preheader: `Recibo disponível para o pagamento de ${input.amountFormatted}.`,
    headerTag: 'Recibo',
    bannerHtml: renderBannerHero({ banner: 'receipt', alt: heading }),
    bodyHtml,
    footnote: 'Guarde este e-mail como comprovante ou baixe o PDF atualizado no portal a qualquer momento.',
  });

  const text = joinTextParagraphs([
    `${brand} — Recibo de pagamento${numLabel}`,
    `Valor quitado: ${input.amountFormatted}`,
    input.paymentMethod ? `Meio de pagamento: ${input.paymentMethod}` : null,
    input.paidAt ? `Data da quitação: ${input.paidAt}` : null,
    url !== '#' ? `Baixar recibo: ${url}` : null,
  ]);
  return { subject, html, text };
}

// ── Dispatcher para `notify` ────────────────────────────────────────────────

export function renderPortalNotificationEmail(input: {
  brandName: string;
  category: string;
  title: string;
  description?: string;
  requiresAction?: boolean;
  portalUrl: string;
}): RenderedEmail {
  const brand = (input.brandName || 'Eagle OS').trim();
  const url = sanitizeUrl(input.portalUrl);

  switch (input.category) {
    case 'new_version':
      return renderNewDeliveryEmail({
        brandName: brand,
        title: input.title,
        description: input.description,
        portalUrl: url,
      });
    case 'approval':
      if (input.requiresAction) {
        return renderApprovalNeededEmail({
          brandName: brand,
          title: input.title,
          description: input.description,
          portalUrl: url,
        });
      }
      return renderApprovalDecidedEmail({
        brandName: brand,
        title: input.title,
        decision: /ajuste|reprov/i.test(`${input.title} ${input.description ?? ''}`)
          ? 'changes_requested'
          : 'approved',
        comment: input.description,
        portalUrl: url,
      });
    case 'comment':
      return renderNewMessageEmail({
        brandName: brand,
        title: input.title,
        preview: input.description,
        portalUrl: url,
      });
    default: {
      const subject = `[${brand}] ${input.title}`;
      const html = renderEmailLayout({
        preheader: input.description || input.title,
        eyebrow: `${brand.toUpperCase()} · PORTAL DO CLIENTE`,
        heading: input.title,
        paragraphs: [
          input.description ? escapeHtml(input.description) : '',
          input.requiresAction ? 'Esta atualização requer sua ação no portal.' : '',
        ],
        button: url !== '#' ? { label: 'Abrir no portal', url } : undefined,
      });
      const text = joinTextParagraphs([
        `${brand} — Portal do Cliente`,
        input.title,
        input.description,
        input.requiresAction ? 'Esta atualização requer sua ação no portal.' : null,
        url !== '#' ? `Acesse: ${url}` : null,
      ]);
      return { subject, html, text };
    }
  }
}
