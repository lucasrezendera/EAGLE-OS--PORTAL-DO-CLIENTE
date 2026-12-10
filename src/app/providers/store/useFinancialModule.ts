import { useCallback } from 'react';
import type { ContractDocument, InvoiceRecord } from '../../../shared/types/domain';
import { hasPermission } from '../../../modules/clients/permissions';
import { getPaymentProvider } from '../../../modules/financial/services/paymentProvider';
import {
  createContractRecord,
  createInvoiceRecord,
  createNotificationRecord,
  deleteContractRecord,
  deleteInvoiceRecord,
  updateInvoiceRecord,
} from '../../supabase/portalRepository';
import { deleteStorageObject, uploadBrandFile } from '../../supabase/storageService';
import { useToast } from '../ToastProvider';
import { useInternalStore } from './PortalStoreContext';

export function useFinancialModule() {
  const {
    invoices,
    contracts,
    currentUser,
    activeBrand,
    services,
    isSystemAdmin,
    hasMoreCollection,
    loadingMoreCollection,
    loadMoreCollection,
  } = useInternalStore();
  const { pushToast } = useToast();

  const canViewFinancial = hasPermission(currentUser.role, 'view_financial');
  const canUploadReceipt = hasPermission(currentUser.role, 'upload_receipt');
  const canManageBilling = isSystemAdmin;

  const createInvoice = useCallback(
    async (input: {
      number: string;
      projectName: string;
      period: string;
      periodLabel: string;
      description: string;
      installmentLabel: string;
      amount: number;
      dueDate: string;
      pixCode?: string;
      boletoBarcode?: string;
    }) => {
      if (!activeBrand.id || !canManageBilling) {
        return { ok: false, error: 'Apenas operadores da agência podem lançar faturas.' };
      }
      if (!input.number.trim() || !input.description.trim() || input.amount <= 0) {
        return { ok: false, error: 'Preencha número, descrição e valor válido.' };
      }

      try {
        const provider = getPaymentProvider('manual');
        const charge = await provider.createCharge({
          brandId: activeBrand.id,
          invoiceNumber: input.number.trim(),
          amount: input.amount,
          dueDate: input.dueDate,
          description: input.description.trim(),
          customerName: activeBrand.name,
          method: 'pix_and_boleto',
          manualPixCode: input.pixCode?.trim() || '',
          manualBoletoLine: input.boletoBarcode?.trim() || '',
        });

        const created = await createInvoiceRecord(activeBrand.id, currentUser.id, {
          number: input.number.trim(),
          projectName: input.projectName.trim() || activeBrand.name,
          period: input.period || services.clock.todayIso().slice(0, 7),
          periodLabel: input.periodLabel.trim() || input.period,
          description: input.description.trim(),
          installmentLabel: input.installmentLabel.trim() || 'Parcela única',
          amount: input.amount,
          dueDate: input.dueDate,
          status: 'open',
          paymentMethods: {
            pixCode: charge.pixCode,
            boletoLine: charge.boletoLine,
            bankInstructions: charge.bankInstructions,
          },
          paymentGateway: {
            provider: charge.provider,
            externalId: charge.externalId,
            status: charge.status,
            boletoUrl: charge.boletoUrl,
            pixQrCode: charge.pixQrCode,
            updatedAt: charge.createdAt,
          },
        });
        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'financial',
          title: `Nova cobrança: ${created.number}`,
          description: `${created.description} · Vencimento ${created.dueDate}`,
          read: false,
          requiresAction: true,
          groupKey: `inv-${created.id}`,
          targetSection: 'financial',
          targetItemId: created.id,
        }).catch(() => {});
        pushToast({ tone: 'success', title: `Fatura ${created.number} lançada` });
        return { ok: true, invoice: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao criar fatura.';
        pushToast({ tone: 'error', title: 'Erro ao lançar fatura', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand, canManageBilling, currentUser.id, services.clock, pushToast],
  );

  const uploadReceipt = useCallback(
    async (invoiceId: string, fileOrName: File | string, notes?: string) => {
      if (!activeBrand.id || !canUploadReceipt) {
        return { ok: false, error: 'Sem permissão para enviar comprovante.' };
      }
      const isFile = typeof fileOrName !== 'string';
      const fileName = isFile ? fileOrName.name : fileOrName;
      if (!fileName.trim()) return { ok: false, error: 'Selecione um arquivo válido.' };
      try {
        let storagePath: string | undefined;
        let mimeType: string | undefined;
        let sizeBytes: number | undefined;

        if (isFile) {
          const uploaded = await uploadBrandFile({
            brandId: activeBrand.id,
            file: fileOrName,
            scope: 'receipts',
            uploadedBy: currentUser.id,
            allowedKinds: ['pdf', 'image'],
          });
          storagePath = uploaded.storagePath;
          mimeType = uploaded.contentType;
          sizeBytes = uploaded.sizeBytes;
        }

        await updateInvoiceRecord(activeBrand.id, invoiceId, {
          status: 'awaiting_confirmation',
          receipt: {
            fileName: fileName.trim(),
            uploadedAt: services.clock.now().toISOString(),
            verified: false,
            ...(storagePath ? { storagePath } : {}),
            ...(mimeType ? { mimeType } : {}),
            ...(sizeBytes !== undefined ? { sizeBytes } : {}),
            ...(notes?.trim() ? { notes: notes.trim() } : {}),
          },
        });
        pushToast({
          tone: 'success',
          title: 'Pagamento informado',
          description: 'Comprovante enviado. Fatura marcada como aguardando confirmação.',
        });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao enviar comprovante.';
        pushToast({ tone: 'error', title: 'Erro ao anexar comprovante', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, canUploadReceipt, currentUser.id, services.clock, pushToast],
  );

  const buildFiscalNotePayload = useCallback(
    async (
      existing: InvoiceRecord['fiscalNote'],
      input: {
        number?: string;
        accessKey?: string;
        pdfFile?: File;
        xmlFile?: File;
      },
      issuedAtIso: string,
    ): Promise<InvoiceRecord['fiscalNote'] | undefined> => {
      const cleanNumber = input.number?.trim() || existing?.number || '';
      if (!cleanNumber && !input.pdfFile && !input.xmlFile) {
        return existing;
      }

      let pdfStoragePath = existing?.pdfStoragePath;
      let pdfFileName = existing?.pdfFileName;
      let xmlStoragePath = existing?.xmlStoragePath;
      let xmlFileName = existing?.xmlFileName;

      if (input.pdfFile) {
        const uploadedPdf = await uploadBrandFile({
          brandId: activeBrand.id,
          file: input.pdfFile,
          scope: 'fiscal-notes',
          uploadedBy: currentUser.id,
          allowedKinds: ['pdf'],
        });
        pdfStoragePath = uploadedPdf.storagePath;
        pdfFileName = input.pdfFile.name;
      }

      if (input.xmlFile) {
        const uploadedXml = await uploadBrandFile({
          brandId: activeBrand.id,
          file: input.xmlFile,
          scope: 'fiscal-notes',
          uploadedBy: currentUser.id,
          allowedKinds: ['document'],
        });
        xmlStoragePath = uploadedXml.storagePath;
        xmlFileName = input.xmlFile.name;
      }

      const finalNumber = cleanNumber || 'NFS-e emitida';
      const finalAccessKey =
        input.accessKey?.trim() ||
        existing?.accessKey ||
        `NFSE-${finalNumber.replace(/\W+/g, '').toUpperCase()}`;

      return {
        number: finalNumber,
        issuedAt: existing?.issuedAt || issuedAtIso,
        accessKey: finalAccessKey,
        status: 'issued',
        ...(pdfStoragePath ? { pdfStoragePath } : {}),
        ...(pdfFileName ? { pdfFileName } : {}),
        ...(xmlStoragePath ? { xmlStoragePath } : {}),
        ...(xmlFileName ? { xmlFileName } : {}),
      };
    },
    [activeBrand.id, currentUser.id],
  );

  const confirmInvoicePaid = useCallback(
    async (
      invoiceId: string,
      fiscalNoteInput?:
        | string
        | { number?: string; accessKey?: string; pdfFile?: File; xmlFile?: File },
    ) => {
      if (!activeBrand.id || !canManageBilling) return { ok: false };
      const nowIso = services.clock.todayIso();
      const target = invoices.find((inv) => inv.id === invoiceId);
      const nfInput =
        typeof fiscalNoteInput === 'string'
          ? { number: fiscalNoteInput }
          : fiscalNoteInput;
      try {
        const fiscalNote = nfInput
          ? await buildFiscalNotePayload(target?.fiscalNote, nfInput, nowIso)
          : target?.fiscalNote;
        const verifiedReceipt = target?.receipt
          ? { ...target.receipt, verified: true }
          : undefined;
        await updateInvoiceRecord(activeBrand.id, invoiceId, {
          status: 'paid',
          paidAt: nowIso,
          ...(verifiedReceipt ? { receipt: verifiedReceipt } : {}),
          ...(fiscalNote ? { fiscalNote } : {}),
          ...(target?.paymentGateway
            ? {
                paymentGateway: {
                  ...target.paymentGateway,
                  status: 'paid',
                  updatedAt: services.clock.now().toISOString(),
                },
              }
            : {}),
        });
        pushToast({ tone: 'success', title: 'Pagamento confirmado e baixado' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao confirmar pagamento',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, canManageBilling, invoices, buildFiscalNotePayload, services.clock, pushToast],
  );

  const attachFiscalNote = useCallback(
    async (
      invoiceId: string,
      input: { number?: string; accessKey?: string; pdfFile?: File; xmlFile?: File },
    ) => {
      if (!activeBrand.id || !canManageBilling) return { ok: false };
      const nowIso = services.clock.todayIso();
      const target = invoices.find((inv) => inv.id === invoiceId);
      try {
        const fiscalNote = await buildFiscalNotePayload(target?.fiscalNote, input, nowIso);
        if (!fiscalNote) {
          return { ok: false, error: 'Informe o número ou anexe o arquivo da NFS-e.' };
        }
        await updateInvoiceRecord(activeBrand.id, invoiceId, { fiscalNote });
        pushToast({ tone: 'success', title: 'NFS-e salva na fatura' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar NFS-e.';
        pushToast({ tone: 'error', title: 'Erro ao anexar NFS-e', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, canManageBilling, invoices, buildFiscalNotePayload, services.clock, pushToast],
  );

  const deleteInvoice = useCallback(
    async (invoiceId: string) => {
      if (!activeBrand.id || !canManageBilling) return { ok: false };
      try {
        await deleteInvoiceRecord(activeBrand.id, invoiceId);
        pushToast({ tone: 'info', title: 'Fatura removida' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível excluir a fatura',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, canManageBilling, pushToast],
  );

  const createContract = useCallback(
    async (input: Omit<ContractDocument, 'id' | 'brandId'> & { file?: File }) => {
      if (!activeBrand.id || !canManageBilling) {
        return { ok: false, error: 'Apenas operadores da agência podem cadastrar contratos.' };
      }
      if (!input.title.trim()) return { ok: false, error: 'Informe o título do contrato.' };
      try {
        let storagePath = input.storagePath;
        let fileName = input.fileName;
        let mimeType = input.mimeType;
        let fileSizeBytes = input.fileSizeBytes;

        if (input.file) {
          const uploaded = await uploadBrandFile({
            brandId: activeBrand.id,
            file: input.file,
            scope: 'contracts',
            uploadedBy: currentUser.id,
            allowedKinds: ['pdf'],
          });
          storagePath = uploaded.storagePath;
          fileName = input.file.name;
          mimeType = uploaded.contentType;
          fileSizeBytes = uploaded.sizeBytes;
        }

        const created = await createContractRecord(activeBrand.id, currentUser.id, {
          title: input.title,
          type: input.type,
          signedAt: input.signedAt,
          validUntil: input.validUntil,
          monthlyValue: input.monthlyValue,
          fileSizeBytes,
          ...(fileName ? { fileName } : {}),
          ...(mimeType ? { mimeType } : {}),
          ...(storagePath ? { storagePath } : {}),
        });
        pushToast({ tone: 'success', title: `Contrato "${created.title}" registrado` });
        return { ok: true, contract: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao cadastrar contrato.';
        pushToast({ tone: 'error', title: 'Erro ao salvar contrato', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, canManageBilling, currentUser.id, pushToast],
  );

  const deleteContract = useCallback(
    async (contractId: string) => {
      if (!activeBrand.id || !canManageBilling) return { ok: false };
      const target = contracts.find((c) => c.id === contractId);
      try {
        await deleteContractRecord(activeBrand.id, contractId);
        if (target?.storagePath) {
          await deleteStorageObject(target.storagePath);
        }
        pushToast({ tone: 'info', title: 'Contrato removido' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao remover contrato',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, canManageBilling, contracts, pushToast],
  );

  return {
    canViewFinancial,
    canUploadReceipt,
    canManageBilling,
    invoices,
    contracts,
    hasMoreInvoices: hasMoreCollection('invoices'),
    loadingMoreInvoices: loadingMoreCollection('invoices'),
    loadMoreInvoices: () => loadMoreCollection('invoices'),
    createInvoice,
    uploadReceipt,
    confirmInvoicePaid,
    attachFiscalNote,
    deleteInvoice,
    createContract,
    deleteContract,
  };
}
