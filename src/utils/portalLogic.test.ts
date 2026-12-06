import test from 'node:test';
import assert from 'node:assert/strict';
import {
  maskCep,
  maskCpfOrCnpj,
  maskCurrencyBRL,
  maskDateBR,
  maskPhoneBR,
  parseCurrencyBRL,
} from './masks';
import {
  formatCurrencyBRL,
  formatDurationSeconds,
  formatFileSize,
  formatPercent,
  formatRelativeDate,
  getInitials,
} from './formatters';
import {
  validateCpfOrCnpj,
  validateDateRange,
  validateEmail,
  validateFileUpload,
  validatePhoneBR,
} from './validators';
import { assertPermission, hasPermission } from './permissions';
import {
  applyDeliverableAdjustmentRequest,
  applyDeliverableApproval,
  createRevisedVersion,
  isPublicationAtRisk,
} from './approvalWorkflow';
import { Deliverable } from '../types/portal';

test('masks format BR phone, CPF, CNPJ, CEP, date and currency correctly', () => {
  assert.equal(maskPhoneBR('11987654321'), '(11) 98765-4321');
  assert.equal(maskCpfOrCnpj('12345678901'), '123.456.789-01');
  assert.equal(maskCpfOrCnpj('12345678000199'), '12.345.678/0001-99');
  assert.equal(maskCep('01415000'), '01415-000');
  assert.equal(maskDateBR('06122026'), '06/12/2026');
  assert.equal(parseCurrencyBRL(maskCurrencyBRL('1250050')), 12500.5);
});

test('formatters output pt-BR currency, percent, duration, file size, initials and relative dates', () => {
  assert.match(formatCurrencyBRL(8400), /8\.400,00/);
  assert.equal(formatPercent(18.4, true, 1), '+18,4%');
  assert.equal(formatPercent(-4.2, true, 1), '-4,2%');
  assert.equal(formatDurationSeconds(83), '01:23');
  assert.equal(formatFileSize(2_500_000), '2,4 MB');
  assert.equal(getInitials('Helena Vasconcelos'), 'HV');
  assert.equal(
    formatRelativeDate('2026-12-04T12:00:00', new Date('2026-12-06T12:00:00')),
    'há 2 dias',
  );
});

test('validators return specific error messages for invalid inputs', () => {
  assert.equal(validateEmail('helena@verticearq.com.br').valid, true);
  assert.equal(validateEmail('helena@invalido').valid, false);
  assert.equal(validatePhoneBR('(11) 98888-1122').valid, true);
  assert.equal(validatePhoneBR('1198').valid, false);
  assert.equal(validateCpfOrCnpj('12.345.678/0001-99').valid, true);
  assert.equal(validateCpfOrCnpj('11111111111').valid, false);
  assert.equal(validateDateRange('2026-12-10', '2026-12-05').valid, false);
  assert.equal(validateFileUpload('comprovante.pdf', 500_000, ['pdf', 'png', 'jpg']).valid, true);
  assert.equal(validateFileUpload('script.exe', 1000, ['pdf', 'png', 'jpg']).valid, false);
});

test('RBAC permissions enforce access beyond UI buttons', () => {
  assert.equal(hasPermission('admin', 'approve_deliverable'), true);
  assert.equal(hasPermission('financial', 'approve_deliverable'), false);
  assert.equal(hasPermission('financial', 'view_financial'), true);
  assert.equal(hasPermission('approver', 'view_financial'), false);
  assert.equal(hasPermission('viewer', 'request_adjustment'), false);

  const check = assertPermission('viewer', 'approve_deliverable', 'aprovar materiais');
  assert.equal(check.allowed, false);
  assert.ok(check.reason?.includes('Visualizador'));
});

test('approval workflow enforces multi-approver consensus, adjustment validation, and revision linking', () => {
  const sample: Deliverable = {
    id: 'del-test',
    brandId: 'brand-1',
    projectId: 'proj-1',
    projectName: 'Projeto Teste',
    title: 'Carrossel Arquitetura',
    objective: 'Gerar leads qualificados',
    format: 'carousel',
    channel: 'Instagram',
    campaign: 'Q4',
    status: 'waiting_approval',
    reviewDeadline: '2026-12-08',
    currentVersion: 1,
    versions: [
      {
        versionNumber: 1,
        createdAt: '2026-12-05T10:00:00',
        createdBy: 'Marina (EAGLE)',
        changeSummary: 'Versão inicial',
        slides: [{ id: 's1', label: 'Capa', aspect: '4:3' }],
      },
    ],
    annotations: [],
    approvers: [
      { userId: 'u1', userName: 'Helena', roleLabel: 'Diretora', status: 'pending' },
      { userId: 'u2', userName: 'Rafael', roleLabel: 'Sócio', status: 'pending' },
    ],
  };

  // Unauthorized viewer cannot approve
  const denied = applyDeliverableApproval(
    sample,
    { id: 'u3', name: 'Visitante', role: 'viewer' },
    '2026-12-06T11:00:00',
  );
  assert.equal(denied.ok, false);

  // First approver approves -> still waiting_approval because second approver hasn't approved
  const firstPass = applyDeliverableApproval(
    sample,
    { id: 'u1', name: 'Helena', role: 'admin' },
    '2026-12-06T11:00:00',
  );
  assert.equal(firstPass.ok, true);
  assert.equal(firstPass.data?.status, 'waiting_approval');

  // Second approver approves -> now approved
  const secondPass = applyDeliverableApproval(
    firstPass.data!,
    { id: 'u2', name: 'Rafael', role: 'approver' },
    '2026-12-06T11:30:00',
  );
  assert.equal(secondPass.ok, true);
  assert.equal(secondPass.data?.status, 'approved');

  // Adjustment with short reason fails validation
  const badAdj = applyDeliverableAdjustmentRequest(
    sample,
    { id: 'u1', name: 'Helena', role: 'admin' },
    'Mudar cor',
    '2026-12-06T12:00:00',
  );
  assert.equal(badAdj.ok, false);

  // Valid adjustment + revision creation resets approvers and increments version
  const goodAdj = applyDeliverableAdjustmentRequest(
    sample,
    { id: 'u1', name: 'Helena', role: 'admin' },
    'Ajustar o contraste do título na lâmina 2 e suavizar a chamada final.',
    '2026-12-06T12:00:00',
  );
  assert.equal(goodAdj.ok, true);
  assert.equal(goodAdj.data?.status, 'adjustment_requested');

  const revised = createRevisedVersion(
    goodAdj.data!,
    'Contraste corrigido na lâmina 2 e CTA refinado',
    'Marina (EAGLE)',
    '2026-12-06T15:00:00',
  );
  assert.equal(revised.currentVersion, 2);
  assert.equal(revised.versions.length, 2);
  assert.equal(revised.status, 'waiting_approval');
  assert.equal(revised.approvers.every((a) => a.status === 'pending'), true);
});

test('calendar risk detection flags unapproved publications within 72h', () => {
  assert.equal(
    isPublicationAtRisk({ status: 'waiting_approval', date: '2026-12-08' }, '2026-12-06'),
    true,
  );
  assert.equal(
    isPublicationAtRisk({ status: 'approved', date: '2026-12-07' }, '2026-12-06'),
    false,
  );
  assert.equal(
    isPublicationAtRisk({ status: 'waiting_approval', date: '2026-12-18' }, '2026-12-06'),
    false,
  );
});
