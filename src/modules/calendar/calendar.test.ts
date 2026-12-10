import test from 'node:test';
import assert from 'node:assert/strict';
import { TEST_CALENDAR as DEMO_CALENDAR, TEST_USERS as DEMO_USERS } from '../../shared/testing/portalFixtures';
import {
  buildCalendarMonth,
  buildCurrentWeekDates,
  isPublicationAtRisk,
  requestRescheduleRule,
  syncPublicationStatusFromDeliverable,
} from './rules';

test('isPublicationAtRisk evaluates dynamically against injected referenceDate', () => {
  const waitingPub = DEMO_CALENDAR.find((c) => c.id === 'cal-4')!; // 2026-12-09, waiting_approval
  assert.equal(isPublicationAtRisk(waitingPub, new Date('2026-12-07T12:00:00')), true);
  assert.equal(isPublicationAtRisk(waitingPub, new Date('2026-12-01T12:00:00')), false);

  const scheduledPub = DEMO_CALENDAR.find((c) => c.id === 'cal-2')!; // scheduled
  assert.equal(isPublicationAtRisk(scheduledPub, new Date('2026-12-08T12:00:00')), false);
});

test('syncPublicationStatusFromDeliverable NEVER downgrades scheduled or published items to approved', () => {
  const scheduledPub = structuredClone(DEMO_CALENDAR.find((c) => c.id === 'cal-2')!);
  const publishedPub = structuredClone(DEMO_CALENDAR.find((c) => c.id === 'cal-1')!);
  const waitingPub = structuredClone(DEMO_CALENDAR.find((c) => c.id === 'cal-4')!);

  assert.equal(syncPublicationStatusFromDeliverable(scheduledPub, 'approved').status, 'scheduled');
  assert.equal(syncPublicationStatusFromDeliverable(publishedPub, 'approved').status, 'published');
  assert.equal(syncPublicationStatusFromDeliverable(waitingPub, 'approved').status, 'approved');
});

test('requestRescheduleRule enforces RBAC and brand access', () => {
  const pub = structuredClone(DEMO_CALENDAR.find((c) => c.id === 'cal-4')!); // brand-vertice
  const financialUser = DEMO_USERS[2];
  const adminUser = DEMO_USERS[0];

  const deniedRole = requestRescheduleRule({
    publication: pub,
    actor: financialUser,
    activeBrandId: 'brand-vertice',
    requestedDate: '2026-12-14',
    requestedTime: '17:00',
    reason: 'Alinhar com evento do cliente.',
  });
  assert.equal(deniedRole.ok, false);

  const deniedBrand = requestRescheduleRule({
    publication: pub,
    actor: adminUser,
    activeBrandId: 'brand-kora',
    requestedDate: '2026-12-14',
    requestedTime: '17:00',
    reason: 'Alinhar com evento do cliente.',
  });
  assert.equal(deniedBrand.ok, false);
});

test('calendar month and week builders derive dynamically from any reference date', () => {
  const feb2027 = buildCalendarMonth(new Date('2027-02-15T12:00:00'));
  assert.equal(feb2027.year, 2027);
  assert.equal(feb2027.daysInMonth, 28);
  assert.equal(feb2027.days[0].iso, '2027-02-01');

  const week = buildCurrentWeekDates(new Date('2026-12-06T12:00:00'));
  assert.equal(week.length, 7);
});
