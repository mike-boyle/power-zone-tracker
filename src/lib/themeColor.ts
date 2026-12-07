/**
 * The colour of the phone's status bar above the app. It's the signature
 * orange (the page headers) except while the player is showing a zone.
 */
export function setThemeColor(token: string): void {
  const color = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (color && meta) meta.setAttribute('content', color);
}

export function resetThemeColor(): void {
  setThemeColor('--color-accent');
}
