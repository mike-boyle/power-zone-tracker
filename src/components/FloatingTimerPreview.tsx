import { createEffect, createMemo, createSignal, onCleanup } from 'solid-js';
import { parseIntervals, withTimes } from '../domain/ride';
import type { TimerLayout } from '../domain/timerLayout';
import { rideStatus } from '../state/clock';
import { cx } from '../lib/cx';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawTimerCard,
  readCardPalette,
  timerCard,
} from './floatingTimerCard';
import styles from './FloatingTimerPreview.module.css';

/** A made-up moment to show: 18:20 into a 45-minute ride, part-way through a threshold effort. */
const SAMPLE_STATUS = rideStatus(
  withTimes(parseIntervals('2@10 4x[4@5 1@1] 3@6 1@5')),
  { startedAt: '2026-01-01T00:00:00Z', accumulatedMs: (18 * 60 + 20) * 1000, runningSince: 0 },
  0,
);
const SAMPLE_BPM = 148;

/**
 * The floating timer as it will look with this layout: the same drawing code
 * as the real window, on an example moment in a ride.
 */
export function FloatingTimerPreview(props: {
  layout: TimerLayout;
  ftp: number | null;
  class?: string;
}) {
  let canvas: HTMLCanvasElement | undefined;

  // The card takes its colours from the design tokens, so repaint when the theme flips.
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const [dark, setDark] = createSignal(scheme.matches);
  const onScheme = () => setDark(scheme.matches);
  scheme.addEventListener('change', onScheme);
  onCleanup(() => scheme.removeEventListener('change', onScheme));

  const card = createMemo(() => timerCard(SAMPLE_STATUS, props.ftp, SAMPLE_BPM, props.layout));

  createEffect(() => {
    dark();
    const ctx = canvas?.getContext('2d');
    if (ctx) drawTimerCard(ctx, card(), readCardPalette());
  });

  const description = () => {
    const c = card();
    const parts = [
      c.title,
      c.aside,
      c.hero,
      c.footer,
      c.heartRate === null ? '' : `${c.heartRate} beats per minute`,
      c.ride?.label,
      c.ride && c.ride.progress !== null ? 'ride progress bar' : '',
    ];
    return `Example floating timer: ${parts.filter(Boolean).join(', ')}`;
  };

  return (
    <canvas
      ref={canvas}
      class={cx(styles.preview, props.class)}
      width={CARD_WIDTH * 2}
      height={CARD_HEIGHT * 2}
      role="img"
      aria-label={description()}
    />
  );
}
