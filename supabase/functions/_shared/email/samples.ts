import {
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
} from './templates.ts';
import type { EmailBannerName } from './layout.ts';
import type { RenderedEmail } from './types.ts';

const PORTAL_URL = 'https://portal.eagledigitalhouse.com';
const SUPABASE_URL = 'https://supabase-portal.eagledigitalhouse.com';

export const EMAIL_SAMPLE_IDS = [
  '01-auth-signup',
  '02-auth-invite',
  '03-auth-magiclink',
  '04-auth-recovery',
  '05-auth-email-change',
  '06-auth-reauthentication',
  '07-app-portal-invite',
  '08-app-new-delivery',
  '09-app-approval-needed',
  '10-app-approval-decided',
  '11-app-new-message',
  '12-fin-invoice-issued',
  '13-fin-payment-confirmed',
  '14-fin-payment-overdue',
  '15-fin-payment-receipt',
] as const;

export type EmailSampleId = (typeof EMAIL_SAMPLE_IDS)[number];

export interface EmailSampleEntry {
  id: EmailSampleId;
  label: string;
  group: 'Auth' | 'Portal' | 'Financeiro';
  banner: EmailBannerName | null;
  layoutSummary: string;
  render: () => RenderedEmail;
}

export const EMAIL_SAMPLES: readonly EmailSampleEntry[] = [
  {
    id: '01-auth-signup',
    label: 'Confirmação de cadastro',
    group: 'Auth',
    banner: 'welcome',
    layoutSummary: 'Banner welcome + badge + CTA + timeline de 3 passos',
    render: () =>
      renderAuthSignupEmail({
        recipientEmail: 'cliente@empresa.com.br',
        recipientName: 'Mariana Costa',
        actionUrl: `${SUPABASE_URL}/auth/v1/verify?token=exemplo-token-signup&type=signup&redirect_to=${encodeURIComponent(PORTAL_URL)}`,
      }),
  },
  {
    id: '02-auth-invite',
    label: 'Convite inicial (Auth)',
    group: 'Auth',
    banner: 'welcome',
    layoutSummary: 'Banner welcome + badge + timeline 3 passos + CTA accent',
    render: () =>
      renderAuthInviteEmail({
        recipientEmail: 'cliente@empresa.com.br',
        recipientName: 'Mariana Costa',
        actionUrl: `${SUPABASE_URL}/auth/v1/verify?token=exemplo-token-invite&type=invite&redirect_to=${encodeURIComponent(PORTAL_URL)}`,
      }),
  },
  {
    id: '03-auth-magiclink',
    label: 'Magic Link',
    group: 'Auth',
    banner: null,
    layoutSummary: 'Header segurança enxuto + pill + CTA + aviso "Não foi você?"',
    render: () =>
      renderAuthMagicLinkEmail({
        recipientEmail: 'cliente@empresa.com.br',
        recipientName: 'Mariana Costa',
        actionUrl: `${SUPABASE_URL}/auth/v1/verify?token=exemplo-token-magic&type=magiclink&redirect_to=${encodeURIComponent(PORTAL_URL)}`,
      }),
  },
  {
    id: '04-auth-recovery',
    label: 'Redefinição de senha',
    group: 'Auth',
    banner: null,
    layoutSummary: 'Header segurança + copy direto + CTA + aviso warning',
    render: () =>
      renderAuthRecoveryEmail({
        recipientEmail: 'cliente@empresa.com.br',
        recipientName: 'Mariana Costa',
        actionUrl: `${SUPABASE_URL}/auth/v1/verify?token=exemplo-token-recovery&type=recovery&redirect_to=${encodeURIComponent(`${PORTAL_URL}/redefinir-senha`)}`,
      }),
  },
  {
    id: '05-auth-email-change',
    label: 'Troca de e-mail',
    group: 'Auth',
    banner: null,
    layoutSummary: 'Header segurança + cartão de comparação atual/novo + aviso danger',
    render: () =>
      renderAuthEmailChangeEmail({
        recipientEmail: 'novo@empresa.com.br',
        oldEmail: 'antigo@empresa.com.br',
        newEmail: 'novo@empresa.com.br',
        recipientName: 'Mariana Costa',
        actionUrl: `${SUPABASE_URL}/auth/v1/verify?token=exemplo-token-change&type=email_change&redirect_to=${encodeURIComponent(PORTAL_URL)}`,
        isNewEmailStep: true,
      }),
  },
  {
    id: '06-auth-reauthentication',
    label: 'Reautenticação / Código OTP',
    group: 'Auth',
    banner: null,
    layoutSummary: 'Header segurança + bloco OTP 32px monospace + aviso de segurança',
    render: () =>
      renderAuthReauthenticationEmail({
        recipientEmail: 'cliente@empresa.com.br',
        recipientName: 'Mariana Costa',
        token: '482913',
      }),
  },
  {
    id: '07-app-portal-invite',
    label: 'Convite de workspace',
    group: 'Portal',
    banner: 'welcome',
    layoutSummary: 'Banner welcome + cartão de acesso + timeline 3 passos + CTA',
    render: () =>
      renderPortalInviteEmail({
        brandName: 'Marca Exemplo',
        inviteeName: 'Mariana Costa',
        inviteeEmail: 'mariana@empresa.com.br',
        roleLabel: 'Aprovador',
        inviteLink: `${PORTAL_URL}/convite/exemplo-token`,
        inviterName: 'Lucas Moura',
      }),
  },
  {
    id: '08-app-new-delivery',
    label: 'Nova entrega',
    group: 'Portal',
    banner: 'new-delivery',
    layoutSummary: 'Banner new-delivery + badge + cartão de entrega (tipo/versão) + CTA',
    render: () =>
      renderNewDeliveryEmail({
        brandName: 'Marca Exemplo',
        title: 'Campanha Q1 — Reels de Lançamento (v2)',
        description: 'Nova versão publicada com ajustes de legenda, cor e trilha sonora.',
        itemName: 'Reels 01 — Lançamento',
        itemType: 'Vídeo Reels (9:16)',
        versionLabel: 'v2',
        portalUrl: `${PORTAL_URL}/aprovacoes`,
      }),
  },
  {
    id: '09-app-approval-needed',
    label: 'Aprovação necessária',
    group: 'Portal',
    banner: 'approval-needed',
    layoutSummary: 'Banner approval-needed + badge warning + cartão com prazo + CTA fullWidth',
    render: () =>
      renderApprovalNeededEmail({
        brandName: 'Marca Exemplo',
        title: 'Key Visual — Evento Anual 2026',
        description: 'Aguardando aprovação final para fechamento de arquivo e envio à gráfica.',
        itemType: 'Key Visual (PDF + PNG)',
        deadline: '12/12/2026 às 18:00',
        portalUrl: `${PORTAL_URL}/aprovacoes`,
      }),
  },
  {
    id: '10-app-approval-decided',
    label: 'Aprovação concluída',
    group: 'Portal',
    banner: 'approval-decided',
    layoutSummary: 'Banner approval-decided + selo status + citação + caixa próximos passos',
    render: () =>
      renderApprovalDecidedEmail({
        brandName: 'Marca Exemplo',
        title: 'Key Visual — Evento Anual 2026',
        decision: 'approved',
        decidedBy: 'Mariana Costa',
        comment: 'Aprovado! Pode seguir com a produção.',
        portalUrl: `${PORTAL_URL}/aprovacoes`,
      }),
  },
  {
    id: '11-app-new-message',
    label: 'Nova mensagem',
    group: 'Portal',
    banner: null,
    layoutSummary: 'Sem banner · estilo conversa com avatar iniciais + balão de citação',
    render: () =>
      renderNewMessageEmail({
        brandName: 'Marca Exemplo',
        title: 'Alinhamento de cronograma dezembro',
        senderName: 'Lucas Moura',
        preview: 'Subimos o cronograma atualizado com as datas de publicação da próxima semana.',
        portalUrl: `${PORTAL_URL}/conversas`,
      }),
  },
  {
    id: '12-fin-invoice-issued',
    label: 'Fatura emitida',
    group: 'Financeiro',
    banner: 'invoice',
    layoutSummary: 'Banner invoice + cartão valor destaque + linha Pix/Boleto/Cartão + CTA',
    render: () =>
      renderInvoiceIssuedEmail({
        brandName: 'Marca Exemplo',
        invoiceNumber: 'FAT-2026-012',
        amountFormatted: 'R$ 8.500,00',
        dueDate: '15/12/2026',
        description: 'Fee mensal de gestão criativa e performance — Dezembro/2026.',
        portalUrl: `${PORTAL_URL}/financeiro`,
        paymentUrl: `${PORTAL_URL}/financeiro`,
      }),
  },
  {
    id: '13-fin-payment-confirmed',
    label: 'Pagamento confirmado',
    group: 'Financeiro',
    banner: 'payment-confirmed',
    layoutSummary: 'Banner payment-confirmed + selo Pago + ticket tracejado + CTA',
    render: () =>
      renderPaymentConfirmedEmail({
        brandName: 'Marca Exemplo',
        invoiceNumber: 'FAT-2026-012',
        amountFormatted: 'R$ 8.500,00',
        paymentMethod: 'Pix',
        paidAt: '09/12/2026 às 10:15',
        portalUrl: `${PORTAL_URL}/financeiro`,
      }),
  },
  {
    id: '14-fin-payment-overdue',
    label: 'Cobrança em atraso',
    group: 'Financeiro',
    banner: 'overdue',
    layoutSummary: 'Banner overdue + selo danger + cartão valor/dias atraso + CTA danger + ajuda',
    render: () =>
      renderPaymentOverdueEmail({
        brandName: 'Marca Exemplo',
        invoiceNumber: 'FAT-2026-011',
        amountFormatted: 'R$ 8.500,00',
        dueDate: '05/12/2026',
        daysOverdue: 4,
        portalUrl: `${PORTAL_URL}/financeiro`,
        paymentUrl: `${PORTAL_URL}/financeiro`,
      }),
  },
  {
    id: '15-fin-payment-receipt',
    label: 'Recibo de pagamento',
    group: 'Financeiro',
    banner: 'receipt',
    layoutSummary: 'Banner receipt + comprovante ticket oficial + botão baixar PDF',
    render: () =>
      renderPaymentReceiptEmail({
        brandName: 'Marca Exemplo',
        invoiceNumber: 'FAT-2026-012',
        amountFormatted: 'R$ 8.500,00',
        paymentMethod: 'Pix',
        paidAt: '09/12/2026 às 10:15',
        portalUrl: `${PORTAL_URL}/financeiro`,
        receiptUrl: `${PORTAL_URL}/financeiro`,
      }),
  },
];

export function renderEmailSampleById(templateId: string): {
  entry: EmailSampleEntry;
  rendered: RenderedEmail;
} | null {
  const normalized = templateId.trim().toLowerCase();
  const entry = EMAIL_SAMPLES.find(
    (item) => item.id === normalized || item.id.replace(/^\d{2}-/, '') === normalized,
  );
  if (!entry) return null;
  return { entry, rendered: entry.render() };
}
