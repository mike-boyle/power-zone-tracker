/**
 * What the floating timer shows. The zone, its watt target and the interval
 * countdown are always there; the rider chooses which of the last two is the
 * big one, and which of the extras appear.
 */

export type TimerEmphasis = 'countdown' | 'watts';
export type RideTimeDisplay = 'off' | 'left' | 'elapsed';

export interface TimerLayout {
  /** The number drawn biggest. The other one sits beside the zone. */
  emphasis: TimerEmphasis;
  /** Progress bar for the current interval. */
  intervalBar: boolean;
  /** The next interval and coaching cues. */
  next: boolean;
  /** Heart rate, while a strap is connected. */
  heartRate: boolean;
  /** Time for the whole ride: what's left, or how far in. */
  rideTime: RideTimeDisplay;
  /**
   * Where you are in the whole ride, drawn as the ride wheel. (It was a bar
   * first; the saved key kept its name.)
   */
  rideBar: boolean;
}

export const DEFAULT_TIMER_LAYOUT: Readonly<TimerLayout> = {
  emphasis: 'countdown',
  intervalBar: true,
  next: true,
  heartRate: true,
  rideTime: 'left',
  rideBar: true,
};

const EMPHASES: readonly TimerEmphasis[] = ['countdown', 'watts'];
const RIDE_TIMES: readonly RideTimeDisplay[] = ['off', 'left', 'elapsed'];

/** A complete layout from saved data, with the default for anything missing or unknown. */
export function normalizeTimerLayout(raw: unknown): TimerLayout {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_TIMER_LAYOUT;
  const flag = (key: 'intervalBar' | 'next' | 'heartRate' | 'rideBar') =>
    typeof data[key] === 'boolean' ? data[key] : d[key];
  return {
    emphasis: EMPHASES.find((e) => e === data.emphasis) ?? d.emphasis,
    intervalBar: flag('intervalBar'),
    next: flag('next'),
    heartRate: flag('heartRate'),
    rideTime: RIDE_TIMES.find((r) => r === data.rideTime) ?? d.rideTime,
    rideBar: flag('rideBar'),
  };
}

export function isDefaultTimerLayout(layout: TimerLayout): boolean {
  return (Object.keys(DEFAULT_TIMER_LAYOUT) as (keyof TimerLayout)[]).every(
    (key) => layout[key] === DEFAULT_TIMER_LAYOUT[key],
  );
}
