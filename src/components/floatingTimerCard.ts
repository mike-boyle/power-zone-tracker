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

/**
 * The floating timer: a small card drawn on a canvas for picture-in-picture,
 * so it has to read at a glance from a tiny window. Countdown biggest, then
 * the zone and its watts, then what's next.
 */

export interface TimerCard {
  /** Zone colours for the background, or null for the plain surface. */
  zone: Zone | null;
  /** Paused or not started yet: knocked back like the player's paused hero. */
  dim: boolean;
  title: string;
  target: string;
  clock: string;
  progress: number;
  footer: string;
  heartRate: number | null;
}

export function timerCard(
  status: RideStatus | null,
  ftp: number | null,
  bpm: number | null,
  /** Seconds ridden, for the card shown after the ride has been saved. */
  savedSeconds = 0,
): TimerCard {
  if (!status || status.phase === 'done') {
    return {
      zone: null,
      dim: false,
      title: 'Ride complete',
      target: '',
      clock: formatClock(status ? status.elapsed : savedSeconds),
      progress: 1,
      footer: status ? 'Open the app to save it' : 'Saved',
      heartRate: bpm,
    };
  }
  const s = status.segment;
  const target = ftp
    ? s.test
      ? `≈${testTargetWatts(ftp)} W`
      : `${formatWattRange(wattRange(ftp, s.zone))} W`
    : s.test
      ? 'Best steady effort'
      : ZONE_INFO[s.zone].name;
  return {
    zone: s.zone,
    dim: status.phase !== 'running',
    title: s.test ? 'FTP test' : `Zone ${s.zone}`,
    target,
    clock: formatCountdown(status.left),
    progress: status.progress,
    footer: footer(status, ftp),
    heartRate: bpm,
  };
}

function footer(status: RideStatus, ftp: number | null): string {
  if (status.phase === 'ready') return 'Press play to start';
  if (status.phase === 'paused') return 'Paused';
  const s = status.segment;
  if (s.test && (status.elapsed - s.start < 20 || status.left < 20)) {
    return 'Note your total output (kJ) now';
  }
  if (s.label && status.left > 15) return s.label;
  const n = status.next;
  if (!n) return 'Last interval';
  const watts = ftp && !n.test ? ` · ${formatWattRange(wattRange(ftp, n.zone))} W` : '';
  return `Next: ${n.test ? 'FTP test' : `Z${n.zone}`} · ${formatDuration(n.seconds)}${watts}`;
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

export function drawTimerCard(
  ctx: CanvasRenderingContext2D,
  card: TimerCard,
  palette: CardPalette,
): void {
  const scale = ctx.canvas.width / CARD_WIDTH;
  const fill = card.zone ? palette.zones[card.zone].fill : palette.surface;
  const ink = card.zone ? palette.zones[card.zone].ink : palette.text;
  const font = palette.font;
  const inner = CARD_WIDTH - PAD * 2;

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

  // Top row: zone on the left, its watts on the right.
  ctx.textAlign = 'left';
  const titleWidth = fitFont(ctx, card.title, 52, 800, font, inner);
  ctx.fillText(card.title, PAD, 76);
  if (card.target) {
    ctx.textAlign = 'right';
    fitFont(ctx, card.target, 52, 800, font, inner - titleWidth - 24);
    ctx.fillText(card.target, CARD_WIDTH - PAD, 76);
  }

  // The countdown, as big as it fits.
  ctx.textAlign = 'center';
  fitFont(ctx, card.clock, 168, 800, font, inner);
  ctx.fillText(card.clock, CARD_WIDTH / 2, 248);

  // Progress through this interval.
  const barY = 272;
  const barH = 10;
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  ctx.roundRect(PAD, barY, inner, barH, barH / 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (card.progress > 0) {
    ctx.beginPath();
    ctx.roundRect(PAD, barY, Math.max(barH, inner * card.progress), barH, barH / 2);
    ctx.fill();
  }

  // Footer: what's next on the left, heart rate on the right.
  const baseline = CARD_HEIGHT - PAD;
  let footerRoom = inner;
  if (card.heartRate !== null) {
    ctx.textAlign = 'right';
    const value = String(card.heartRate);
    const width = fitFont(ctx, value, 32, 700, font, 120);
    ctx.fillText(value, CARD_WIDTH - PAD, baseline);
    const icon = 28;
    ctx.save();
    ctx.translate(CARD_WIDTH - PAD - width - 6 - icon, baseline - icon + 3);
    ctx.scale(icon / 24, icon / 24);
    ctx.fill(heartPath());
    ctx.restore();
    footerRoom -= width + icon + 30;
  }
  ctx.textAlign = 'left';
  fitFont(ctx, card.footer, 30, 600, font, footerRoom);
  ctx.fillText(card.footer, PAD, baseline);

  ctx.restore();
}
