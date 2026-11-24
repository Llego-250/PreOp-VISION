/**
 * JWT storage (SRS §11.2 requires documenting refresh, revocation and storage).
 *
 * - Access token: memory only. Never persisted, never logged.
 * - Refresh token: sessionStorage by default (cleared when the tab closes);
 *   localStorage only when the user ticks "Keep me signed in on this device".
 *   Web storage is readable by injected script, so the strict CSP and
 *   "no untrusted HTML" rules matter. Moving the refresh token to an HttpOnly
 *   cookie is the recommended backend follow-up (see frontend/README.md).
 * - Rotation: the backend rotates and blacklists refresh tokens on every refresh.
 * - Revocation: sign-out posts the refresh token to /auth/logout/ and clears both stores.
 */
const REFRESH_KEY = 'pv.refresh';

let accessToken: string | null = null;

function safeStorage(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

interface TokenStore {
  getAccess(): string | null;
  getRefresh(): string | null;
  isPersistent(): boolean;
  set(tokens: { access: string; refresh: string }, persist?: boolean): void;
  clear(): void;
}

export const tokenStore: TokenStore = {
  getAccess: () => accessToken,
  getRefresh(): string | null {
    return (
      safeStorage('session')?.getItem(REFRESH_KEY) ??
      safeStorage('local')?.getItem(REFRESH_KEY) ??
      null
    );
  },
  isPersistent(): boolean {
    return Boolean(safeStorage('local')?.getItem(REFRESH_KEY));
  },
  set(tokens: { access: string; refresh: string }, persist = tokenStore.isPersistent()) {
    accessToken = tokens.access;
    safeStorage('session')?.removeItem(REFRESH_KEY);
    safeStorage('local')?.removeItem(REFRESH_KEY);
    safeStorage(persist ? 'local' : 'session')?.setItem(REFRESH_KEY, tokens.refresh);
  },
  clear() {
    accessToken = null;
    safeStorage('session')?.removeItem(REFRESH_KEY);
    safeStorage('local')?.removeItem(REFRESH_KEY);
  },
};
