import { describe, expect, it } from 'bun:test';
import { DEFAULT_TIMER_LAYOUT, isDefaultTimerLayout, normalizeTimerLayout } from './timerLayout';

describe('normalizeTimerLayout', () => {
  it('gives the default when nothing was saved', () => {
    expect(normalizeTimerLayout(undefined)).toEqual(DEFAULT_TIMER_LAYOUT);
    expect(normalizeTimerLayout('nonsense')).toEqual(DEFAULT_TIMER_LAYOUT);
  });

  it('keeps saved choices and fills in the rest', () => {
    expect(normalizeTimerLayout({ emphasis: 'watts', next: false, rideTime: 'elapsed' })).toEqual({
      ...DEFAULT_TIMER_LAYOUT,
      emphasis: 'watts',
      next: false,
      rideTime: 'elapsed',
    });
  });

  it('drops values it does not know', () => {
    expect(
      normalizeTimerLayout({ emphasis: 'cadence', rideTime: 'both', rideBar: 'yes', extra: 1 }),
    ).toEqual(DEFAULT_TIMER_LAYOUT);
  });
});

describe('isDefaultTimerLayout', () => {
  it('spots any change from the default', () => {
    expect(isDefaultTimerLayout({ ...DEFAULT_TIMER_LAYOUT })).toBe(true);
    expect(isDefaultTimerLayout({ ...DEFAULT_TIMER_LAYOUT, rideBar: false })).toBe(false);
  });
});
