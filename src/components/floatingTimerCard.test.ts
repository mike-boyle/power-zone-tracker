import { describe, expect, it } from 'vitest';
import { timerCard } from './floatingTimerCard';
import { rideStatus } from '../state/clock';
import { parseIntervals, withTimes } from '../domain/ride';

// Z2 for 60 s, Z4 for 120 s with a cue, the 20-minute test, Z1 for 60 s.
const segments = withTimes(parseIntervals("2@1 4@2'Add resistance' 1@1"));
segments.splice(2, 0, { ...segments[2]!, index: 2, zone: 7, test: true, seconds: 1200 });
const timed = withTimes(segments);

const at = (seconds: number, phase: 'running' | 'paused' | 'ready' = 'running') =>
  rideStatus(
    timed,
    {
      startedAt: phase === 'ready' ? null : '2026-11-29T10:00:00Z',
      accumulatedMs: seconds * 1000,
      runningSince: phase === 'running' ? 0 : null,
    },
    0,
  );

describe('timerCard', () => {
  it('shows the zone, its watts, the countdown and what is next', () => {
    const card = timerCard(at(15), 250, null);
    expect(card).toMatchObject({
      zone: 2,
      dim: false,
      title: 'Zone 2',
      target: '138–187 W',
      clock: '0:45',
      footer: 'Next: Z4 · 2:00 · 226–262 W',
    });
    expect(card.progress).toBeCloseTo(0.25);
  });

  it('names the zone instead of watts without an FTP', () => {
    expect(timerCard(at(15), null, null)).toMatchObject({
      target: 'Endurance',
      footer: 'Next: Z4 · 2:00',
    });
  });

  it('shows the interval cue until the last few seconds', () => {
    expect(timerCard(at(70), 250, null).footer).toBe('Add resistance');
    expect(timerCard(at(170), 250, null).footer).toBe('Next: FTP test · 20 min');
  });

  it('paces the FTP test and reminds about the output reading', () => {
    const start = timerCard(at(185), 250, null);
    expect(start).toMatchObject({ title: 'FTP test', target: '≈263 W' });
    expect(start.footer).toBe('Note your total output (kJ) now');
    expect(timerCard(at(700), 250, null).footer).toBe('Next: Z1 · 1:00 · 0–137 W');
  });

  it('dims and says so when paused or not started', () => {
    expect(timerCard(at(15, 'paused'), 250, null)).toMatchObject({ dim: true, footer: 'Paused' });
    expect(timerCard(at(0, 'ready'), 250, null)).toMatchObject({
      dim: true,
      clock: '1:00',
      footer: 'Press play to start',
    });
  });

  it('says the last interval is the last one', () => {
    expect(timerCard(at(1400), 250, 141)).toMatchObject({
      footer: 'Last interval',
      heartRate: 141,
    });
  });

  it('shows the ride as complete once the clock runs out', () => {
    expect(timerCard(at(5000), 250, null)).toMatchObject({
      zone: null,
      title: 'Ride complete',
      clock: '24:00',
      footer: 'Open the app to save it',
    });
  });

  it('shows the time ridden once the ride is saved', () => {
    expect(timerCard(null, 250, null, 1440)).toMatchObject({
      title: 'Ride complete',
      clock: '24:00',
      footer: 'Saved',
    });
  });
});
