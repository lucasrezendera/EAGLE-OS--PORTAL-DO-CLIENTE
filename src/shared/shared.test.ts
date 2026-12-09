import test from 'node:test';
import assert from 'node:assert/strict';
import { maskCpfOrCnpj, maskCurrencyBRL, maskPhoneBR, parseCurrencyBRL } from './masks';
import { validateCpfOrCnpj, validateEmail, validateFileUpload, validatePhoneBR } from './validators';
import { formatCurrencyBRL, formatRelativeDate } from './formatters';
import { copyTextToClipboard } from './utils/clipboard';
import { buildScopedDraftKey } from './utils/drafts';

test('masks and validators format and validate Brazilian inputs accurately', () => {
  assert.equal(maskPhoneBR('11984126700'), '(11) 98412-6700');
  assert.equal(maskCpfOrCnpj('34812904000118'), '34.812.904/0001-18');
  assert.equal(parseCurrencyBRL(maskCurrencyBRL('1280000')), 12800);

  assert.equal(validateEmail('helena@verticearq.com.br').valid, true);
  assert.equal(validateEmail('invalido').valid, false);
  assert.equal(validatePhoneBR('(11) 98412-6700').valid, true);
  assert.equal(validateCpfOrCnpj('11111111111').valid, false);
  assert.equal(validateFileUpload('comprovante.pdf', 1024 * 500, ['pdf', 'png']).valid, true);
  assert.equal(validateFileUpload('virus.exe', 1024, ['pdf', 'png']).valid, false);
});

test('formatters use explicit injected referenceDate without fixed demo defaults', () => {
  assert.match(formatCurrencyBRL(12800), /12\.800,00/);
  const ref = new Date('2027-03-10T12:00:00');
  assert.equal(formatRelativeDate('2027-03-10T10:00:00', ref), 'há 2h');
  assert.equal(formatRelativeDate('2027-03-09T12:00:00', ref), 'ontem');
});

test('copyTextToClipboard reports actual failure instead of faking success', async () => {
  const success = await copyTextToClipboard('pix-123', async () => {});
  assert.equal(success.ok, true);

  const failure = await copyTextToClipboard('pix-123', async () => {
    throw new Error('Clipboard permission denied');
  });
  assert.equal(failure.ok, false);
  assert.ok(failure.error);
});

test('buildScopedDraftKey isolates drafts by user, brand, entity, and version', () => {
  const k1 = buildScopedDraftKey({
    userId: 'user-helena',
    brandId: 'brand-vertice',
    scope: 'approval_feedback',
    entityId: 'del-1',
    version: 1,
  });
  const k2 = buildScopedDraftKey({
    userId: 'user-helena',
    brandId: 'brand-vertice',
    scope: 'approval_feedback',
    entityId: 'del-1',
    version: 2,
  });
  const k3 = buildScopedDraftKey({
    userId: 'user-rafael',
    brandId: 'brand-vertice',
    scope: 'approval_feedback',
    entityId: 'del-1',
    version: 1,
  });
  const k4 = buildScopedDraftKey({
    userId: 'user-helena',
    brandId: 'brand-kora',
    scope: 'approval_feedback',
    entityId: 'del-1',
    version: 1,
  });

  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k1, k4);
});
