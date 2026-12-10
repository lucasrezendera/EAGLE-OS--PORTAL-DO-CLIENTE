import test from 'node:test';
import assert from 'node:assert/strict';
import { TEST_DELIVERABLES as DEMO_DELIVERABLES, TEST_USERS as DEMO_USERS } from '../../shared/testing/portalFixtures';
import {
  approveDeliverableRule,
  countDeliverablesByActionState,
  createRevisedVersionRule,
  requestAdjustmentRule,
} from './rules';

test('countDeliverablesByActionState separates client waiting_approval from agency adjustment_requested', () => {
  const verticeDeliverables = DEMO_DELIVERABLES.filter((d) => d.brandId === 'brand-vertice');
  const counts = countDeliverablesByActionState(verticeDeliverables);

  assert.equal(counts.waitingApproval, 2);
  assert.equal(counts.inAgencyAdjustment, 1);
  assert.equal(counts.approvedOrScheduledOrPublished, 2);
  assert.equal(counts.total, 5);
});

test('approveDeliverableRule rejects stale expectedVersion and cross-brand access', () => {
  const deliverable = structuredClone(DEMO_DELIVERABLES[0]); // currentVersion = 2, brand-vertice
  const helena = DEMO_USERS[0]; // admin, both brands

  const stale = approveDeliverableRule({
    deliverable,
    actor: helena,
    activeBrandId: 'brand-vertice',
    expectedVersion: 1,
    timestamp: '2026-12-06T12:00:00Z',
  });
  assert.equal(stale.ok, false);
  assert.match(stale.error ?? '', /v1.*v2/i);

  const wrongBrandContext = approveDeliverableRule({
    deliverable,
    actor: helena,
    activeBrandId: 'brand-kora',
    expectedVersion: 2,
    timestamp: '2026-12-06T12:00:00Z',
  });
  assert.equal(wrongBrandContext.ok, false);
  assert.match(wrongBrandContext.error ?? '', /outra marca/i);
});

test('approveDeliverableRule identifies approvers strictly by userId, never by display name', () => {
  const deliverable = structuredClone(DEMO_DELIVERABLES[0]); // approvers: user-rafael (approved), user-helena (pending)
  const namesakeApprover = {
    ...DEMO_USERS[0],
    id: 'user-helena-clone',
    name: 'Helena Vasconcelos', // Same display name, different userId!
  };

  const res = approveDeliverableRule({
    deliverable,
    actor: namesakeApprover,
    activeBrandId: 'brand-vertice',
    expectedVersion: 2,
    timestamp: '2026-12-06T12:00:00Z',
  });

  assert.equal(res.ok, true);
  // Original user-helena must still be pending, so deliverable is NOT fully approved!
  assert.equal(res.fullyApproved, false);
  assert.equal(res.updated?.status, 'waiting_approval');
  const originalHelena = res.updated?.approvers.find((a) => a.userId === 'user-helena');
  assert.equal(originalHelena?.status, 'pending');
});

test('createRevisedVersionRule preserves previous version decisions in decisionHistory before resetting current approvers', () => {
  const deliverable = structuredClone(DEMO_DELIVERABLES[0]); // v2 has Rafael approved + v1 history
  const helena = DEMO_USERS[0];

  const adjusted = requestAdjustmentRule({
    deliverable,
    actor: helena,
    activeBrandId: 'brand-vertice',
    expectedVersion: 2,
    feedbackText: 'Ajustar contraste do título na lâmina 1 para maior legibilidade.',
    timestamp: '2026-12-06T13:00:00Z',
  });
  assert.equal(adjusted.ok, true);

  const v3 = createRevisedVersionRule(
    adjusted.updated!,
    'Contraste ajustado na lâmina 1.',
    'Camila Salles (EAGLE)',
    '2026-12-06T15:00:00Z',
  );

  assert.equal(v3.currentVersion, 3);
  assert.equal(v3.status, 'waiting_approval');
  assert.ok(v3.approvers.every((ap) => ap.status === 'pending'));

  // Prior decisions from v1 and v2 MUST remain intact in decisionHistory
  assert.ok(
    v3.decisionHistory.some(
      (d) => d.userId === 'user-rafael' && d.versionNumber === 2 && d.status === 'approved',
    ),
  );
  assert.ok(
    v3.decisionHistory.some(
      (d) =>
        d.userId === 'user-helena' &&
        d.versionNumber === 2 &&
        d.status === 'adjustment_requested',
    ),
  );
});

test('viewer role cannot approve or request adjustments', () => {
  const deliverable = structuredClone(DEMO_DELIVERABLES[0]);
  const viewer = DEMO_USERS[3];

  const approveRes = approveDeliverableRule({
    deliverable,
    actor: viewer,
    activeBrandId: 'brand-vertice',
    expectedVersion: 2,
    timestamp: '2026-12-06T12:00:00Z',
  });
  assert.equal(approveRes.ok, false);

  const adjRes = requestAdjustmentRule({
    deliverable,
    actor: viewer,
    activeBrandId: 'brand-vertice',
    expectedVersion: 2,
    feedbackText: 'Alterar cor da fonte para mais contraste.',
    timestamp: '2026-12-06T12:00:00Z',
  });
  assert.equal(adjRes.ok, false);
});

test('multi-approver quorum keeps status waiting_approval until all required approvers approve', () => {
  const deliverable = structuredClone(DEMO_DELIVERABLES[0]);
  const rafael = DEMO_USERS[1]; // approver
  const helena = DEMO_USERS[0]; // admin (approver)

  // Reset both approvers to pending on v2
  deliverable.status = 'waiting_approval';
  deliverable.approvers = [
    {
      userId: rafael.id,
      userName: rafael.name,
      roleLabel: rafael.roleLabel,
      status: 'pending',
    },
    {
      userId: helena.id,
      userName: helena.name,
      roleLabel: helena.roleLabel,
      status: 'pending',
    },
  ];

  // First approver approves -> partial approval
  const first = approveDeliverableRule({
    deliverable,
    actor: rafael,
    activeBrandId: 'brand-vertice',
    expectedVersion: 2,
    note: 'Texto validado.',
    timestamp: '2026-12-06T12:00:00Z',
  });
  assert.equal(first.ok, true);
  assert.equal(first.fullyApproved, false);
  assert.equal(first.updated?.status, 'waiting_approval');

  // Second approver approves -> full approval
  const second = approveDeliverableRule({
    deliverable: first.updated!,
    actor: helena,
    activeBrandId: 'brand-vertice',
    expectedVersion: 2,
    note: 'Aprovado final.',
    timestamp: '2026-12-06T12:05:00Z',
  });
  assert.equal(second.ok, true);
  assert.equal(second.fullyApproved, true);
  assert.equal(second.updated?.status, 'approved');
  assert.ok(second.updated?.approvers.every((ap) => ap.status === 'approved'));
});

test('requestAdjustmentRule enforces minimum feedback length and updates approvers + decisionHistory', () => {
  const deliverable = structuredClone(DEMO_DELIVERABLES[0]);
  const helena = DEMO_USERS[0];

  const tooShort = requestAdjustmentRule({
    deliverable,
    actor: helena,
    activeBrandId: 'brand-vertice',
    expectedVersion: 2,
    feedbackText: 'curto',
    timestamp: '2026-12-06T12:10:00Z',
  });
  assert.equal(tooShort.ok, false);
  assert.match(tooShort.error ?? '', /10 caracteres/i);

  const valid = requestAdjustmentRule({
    deliverable,
    actor: helena,
    activeBrandId: 'brand-vertice',
    expectedVersion: 2,
    feedbackText: 'Ajustar espaçamento do logo no rodapé da lâmina.',
    timestamp: '2026-12-06T12:15:00Z',
    slideIndex: 0,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.updated?.status, 'adjustment_requested');
  const helenaEntry = valid.updated?.approvers.find((ap) => ap.userId === helena.id);
  assert.equal(helenaEntry?.status, 'adjustment_requested');
  assert.ok(
    valid.updated?.decisionHistory.some(
      (d) =>
        d.userId === helena.id &&
        d.versionNumber === 2 &&
        d.status === 'adjustment_requested' &&
        d.note === 'Ajustar espaçamento do logo no rodapé da lâmina.',
    ),
  );
});
