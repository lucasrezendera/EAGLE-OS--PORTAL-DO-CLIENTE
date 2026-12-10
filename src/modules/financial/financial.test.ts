import assert from 'node:assert/strict';
import test from 'node:test';
import type { ClientUser, InvoiceRecord } from '../../shared/types/domain';
import { validateStorageFile } from '../../app/supabase/mediaUtils';
import { uploadReceiptRule } from './rules';
import {
  buildInvoicePdfFileName,
  buildReceiptPdfFileName,
  generateInvoicePdf,
  generateReceiptPdf,
} from './services/financialPdfGenerator';
import {
  getPaymentProvider,
  listPaymentGateways,
  manualPaymentProvider,
} from './services/paymentProvider';

const SAMPLE_INVOICE: InvoiceRecord = {
  id: 'inv_001',
  brandId: 'vertice',
  number: 'FAT-202612-001',
  projectName: 'Gestão de Mídia & Criativos',
  period: '2026-12',
  periodLabel: 'Dez 2026',
  description: 'Fee mensal de performance e produção de criativos.',
  installmentLabel: 'Mensalidade',
  amount: 8500,
  dueDate: '2026-12-20',
  status: 'open',
  paymentMethods: {
    pixCode: '00020126580014BR.GOV.BCB.PIX0136eagle-digital-house',
    boletoLine: '23793.38128 60000.000003 00000.000400 1 99990000850000',
    bankInstructions: 'Transferência ou Pix conforme dados bancários cadastrados.',
  },
};

const FINANCIAL_USER: ClientUser = {
  id: 'u_fin_1',
  name: 'Mariana Financeiro',
  email: 'mariana@vertice.com.br',
  phone: '(11) 99999-0000',
  role: 'financial',
  roleLabel: 'Gestor financeiro',
  brandIds: ['vertice'],
  twoFactorEnabled: false,
  status: 'active',
};

test('generateInvoicePdf produces a valid PDF 1.4 binary with xref and EOF', () => {
  const bytes = generateInvoicePdf({
    invoice: SAMPLE_INVOICE,
    brandName: 'Vértice Arquitetura',
    generatedAtLabel: '09/12/2026',
  });

  assert.ok(bytes instanceof Uint8Array);
  assert.ok(bytes.byteLength > 1200, `Expected PDF > 1200 bytes, got ${bytes.byteLength}`);

  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'), 'PDF must start with %PDF-1.4');
  assert.ok(text.includes('/Type /Catalog'), 'PDF must contain Catalog');
  assert.ok(text.includes('xref\n'), 'PDF must contain xref table');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'PDF must end with %%EOF');
});

test('generateReceiptPdf produces a valid PDF 1.4 binary for paid invoice', () => {
  const paidInvoice: InvoiceRecord = {
    ...SAMPLE_INVOICE,
    status: 'paid',
    paidAt: '2026-12-10',
    receipt: {
      fileName: 'comprovante_pix.pdf',
      uploadedAt: '2026-12-10T10:30:00Z',
      verified: true,
      storagePath: 'portal-brand-files:brands/vertice/receipts/comp.pdf',
    },
    fiscalNote: {
      number: 'NFS-e 2026/0412',
      issuedAt: '2026-12-10',
      accessKey: 'NFSE20260412',
      status: 'issued',
    },
  };

  const bytes = generateReceiptPdf({
    invoice: paidInvoice,
    brandName: 'Vértice Arquitetura',
    generatedAtLabel: '10/12/2026',
  });

  assert.ok(bytes instanceof Uint8Array);
  assert.ok(bytes.byteLength > 1200);
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
});

test('financial PDF file name builders normalize special characters', () => {
  assert.equal(buildInvoicePdfFileName('FAT-2026/12 #01'), 'Fatura_FAT-2026_12_01.pdf');
  assert.equal(buildReceiptPdfFileName('FAT-2026/12 #01'), 'Recibo_FAT-2026_12_01.pdf');
});

test('ManualPaymentProvider reproduces manual charge creation and status mapping', async () => {
  const charge = await manualPaymentProvider.createCharge({
    brandId: 'vertice',
    invoiceNumber: 'FAT-202612-001',
    amount: 8500,
    dueDate: '2026-12-20',
    description: 'Fee mensal',
    customerName: 'Vértice',
    method: 'pix_and_boleto',
    manualPixCode: 'pix-123',
    manualBoletoLine: 'boleto-456',
  });

  assert.equal(charge.provider, 'manual');
  assert.equal(charge.status, 'pending');
  assert.equal(charge.pixCode, 'pix-123');
  assert.equal(charge.boletoLine, 'boleto-456');

  const statusRes = await manualPaymentProvider.getStatus({ invoice: SAMPLE_INVOICE });
  assert.equal(statusRes.provider, 'manual');
  assert.equal(statusRes.status, 'pending');

  assert.equal(getPaymentProvider('manual').id, 'manual');
  assert.throws(() => getPaymentProvider('asaas'), /não está configurado/);
  assert.ok(listPaymentGateways().some((g) => g.id === 'manual' && g.configured));
});

test('uploadReceiptRule attaches storage metadata with awaiting_confirmation and verified=false', () => {
  const res = uploadReceiptRule({
    invoice: SAMPLE_INVOICE,
    fileName: 'comprovante.pdf',
    actor: FINANCIAL_USER,
    activeBrandId: 'vertice',
    timestamp: '2026-12-09T14:00:00Z',
    storagePath: 'portal-brand-files:brands/vertice/receipts/123_comprovante.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 51200,
    notes: 'Pago via Pix CNPJ',
  });

  assert.equal(res.ok, true);
  assert.equal(res.updated?.status, 'awaiting_confirmation');
  assert.equal(res.updated?.receipt?.verified, false);
  assert.equal(
    res.updated?.receipt?.storagePath,
    'portal-brand-files:brands/vertice/receipts/123_comprovante.pdf',
  );
  assert.equal(res.updated?.receipt?.notes, 'Pago via Pix CNPJ');
});

test('validateStorageFile accepts XML files for NFS-e upload', () => {
  const xmlValidation = validateStorageFile(
    { name: 'nfse_2026_0412.xml', type: 'application/xml', size: 4096 },
    ['document'],
  );
  assert.equal(xmlValidation.valid, true);
  if (xmlValidation.valid) {
    assert.equal(xmlValidation.kind, 'document');
  }
});
