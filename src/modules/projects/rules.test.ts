import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestPortalState as createInitialDemoState } from '../../shared/testing/portalFixtures';
import { computeProjectSummary, markRequirementSentRule } from './rules';

test('computeProjectSummary accurately counts completed stages, client requirements, and waiting deliverables', () => {
  const state = createInitialDemoState();
  const project = state.projects.find((p) => p.id === 'proj-reposicionamento');
  assert.ok(project, 'Expected proj-reposicionamento in demo state');

  const relatedDeliverables = state.deliverables.filter((d) => d.projectId === project.id);
  const summary = computeProjectSummary(project, relatedDeliverables);

  assert.equal(summary.completedStages, 2);
  assert.equal(summary.totalStages, 4);
  assert.equal(summary.pendingRequirementsCount, 2);
  assert.equal(summary.waitingApprovalCount, 2);
  assert.equal(summary.totalClientPendingCount, 4);
  assert.equal(summary.currentStage?.id, 'st-3');
});

test('markRequirementSentRule marks requirement received and appends project history entry', () => {
  const state = createInitialDemoState();
  const project = state.projects.find((p) => p.id === 'proj-reposicionamento')!;
  const actor = state.users.find((u) => u.id === 'user-helena')!;

  const result = markRequirementSentRule({
    project,
    requirementId: 'req-2',
    actor,
    activeBrandId: project.brandId,
    timestamp: '2026-12-06T11:00:00',
  });

  assert.equal(result.ok, true);
  assert.ok(result.updated);
  const req = result.updated.clientRequirements.find((r) => r.id === 'req-2');
  assert.equal(req?.status, 'received');
  assert.equal(result.updated.history.length, project.history.length + 1);
  assert.match(result.updated.history[0].summary, /Confirmar depoimento/);
});
