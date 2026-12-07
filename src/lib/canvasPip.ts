import { createSignal } from 'solid-js';

/**
 * A picture-in-picture window painted on a canvas.
 *
 * Video picture-in-picture is the only way a web page can show something over
 * another app on a phone (Document Picture-in-Picture, which takes HTML, is
 * desktop-only). So the canvas is captured as a video stream and that video
 * goes into picture-in-picture. On Android the window floats over any app,
 * YouTube full screen included, and Media Session actions become its buttons.
 *
 * Chrome on Android stretches the video to fill the window, whatever shape the
 * window turns out to be, and on a real phone it wasn't the video's shape. So
 * the canvas follows the window: `draw` must lay out for the canvas it's given.
 */

/** Window shapes (width ÷ height) worth following; anything else keeps the canvas as asked. */
const MIN_ASPECT = 1.25;
const MAX_ASPECT = 1.9;

/**
 * The canvas height that gives a canvas `width` wide the window's shape, or
 * null if the current height is close enough or the window's size is unusable.
 */
export function heightForWindow(
  width: number,
  height: number,
  window: { width: number; height: number },
): number | null {
  const aspect = window.width / window.height;
  if (!(aspect >= MIN_ASPECT && aspect <= MAX_ASPECT)) return null;
  const wanted = Math.round(width / aspect);
  // Rounding in the reported size shouldn't keep resizing the video.
  return Math.abs(wanted - height) / height > 0.02 ? wanted : null;
}

export type PipAction = 'play' | 'pause' | 'nexttrack' | 'previoustrack';

export interface CanvasPipOptions {
  /** Canvas size in pixels. The height changes if the window is a different shape. */
  width: number;
  height: number;
  /** Paint a frame. Runs every `intervalMs`, or about once a second while the page is hidden. */
  draw: (ctx: CanvasRenderingContext2D) => void;
  intervalMs?: number;
  /** Media Session actions, shown as buttons in the window. */
  actions?: Partial<Record<PipAction, () => void>>;
  /** Whether the play/pause button should offer pause. Checked every frame. */
  playing?: () => boolean;
  /** Called once the window is gone, however it closed. */
  onClose?: () => void;
}

interface Session {
  video: HTMLVideoElement;
  timer: ReturnType<typeof setInterval>;
  options: CanvasPipOptions;
}

let session: Session | null = null;
const [isOpen, setIsOpen] = createSignal(false);

/** True while the window is showing. */
export const canvasPipOpen = isOpen;

export function canvasPipSupported(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.pictureInPictureEnabled === true &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  );
}

function setActions(actions: CanvasPipOptions['actions'], on: boolean): void {
  if (!('mediaSession' in navigator) || !actions) return;
  for (const [action, handler] of Object.entries(actions) as [PipAction, () => void][]) {
    try {
      navigator.mediaSession.setActionHandler(action, on ? handler : null);
    } catch {
      // This browser doesn't know the action; the window just won't show that button.
    }
  }
  if (!on) navigator.mediaSession.playbackState = 'none';
}

function teardown(): void {
  if (!session) return;
  const { video, timer, options } = session;
  session = null;
  clearInterval(timer);
  setActions(options.actions, false);
  video.pause();
  (video.srcObject as MediaStream | null)?.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
  video.remove();
  setIsOpen(false);
  options.onClose?.();
}

/**
 * Open the window. Call from a tap: browsers only allow picture-in-picture in
 * response to one. Rejects if the browser refuses.
 */
export async function openCanvasPip(options: CanvasPipOptions): Promise<void> {
  if (session) await closeCanvasPip();

  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas drawing is not available.');

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('aria-hidden', 'true');
  // Kept in the page (some browsers want that) but out of sight. It has the
  // canvas's shape because Android may size the window from the element.
  Object.assign(video.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: '240px',
    height: `${(240 * options.height) / options.width}px`,
    opacity: '0',
    pointerEvents: 'none',
  });
  video.srcObject = canvas.captureStream();
  document.body.append(video);

  const paint = () => {
    options.draw(ctx);
    if (options.playing && 'mediaSession' in navigator) {
      const state = options.playing() ? 'playing' : 'paused';
      if (navigator.mediaSession.playbackState !== state) {
        navigator.mediaSession.playbackState = state;
      }
    }
  };
  paint();
  session = { video, timer: setInterval(paint, options.intervalMs ?? 250), options };

  // Only ever tear down this window, not one opened after it.
  const end = () => {
    if (session?.video === video) teardown();
  };
  let pipWindow: PictureInPictureWindow;
  try {
    await video.play();
    pipWindow = await video.requestPictureInPicture();
  } catch (error) {
    end();
    throw error;
  }
  video.addEventListener('leavepictureinpicture', end, { once: true });

  const matchWindow = () => {
    if (session?.video !== video) return;
    const height = heightForWindow(canvas.width, canvas.height, pipWindow);
    if (height === null) return;
    // Resizing clears a canvas, so repaint straight away.
    canvas.height = height;
    paint();
  };
  pipWindow.addEventListener('resize', matchWindow);
  matchWindow();

  setActions(options.actions, true);
  setIsOpen(true);
}

export async function closeCanvasPip(): Promise<void> {
  if (!session) return;
  if (document.pictureInPictureElement === session.video) {
    await document.exitPictureInPicture().catch(() => {});
  }
  teardown();
}
