import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFloatingPosition, estimateWidthFromClass } from './floatingPosition';

test('opens downward by default when ample space exists below trigger', () => {
  const pos = computeFloatingPosition({
    trigger: { top: 100, left: 200, right: 420, bottom: 140, width: 220, height: 40 },
    viewport: { width: 1440, height: 900 },
    menuWidth: 220,
    preferredHeight: 280,
    matchTriggerWidth: true,
  });

  assert.equal(pos.placement, 'bottom');
  assert.equal(pos.top, 148);
  assert.equal(pos.left, 200);
  assert.equal(pos.width, 220);
  assert.equal(pos.maxHeight, 280);
});

test('flips upward when near bottom of viewport and more room exists above', () => {
  const pos = computeFloatingPosition({
    trigger: { top: 790, left: 300, right: 540, bottom: 830, width: 240, height: 40 },
    viewport: { width: 1440, height: 900 },
    menuWidth: 240,
    preferredHeight: 280,
    matchTriggerWidth: true,
  });

  assert.equal(pos.placement, 'top');
  assert.equal(pos.bottom, 900 - 790 + 8);
  assert.equal(pos.top, undefined);
  assert.equal(pos.maxHeight, 280);
});

test('clamps right-aligned menu inside viewport on narrow screens', () => {
  const pos = computeFloatingPosition({
    trigger: { top: 20, left: 40, right: 80, bottom: 60, width: 40, height: 40 },
    viewport: { width: 390, height: 844 },
    menuWidth: 288,
    preferredHeight: 320,
    align: 'right',
  });

  assert.equal(pos.placement, 'bottom');
  assert.equal(pos.left, 10);
  assert.equal(pos.width, 288);
});

test('clamps left-aligned menu that would overflow right edge of viewport', () => {
  const pos = computeFloatingPosition({
    trigger: { top: 100, left: 1320, right: 1420, bottom: 132, width: 100, height: 32 },
    viewport: { width: 1440, height: 900 },
    menuWidth: 240,
    preferredHeight: 260,
    align: 'left',
    matchTriggerWidth: true,
    minWidth: 200,
  });

  assert.equal(pos.width, 200);
  assert.equal(pos.left, 1440 - 200 - 10);
});

test('caps maxHeight to fit constrained mobile viewport space', () => {
  const pos = computeFloatingPosition({
    trigger: { top: 220, left: 20, right: 370, bottom: 260, width: 350, height: 40 },
    viewport: { width: 390, height: 460 },
    menuWidth: 350,
    preferredHeight: 320,
    matchTriggerWidth: true,
  });

  assert.equal(pos.placement, 'top');
  assert.equal(pos.maxHeight, 220 - 8 - 10);
});

test('estimates width from Tailwind width utilities cleanly', () => {
  assert.equal(estimateWidthFromClass('w-64'), 256);
  assert.equal(estimateWidthFromClass('w-72'), 288);
  assert.equal(estimateWidthFromClass('w-[300px]'), 300);
  assert.equal(estimateWidthFromClass(undefined, 240), 240);
});
