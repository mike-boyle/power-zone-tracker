/**
 * Geometry of the ride wheel: a whole ride drawn round a circle, clockwise
 * from the top. Each interval is an arc whose sweep is its length and whose
 * height (how far it reaches out) is its zone.
 *
 * Everything is in a circle of radius `WHEEL_RADIUS` centred on 0,0, with
 * angles in radians measured clockwise from 12 o'clock, so both the SVG
 * component and the floating timer's canvas draw the same shapes.
 */

import { totalSeconds, withTimes, type Segment } from './ride';
import type { Zone } from './zones';

export const WHEEL_RADIUS = 100;

/** How far up the band each zone reaches, 0–1. */
const REACH: Record<Zone, number> = { 1: 0.34, 2: 0.52, 3: 0.7, 4: 0.8, 5: 0.88, 6: 0.94, 7: 1 };

export interface WheelStyle {
  /** Radius the arcs start from. */
  inner: number;
  /** Radius a Zone 7 arc reaches. */
  outer: number;
  /** Space between neighbouring intervals, in degrees. */
  gap: number;
}

export const WHEEL_STYLES = {
  /** A thin band round a large hub: the player, where the countdown sits inside. */
  hub: { inner: 74, outer: 98, gap: 1.2 },
  /** A chunky band with a small centre, for reading the ride's shape. */
  solid: { inner: 59, outer: 98.5, gap: 1.4 },
  /** Thumbnail size: fatter still, and no gaps to turn into noise. */
  mini: { inner: 52, outer: 99, gap: 0 },
} as const satisfies Record<string, WheelStyle>;

export type WheelVariant = keyof typeof WHEEL_STYLES;

export interface WheelArc {
  zone: Zone;
  /** Ride seconds this arc covers. */
  start: number;
  end: number;
  /** Radians clockwise from the top, after taking out the gap. */
  from: number;
  to: number;
  inner: number;
  outer: number;
}

/** Where `seconds` into a ride of `total` seconds sits on the wheel. */
export function angleAt(seconds: number, total: number): number {
  if (total <= 0) return 0;
  return (Math.min(Math.max(seconds, 0), total) / total) * Math.PI * 2;
}

export function wheelArcs(segments: readonly Segment[], variant: WheelVariant): WheelArc[] {
  const style = WHEEL_STYLES[variant];
  const total = totalSeconds(segments);
  const gap = (style.gap * Math.PI) / 180;
  return withTimes(segments).map((s) => {
    const from = angleAt(s.start, total);
    const to = angleAt(s.end, total);
    // A short sprint keeps most of its sweep rather than disappearing into the gap.
    const trim = Math.min(gap, (to - from) * 0.3) / 2;
    return {
      zone: s.zone,
      start: s.start,
      end: s.end,
      from: from + trim,
      to: to - trim,
      inner: style.inner,
      outer: style.inner + REACH[s.zone] * (style.outer - style.inner),
    };
  });
}

export function wheelPoint(radius: number, angle: number): { x: number; y: number } {
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

const n = (value: number) => Number(value.toFixed(2));

/** SVG path for one arc: an annular sector. */
export function sectorPath(arc: Pick<WheelArc, 'from' | 'to' | 'inner' | 'outer'>): string {
  // A single arc command can't draw a full turn, so stop just short of one.
  const to = Math.min(arc.to, arc.from + Math.PI * 2 - 0.0001);
  const large = to - arc.from > Math.PI ? 1 : 0;
  const at = (radius: number, angle: number) => {
    const p = wheelPoint(radius, angle);
    return `${n(p.x)} ${n(p.y)}`;
  };
  return [
    `M${at(arc.outer, arc.from)}`,
    `A${n(arc.outer)} ${n(arc.outer)} 0 ${large} 1 ${at(arc.outer, to)}`,
    `L${at(arc.inner, to)}`,
    `A${n(arc.inner)} ${n(arc.inner)} 0 ${large} 0 ${at(arc.inner, arc.from)}`,
    'Z',
  ].join('');
}

/**
 * Heart rate wrapped round the wheel: one point list per unbroken stretch of
 * readings, higher heart rates further out. The range is fitted to the
 * readings so changes are visible.
 */
export function heartRateRings(
  samples: readonly (number | null)[],
  /** Seconds per sample. */
  interval: number,
  total: number,
  variant: WheelVariant,
): string[] {
  const values = samples.filter((v): v is number => typeof v === 'number');
  if (values.length === 0 || total <= 0) return [];
  const { inner, outer } = WHEEL_STYLES[variant];
  const low = Math.min(...values) - 8;
  const high = Math.max(Math.max(...values) + 8, low + 40);
  const lines: string[] = [];
  let points: string[] = [];
  const flush = () => {
    // A lone point can't draw a line; repeat it so it shows as a dot.
    if (points.length)
      lines.push((points.length === 1 ? [...points, ...points] : points).join(' '));
    points = [];
  };
  samples.forEach((v, i) => {
    if (typeof v !== 'number') return flush();
    const radius = inner + ((v - low) / (high - low)) * (outer - inner);
    const p = wheelPoint(radius, angleAt((i + 0.5) * interval, total));
    points.push(`${n(p.x)},${n(p.y)}`);
  });
  flush();
  return lines;
}
