import React, { useState, useMemo } from 'react';
import {
  Copy,
  Download,
  FileCheck,
  FileText,
  HelpCircle,
  Receipt,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { InvoiceRecord } from '../../types/portal';
import {
  EmptyState,
  MetricSummary,
  RestrictedNotice,
  StatusLabel,
  Surface,
} from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { FileDropzone, Select, SegmentedControl } from '../../components/ui/Input';
import { SideDrawer } from '../../components/ui/Overlay';
import {
  formatCurrencyBRL,
  formatDateFull,
  formatDateShort,
  formatDateTime,
  formatFileSize,
} from '../../utils/formatters';
import { copyTextToClipboard, downloadTextArtifact } from '../../utils/collections';
import { hasPermission } from '../../utils/permissions';
import { validateFileUpload } from '../../utils/validators';

export function FinancialPage() {
  const {
    activeBrand,
    currentUser,
    invoices,
    contracts,
    uploadInvoiceReceipt,
    createConversationRequest,
    navigateTo,
    pushToast,
  } = usePortal();

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [periodFilter, setPeriodFilter] = useState<string>('all');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | undefined>();

  const canViewFinancial = hasPermission(currentUser.role, 'view_financial');
  const canUploadReceipt = hasPermission(currentUser.role, 'upload_receipt');

  const periods = useMemo(
    () => Array.from(new Set(invoices.map((i) => i.period))),
    [invoices],
  );

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (periodFilter !== 'all' && inv.period !== periodFilter) return false;
      if (statusFilter === 'pending') return inv.status !== 'paid';
      if (statusFilter === 'paid') return inv.status === 'paid';
      return true;
    });
  }, [invoices, statusFilter, periodFilter]);

  const selectedInvoice: InvoiceRecord | null = useMemo(
    () => invoices.find((i) => i.id === selectedInvoiceId) ?? null,
    [invoices, selectedInvoiceId],
  );

  if (!canViewFinancial) {
    return (
      <RestrictedNotice
        title="Acesso financeiro restrito ao seu perfil"
        description="Apenas usuários com permissão de Administrador ou Gestor financeiro podem consultar faturas, comprovantes, notas fiscais e contratos."
        actionLabel="Ver permissões da conta"
        onAction={() => navigateTo('settings')}
      />
    );
  }

  const totalOpen = invoices
    .filter((i) => i.status === 'open' || i.status === 'overdue' || i.status === 'awaiting_confirmation')
    .reduce((acc, i) => acc + i.amount, 0);
  const totalUpcoming = invoices
    .filter((i) => i.status === 'upcoming')
    .reduce((acc, i) => acc + i.amount, 0);
  const totalPaid = invoices
    .filter((i) => i.status === 'paid')
    .reduce((acc, i) => acc + i.amount, 0);
  const issuedNotesCount = invoices.filter((i) => i.fiscalNote?.status === 'issued').length;

  const handleCopy = async (label: string, text: string) => {
    await copyTextToClipboard(text);
    pushToast({ tone: 'success', title: `${label} copiado`, description: 'Pronto para colar no seu banco.' });
  };

  const handleDownloadFiscalNote = (inv: InvoiceRecord) => {
    if (!inv.fiscalNote || inv.fiscalNote.status !== 'issued') return;
    const content = [
      `NOTA FISCAL DE SERVIÇOS ELETRÔNICA (NFS-e) — DEMONSTRATIVA`,
      `Número: ${inv.fiscalNote.number}`,
      `Emissão: ${formatDateFull(inv.fiscalNote.issuedAt)}`,
      `Chave de acesso: ${inv.fiscalNote.accessKey}`,
      `Prestador: EAGLE Digital House Ltda · CNPJ 29.440.112/0001-40`,
      `Tomador: ${activeBrand.name} · CNPJ ${activeBrand.cnpj}`,
      `Fatura vinculada: ${inv.number}`,
      `Discriminação: ${inv.description}`,
      `Valor líquido: ${formatCurrencyBRL(inv.amount)}`,
    ].join('\n');

    downloadTextArtifact(`${inv.fiscalNote.number.replace(/[^a-zA-Z0-9]+/g, '_')}.txt`, content);
    pushToast({
      tone: 'success',
      title: `Nota fiscal ${inv.fiscalNote.number} baixada`,
      description: 'Documento fiscal salvo no seu dispositivo.',
    });
  };

  const handleUploadReceipt = (invId: string, file: { name: string; size: number }) => {
    const validation = validateFileUpload(file.name, file.size, ['pdf', 'png', 'jpg', 'jpeg'], 10);
    if (!validation.valid) {
      setUploadError(validation.message);
      return;
    }
    setUploadError(undefined);
    uploadInvoiceReceipt(invId, file.name);
  };

  const handleOpenBillingQuestion = (inv: InvoiceRecord) => {
    createConversationRequest({
      title: `Dúvida sobre cobrança — ${inv.number} (${inv.periodLabel})`,
      category: 'general',
      text: `Olá equipe financeira da EAGLE, gostaria de esclarecer uma dúvida referente à fatura ${inv.number} no valor de ${formatCurrencyBRL(inv.amount)}.`,
    });
    setSelectedInvoiceId(null);
    navigateTo('conversations');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[26px] font-semibold text-[#F2F4F7]">Financeiro e notas fiscais</h1>
        <p className="text-[14px] text-[#A3AEBA] mt-1">
          Acompanhe faturas, comprovantes de pagamento, notas fiscais (NFS-e) e contratos aprovados.
        </p>
      </div>

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricSummary
          featured
          label="Em aberto / conferência"
          value={formatCurrencyBRL(totalOpen)}
          helper={`${invoices.filter((i) => i.status !== 'paid' && i.status !== 'upcoming').length} fatura(s) pendente(s)`}
        />
        <MetricSummary
          label="Próximos vencimentos"
          value={formatCurrencyBRL(totalUpcoming)}
          helper="Parcelas programadas no mês"
        />
        <MetricSummary
          label="Pagamentos realizados"
          value={formatCurrencyBRL(totalPaid)}
          helper="Histórico quitado no trimestre"
        />
        <MetricSummary
          label="Notas fiscais emitidas"
          value={String(issuedNotesCount)}
          helper="Disponíveis para consulta e download"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Filtrar faturas por status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'Todas as faturas', count: invoices.length },
            { value: 'pending', label: 'Em aberto e próximas', count: invoices.filter((i) => i.status !== 'paid').length },
            { value: 'paid', label: 'Pagas', count: invoices.filter((i) => i.status === 'paid').length },
          ]}
        />
        <Select
          aria-label="Filtrar por competência"
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          options={[
            { value: 'all', label: 'Todos os períodos' },
            ...periods.map((p) => ({ value: p, label: `Competência ${p}` })),
          ]}
        />
      </div>

      {/* Invoices Table clearly separating Fatura, Comprovante, and Nota Fiscal */}
      <DataTable<InvoiceRecord>
        rows={filtered}
        getRowKey={(inv) => inv.id}
        onRowClick={(inv) => {
          setUploadError(undefined);
          setSelectedInvoiceId(inv.id);
        }}
        emptySlot={
          <EmptyState
            icon={<Receipt className="w-5 h-5" />}
            title="Nenhuma fatura neste filtro"
            description="Limpe os filtros para visualizar todo o histórico financeiro da sua empresa."
            actionLabel="Mostrar todas"
            onAction={() => {
              setStatusFilter('all');
              setPeriodFilter('all');
            }}
          />
        }
        columns={[
          {
            key: 'invoice',
            header: 'Fatura / Serviço',
            render: (inv) => (
              <div>
                <p className="font-semibold text-[#F2F4F7]">
                  {inv.number} · {inv.periodLabel}
                </p>
                <p className="text-[12px] text-[#A3AEBA] truncate max-w-xs">
                  {inv.projectName} · {inv.installmentLabel}
                </p>
              </div>
            ),
          },
          {
            key: 'dueDate',
            header: 'Vencimento',
            render: (inv) => (
              <span className="tabular-nums text-[#E6E9ED]">{formatDateShort(inv.dueDate)}</span>
            ),
          },
          {
            key: 'status',
            header: 'Situação da fatura',
            render: (inv) => <StatusLabel status={inv.status} />,
          },
          {
            key: 'receipt',
            header: 'Comprovante',
            render: (inv) =>
              inv.receipt ? (
                <span className="text-[12px] text-[#E6E9ED] inline-flex items-center gap-1.5">
                  {inv.receipt.verified ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  <span>{inv.receipt.verified ? 'Confirmado' : 'Em conferência'}</span>
                </span>
              ) : (
                <span className="text-[12px] text-[#A3AEBA]">Não enviado</span>
              ),
          },
          {
            key: 'nfse',
            header: 'Nota fiscal (NFS-e)',
            render: (inv) =>
              inv.fiscalNote?.status === 'issued' ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownloadFiscalNote(inv);
                  }}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#9FDCE6] hover:text-[#C9EEF5]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{inv.fiscalNote.number}</span>
                </button>
              ) : (
                <span className="text-[12px] text-[#A3AEBA]">Após liquidação</span>
              ),
          },
          {
            key: 'amount',
            header: 'Valor',
            align: 'right',
            render: (inv) => (
              <span className="font-semibold text-[#F2F4F7]">{formatCurrencyBRL(inv.amount)}</span>
            ),
          },
        ]}
      />

      {/* Contracts & Approved Proposals */}
      <section className="space-y-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#F2F4F7]">
            Contratos e propostas aprovadas
          </h2>
          <p className="text-[13px] text-[#A3AEBA]">
            Documentos comerciais vigentes vinculados a {activeBrand.name}
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {contracts.map((ctr) => (
            <Surface key={ctr.id} className="p-5 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[12px] text-[#9FDCE6] font-medium">{ctr.type}</p>
                <p className="text-[15px] font-semibold text-[#F2F4F7] mt-0.5">{ctr.title}</p>
                <p className="text-[12px] text-[#A3AEBA] mt-1 tabular-nums">
                  Assinado em {formatDateFull(ctr.signedAt)} · Vigência até {formatDateFull(ctr.validUntil)} ·{' '}
                  {formatCurrencyBRL(ctr.monthlyValue)}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={() => {
                  downloadTextArtifact(
                    `${ctr.title.replace(/[^a-zA-Z0-9]+/g, '_')}.txt`,
                    `DOCUMENTO COMERCIAL DEMONSTRATIVO\n${ctr.title}\nCliente: ${activeBrand.name}\nValor: ${formatCurrencyBRL(ctr.monthlyValue)}`,
                  );
                  pushToast({ tone: 'success', title: 'Contrato baixado', description: formatFileSize(ctr.fileSizeBytes) });
                }}
              >
                Baixar
              </Button>
            </Surface>
          ))}
        </div>
      </section>

      {/* Invoice Detail Side Drawer */}
      <SideDrawer
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoiceId(null)}
        title={selectedInvoice ? `${selectedInvoice.number} · ${selectedInvoice.periodLabel}` : ''}
        subtitle={selectedInvoice?.projectName}
      >
        {selectedInvoice && (
          <div className="space-y-6">
            {/* Value & Status */}
            <div className="p-5 rounded-[18px] bg-[#1C2129] border border-white/[0.08] flex items-center justify-between gap-4">
              <div>
                <StatusLabel status={selectedInvoice.status} />
                <p className="text-[28px] font-semibold text-[#F2F4F7] tabular-nums mt-1">
                  {formatCurrencyBRL(selectedInvoice.amount)}
                </p>
                <p className="text-[12px] text-[#A3AEBA] mt-0.5 tabular-nums">
                  Vencimento: {formatDateFull(selectedInvoice.dueDate)} · {selectedInvoice.installmentLabel}
                </p>
              </div>
            </div>

            {/* Service Description */}
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-semibold text-[#F2F4F7]">Discriminação dos serviços</h3>
              <p className="text-[14px] text-[#A3AEBA] leading-relaxed">
                {selectedInvoice.description}
              </p>
            </div>

            {/* 1. Payment Instructions */}
            {selectedInvoice.status !== 'paid' && (
              <div className="p-4 rounded-[16px] bg-[#1C2129]/70 border border-white/[0.06] space-y-3">
                <h3 className="text-[14px] font-semibold text-[#F2F4F7]">
                  1. Formas e instruções de pagamento (Fatura)
                </h3>
                <div className="space-y-2 text-[13px]">
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] bg-[#0F1115]/70">
                    <span className="truncate font-mono text-[12px] text-[#E6E9ED]">
                      Pix Copia e Cola: {selectedInvoice.paymentMethods.pixCode.slice(0, 38)}...
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Copy className="w-3.5 h-3.5" />}
                      onClick={() => handleCopy('Código Pix', selectedInvoice.paymentMethods.pixCode)}
                    >
                      Copiar Pix
                    </Button>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] bg-[#0F1115]/70">
                    <span className="truncate font-mono text-[12px] text-[#E6E9ED]">
                      Boleto: {selectedInvoice.paymentMethods.boletoLine}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Copy className="w-3.5 h-3.5" />}
                      onClick={() => handleCopy('Linha digitável', selectedInvoice.paymentMethods.boletoLine)}
                    >
                      Copiar
                    </Button>
                  </div>
                  <p className="text-[12px] text-[#A3AEBA] pt-1">
                    {selectedInvoice.paymentMethods.bankInstructions}
                  </p>
                </div>
              </div>
            )}

            {/* 2. Payment Receipt Section */}
            <div className="p-4 rounded-[16px] bg-[#1C2129]/70 border border-white/[0.06] space-y-3">
              <h3 className="text-[14px] font-semibold text-[#F2F4F7] flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-[#9FDCE6]" />
                <span>2. Comprovante de pagamento / Recibo</span>
              </h3>

              {selectedInvoice.receipt ? (
                <div className="p-3.5 rounded-[12px] bg-[#0F1115]/60 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#F2F4F7] truncate">
                      {selectedInvoice.receipt.fileName}
                    </p>
                    <p className="text-[12px] text-[#A3AEBA] tabular-nums">
                      Enviado em {formatDateTime(selectedInvoice.receipt.uploadedAt)} ·{' '}
                      {selectedInvoice.receipt.verified
                        ? 'Confirmado pela EAGLE'
                        : 'Aguardando confirmação bancária'}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      downloadTextArtifact(
                        selectedInvoice.receipt!.fileName,
                        `COMPROVANTE REGISTRADO NO PORTAL EAGLE OS\nFatura: ${selectedInvoice.number}`,
                      );
                      pushToast({ tone: 'success', title: 'Recibo baixado' });
                    }}
                  >
                    Baixar
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <FileDropzone
                    label="Anexar comprovante de transferência ou Pix"
                    acceptHint="PDF, PNG ou JPG até 10 MB · Atualiza status para Aguardando confirmação"
                    disabled={!canUploadReceipt}
                    error={uploadError}
                    onFileSelected={(file) => handleUploadReceipt(selectedInvoice.id, file)}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canUploadReceipt}
                    onClick={() =>
                      handleUploadReceipt(selectedInvoice.id, {
                        name: `Comprovante_Pix_${selectedInvoice.number}.pdf`,
                        size: 245_000,
                      })
                    }
                  >
                    Simular envio de comprovante PDF
                  </Button>
                </div>
              )}
            </div>

            {/* 3. Fiscal Note (NFS-e) Section */}
            <div className="p-4 rounded-[16px] bg-[#1C2129]/70 border border-white/[0.06] space-y-3">
              <h3 className="text-[14px] font-semibold text-[#F2F4F7] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#9FDCE6]" />
                <span>3. Nota fiscal de serviços (NFS-e)</span>
              </h3>
              {selectedInvoice.fiscalNote?.status === 'issued' ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-[13px]">
                    <p className="font-semibold text-[#F2F4F7]">{selectedInvoice.fiscalNote.number}</p>
                    <p className="text-[12px] text-[#A3AEBA] tabular-nums">
                      Emitida em {formatDateFull(selectedInvoice.fiscalNote.issuedAt)}
                    </p>
                    <p className="text-[11px] font-mono text-[#A3AEBA]/80 mt-0.5 truncate max-w-xs">
                      Chave: {selectedInvoice.fiscalNote.accessKey}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                    onClick={() => handleDownloadFiscalNote(selectedInvoice)}
                  >
                    Baixar NFS-e
                  </Button>
                </div>
              ) : (
                <p className="text-[13px] text-[#A3AEBA]">
                  A nota fiscal desta parcela será emitida automaticamente após a liquidação ou na data de competência acordada.
                </p>
              )}
            </div>

            {/* Dispute / Billing Question Shortcut */}
            <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-3">
              <span className="text-[13px] text-[#A3AEBA]">Alguma dúvida sobre esta cobrança?</span>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<HelpCircle className="w-3.5 h-3.5" />}
                onClick={() => handleOpenBillingQuestion(selectedInvoice)}
              >
                Esclarecer dúvida
              </Button>
            </div>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
