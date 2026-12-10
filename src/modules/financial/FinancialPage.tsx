import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSignature,
  FileText,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import type { ContractDocument, InvoiceRecord } from '../../shared/types/domain';
import { formatCurrencyBRL, formatDateFull, formatDateShort } from '../../shared/formatters';
import {
  Button,
  DataTable,
  EmptyState,
  RestrictedNotice,
  SegmentedControl,
  Select,
  StatusIndicator,
  Surface,
  type TableColumn,
} from '../../shared/ui';
import {
  useFinancialModule,
  useNavigation,
  usePortalServices,
  useProjectsModule,
  useSession,
  useToast,
} from '../../app/providers';
import { getSignedStorageUrl } from '../../app/supabase/storageService';
import {
  createOnlineCharge,
  fetchBrandPaymentConfig,
  type BrandPaymentConfig,
} from '../../app/supabase/repository/financial';
import { computeFinancialSummary } from './rules';
import { getInvoiceStatusDescriptor } from './status';
import { FinancialSummary } from './components/FinancialSummary';
import { InvoiceDetailDrawer } from './components/InvoiceDetailDrawer';
import { NewInvoiceModal } from './components/NewInvoiceModal';
import { NewContractModal } from './components/NewContractModal';

type InvoiceFilter = 'all' | 'open' | 'paid';

export function FinancialPage() {
  const { activeBrand } = useSession();
  const { pushToast } = useToast();
  const { clock, exportDocument } = usePortalServices();
  const { projects } = useProjectsModule();
  const {
    canViewFinancial,
    canUploadReceipt,
    canManageBilling,
    invoices,
    contracts,
    hasMoreInvoices,
    loadingMoreInvoices,
    loadMoreInvoices,
    createInvoice,
    uploadReceipt,
    confirmInvoicePaid,
    attachFiscalNote,
    deleteInvoice,
    createContract,
    deleteContract,
  } = useFinancialModule();
  const { focusedItemId, clearFocusedItem } = useNavigation();

  const [statusFilter, setStatusFilter] = useState<InvoiceFilter>('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newInvoiceOpen, setNewInvoiceOpen] = useState(false);
  const [newContractOpen, setNewContractOpen] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<BrandPaymentConfig | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!activeBrand?.id) {
      setPaymentConfig(null);
      return;
    }
    void fetchBrandPaymentConfig(activeBrand.id)
      .then((cfg) => {
        if (!cancelled) setPaymentConfig(cfg);
      })
      .catch(() => {
        if (!cancelled) setPaymentConfig(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBrand?.id]);

  useEffect(() => {
    if (focusedItemId && invoices.some((inv) => inv.id === focusedItemId)) {
      setSelectedId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, invoices, clearFocusedItem]);

  const summary = useMemo(() => computeFinancialSummary(invoices), [invoices]);

  const periods = useMemo(
    () => Array.from(new Set(invoices.map((i) => i.periodLabel))),
    [invoices],
  );

  const openOnlyCount = useMemo(
    () => invoices.filter((i) => i.status === 'open' || i.status === 'overdue').length,
    [invoices],
  );
  const upcomingAmount = useMemo(
    () => invoices.filter((i) => i.status === 'upcoming').reduce((s, i) => s + i.amount, 0),
    [invoices],
  );
  const nfseCount = useMemo(
    () => invoices.filter((i) => i.fiscalNote?.status === 'issued').length,
    [invoices],
  );

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (statusFilter === 'open' && inv.status === 'paid') return false;
      if (statusFilter === 'paid' && inv.status !== 'paid') return false;
      if (periodFilter !== 'all' && inv.periodLabel !== periodFilter) return false;
      return true;
    });
  }, [invoices, statusFilter, periodFilter]);

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === selectedId) ?? null,
    [invoices, selectedId],
  );

  if (!canViewFinancial) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
            Financeiro
          </h1>
        </div>
        <RestrictedNotice
          title="Área financeira restrita ao seu perfil"
          description="Apenas usuários com perfil Administrador da conta ou Gestor financeiro podem consultar faturas, notas fiscais e contratos."
        />
      </div>
    );
  }

  const todayIso = clock.todayIso();

  const handleDownloadNfse = async (inv: InvoiceRecord) => {
    const targetPath = inv.fiscalNote?.pdfStoragePath ?? inv.fiscalNote?.xmlStoragePath;
    if (targetPath) {
      const url = await getSignedStorageUrl(targetPath);
      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
        return;
      }
      pushToast({
        tone: 'error',
        title: 'Não foi possível abrir a NFS-e',
        description: 'Tente novamente em instantes.',
      });
      return;
    }

    exportDocument(
      `${(inv.fiscalNote?.number ?? inv.number).replace(/\W+/g, '_')}.txt`,
      [
        `Fatura: ${inv.number}`,
        `NFS-e: ${inv.fiscalNote?.number ?? 'Emitida'}`,
        `Serviço: ${inv.projectName}`,
        `Competência: ${inv.periodLabel}`,
        `Valor: ${formatCurrencyBRL(inv.amount)}`,
      ].join('\n'),
      'Nota Fiscal de Serviços Eletrônica',
    );
  };

  const handleDownloadContract = async (contract: ContractDocument) => {
    if (contract.storagePath) {
      const url = await getSignedStorageUrl(contract.storagePath);
      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
        return;
      }
      pushToast({
        tone: 'error',
        title: 'Não foi possível abrir o contrato',
        description: 'Tente novamente em instantes.',
      });
      return;
    }

    exportDocument(
      `Contrato_${contract.id}.txt`,
      [
        `Documento: ${contract.title}`,
        `Tipo: ${contract.type}`,
        `Assinado em: ${formatDateFull(contract.signedAt)}`,
        `Vigência até: ${formatDateFull(contract.validUntil)}`,
        `Valor referência: ${formatCurrencyBRL(contract.monthlyValue)}`,
      ].join('\n'),
      'Contrato comercial',
    );
  };

  const columns: TableColumn<InvoiceRecord>[] = [
    {
      key: 'number',
      label: 'Fatura',
      sortable: true,
      sortValue: (row) => row.number,
      render: (row) => (
        <div>
          <p className="font-medium text-ink-strong">
            {row.number} · {row.periodLabel}
          </p>
          <p className="text-[12px] text-ink-secondary mt-0.5">{row.projectName}</p>
        </div>
      ),
    },
    {
      key: 'dueDate',
      label: 'Vencimento',
      sortable: true,
      sortValue: (row) => row.dueDate,
      render: (row) => (
        <span className="tabular-nums text-ink-primary">{formatDateShort(row.dueDate)}</span>
      ),
    },
    {
      key: 'status',
      label: 'Situação',
      render: (row) => <StatusIndicator descriptor={getInvoiceStatusDescriptor(row.status)} />,
    },
    {
      key: 'receipt',
      label: 'Comprovante',
      render: (row) =>
        row.status === 'paid' ? (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-status-success">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Confirmado</span>
          </span>
        ) : row.receipt?.fileName ? (
          <span className="text-[12.5px] text-accent">Em conferência</span>
        ) : (
          <span className="text-ink-secondary">—</span>
        ),
    },
    {
      key: 'nfse',
      label: 'NFS-e',
      render: (row) => {
        if (row.fiscalNote?.status !== 'issued') {
          return <span className="text-[12.5px] text-ink-secondary">Após liquidação</span>;
        }
        const nfseLabel = row.fiscalNote.number;
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDownloadNfse(row);
            }}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-accent hover:underline cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{nfseLabel}</span>
          </button>
        );
      },
    },
    {
      key: 'amount',
      label: 'Valor',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.amount,
      render: (row) => (
        <span className="font-medium text-ink-strong tabular-nums">
          {formatCurrencyBRL(row.amount)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
          Financeiro
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Filtrar faturas"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'Todas', count: invoices.length },
              {
                value: 'open',
                label: 'Em aberto',
                count: invoices.filter((i) => i.status !== 'paid').length,
              },
              { value: 'paid', label: 'Pagas', count: summary.paidCount },
            ]}
          />
          <Select
            aria-label="Filtrar por período"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Períodos' },
              ...periods.map((p) => ({ value: p, label: p })),
            ]}
            className="w-36"
          />
          {canManageBilling && (
            <Button
              size="sm"
              onClick={() => setNewInvoiceOpen(true)}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Nova cobrança
            </Button>
          )}
        </div>
      </div>

      <FinancialSummary
        metrics={summary}
        openCount={openOnlyCount}
        upcomingAmount={upcomingAmount}
        nfseCount={nfseCount}
      />

      <Surface padding="none" className="overflow-hidden">
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(row) => row.id}
          onRowClick={(row) => setSelectedId(row.id)}
          caption="Faturas e notas fiscais"
          pageSize={6}
          emptyState={
            <div className="p-6">
              <EmptyState
                icon={<Receipt className="w-5 h-5" />}
                title="Nenhuma fatura encontrada"
                description={
                  invoices.length === 0
                    ? `Lance a primeira fatura da conta ${activeBrand.name} para controlar vencimentos e comprovantes.`
                    : 'Ajuste os filtros acima para visualizar outros períodos.'
                }
                actionLabel={invoices.length === 0 && canManageBilling ? 'Nova cobrança' : undefined}
                onAction={invoices.length === 0 && canManageBilling ? () => setNewInvoiceOpen(true) : undefined}
              />
            </div>
          }
        />
        {hasMoreInvoices && (
          <div className="flex justify-center pt-4">
            <button
              type="button"
              disabled={loadingMoreInvoices}
              onClick={loadMoreInvoices}
              className="h-9 px-5 rounded-full bg-elevated hover:bg-surface border border-white/[0.08] text-[13px] font-medium text-ink-secondary hover:text-ink-strong transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loadingMoreInvoices ? 'Carregando...' : 'Carregar mais faturas'}
            </button>
          </div>
        )}
      </Surface>

      {/* Contratos vigentes */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[16px] font-normal text-ink-strong inline-flex items-center gap-2">
            <FileText className="w-4 h-4 text-accent" />
            <span>Contratos vigentes</span>
          </h2>
          {canManageBilling && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setNewContractOpen(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Novo contrato
            </Button>
          )}
        </div>

        {contracts.length === 0 ? (
          <Surface padding="lg">
            <EmptyState
              icon={<FileSignature className="w-5 h-5" />}
              title="Nenhum contrato registrado"
              description="Cadastre o contrato principal ou aditivos de escopo para manter a vigência sempre acessível."
              actionLabel={canManageBilling ? 'Registrar contrato' : undefined}
              onAction={canManageBilling ? () => setNewContractOpen(true) : undefined}
            />
          </Surface>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {contracts.map((contract) => (
              <Surface
                key={contract.id}
                padding="md"
                className="flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-elevated text-accent flex items-center justify-center shrink-0">
                    <FileSignature className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-ink-strong truncate">
                      {contract.title}
                    </p>
                    <p className="text-[12px] text-ink-secondary mt-1 truncate">
                      {contract.type} · Até {formatDateFull(contract.validUntil)} ·{' '}
                      {formatCurrencyBRL(contract.monthlyValue)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleDownloadContract(contract)}
                    className="h-9 px-4 rounded-full border border-white/[0.1] hover:border-accent/45 bg-elevated/60 hover:bg-elevated text-[12.5px] text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{contract.storagePath ? 'Visualizar PDF' : 'Baixar'}</span>
                  </button>
                  {canManageBilling && (
                    <button
                      type="button"
                      onClick={() => void deleteContract(contract.id)}
                      aria-label={`Remover contrato ${contract.title}`}
                      title="Remover contrato"
                      className="w-9 h-9 rounded-full border border-white/[0.08] hover:border-status-danger/45 hover:bg-status-danger/10 text-ink-secondary hover:text-status-danger inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </Surface>
            ))}
          </div>
        )}
      </div>

      <InvoiceDetailDrawer
        invoice={selectedInvoice}
        brandName={activeBrand.name}
        onClose={() => setSelectedId(null)}
        canUploadReceipt={canUploadReceipt}
        canManageBilling={canManageBilling}
        paymentConfig={paymentConfig}
        onGenerateCharge={(invoiceId, method) => createOnlineCharge({ invoiceId, method })}
        onUploadReceipt={uploadReceipt}
        onConfirmPaid={confirmInvoicePaid}
        onAttachFiscalNote={attachFiscalNote}
        onDeleteInvoice={deleteInvoice}
      />

      <NewInvoiceModal
        open={newInvoiceOpen}
        brandName={activeBrand.name}
        projects={projects}
        defaultPeriod={todayIso.slice(0, 7)}
        defaultDueDate={todayIso}
        onClose={() => setNewInvoiceOpen(false)}
        onSubmit={createInvoice}
      />

      <NewContractModal
        open={newContractOpen}
        brandName={activeBrand.name}
        todayIso={todayIso}
        onClose={() => setNewContractOpen(false)}
        onSubmit={createContract}
      />
    </div>
  );
}
