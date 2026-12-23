/**
 * Removes the startup splash drawn by index.html.
 *
 * The splash covers the real start-up work (loading the app bundle and checking the
 * saved session), so it is dismissed when that work is done, not after a fixed delay.
 * A short floor keeps a near-instant load from flashing the splash for a single frame.
 */
const MIN_VISIBLE_MS = 650;
const LEAVE_ANIMATION_MS = 400;

let dismissed = false;

export function dismissSplash(): void {
  if (dismissed || typeof document === 'undefined') return;
  const splash = document.getElementById('app-splash');
  if (!splash) return;
  dismissed = true;

  const elapsed = typeof performance !== 'undefined' ? performance.now() : MIN_VISIBLE_MS;
  const wait = Math.max(0, MIN_VISIBLE_MS - elapsed);

  window.setTimeout(() => {
    splash.classList.add('is-leaving');
    splash.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => splash.remove(), LEAVE_ANIMATION_MS);
  }, wait);
}
