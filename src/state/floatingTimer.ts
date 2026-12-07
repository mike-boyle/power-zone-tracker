import { getRide } from '../domain/library';
import { withTimes, type TimedSegment } from '../domain/ride';
import { heartRate } from '../lib/heartRate';
import { canvasPipOpen, canvasPipSupported, closeCanvasPip, openCanvasPip } from '../lib/canvasPip';
import { keepAudioRunning, startKeepAlive, stopKeepAlive, unlockAudio } from '../lib/cues';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawTimerCard,
  readCardPalette,
  timerCard,
} from '../components/floatingTimerCard';
import { nextIntervalStart, previousIntervalStart, rideStatus } from './clock';
import { pause, play, seekTo, state } from './store';

/**
 * The floating timer: the active ride's countdown in a picture-in-picture
 * window, so the rider can watch something else full screen. It reads the
 * store directly, so it keeps going whichever screen the app is on, and its
 * play/pause and skip buttons drive the same ride clock as the player.
 *
 * While it's open a keep-alive tone stops Chrome on Android freezing the
 * backgrounded page, which would stop the timer, the cues and heart rate
 * recording.
 */

export const floatingTimerSupported = canvasPipSupported;
export const floatingTimerOpen = canvasPipOpen;

let cached: { rideId: string; segments: TimedSegment[] } | null = null;

function segments(): TimedSegment[] | null {
  const active = state.activeRide;
  if (!active) return null;
  if (cached?.rideId !== active.rideId) {
    const ride = getRide(active.rideId);
    if (!ride) return null;
    cached = { rideId: ride.id, segments: withTimes(ride.segments) };
  }
  return cached.segments;
}

function status() {
  const active = state.activeRide;
  const timed = segments();
  return active && timed ? rideStatus(timed, active, Date.now()) : null;
}

let lastElapsed = 0;

function draw(ctx: CanvasRenderingContext2D): void {
  keepAudioRunning();
  const now = status();
  if (now) lastElapsed = now.elapsed;
  // Ride saved or discarded with the app in front: nothing left to float.
  else if (document.visibilityState === 'visible') void closeCanvasPip();
  // Read every frame, so a layout change shows up in the open window straight away.
  const { ftp, floatingTimer: layout } = state.settings;
  const card = timerCard(now, ftp, heartRate.bpm(), layout, lastElapsed);
  // `cached` outlives the ride, so the wheel is still there on the "Saved" card.
  drawTimerCard(ctx, card, readCardPalette(), cached?.segments);
}

function skip(to: (segments: readonly TimedSegment[], seconds: number) => number): void {
  const timed = segments();
  const now = status();
  if (!timed || !now || now.phase === 'ready') return;
  seekTo(to(timed, now.elapsed) * 1000);
}

/**
 * Development only: draw the floating timer in the corner of the page, for
 * browsers without picture-in-picture (like the browser pane). Returns a
 * function that removes it.
 */
export function previewFloatingTimer(scale = 1.5): () => void {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH * scale;
  canvas.height = CARD_HEIGHT * scale;
  Object.assign(canvas.style, {
    position: 'fixed',
    right: '8px',
    bottom: '8px',
    width: '300px',
    zIndex: '1000',
    borderRadius: 'var(--radius-md)',
    boxShadow: 'var(--shadow-2)',
  });
  document.body.append(canvas);
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const timer = setInterval(() => draw(ctx), 250);
  return () => {
    clearInterval(timer);
    canvas.remove();
  };
}

let opening = false;

/** Open or close the floating timer. Call from a tap. */
export async function toggleFloatingTimer(): Promise<void> {
  if (canvasPipOpen()) return closeCanvasPip();
  if (!state.activeRide || opening) return;
  opening = true;
  // Both need the tap: audio has to be unlocked by a gesture.
  unlockAudio();
  startKeepAlive();
  const scale = 1.5;
  try {
    await openCanvasPip({
      width: CARD_WIDTH * scale,
      height: CARD_HEIGHT * scale,
      draw,
      playing: () => status()?.phase === 'running',
      actions: {
        play: () => play(),
        pause: () => pause(),
        nexttrack: () => skip(nextIntervalStart),
        previoustrack: () => skip(previousIntervalStart),
      },
      onClose: stopKeepAlive,
    });
  } catch (error) {
    stopKeepAlive();
    throw error;
  } finally {
    opening = false;
  }
}
