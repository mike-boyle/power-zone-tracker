/**
 * The colour of the phone's status bar above the app. `index.html` sets it to
 * the page background for light and for dark; the player puts the zone colour
 * in both while it's showing one.
 */
const metas = () => document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');

export function setThemeColor(token: string): void {
  const color = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  if (!color) return;
  for (const meta of metas()) {
    meta.dataset.page ??= meta.content;
    meta.content = color;
  }
}

/** Back to the page background. */
export function resetThemeColor(): void {
  for (const meta of metas()) {
    if (meta.dataset.page) meta.content = meta.dataset.page;
  }
}
