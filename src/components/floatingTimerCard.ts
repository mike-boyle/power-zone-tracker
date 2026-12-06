import type { RideStatus } from '../state/clock';
import {
  ZONE_INFO,
  ZONES,
  formatWattRange,
  testTargetWatts,
  wattRange,
  type Zone,
} from '../domain/zones';
import { formatClock, formatCountdown, formatDuration } from '../domain/format';
import { DEFAULT_TIMER_LAYOUT, type TimerLayout } from '../domain/timerLayout';

/**
 * The floating timer: a small card drawn on a canvas for picture-in-picture,
 * so it has to read at a glance from a tiny window. The zone, its watts and
 * the interval countdown are always on it, one of the two numbers as big as
 * it fits. The rider's layout (`TimerLayout`) decides which one, and which
 * rows go underneath: interval progress, what's next and heart rate, and the
 * whole ride's time and progress.
 */

export interface TimerCard {
  /** Zone colours for the background, or null for the plain surface. */
  zone: Zone | null;
  /** Paused or not started yet: knocked back like the player's paused hero. */
  dim: boolean;
  title: string;
  /** Beside the title: whichever of the watt target and the countdown isn't the hero. */
  aside: string;
  /** The big number. */
  hero: string;
  /** How far through the interval, 0–1, or null when its bar is switched off. */
  progress: number | null;
  /** A status, a cue or what's next. Empty when there's nothing to say. */
  footer: string;
  heartRate: number | null;
  /** The whole ride, or null when both its time and its bar are off. */
  ride: RideLine | null;
}

export interface RideLine {
  /** Time left or elapsed. Empty when only the bar is on. */
  label: string;
  /** How far through the ride, 0–1, or null when its bar is switched off. */
  progress: number | null;
}

export function timerCard(
  status: RideStatus | null,
  ftp: number | null,
  bpm: number | null,
  layout: TimerLayout = DEFAULT_TIMER_LAYOUT,
  /** Seconds ridden, for the card shown after the ride has been saved. */
  savedSeconds = 0,
): TimerCard {
  const heartRate = layout.heartRate ? bpm : null;
  if (!status || status.phase === 'done') {
    return {
      zone: null,
      dim: false,
      title: 'Ride complete',
      aside: '',
      hero: formatClock(status ? status.elapsed : savedSeconds),
      progress: layout.intervalBar ? 1 : null,
      footer: status ? 'Open the app to save it' : 'Saved',
      heartRate,
      ride: null,
    };
  }
  const s = status.segment;
  const watts = ftp
    ? s.test
      ? `≈${testTargetWatts(ftp)} W`
      : `${formatWattRange(wattRange(ftp, s.zone))} W`
    : null;
  const countdown = formatCountdown(status.left);
  // Without an FTP there are no watts to make big, so the countdown stays the hero.
  const wattsFirst = layout.emphasis === 'watts' && watts !== null;
  return {
    zone: s.zone,
    dim: status.phase !== 'running',
    title: s.test ? 'FTP test' : `Zone ${s.zone}`,
    aside: wattsFirst
      ? countdown
      : (watts ?? (s.test ? 'Best steady effort' : ZONE_INFO[s.zone].name)),
    hero: wattsFirst ? watts : countdown,
    progress: layout.intervalBar ? status.progress : null,
    footer: footer(status, ftp, layout.next),
    heartRate,
    ride: rideLine(status, layout),
  };
}

function footer(status: RideStatus, ftp: number | null, showNext: boolean): string {
  // Things the rider needs to know are shown whatever the layout.
  if (status.phase === 'ready') return 'Press play to start';
  if (status.phase === 'paused') return 'Paused';
  const s = status.segment;
  if (s.test && (status.elapsed - s.start < 20 || status.left < 20)) {
    return 'Note your total output (kJ) now';
  }
  if (!showNext) return '';
  if (s.label && status.left > 15) return s.label;
  const n = status.next;
  if (!n) return 'Last interval';
  const watts = ftp && !n.test ? ` · ${formatWattRange(wattRange(ftp, n.zone))} W` : '';
  return `Next: ${n.test ? 'FTP test' : `Z${n.zone}`} · ${formatDuration(n.seconds)}${watts}`;
}

function rideLine(status: RideStatus, layout: TimerLayout): RideLine | null {
  // Rounded the same way as the interval countdown, so the two tick together.
  const label =
    layout.rideTime === 'left'
      ? `${formatCountdown(status.total - status.elapsed)} left`
      : layout.rideTime === 'elapsed'
        ? `${formatClock(Math.floor(status.elapsed))} / ${formatClock(status.total)}`
        : '';
  const progress = layout.rideBar ? status.elapsed / status.total : null;
  return label || progress !== null ? { label, progress } : null;
}

// ── Drawing ──────────────────────────────────────────────────────────────

export interface CardPalette {
  zones: Record<Zone, { fill: string; ink: string }>;
  surface: string;
  sunken: string;
  text: string;
  font: string;
}

/** The current theme's colours, from the design tokens, so the card follows light and dark. */
export function readCardPalette(): CardPalette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).replace(/\s+/g, ' ').trim();
  const zones = {} as CardPalette['zones'];
  for (const zone of ZONES) {
    zones[zone] = { fill: token(`--zone-${zone}`), ink: token(`--zone-${zone}-ink`) };
  }
  return {
    zones,
    surface: token('--color-surface'),
    sunken: token('--color-surface-sunken'),
    text: token('--color-text'),
    font: token('--font-sans') || 'sans-serif',
  };
}

/** Layout units: the card is designed at 640×360 and scaled to the canvas. */
export const CARD_WIDTH = 640;
export const CARD_HEIGHT = 360;
const PAD = 28;
/** Baseline of the lowest row of text. */
const LAST_BASELINE = CARD_HEIGHT - 26;
/** How tall capitals and digits are for a font size, near enough for the system fonts. */
const CAP = 0.72;
/** Space between the rows under the hero, and between the hero and its neighbours. */
const ROW_GAP = 20;
const HERO_GAP = 28;

/** HeartIcon's path, on a 24×24 grid. Made on first use: Path2D only exists in browsers. */
let heart: Path2D | undefined;
const heartPath = () =>
  (heart ??= new Path2D(
    'M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.1 4.4 2.6.8-1.5 2.3-2.6 4.4-2.6 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z',
  ));

/** Set the font, shrinking it until `text` fits `maxWidth`. Returns the drawn width. */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  weight: number,
  family: string,
  maxWidth: number,
): number {
  let px = size;
  for (;;) {
    ctx.font = `${weight} ${px}px ${family}`;
    const width = ctx.measureText(text).width;
    if (width <= maxWidth || px <= 12) return width;
    px = Math.max(12, Math.floor((px * maxWidth) / width));
  }
}

/** A rounded track in faint ink, filled as far as `progress` (0–1). */
function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  progress: number,
): void {
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (progress > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(height, width * Math.min(1, progress)), height, height / 2);
    ctx.fill();
  }
}

export function drawTimerCard(
  ctx: CanvasRenderingContext2D,
  card: TimerCard,
  palette: CardPalette,
): void {
  const scale = ctx.canvas.width / CARD_WIDTH;
  const fill = card.zone ? palette.zones[card.zone].fill : palette.surface;
  const ink = card.zone ? palette.zones[card.zone].ink : palette.text;
  const font = palette.font;
  const left = PAD;
  const right = CARD_WIDTH - PAD;
  const inner = right - left;

  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  if (card.dim) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = palette.sunken;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = ink;
  ctx.textBaseline = 'alphabetic';

  // Top row: the zone on the left, the smaller of the two numbers on the right.
  const titleBaseline = 64;
  ctx.textAlign = 'left';
  const titleWidth = fitFont(ctx, card.title, 52, 800, font, inner);
  ctx.fillText(card.title, left, titleBaseline);
  if (card.aside) {
    ctx.textAlign = 'right';
    fitFont(ctx, card.aside, 52, 800, font, inner - titleWidth - 24);
    ctx.fillText(card.aside, right, titleBaseline);
  }

  // The rows under the hero go in from the bottom edge up, so the hero gets
  // whatever height the rider's layout leaves. `floor` is the bottom of the
  // space still free.
  let floor = LAST_BASELINE;

  // The whole ride: a thin bar with the time at its right-hand end.
  if (card.ride) {
    const { label, progress } = card.ride;
    const size = 28;
    const thin = 6;
    if (label) {
      ctx.textAlign = 'right';
      fitFont(ctx, label, size, 600, font, inner);
      ctx.fillText(label, right, floor);
      if (progress !== null) {
        // Measured with every digit the same, so the bar doesn't twitch as the time ticks.
        const width = ctx.measureText(label.replace(/\d/g, '0')).width;
        const middle = floor - (size * CAP) / 2;
        drawBar(ctx, left, middle - thin / 2, inner - width - 18, thin, progress);
      }
      floor -= size * CAP + ROW_GAP;
    } else if (progress !== null) {
      drawBar(ctx, left, floor - thin, inner, thin, progress);
      floor -= thin + ROW_GAP;
    }
  }

  // A status, a cue or what's next on the left; heart rate on the right.
  if (card.footer || card.heartRate !== null) {
    let room = inner;
    if (card.heartRate !== null) {
      ctx.textAlign = 'right';
      const value = String(card.heartRate);
      const width = fitFont(ctx, value, 32, 700, font, 120);
      ctx.fillText(value, right, floor);
      const icon = 28;
      ctx.save();
      ctx.translate(right - width - 6 - icon, floor - icon + 3);
      ctx.scale(icon / 24, icon / 24);
      ctx.fill(heartPath());
      ctx.restore();
      room -= width + icon + 30;
    }
    if (card.footer) {
      ctx.textAlign = 'left';
      fitFont(ctx, card.footer, 30, 600, font, room);
      ctx.fillText(card.footer, left, floor);
    }
    floor -= 32 * CAP + ROW_GAP;
  }

  // Progress through this interval.
  if (card.progress !== null) {
    const thick = 10;
    drawBar(ctx, left, floor - thick, inner, thick, card.progress);
    floor -= thick;
  }

  // The hero: as big as fits the space between the top row and the rows below.
  const top = titleBaseline + HERO_GAP;
  const bottom = floor < LAST_BASELINE ? floor - HERO_GAP : floor;
  const height = bottom - top;
  fitFont(ctx, card.hero, height / CAP, 800, font, inner);
  const drawn = ctx.measureText(card.hero).actualBoundingBoxAscent;
  ctx.textAlign = 'center';
  ctx.fillText(card.hero, CARD_WIDTH / 2, top + (height + drawn) / 2);

  ctx.restore();
}
