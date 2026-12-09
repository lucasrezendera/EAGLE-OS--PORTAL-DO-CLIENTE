import type { PortalClock } from '../shared/types/domain';

/**
 * Controlled reference clock used exclusively in Demo Mode so demonstration timelines
 * remain coherent relative to the fixture dataset (December 2026).
 * Operational domain rules accept any `Date` or `PortalClock` and default to real `new Date()`.
 */
export const DEMO_REFERENCE_ISO = '2026-12-06T12:00:00';

export function createDemoClock(referenceIso: string = DEMO_REFERENCE_ISO): PortalClock {
  return {
    now: () => new Date(referenceIso),
    todayIso: () => referenceIso.slice(0, 10),
    nowIso: () => new Date(referenceIso).toISOString(),
    currentPeriod: () => referenceIso.slice(0, 7),
  };
}

export function createSystemClock(): PortalClock {
  return {
    now: () => new Date(),
    todayIso: () => new Date().toISOString().slice(0, 10),
    nowIso: () => new Date().toISOString(),
    currentPeriod: () => new Date().toISOString().slice(0, 7),
  };
}
