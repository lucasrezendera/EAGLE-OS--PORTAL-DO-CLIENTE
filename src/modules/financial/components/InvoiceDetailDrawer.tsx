import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileCheck,
  FileText,
  Receipt,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { InvoiceRecord } from '../../../shared/types/domain';
import { formatCurrencyBRL, formatDateFull, formatDateTime } from '../../../shared/formatters';
import { copyTextToClipboard } from '../../../shared/utils/clipboard';
import {
  Button,
  RestrictedNotice,
  SideDrawer,
  StatusIndicator,
  TextInput,
} from '../../../shared/ui';
import { FinancialFilePicker } from './FinancialFilePicker';
import { usePortalServices, useToast } from '../../../app/providers';
import { getSignedStorageUrl } from '../../../app/supabase/storageService';
import type { BrandPaymentConfig } from '../../../app/supabase/repository/financial';
import { Select } from '../../../shared/ui';
import { downloadInvoicePdf, downloadReceiptPdf } from '../services/financialPdfGenerator';
import { getInvoiceStatusDescriptor } from '../status';

const METHOD_LABELS: Record<string, string> = {
  pix: 'Pix',
  boleto: 'Boleto bancário',
  card: 'Cartão de crédito',
  pix_and_boleto: 'Pix e Boleto',
  all: 'Todos os métodos',
};

export interface InvoiceDetailDrawerProps {
  invoice: InvoiceRecord | null;
  brandName?: string;
  onClose: () => void;
  canUploadReceipt: boolean;
  canManageBilling?: boolean;
  paymentConfig?: BrandPaymentConfig | null;
  onGenerateCharge?: (
    invoiceId: string,
    method: string,
  ) => Promise<{ ok: boolean; reused?: boolean; error?: string; message?: string }>;
  onUploadReceipt: (
    invoiceId: string,
    fileOrName: File | string,
    notes?: string,
  ) => Promise<{ ok: boolean; error?: string }> | void;
  onConfirmPaid: (
    invoiceId: string,
    fiscalNoteInput?:
      | string
      | { number?: string; accessKey?: string; pdfFile?: File; xmlFile?: File },
  ) => Promise<{ ok: boolean }> | void;
  onAttachFiscalNote?: (
    invoiceId: string,
    input: { number?: string; accessKey?: string; pdfFile?: File; xmlFile?: File },
  ) => Promise<{ ok: boolean; error?: string }> | void;
  onDeleteInvoice: (invoiceId: string) => Promise<{ ok: boolean }> | void;
}

export function InvoiceDetailDrawer({
  invoice,
  brandName = 'Cliente',
  onClose,
  canUploadReceipt,
  canManageBilling = false,
  paymentConfig = null,
  onGenerateCharge,
  onUploadReceipt,
  onConfirmPaid,
  onAttachFiscalNote,
  onDeleteInvoice,
}: InvoiceDetailDrawerProps) {
  const { pushToast } = useToast();
  const { exportDocument } = usePortalServices();
  const [copiedField, setCopiedField] = useState<'pix' | 'boleto' | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptNotes, setReceiptNotes] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const [nfseNumber, setNfseNumber] = useState('');
  const [nfseAccessKey, setNfseAccessKey] = useState('');
  const [nfsePdfFile, setNfsePdfFile] = useState<File | null>(null);
  const [nfseXmlFile, setNfseXmlFile] = useState<File | null>(null);

  const [confirmingPaid, setConfirmingPaid] = useState(false);
  const [savingNfse, setSavingNfse] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [generatingCharge, setGeneratingCharge] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState('');

  useEffect(() => {
    const firstAllowed = paymentConfig?.allowedMethods?.[0] ?? '';
    setSelectedMethod(firstAllowed);
  }, [invoice?.id, paymentConfig?.allowedMethods]);

  useEffect(() => {
    setReceiptFile(null);
    setReceiptNotes('');
    setNfseNumber(invoice?.fiscalNote?.number ?? '');
    setNfseAccessKey(invoice?.fiscalNote?.accessKey ?? '');
    setNfsePdfFile(null);
    setNfseXmlFile(null);
    setConfirmDelete(false);
  }, [invoice?.id, invoice?.fiscalNote?.number, invoice?.fiscalNote?.accessKey]);

  const handleCopy = async (field: 'pix' | 'boleto', value: string, label: string) => {
    const result = await copyTextToClipboard(value);
    if (!result.ok) {
      pushToast({
        tone: 'error',
        title: `Não foi possível copiar ${label}`,
        description: result.error,
      });
      return;
    }

    setCopiedField(field);
    pushToast({ tone: 'success', title: `${label} copiado para a área de transferência` });
    window.setTimeout(() => setCopiedField(null), 2200);
  };

  const handleOpenSignedFile = async (storagePath: string | undefined, label: string) => {
    if (!storagePath) return;
    const url = await getSignedStorageUrl(storagePath);
    if (!url) {
      pushToast({
        tone: 'error',
        title: `Não foi possível abrir ${label}`,
        description: 'Verifique sua sessão e tente novamente.',
      });
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadInvoicePdf = (inv: InvoiceRecord) => {
    const res = downloadInvoicePdf({ invoice: inv, brandName });
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'Erro ao gerar PDF da fatura', description: res.message });
      return;
    }
    pushToast({ tone: 'success', title: 'Fatura em PDF baixada', description: res.fileName });
  };

  const handleDownloadReceiptPdf = (inv: InvoiceRecord) => {
    const res = downloadReceiptPdf({ invoice: inv, brandName });
    if (!res.ok) {
      pushToast({ tone: 'error', title: 'Erro ao gerar PDF do recibo', description: res.message });
      return;
    }
    pushToast({ tone: 'success', title: 'Recibo em PDF baixado', description: res.fileName });
  };

  const handleDownloadFiscalNoteFallback = (inv: InvoiceRecord) => {
    if (!inv.fiscalNote || inv.fiscalNote.status !== 'issued') return;
    exportDocument(
      `NFSe_${inv.number}.txt`,
      [
        `Número da Fatura: ${inv.number}`,
        `Nota Fiscal: ${inv.fiscalNote.number}`,
        `Emissão: ${inv.fiscalNote.issuedAt ?? ''}`,
        `Chave de Acesso: ${inv.fiscalNote.accessKey ?? ''}`,
        `Valor: ${formatCurrencyBRL(inv.amount)}`,
        `Projeto: ${inv.projectName}`,
      ].join('\n'),
      'NFS-e',
    );
  };

  const handleSendReceipt = async () => {
    if (!invoice || !receiptFile || uploadingReceipt) return;
    setUploadingReceipt(true);
    try {
      const res = await onUploadReceipt(invoice.id, receiptFile, receiptNotes.trim() || undefined);
      if (!res || res.ok) {
        setReceiptFile(null);
        setReceiptNotes('');
      }
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (!invoice || confirmingPaid) return;
    setConfirmingPaid(true);
    try {
      const hasNfseInput =
        nfseNumber.trim() || nfseAccessKey.trim() || nfsePdfFile || nfseXmlFile;
      await onConfirmPaid(
        invoice.id,
        hasNfseInput
          ? {
              number: nfseNumber.trim() || undefined,
              accessKey: nfseAccessKey.trim() || undefined,
              pdfFile: nfsePdfFile ?? undefined,
              xmlFile: nfseXmlFile ?? undefined,
            }
          : undefined,
      );
      setNfsePdfFile(null);
      setNfseXmlFile(null);
    } finally {
      setConfirmingPaid(false);
    }
  };

  const handleSaveFiscalNote = async () => {
    if (!invoice || !onAttachFiscalNote || savingNfse) return;
    setSavingNfse(true);
    try {
      const res = await onAttachFiscalNote(invoice.id, {
        number: nfseNumber.trim() || undefined,
        accessKey: nfseAccessKey.trim() || undefined,
        pdfFile: nfsePdfFile ?? undefined,
        xmlFile: nfseXmlFile ?? undefined,
      });
      if (!res || res.ok) {
        setNfsePdfFile(null);
        setNfseXmlFile(null);
      }
    } finally {
      setSavingNfse(false);
    }
  };

  const handleGenerateCharge = async () => {
    if (!invoice || !onGenerateCharge || generatingCharge || !selectedMethod) return;
    setGeneratingCharge(true);
    try {
      const res = await onGenerateCharge(invoice.id, selectedMethod);
      if (res.ok) {
        pushToast({
          tone: 'success',
          title: res.reused ? 'Cobrança ativa recuperada' : 'Cobrança online gerada',
        });
      } else {
        pushToast({
          tone: 'error',
          title: 'Não foi possível gerar cobrança',
          description: res.message,
        });
      }
    } finally {
      setGeneratingCharge(false);
    }
  };

  const handleDelete = async () => {
    if (!invoice) return;
    const res = await onDeleteInvoice(invoice.id);
    if (!res || res.ok) {
      setConfirmDelete(false);
      onClose();
    }
  };

  return (
    <SideDrawer
      open={Boolean(invoice)}
      onClose={onClose}
      title={invoice ? `${invoice.number} · ${invoice.periodLabel}` : 'Fatura'}
      subtitle={invoice?.projectName}
      widthClass="max-w-xl"
    >
      {invoice && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-elevated flex items-start justify-between gap-4">
            <div>
              <StatusIndicator descriptor={getInvoiceStatusDescriptor(invoice.status)} size="md" />
              <p className="text-[28px] font-semibold text-ink-strong tabular-nums mt-2">
                {formatCurrencyBRL(invoice.amount)}
              </p>
              <p className="text-[12px] text-ink-secondary mt-1">
                Vencimento em {formatDateFull(invoice.dueDate)} · {invoice.installmentLabel}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2">
              {invoice.paidAt && (
                <span className="text-[12px] text-status-success font-medium">
                  Pago em {formatDateFull(invoice.paidAt)}
                </span>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDownloadInvoicePdf(invoice)}
                leftIcon={<FileText className="w-3.5 h-3.5" />}
              >
                Baixar Fatura (PDF)
              </Button>
            </div>
          </div>

          <div>
            <h3 className="text-[13px] font-semibold text-ink-strong mb-1">Descrição</h3>
            <p className="text-[14px] text-ink-primary leading-relaxed">{invoice.description}</p>
          </div>

          {invoice.needsReview && (
            <div className="p-4 rounded-2xl bg-status-warning/10 border border-status-warning/30 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-status-warning shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-[13px] font-semibold text-ink-strong">
                  Revisão financeira necessária
                </p>
                <p className="text-[12px] text-ink-secondary">
                  {invoice.reviewReason ||
                    'O pagamento recebido apresentou divergência de valor ou moeda e aguarda conferência manual.'}
                </p>
              </div>
            </div>
          )}

          {invoice.status !== 'paid' &&
            invoice.status !== 'refunded' &&
            invoice.status !== 'disputed' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-ink-strong">Dados para pagamento</h3>
                {canManageBilling &&
                  onGenerateCharge &&
                  paymentConfig?.enabled &&
                  paymentConfig.provider !== 'manual' &&
                  paymentConfig.allowedMethods.length > 0 && (
                    <div className="flex items-center gap-2">
                      <Select
                        aria-label="Método de pagamento"
                        value={selectedMethod}
                        onChange={(e) => setSelectedMethod(e.target.value)}
                        options={paymentConfig.allowedMethods.map((m) => ({
                          value: m,
                          label: METHOD_LABELS[m] ?? m,
                        }))}
                        className="w-40"
                      />
                      <Button
                        size="sm"
                        loading={generatingCharge}
                        disabled={!selectedMethod}
                        onClick={() => void handleGenerateCharge()}
                        leftIcon={<CreditCard className="w-3.5 h-3.5" />}
                      >
                        Gerar cobrança
                      </Button>
                    </div>
                  )}
              </div>

              {invoice.paymentMethods.pixCode && (
                <div className="p-4 rounded-2xl bg-elevated/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-ink-secondary">
                      Pix Copia e Cola
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCopy('pix', invoice.paymentMethods.pixCode, 'Código Pix')}
                      leftIcon={
                        copiedField === 'pix' ? (
                          <Check className="w-3.5 h-3.5 text-status-success" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {copiedField === 'pix' ? 'Copiado' : 'Copiar Pix'}
                    </Button>
                  </div>
                  <p className="text-[11px] font-mono text-ink-secondary break-all select-all">
                    {invoice.paymentMethods.pixCode}
                  </p>
                </div>
              )}

              {invoice.paymentMethods.boletoLine && (
                <div className="p-4 rounded-2xl bg-elevated/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-ink-secondary">
                      Linha digitável
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        handleCopy('boleto', invoice.paymentMethods.boletoLine, 'Linha digitável')
                      }
                      leftIcon={
                        copiedField === 'boleto' ? (
                          <Check className="w-3.5 h-3.5 text-status-success" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {copiedField === 'boleto' ? 'Copiado' : 'Copiar boleto'}
                    </Button>
                  </div>
                  <p className="text-[12px] font-mono text-ink-primary select-all">
                    {invoice.paymentMethods.boletoLine}
                  </p>
                </div>
              )}

              <p className="text-[12px] text-ink-secondary leading-relaxed">
                {invoice.paymentMethods.bankInstructions}
              </p>

              {invoice.paymentGateway?.checkoutUrl || invoice.paymentGateway?.boletoUrl ? (
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  {invoice.paymentGateway.checkoutUrl && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        window.open(invoice.paymentGateway?.checkoutUrl, '_blank', 'noopener,noreferrer')
                      }
                      leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                    >
                      Abrir checkout online ({invoice.paymentGateway.provider})
                    </Button>
                  )}
                  {invoice.paymentGateway.boletoUrl && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        window.open(invoice.paymentGateway?.boletoUrl, '_blank', 'noopener,noreferrer')
                      }
                      leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                    >
                      Abrir boleto (PDF)
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-ink-muted">
                  Pagamento online via gateway indisponível no momento — utilize os dados acima e envie o comprovante abaixo.
                </p>
              )}
            </div>
          )}

          {/* Fiscal Note */}
          {(invoice.fiscalNote || (invoice.status === 'paid' && canManageBilling)) && (
            <div className="p-4 rounded-2xl bg-elevated/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-ink-strong">
                  <Receipt className="w-4 h-4 text-accent" />
                  <span className="text-[14px] font-semibold">Nota Fiscal de Serviço (NFS-e)</span>
                </div>
                {invoice.fiscalNote?.status === 'issued' ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {invoice.fiscalNote.pdfStoragePath && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          void handleOpenSignedFile(
                            invoice.fiscalNote?.pdfStoragePath,
                            'NFS-e (PDF)',
                          )
                        }
                        leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        PDF
                      </Button>
                    )}
                    {invoice.fiscalNote.xmlStoragePath && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          void handleOpenSignedFile(
                            invoice.fiscalNote?.xmlStoragePath,
                            'NFS-e (XML)',
                          )
                        }
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                      >
                        XML
                      </Button>
                    )}
                    {!invoice.fiscalNote.pdfStoragePath && !invoice.fiscalNote.xmlStoragePath && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDownloadFiscalNoteFallback(invoice)}
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                      >
                        Resumo NFS-e
                      </Button>
                    )}
                  </div>
                ) : (
                  <span className="text-[12px] text-ink-secondary">Emissão após liquidação</span>
                )}
              </div>

              {invoice.fiscalNote && (
                <p className="text-[12px] text-ink-secondary">
                  {invoice.fiscalNote.number}
                  {invoice.fiscalNote.issuedAt
                    ? ` · Emitida em ${formatDateFull(invoice.fiscalNote.issuedAt)}`
                    : ''}
                  {invoice.fiscalNote.accessKey
                    ? ` · Chave: ${invoice.fiscalNote.accessKey}`
                    : ''}
                </p>
              )}

              {invoice.status === 'paid' && canManageBilling && onAttachFiscalNote && (
                <div className="pt-3 border-t border-white/[0.08] space-y-3">
                  <p className="text-[12px] font-medium text-ink-strong">
                    Anexar / atualizar arquivos da NFS-e
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <TextInput
                      label="Número da NFS-e"
                      value={nfseNumber}
                      onChange={(e) => setNfseNumber(e.target.value)}
                      placeholder="Ex.: NFS-e 2026/0412"
                    />
                    <TextInput
                      label="Chave / Código de verificação"
                      value={nfseAccessKey}
                      onChange={(e) => setNfseAccessKey(e.target.value)}
                      placeholder="Opcional"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <FinancialFilePicker
                      label={nfsePdfFile ? `PDF: ${nfsePdfFile.name}` : 'NFS-e em PDF'}
                      allowedExtensions={['pdf']}
                      maxSizeMb={15}
                      onFileSelected={(file) => setNfsePdfFile(file)}
                    />
                    <FinancialFilePicker
                      label={nfseXmlFile ? `XML: ${nfseXmlFile.name}` : 'NFS-e em XML'}
                      allowedExtensions={['xml']}
                      maxSizeMb={10}
                      onFileSelected={(file) => setNfseXmlFile(file)}
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={savingNfse}
                    onClick={() => void handleSaveFiscalNote()}
                  >
                    Salvar NFS-e
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Receipt / Informar pagamento */}
          <div className="space-y-3">
            <h3 className="text-[13px] font-semibold text-ink-strong">
              Comprovante & Recibo de pagamento
            </h3>

            {invoice.receipt && (
              <div className="p-4 rounded-2xl bg-elevated/70 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileCheck className="w-4 h-4 text-status-success shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink-strong truncate">
                        {invoice.receipt.fileName}
                      </p>
                      <p className="text-[12px] text-ink-secondary">
                        Enviado em {formatDateTime(invoice.receipt.uploadedAt)} ·{' '}
                        {invoice.receipt.verified
                          ? 'Confirmado pelo financeiro'
                          : 'Aguardando confirmação da agência'}
                      </p>
                      {invoice.receipt.notes && (
                        <p className="text-[12px] text-ink-secondary mt-1">
                          Obs.: {invoice.receipt.notes}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownloadReceiptPdf(invoice)}
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                  >
                    Baixar Recibo (PDF)
                  </Button>
                  {invoice.receipt.storagePath && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void handleOpenSignedFile(
                          invoice.receipt?.storagePath,
                          'comprovante enviado',
                        )
                      }
                      leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                    >
                      Ver comprovante
                    </Button>
                  )}
                </div>
              </div>
            )}

            {invoice.status === 'paid' && !invoice.receipt && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDownloadReceiptPdf(invoice)}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Baixar Recibo (PDF)
              </Button>
            )}

            {invoice.status !== 'paid' &&
              invoice.status !== 'refunded' &&
              invoice.status !== 'disputed' &&
              (canUploadReceipt ? (
                <div className="p-4 rounded-2xl bg-elevated/50 space-y-3">
                  <p className="text-[12.5px] font-medium text-ink-strong">
                    {invoice.receipt ? 'Reenviar comprovante' : 'Informar pagamento'}
                  </p>
                  <FinancialFilePicker
                    label={
                      receiptFile
                        ? `Selecionado: ${receiptFile.name}`
                        : 'Anexar comprovante (PDF, PNG ou JPG)'
                    }
                    allowedExtensions={['pdf', 'png', 'jpg', 'jpeg']}
                    maxSizeMb={10}
                    onFileSelected={(file) => setReceiptFile(file)}
                  />
                  <TextInput
                    label="Observação (opcional)"
                    value={receiptNotes}
                    onChange={(e) => setReceiptNotes(e.target.value)}
                    placeholder="Ex.: Pix pago via conta CNPJ em 09/12"
                  />
                  <Button
                    size="sm"
                    disabled={!receiptFile}
                    loading={uploadingReceipt}
                    onClick={() => void handleSendReceipt()}
                    leftIcon={<FileCheck className="w-3.5 h-3.5" />}
                  >
                    Informar pagamento e enviar comprovante
                  </Button>
                </div>
              ) : !invoice.receipt ? (
                <RestrictedNotice description="Seu perfil pode visualizar faturas, mas informar pagamentos requer perfil Administrador ou Gestor Financeiro." />
              ) : null)}
          </div>

          {/* Settlement & Lifecycle Controls (Agency / System Admin only) */}
          {invoice.status !== 'paid' &&
            invoice.status !== 'refunded' &&
            invoice.status !== 'disputed' &&
            canManageBilling && (
            <div className="pt-4 border-t border-white/[0.08] space-y-4">
              <div className="p-4 rounded-2xl bg-elevated/60 space-y-3">
                <h3 className="text-[13px] font-semibold text-ink-strong">
                  Confirmar pagamento (Agência)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <TextInput
                    label="Número da NFS-e (opcional)"
                    value={nfseNumber}
                    onChange={(e) => setNfseNumber(e.target.value)}
                    placeholder="Ex.: NFS-e 2026/0412"
                  />
                  <TextInput
                    label="Chave de acesso (opcional)"
                    value={nfseAccessKey}
                    onChange={(e) => setNfseAccessKey(e.target.value)}
                    placeholder="Código de verificação"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <FinancialFilePicker
                    label={nfsePdfFile ? `PDF: ${nfsePdfFile.name}` : 'Anexar NFS-e (PDF)'}
                    allowedExtensions={['pdf']}
                    maxSizeMb={15}
                    onFileSelected={(file) => setNfsePdfFile(file)}
                  />
                  <FinancialFilePicker
                    label={nfseXmlFile ? `XML: ${nfseXmlFile.name}` : 'Anexar NFS-e (XML)'}
                    allowedExtensions={['xml']}
                    maxSizeMb={10}
                    onFileSelected={(file) => setNfseXmlFile(file)}
                  />
                </div>
                <Button
                  size="sm"
                  loading={confirmingPaid}
                  onClick={() => void handleConfirmPayment()}
                  leftIcon={<CheckCircle2 className="w-4 h-4" />}
                >
                  Confirmar pagamento
                </Button>
              </div>

              <div className="flex justify-end">
                {!confirmDelete ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDelete(true)}
                    leftIcon={<Trash2 className="w-3.5 h-3.5 text-status-danger" />}
                  >
                    Excluir fatura
                  </Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                      Cancelar
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => void handleDelete()}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      Confirmar exclusão
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </SideDrawer>
  );
}
