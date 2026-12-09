import { Check, CheckCircle2, Copy, Download, FileCheck, Receipt, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { InvoiceRecord } from '../../../shared/types/domain';
import { formatCurrencyBRL, formatDateFull, formatDateTime } from '../../../shared/formatters';
import { copyTextToClipboard } from '../../../shared/utils/clipboard';
import {
  Button,
  FileDropzone,
  RestrictedNotice,
  SideDrawer,
  StatusIndicator,
  TextInput,
} from '../../../shared/ui';
import { usePortalServices, useToast } from '../../../app/providers';
import { getInvoiceStatusDescriptor } from '../status';

export interface InvoiceDetailDrawerProps {
  invoice: InvoiceRecord | null;
  onClose: () => void;
  canUploadReceipt: boolean;
  onUploadReceipt: (
    invoiceId: string,
    fileName: string,
  ) => Promise<{ ok: boolean; error?: string }> | void;
  onConfirmPaid: (
    invoiceId: string,
    fiscalNoteNumber?: string,
  ) => Promise<{ ok: boolean }> | void;
  onDeleteInvoice: (invoiceId: string) => Promise<{ ok: boolean }> | void;
}

export function InvoiceDetailDrawer({
  invoice,
  onClose,
  canUploadReceipt,
  onUploadReceipt,
  onConfirmPaid,
  onDeleteInvoice,
}: InvoiceDetailDrawerProps) {
  const { pushToast } = useToast();
  const { exportDocument } = usePortalServices();
  const [copiedField, setCopiedField] = useState<'pix' | 'boleto' | null>(null);
  const [nfseNumber, setNfseNumber] = useState('');
  const [confirmingPaid, setConfirmingPaid] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setNfseNumber('');
    setConfirmDelete(false);
  }, [invoice?.id]);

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

  const handleDownloadFiscalNote = (inv: InvoiceRecord) => {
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

  const handleDownloadReceipt = (inv: InvoiceRecord) => {
    exportDocument(
      `Recibo_${inv.number}.txt`,
      [
        `Fatura: ${inv.number}`,
        `Período: ${inv.periodLabel}`,
        `Valor: ${formatCurrencyBRL(inv.amount)}`,
        `Situação: ${inv.status === 'paid' ? `Quitada em ${inv.paidAt ?? ''}` : inv.status}`,
        `Comprovante anexado: ${inv.receipt?.fileName ?? 'N/D'}`,
      ].join('\n'),
      'Comprovante de pagamento',
    );
  };

  const handleConfirmPayment = async () => {
    if (!invoice || confirmingPaid) return;
    setConfirmingPaid(true);
    try {
      await onConfirmPaid(invoice.id, nfseNumber.trim() || undefined);
      setNfseNumber('');
    } finally {
      setConfirmingPaid(false);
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
            {invoice.paidAt && (
              <span className="text-[12px] text-status-success font-medium">
                Pago em {formatDateFull(invoice.paidAt)}
              </span>
            )}
          </div>

          <div>
            <h3 className="text-[13px] font-semibold text-ink-strong mb-1">Descrição</h3>
            <p className="text-[14px] text-ink-primary leading-relaxed">{invoice.description}</p>
          </div>

          {invoice.status !== 'paid' && (
            <div className="space-y-3">
              <h3 className="text-[13px] font-semibold text-ink-strong">Dados para pagamento</h3>

              {invoice.paymentMethods.pixCode && (
                <div className="p-4 rounded-2xl bg-elevated/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-ink-secondary">Pix Copia e Cola</span>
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
                    <span className="text-[12px] font-medium text-ink-secondary">Linha digitável</span>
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
            </div>
          )}

          {/* Fiscal Note */}
          {invoice.fiscalNote && (
            <div className="p-4 rounded-2xl bg-elevated/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-ink-strong">
                  <Receipt className="w-4 h-4 text-accent" />
                  <span className="text-[14px] font-semibold">Nota Fiscal de Serviço</span>
                </div>
                {invoice.fiscalNote.status === 'issued' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownloadFiscalNote(invoice)}
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                  >
                    Baixar resumo NFS-e
                  </Button>
                ) : (
                  <span className="text-[12px] text-ink-secondary">Emissão após liquidação</span>
                )}
              </div>
              <p className="text-[12px] text-ink-secondary">
                {invoice.fiscalNote.number}
                {invoice.fiscalNote.issuedAt
                  ? ` · Emitida em ${formatDateFull(invoice.fiscalNote.issuedAt)}`
                  : ''}
              </p>
            </div>
          )}

          {/* Receipt Upload / Status */}
          <div className="space-y-3">
            <h3 className="text-[13px] font-semibold text-ink-strong">Comprovante de pagamento</h3>

            {invoice.receipt ? (
              <div className="p-4 rounded-2xl bg-elevated/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileCheck className="w-4 h-4 text-status-success shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink-strong truncate">
                      {invoice.receipt.fileName}
                    </p>
                    <p className="text-[12px] text-ink-secondary">
                      Enviado em {formatDateTime(invoice.receipt.uploadedAt)} ·{' '}
                      {invoice.receipt.verified ? 'Confirmado pelo financeiro' : 'Em conferência'}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDownloadReceipt(invoice)}
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                >
                  Resumo
                </Button>
              </div>
            ) : invoice.status !== 'paid' ? (
              canUploadReceipt ? (
                <FileDropzone
                  label="Anexar comprovante de pagamento"
                  allowedExtensions={['pdf', 'png', 'jpg', 'jpeg']}
                  maxSizeMb={10}
                  onFileAccepted={(file) => {
                    void onUploadReceipt(invoice.id, file.name);
                  }}
                />
              ) : (
                <RestrictedNotice description="Seu perfil pode visualizar faturas, mas o envio de comprovantes requer perfil Administrador ou Gestor Financeiro." />
              )
            ) : null}
          </div>

          {/* Settlement & Lifecycle Controls */}
          {invoice.status !== 'paid' && canUploadReceipt && (
            <div className="pt-4 border-t border-white/[0.08] space-y-4">
              <div className="p-4 rounded-2xl bg-elevated/60 space-y-3">
                <h3 className="text-[13px] font-semibold text-ink-strong">Baixar pagamento</h3>
                <TextInput
                  label="Número da NFS-e (opcional)"
                  value={nfseNumber}
                  onChange={(e) => setNfseNumber(e.target.value)}
                  placeholder="Ex.: NFS-e 2026/0412"
                />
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
