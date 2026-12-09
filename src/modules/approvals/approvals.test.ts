import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_DELIVERABLES, DEMO_USERS } from '../../demo/demoData';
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
