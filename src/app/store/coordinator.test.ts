import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoClock, createInitialDemoState } from '../../demo';
import {
  coordinateApproveDeliverable,
  coordinateUploadReceipt,
} from './portalCoordinator';

test('coordinateApproveDeliverable synchronizes calendar, files archive (via clock), and notifications atomically', () => {
  const initial = createInitialDemoState();
  const helena = initial.users.find((u) => u.id === 'user-helena')!;
  const clock = createDemoClock('2027-01-15T14:30:00');

  // del-carrossel-casa-brisa has Rafael already approved and Helena pending on v2
  const res = coordinateApproveDeliverable(initial, {
    deliverableId: 'del-carrossel-casa-brisa',
    expectedVersion: 2,
    note: 'Aprovado para publicação',
    actor: helena,
    activeBrandId: 'brand-vertice',
    clock,
  });

  assert.equal(res.ok, true);
  const updatedDel = res.state.deliverables.find((d) => d.id === 'del-carrossel-casa-brisa')!;
  assert.equal(updatedDel.status, 'approved');

  // Linked calendar item was waiting_approval -> advances to approved
  const linkedCal = res.state.calendar.find((c) => c.deliverableId === 'del-carrossel-casa-brisa')!;
  assert.equal(linkedCal.status, 'approved');

  // Archived file uses injected clock period ('2027-01'), never hardcoded '2026-12'
  const archived = res.state.files.find(
    (f) => f.id === 'file-approved-del-carrossel-casa-brisa-v2',
  );
  assert.ok(archived);
  assert.equal(archived.period, '2027-01');
  assert.equal(archived.updatedAt, '2027-01-15');

  // Notification prepended
  assert.equal(res.state.notifications.length, initial.notifications.length + 1);
});

test('coordinateApproveDeliverable does NOT downgrade an already scheduled calendar publication', () => {
  const initial = createInitialDemoState();
  // Force cal-4 to already be scheduled while deliverable is still waiting_approval
  initial.calendar = initial.calendar.map((c) =>
    c.deliverableId === 'del-carrossel-casa-brisa' ? { ...c, status: 'scheduled' } : c,
  );
  const helena = initial.users.find((u) => u.id === 'user-helena')!;
  const clock = createDemoClock('2026-12-06T12:00:00');

  const res = coordinateApproveDeliverable(initial, {
    deliverableId: 'del-carrossel-casa-brisa',
    expectedVersion: 2,
    actor: helena,
    activeBrandId: 'brand-vertice',
    clock,
  });

  assert.equal(res.ok, true);
  const linkedCal = res.state.calendar.find((c) => c.deliverableId === 'del-carrossel-casa-brisa')!;
  assert.equal(linkedCal.status, 'scheduled');
});

test('coordinateUploadReceipt enforces both RBAC and active brand ownership', () => {
  const initial = createInitialDemoState();
  const approver = initial.users.find((u) => u.role === 'approver')!;
  const financial = initial.users.find((u) => u.role === 'financial')!;
  const clock = createDemoClock();

  const deniedRole = coordinateUploadReceipt(initial, {
    invoiceId: 'inv-2026-12',
    fileName: 'comprovante.pdf',
    actor: approver,
    activeBrandId: 'brand-vertice',
    clock,
  });
  assert.equal(deniedRole.ok, false);

  const deniedCrossBrand = coordinateUploadReceipt(initial, {
    invoiceId: 'inv-2026-12', // belongs to brand-vertice
    fileName: 'comprovante.pdf',
    actor: financial,
    activeBrandId: 'brand-kora',
    clock,
  });
  assert.equal(deniedCrossBrand.ok, false);

  const allowed = coordinateUploadReceipt(initial, {
    invoiceId: 'inv-2026-12',
    fileName: 'comprovante_dez.pdf',
    actor: financial,
    activeBrandId: 'brand-vertice',
    clock,
  });
  assert.equal(allowed.ok, true);
  const updatedInv = allowed.state.invoices.find((i) => i.id === 'inv-2026-12')!;
  assert.equal(updatedInv.status, 'awaiting_confirmation');
  assert.equal(updatedInv.receipt?.fileName, 'comprovante_dez.pdf');
});
