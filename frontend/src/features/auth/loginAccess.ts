import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY } from '@/lib/apiClient';
import { platform } from '@/platform';

/** The only address that shows the sign-in form. Every other one looks like a missing page. */
export const LOGIN_PATH = '/owner-login';

const BLOCKED_UNTIL_KEY = 'lp_login_blocked_until';
const BLOCK_MS = 24 * 60 * 60 * 1000;

/** The server blocks the network; this also blocks the browser if it moves to another network. */
export function blockLoginOnThisBrowser(): void {
  platform.storage.set(BLOCKED_UNTIL_KEY, String(Date.now() + BLOCK_MS));
}

export function isLoginBlockedOnThisBrowser(): boolean {
  return Number(platform.storage.get(BLOCKED_UNTIL_KEY) ?? 0) > Date.now();
}

export function hasStoredSession(): boolean {
  return Boolean(platform.storage.get(ACCESS_TOKEN_KEY) ?? platform.storage.get(REFRESH_TOKEN_KEY));
}
