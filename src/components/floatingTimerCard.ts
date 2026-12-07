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
import { totalSeconds, type Segment } from '../domain/ride';
import { WHEEL_RADIUS, WHEEL_STYLES, angleAt, wheelArcs, wheelPoint } from '../domain/wheel';

/**
 * The floating timer: a small card drawn on a canvas for picture-in-picture,
 * so it has to read at a glance from a tiny window. The zone, its watts and
 * the interval countdown are always on it, one of the two numbers as big as
 * it fits. The rider's layout (`TimerLayout`) decides which one, which rows
 * go underneath (interval progress, what's next and heart rate), and whether
 * the ride wheel sits beside the numbers with the ride time inside it.
 */

export interface TimerCard {
  /** Zone colours for the background, or null for the plain surface. */
  zone: Zone | null;
  /** Paused or not started yet: knocked back like the player when paused. */
  dim: boolean;
  title: string;
  /** Whichever of the watt target and the countdown isn't the hero. */
  aside: string;
  /** The big number. */
  hero: string;
  /** How far through the interval, 0–1, or null when its bar is switched off. */
  progress: number | null;
  /** A status, a cue or what's next. Empty when there's nothing to say. */
  footer: string;
  heartRate: number | null;
  /** The whole ride, or null when both its time and its wheel are off. */
  ride: RideLine | null;
}

export interface RideLine {
  /** Time left or elapsed. Empty when only the wheel is on. */
  label: string;
  /** How far round the wheel the ride is, 0–1, or null when the wheel is switched off. */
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
      ride: layout.rideBar ? { label: '', progress: 1 } : null,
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
  zones: Record<Zone, { fill: string; ink: string; fade: string }>;
  /** Background and text once the ride is over, following the app's theme. */
  surface: string;
  text: string;
  /** The signature colour, in the middle of a finished ride's wheel. */
  accent: string;
  /** Fixed ink and paper. */
  ink: string;
  paper: string;
  /** The wheel's tyre on a zone colour, and on the plain surface. */
  tire: string;
  tireOnSurface: string;
  marker: string;
  font: string;
}

/** The current theme's colours, from the design tokens, so the card follows light and dark. */
export function readCardPalette(): CardPalette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).replace(/\s+/g, ' ').trim();
  const zones = {} as CardPalette['zones'];
  for (const zone of ZONES) {
    zones[zone] = {
      fill: token(`--zone-${zone}`),
      ink: token(`--zone-${zone}-ink`),
      fade: token(`--zone-${zone}-fade`),
    };
  }
  return {
    zones,
    surface: token('--color-bg'),
    text: token('--color-text'),
    accent: token('--color-accent'),
    ink: token('--color-ink'),
    paper: token('--color-paper'),
    tire: token('--wheel-tire'),
    tireOnSurface: token('--wheel-tire-page'),
    marker: token('--wheel-marker'),
    font: token('--font-sans') || 'sans-serif',
  };
}

/**
 * Layout units: the card is 640 wide and scaled to the canvas. It is designed
 * 360 tall (16:9), and lays out to whatever height the canvas gives it, since
 * a phone's floating window may be a squarer shape.
 */
export const CARD_WIDTH = 640;
export const CARD_HEIGHT = 360;
const PAD = 28;
/** Space under the lowest row of text. */
const BOTTOM = 22;
/** How tall capitals and digits are for a font size, near enough for Archivo. */
const CAP = 0.72;
/** Space between the rows under the hero, and between the hero and its neighbours. */
const ROW_GAP = 16;
const HERO_GAP = 18;
/** The ride wheel sits at the top right, with the numbers in the column beside it. */
const WHEEL = { x: 488, y: 142, radius: 128 };
const WHEEL_COLUMN = WHEEL.x - WHEEL.radius - PAD - 8;

/** HeartIcon's path, on a 24×24 grid. Made on first use: Path2D only exists in browsers. */
let heart: Path2D | undefined;
const heartPath = () =>
  (heart ??= new Path2D(
    'M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.1 4.4 2.6.8-1.5 2.3-2.6 4.4-2.6 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z',
  ));

/** The app's three voices: big narrow numbers, wide capitals and plain bold text. */
type Voice = 'number' | 'title' | 'text';

function setFont(ctx: CanvasRenderingContext2D, voice: Voice, px: number, family: string): void {
  const style = voice === 'text' ? '' : 'italic ';
  ctx.font = `${style}${voice === 'text' ? 800 : 900} ${px}px ${family}`;
  // Canvas takes the width axis only as keywords. Browsers without it draw at normal width.
  ctx.fontStretch =
    voice === 'number' ? 'extra-condensed' : voice === 'title' ? 'semi-expanded' : 'normal';
}

/** Width with every digit the same, so things don't twitch as a time ticks. */
function steadyWidth(ctx: CanvasRenderingContext2D, text: string): number {
  return ctx.measureText(text.replace(/\d/g, '0')).width;
}

/** Set the font, shrinking it until `text` fits `maxWidth`. Returns the drawn width. */
function fitFont(
  ctx: CanvasRenderingContext2D,
  voice: Voice,
  text: string,
  size: number,
  family: string,
  maxWidth: number,
): number {
  let px = size;
  for (;;) {
    setFont(ctx, voice, px, family);
    const width = steadyWidth(ctx, text);
    if (width <= maxWidth || px <= 12) return width;
    px = Math.max(12, Math.floor((px * maxWidth) / width));
  }
}

/** Interval progress: an outlined track filled with diagonal stripes. */
function drawStripedBar(
  ctx: CanvasRenderingContext2D,
  ink: string,
  x: number,
  y: number,
  width: number,
  height: number,
  progress: number,
): void {
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, width - 2, height - 2);
  const filled = width * Math.min(1, Math.max(0, progress));
  if (filled <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, filled, height);
  ctx.clip();
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let i = x - height; i < x + filled + height; i += 13) {
    ctx.moveTo(i, y + height);
    ctx.lineTo(i + height, y);
  }
  ctx.stroke();
  ctx.restore();
}

/** The ride wheel, with the ride time (or a tick, once complete) in the middle. */
function drawWheel(
  ctx: CanvasRenderingContext2D,
  card: TimerCard,
  segments: readonly Segment[],
  palette: CardPalette,
  /** Height of the wheel's centre. */
  y: number,
): void {
  const complete = card.zone === null;
  const total = totalSeconds(segments);
  const position = (card.ride?.progress ?? 0) * total;

  ctx.save();
  ctx.translate(WHEEL.x, y);
  ctx.scale(WHEEL.radius / WHEEL_RADIUS, WHEEL.radius / WHEEL_RADIUS);

  ctx.fillStyle = complete ? palette.tireOnSurface : palette.tire;
  ctx.beginPath();
  ctx.arc(0, 0, WHEEL_RADIUS, 0, Math.PI * 2);
  ctx.fill();

  // Canvas angles start at 3 o'clock; the wheel's start at 12.
  const turn = -Math.PI / 2;
  for (const arc of wheelArcs(segments, 'solid')) {
    ctx.globalAlpha = !complete && arc.end <= position ? 0.3 : 1;
    ctx.fillStyle = palette.zones[arc.zone].fill;
    ctx.beginPath();
    ctx.arc(0, 0, arc.outer, arc.from + turn, arc.to + turn);
    ctx.arc(0, 0, arc.inner, arc.to + turn, arc.from + turn, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (complete) {
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-19, 1);
    ctx.lineTo(-6, 14);
    ctx.lineTo(20, -14);
    ctx.stroke();
  } else {
    const angle = angleAt(position, total);
    const from = wheelPoint(WHEEL_STYLES.solid.inner - 6, angle);
    const to = wheelPoint(WHEEL_RADIUS - 2, angle);
    ctx.strokeStyle = palette.marker;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  ctx.restore();

  // "16:30 left" or "1:15 / 24:00": the time big, the rest small under it.
  const label = card.ride?.label;
  if (!label) return;
  const [time = '', ...rest] = label.split(' ');
  const room = WHEEL.radius * 1.02;
  ctx.fillStyle = palette.marker;
  ctx.textAlign = 'center';
  fitFont(ctx, 'number', time, 56, palette.font, room);
  ctx.fillText(time, WHEEL.x, y + 12);
  const small = rest.join(' ').toUpperCase();
  fitFont(ctx, 'text', small, 19, palette.font, room);
  ctx.fillText(small, WHEEL.x, y + 36);
}

export function drawTimerCard(
  ctx: CanvasRenderingContext2D,
  card: TimerCard,
  palette: CardPalette,
  /** The ride being timed, for the wheel. */
  segments?: readonly Segment[],
): void {
  const scale = ctx.canvas.width / CARD_WIDTH;
  const cardHeight = ctx.canvas.height / scale;
  const lastBaseline = cardHeight - BOTTOM;
  const zone = card.zone ? palette.zones[card.zone] : null;
  const ink = zone ? zone.ink : palette.text;
  const font = palette.font;
  const left = PAD;
  const right = CARD_WIDTH - PAD;
  const inner = right - left;
  const wheel = segments?.length && card.ride && card.ride.progress !== null ? segments : null;
  /** Width of the column the zone and numbers go in. */
  const column = wheel ? WHEEL_COLUMN : inner;

  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = zone ? zone.fill : palette.surface;
  ctx.fillRect(0, 0, CARD_WIDTH, cardHeight);
  if (card.dim && zone) {
    ctx.globalAlpha = 0.38;
    ctx.fillStyle = zone.fade;
    ctx.fillRect(0, 0, CARD_WIDTH, cardHeight);
    ctx.globalAlpha = 1;
  }

  // A taller window moves the wheel down by half the extra, to stay balanced.
  if (wheel) drawWheel(ctx, card, wheel, palette, WHEEL.y + (cardHeight - CARD_HEIGHT) / 2);

  ctx.fillStyle = ink;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // The zone top left. The smaller of the two numbers goes under it beside the
  // wheel, or in the top right corner without one.
  const titleBaseline = 62;
  const title = card.title.toUpperCase();
  /** Bottom of what's at the top of the card. */
  let ceiling = titleBaseline;
  if (wheel && !card.aside && title.includes(' ')) {
    // "RIDE COMPLETE" is too long for the column on one line.
    for (const [i, word] of title.split(' ').entries()) {
      fitFont(ctx, 'title', word, 46, font, column);
      ctx.fillText(word, left, titleBaseline - 6 + i * 46);
    }
    ceiling = titleBaseline - 6 + 46;
  } else {
    const titleWidth = fitFont(ctx, 'title', title, 52, font, column);
    ctx.fillText(title, left, titleBaseline);
    if (card.aside && wheel) {
      ceiling = titleBaseline + 56;
      fitFont(ctx, 'number', card.aside, 56, font, column);
      ctx.fillText(card.aside, left, ceiling);
    } else if (card.aside) {
      ctx.textAlign = 'right';
      fitFont(ctx, 'number', card.aside, 62, font, inner - titleWidth - 24);
      ctx.fillText(card.aside, right, titleBaseline);
    }
  }

  // The rows under the hero go in from the bottom edge up, so the hero gets
  // whatever height the rider's layout leaves. `floor` is the bottom of the
  // space still free.
  let floor = lastBaseline;

  // Without the wheel, the ride time is a line of its own along the bottom.
  if (!wheel && card.ride?.label) {
    ctx.textAlign = 'right';
    fitFont(ctx, 'text', card.ride.label, 28, font, inner);
    ctx.fillText(card.ride.label, right, floor);
    floor -= 28 * CAP + ROW_GAP;
  }

  // A status, a cue or what's next on the left; heart rate on the right.
  if (card.footer || card.heartRate !== null) {
    let room = inner;
    if (card.heartRate !== null) {
      ctx.textAlign = 'right';
      const value = String(card.heartRate);
      const width = fitFont(ctx, 'number', value, 44, font, 120);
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
      const width = fitFont(ctx, 'text', card.footer, 30, font, room - (card.dim ? 20 : 0));
      if (card.dim) {
        // Paused or waiting: on a white tag, so it isn't missed.
        ctx.fillStyle = palette.paper;
        ctx.fillRect(left, floor - 30, width + 20, 40);
        ctx.fillStyle = palette.ink;
        ctx.fillText(card.footer, left + 10, floor);
        ctx.fillStyle = ink;
      } else {
        ctx.fillText(card.footer, left, floor);
      }
    }
    floor -= 32 * CAP + ROW_GAP;
  }

  // Progress through this interval.
  if (card.progress !== null) {
    const thick = 14;
    drawStripedBar(ctx, ink, left, floor - thick, inner, thick, card.progress);
    floor -= thick;
  }

  // The hero: as big as fits the space between the top rows and the rows below.
  const top = ceiling + HERO_GAP;
  const bottom = floor < lastBaseline ? floor - HERO_GAP : floor;
  const height = bottom - top;
  const width = fitFont(ctx, 'number', card.hero, height / CAP, font, column);
  const drawn = ctx.measureText(card.hero).actualBoundingBoxAscent;
  // Placed by its steady width, so a ticking countdown doesn't wobble.
  ctx.textAlign = 'left';
  const x = wheel ? left : (CARD_WIDTH - width) / 2;
  ctx.fillText(card.hero, x, top + (height + drawn) / 2);

  ctx.restore();
}
