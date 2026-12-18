import { describe, expect, it } from 'bun:test';
import {
  elapsedMs,
  nextIntervalStart,
  previousIntervalStart,
  rideStatus,
  segmentIndexAt,
} from './clock';
import { parseIntervals, withTimes } from '../domain/ride';

describe('elapsedMs', () => {
  it('counts banked time while paused', () => {
    expect(elapsedMs({ accumulatedMs: 5000, runningSince: null }, 99_999)).toBe(5000);
  });

  it('adds the running stretch', () => {
    expect(elapsedMs({ accumulatedMs: 5000, runningSince: 10_000 }, 12_500)).toBe(7500);
  });

  it('never goes backwards if the clock jumps back', () => {
    expect(elapsedMs({ accumulatedMs: 5000, runningSince: 10_000 }, 9_000)).toBe(5000);
  });
});

describe('segmentIndexAt', () => {
  const segments = withTimes(parseIntervals('1@1 3@2 5@1'));

  it('finds the segment for a time', () => {
    expect(segmentIndexAt(segments, 0)).toBe(0);
    expect(segmentIndexAt(segments, 59.9)).toBe(0);
    expect(segmentIndexAt(segments, 60)).toBe(1);
    expect(segmentIndexAt(segments, 200)).toBe(2);
  });

  it('clamps past the end', () => {
    expect(segmentIndexAt(segments, 10_000)).toBe(2);
    expect(segmentIndexAt([], 10)).toBe(-1);
  });
});

describe('rideStatus', () => {
  // Z1 for 60 s, Z3 for 120 s, Z5 for 60 s: 240 s in all.
  const segments = withTimes(parseIntervals('1@1 3@2 5@1'));
  const at = (seconds: number, running = true) => ({
    startedAt: '2026-11-29T10:00:00Z',
    accumulatedMs: seconds * 1000,
    runningSince: running ? 50_000 : null,
  });

  it('is ready until the ride starts', () => {
    const status = rideStatus(
      segments,
      { startedAt: null, accumulatedMs: 0, runningSince: null },
      0,
    );
    expect(status?.phase).toBe('ready');
    expect(status?.segment.index).toBe(0);
    expect(status?.left).toBe(60);
  });

  it('reports the interval, time left and progress while running', () => {
    const status = rideStatus(segments, at(90), 50_000)!;
    expect(status.phase).toBe('running');
    expect(status.segment.zone).toBe(3);
    expect(status.next?.zone).toBe(5);
    expect(status.left).toBe(90);
    expect(status.progress).toBeCloseTo(0.25);
  });

  it('adds wall time since the last start', () => {
    expect(rideStatus(segments, at(90), 60_000)!.elapsed).toBe(100);
  });

  it('knows when it is paused', () => {
    expect(rideStatus(segments, at(90, false), 99_000)!.phase).toBe('paused');
  });

  it('is done once the clock runs out, capped at the ride length', () => {
    const status = rideStatus(segments, at(300, false), 0)!;
    expect(status.phase).toBe('done');
    expect(status.elapsed).toBe(240);
    expect(status.left).toBe(0);
    expect(status.next).toBeUndefined();
  });

  it('has nothing to say about an empty ride', () => {
    expect(rideStatus([], at(0), 0)).toBeNull();
  });
});

describe('interval skipping', () => {
  const segments = withTimes(parseIntervals('1@1 3@2 5@1'));

  it('skips forward to the next interval, then the end', () => {
    expect(nextIntervalStart(segments, 10)).toBe(60);
    expect(nextIntervalStart(segments, 60)).toBe(180);
    expect(nextIntervalStart(segments, 200)).toBe(240);
  });

  it('skips back to the start of this interval', () => {
    expect(previousIntervalStart(segments, 100)).toBe(60);
  });

  it('skips back to the previous interval near the start of this one', () => {
    expect(previousIntervalStart(segments, 62)).toBe(0);
    expect(previousIntervalStart(segments, 1)).toBe(0);
  });
});
