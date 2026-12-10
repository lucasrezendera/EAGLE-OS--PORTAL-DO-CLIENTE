import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestPortalState as createInitialDemoState } from '../../shared/testing/portalFixtures';
import { searchPortalRecords } from './rules';

test('global search hides invoices, NFS-e, and contracts from roles without view_financial', () => {
  const state = createInitialDemoState();
  const admin = state.users.find((u) => u.role === 'admin')!;
  const approver = state.users.find((u) => u.role === 'approver')!;
  const viewer = state.users.find((u) => u.role === 'viewer')!;
  const financial = state.users.find((u) => u.role === 'financial')!;

  const adminInvoiceHits = searchPortalRecords(state, admin, 'brand-vertice', 'FAT-2026');
  const financialInvoiceHits = searchPortalRecords(state, financial, 'brand-vertice', 'FAT-2026');
  const approverInvoiceHits = searchPortalRecords(state, approver, 'brand-vertice', 'FAT-2026');
  const viewerInvoiceHits = searchPortalRecords(state, viewer, 'brand-vertice', 'FAT-2026');

  assert.ok(adminInvoiceHits.some((h) => h.section === 'financial'));
  assert.ok(financialInvoiceHits.some((h) => h.section === 'financial'));
  assert.equal(approverInvoiceHits.length, 0);
  assert.equal(viewerInvoiceHits.length, 0);

  // Contracts must also be omitted for non-financial roles
  const approverContractHits = searchPortalRecords(state, approver, 'brand-vertice', 'Contrato');
  assert.equal(
    approverContractHits.some((h) => h.typeLabel === 'Contrato' || h.section === 'financial'),
    false,
  );
});

test('global search respects brand boundaries and rejects unauthorized brand queries', () => {
  const state = createInitialDemoState();
  const rafael = state.users.find((u) => u.id === 'user-rafael')!; // Only brand-vertice

  const unauthorizedBrandHits = searchPortalRecords(state, rafael, 'brand-kora', 'Sérum');
  assert.equal(unauthorizedBrandHits.length, 0);

  const authorizedHits = searchPortalRecords(state, rafael, 'brand-vertice', 'Casa Brisa');
  assert.ok(authorizedHits.length > 0);
});
