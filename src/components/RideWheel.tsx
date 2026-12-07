import { For, Show, createMemo, type JSX } from 'solid-js';
import { totalSeconds, type Segment } from '../domain/ride';
import { formatClock } from '../domain/format';
import {
  WHEEL_RADIUS,
  WHEEL_STYLES,
  angleAt,
  heartRateRings,
  sectorPath,
  wheelArcs,
  wheelPoint,
  type WheelVariant,
} from '../domain/wheel';
import { cx } from '../lib/cx';
import type { HeartRateTrace } from './RideProfile';
import styles from './RideWheel.module.css';

/** The player's hub, and the interval progress ring just inside it. */
const HUB_RADIUS = 70;
const RING_RADIUS = 64;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * A whole ride drawn round a wheel: sweep is duration, reach and colour are
 * the zone, starting at 12 o'clock. It fills its container; `children` are
 * laid over the centre and can size text in `cqw` (hundredths of the wheel).
 *
 * With `elapsed`, ridden time is dimmed and a marker shows "now". The `hub`
 * variant fills its centre with `--hub-fill` and can show interval progress.
 */
export function RideWheel(props: {
  segments: readonly Segment[];
  variant?: WheelVariant;
  elapsed?: number | undefined;
  /** Progress through the current interval, 0–1 (hub variant). */
  intervalProgress?: number | undefined;
  heartRate?: HeartRateTrace | undefined;
  class?: string;
  /** Description for screen readers; pass an empty string if the wheel is decoration. */
  label?: string;
  children?: JSX.Element;
}) {
  const variant = () => props.variant ?? 'solid';
  const total = createMemo(() => Math.max(1, totalSeconds(props.segments)));
  const arcs = createMemo(() => wheelArcs(props.segments, variant()));
  const rings = createMemo(() =>
    props.heartRate
      ? heartRateRings(props.heartRate.samples, props.heartRate.interval, total(), variant())
      : [],
  );
  const label = () =>
    props.label ?? `Ride shape, ${formatClock(total())} long, ${props.segments.length} intervals`;
  const marker = () => {
    if (props.elapsed === undefined) return null;
    const angle = angleAt(props.elapsed, total());
    return {
      from: wheelPoint(WHEEL_STYLES[variant()].inner - 3, angle),
      to: wheelPoint(WHEEL_RADIUS - 1.5, angle),
    };
  };

  return (
    <div class={cx(styles.wheel, props.class)}>
      <svg
        class={styles.svg}
        viewBox={`${-WHEEL_RADIUS} ${-WHEEL_RADIUS} ${WHEEL_RADIUS * 2} ${WHEEL_RADIUS * 2}`}
        role={label() ? 'img' : undefined}
        aria-label={label() || undefined}
        aria-hidden={label() ? undefined : 'true'}
      >
        <circle class={styles.tire} r={WHEEL_RADIUS} />
        <For each={arcs()}>
          {(arc) => (
            <path
              class={cx(
                styles.arc,
                props.elapsed !== undefined && arc.end <= props.elapsed && styles.past,
              )}
              d={sectorPath(arc)}
              fill={`var(--zone-${arc.zone})`}
            />
          )}
        </For>
        <For each={rings()}>
          {(points) => (
            <>
              <polyline class={styles.hrHalo} points={points} />
              <polyline class={styles.hrLine} points={points} />
            </>
          )}
        </For>
        <Show when={variant() === 'hub'}>
          <circle class={styles.hub} r={HUB_RADIUS} />
          <Show when={props.intervalProgress !== undefined}>
            <circle class={styles.ringTrack} r={RING_RADIUS} />
            <circle
              class={styles.ring}
              r={RING_RADIUS}
              transform="rotate(-90)"
              stroke-dasharray={`${(props.intervalProgress ?? 0) * RING_LENGTH} ${RING_LENGTH}`}
            />
          </Show>
        </Show>
        <Show when={marker()}>
          {(m) => (
            <line
              class={styles.marker}
              x1={m().from.x}
              y1={m().from.y}
              x2={m().to.x}
              y2={m().to.y}
            />
          )}
        </Show>
      </svg>
      <div class={styles.center}>{props.children}</div>
    </div>
  );
}
