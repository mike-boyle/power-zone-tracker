import type { TimedSegment } from '../domain/ride';
import type { ActiveRide } from './types';

/**
 * Ride time is derived from wall-clock timestamps rather than counted ticks,
 * so it stays correct when the phone sleeps, the tab is backgrounded, or the
 * page reloads mid-ride.
 */
export function elapsedMs(ride: Pick<ActiveRide, 'accumulatedMs' | 'runningSince'>, now: number) {
  return (
    ride.accumulatedMs + (ride.runningSince === null ? 0 : Math.max(0, now - ride.runningSince))
  );
}

/** Index of the segment playing at `seconds` into the ride, clamped to the last one. */
export function segmentIndexAt(segments: readonly TimedSegment[], seconds: number): number {
  if (segments.length === 0) return -1;
  for (const s of segments) {
    if (seconds < s.end) return s.index;
  }
  return segments.length - 1;
}

export type RidePhase = 'ready' | 'running' | 'paused' | 'done';

export interface RideStatus {
  phase: RidePhase;
  /** Seconds into the ride, capped at its length. */
  elapsed: number;
  total: number;
  segment: TimedSegment;
  next: TimedSegment | undefined;
  /** Seconds left in the current interval. */
  left: number;
  /** How far through the current interval, 0–1. */
  progress: number;
}

/** Where a ride stands at `now`, for screens that show it outside the player. */
export function rideStatus(
  segments: readonly TimedSegment[],
  ride: Pick<ActiveRide, 'startedAt' | 'accumulatedMs' | 'runningSince'>,
  now: number,
): RideStatus | null {
  const last = segments[segments.length - 1];
  if (!last) return null;
  const total = last.end;
  const elapsed = Math.min(total, elapsedMs(ride, now) / 1000);
  const segment = segments[segmentIndexAt(segments, elapsed)]!;
  const phase: RidePhase =
    elapsed >= total
      ? 'done'
      : !ride.startedAt
        ? 'ready'
        : ride.runningSince === null
          ? 'paused'
          : 'running';
  return {
    phase,
    elapsed,
    total,
    segment,
    next: segments[segment.index + 1],
    left: Math.max(0, segment.end - elapsed),
    progress: Math.min(1, (elapsed - segment.start) / segment.seconds),
  };
}

/** Skip forward: the start of the next interval, or the end of the ride from the last one. */
export function nextIntervalStart(segments: readonly TimedSegment[], seconds: number): number {
  return segments[segmentIndexAt(segments, seconds)]?.end ?? 0;
}

/**
 * Skip back: to the start of this interval, or to the one before if this one
 * started under 3 seconds ago (like a music player's previous button).
 */
export function previousIntervalStart(segments: readonly TimedSegment[], seconds: number): number {
  const s = segments[segmentIndexAt(segments, seconds)];
  if (!s) return 0;
  return seconds - s.start > 3 || s.index === 0 ? s.start : segments[s.index - 1]!.start;
}
