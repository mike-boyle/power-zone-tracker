import { describe, expect, it } from 'bun:test';
import { timerCard } from './floatingTimerCard';
import { rideStatus } from '../state/clock';
import { parseIntervals, withTimes } from '../domain/ride';
import { DEFAULT_TIMER_LAYOUT, type TimerLayout } from '../domain/timerLayout';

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

const layout = (changes: Partial<TimerLayout>): TimerLayout => ({
  ...DEFAULT_TIMER_LAYOUT,
  ...changes,
});

describe('timerCard', () => {
  it('shows the zone, its watts, the countdown and what is next', () => {
    const card = timerCard(at(15), 250, null);
    expect(card).toMatchObject({
      zone: 2,
      dim: false,
      title: 'Zone 2',
      aside: '138–187 W',
      hero: '0:45',
      footer: 'Next: Z4 · 2:00 · 226–262 W',
    });
    expect(card.progress).toBeCloseTo(0.25);
  });

  it('names the zone instead of watts without an FTP', () => {
    expect(timerCard(at(15), null, null)).toMatchObject({
      aside: 'Endurance',
      footer: 'Next: Z4 · 2:00',
    });
  });

  it('shows the interval cue until the last few seconds', () => {
    expect(timerCard(at(70), 250, null).footer).toBe('Add resistance');
    expect(timerCard(at(170), 250, null).footer).toBe('Next: FTP test · 20 min');
  });

  it('paces the FTP test and reminds about the output reading', () => {
    const start = timerCard(at(185), 250, null);
    expect(start).toMatchObject({ title: 'FTP test', aside: '≈263 W' });
    expect(start.footer).toBe('Note your total output (kJ) now');
    expect(timerCard(at(700), 250, null).footer).toBe('Next: Z1 · 1:00 · 0–137 W');
  });

  it('dims and says so when paused or not started', () => {
    expect(timerCard(at(15, 'paused'), 250, null)).toMatchObject({ dim: true, footer: 'Paused' });
    expect(timerCard(at(0, 'ready'), 250, null)).toMatchObject({
      dim: true,
      hero: '1:00',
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
      aside: '',
      hero: '24:00',
      footer: 'Open the app to save it',
      // The wheel, all the way round.
      ride: { label: '', progress: 1 },
    });
    const noWheel = layout({ rideBar: false });
    expect(timerCard(at(5000), 250, null, noWheel).ride).toBeNull();
  });

  it('shows the time ridden once the ride is saved', () => {
    expect(timerCard(null, 250, null, DEFAULT_TIMER_LAYOUT, 1440)).toMatchObject({
      title: 'Ride complete',
      hero: '24:00',
      footer: 'Saved',
    });
  });
});

describe('timerCard layout', () => {
  it('shows the ride time left and how far through, by default', () => {
    const card = timerCard(at(15), 250, null);
    expect(card.ride?.label).toBe('23:45 left');
    expect(card.ride?.progress).toBeCloseTo(15 / 1440);
  });

  it('ticks the ride time in step with the interval countdown', () => {
    // Half a second into the last interval: both round up together.
    const card = timerCard(at(1380.5), 250, null);
    expect(card.hero).toBe('1:00');
    expect(card.ride?.label).toBe('1:00 left');
  });

  it('can show the ride time elapsed instead', () => {
    const card = timerCard(at(75.6), 250, null, layout({ rideTime: 'elapsed' }));
    expect(card.ride?.label).toBe('1:15 / 24:00');
  });

  it('keeps the ride wheel without a time, and the time without a wheel', () => {
    expect(timerCard(at(720), 250, null, layout({ rideTime: 'off' })).ride).toEqual({
      label: '',
      progress: 0.5,
    });
    expect(timerCard(at(720), 250, null, layout({ rideBar: false })).ride).toEqual({
      label: '12:00 left',
      progress: null,
    });
  });

  it('drops the ride line when both are off', () => {
    const card = timerCard(at(15), 250, null, layout({ rideTime: 'off', rideBar: false }));
    expect(card.ride).toBeNull();
  });

  it('makes the watts the big number and moves the countdown beside the zone', () => {
    expect(timerCard(at(15), 250, null, layout({ emphasis: 'watts' }))).toMatchObject({
      title: 'Zone 2',
      aside: '0:45',
      hero: '138–187 W',
    });
    expect(timerCard(at(185), 250, null, layout({ emphasis: 'watts' }))).toMatchObject({
      aside: '19:55',
      hero: '≈263 W',
    });
  });

  it('keeps the countdown big when there are no watts to show', () => {
    expect(timerCard(at(15), null, null, layout({ emphasis: 'watts' }))).toMatchObject({
      aside: 'Endurance',
      hero: '0:45',
    });
    expect(timerCard(at(5000), 250, null, layout({ emphasis: 'watts' })).hero).toBe('24:00');
  });

  it('hides the interval bar, what is next and heart rate when switched off', () => {
    const card = timerCard(
      at(70),
      250,
      141,
      layout({ intervalBar: false, next: false, heartRate: false }),
    );
    expect(card).toMatchObject({ progress: null, footer: '', heartRate: null });
    expect(timerCard(at(1400), 250, null, layout({ next: false })).footer).toBe('');
  });

  it('still says what the rider needs to know with what is next switched off', () => {
    const quiet = layout({ next: false });
    expect(timerCard(at(15, 'paused'), 250, null, quiet).footer).toBe('Paused');
    expect(timerCard(at(0, 'ready'), 250, null, quiet).footer).toBe('Press play to start');
    expect(timerCard(at(185), 250, null, quiet).footer).toBe('Note your total output (kJ) now');
    expect(timerCard(at(5000), 250, null, quiet).footer).toBe('Open the app to save it');
  });
});
