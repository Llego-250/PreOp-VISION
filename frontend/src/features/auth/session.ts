/**
 * Session state. The access token lives in memory (see api/tokens.ts); on reload
 * the stored refresh token is rotated for a new access token before /users/me.
 */
import { create } from 'zustand';
import { authApi, type RegisterInput } from '@/api/endpoints';
import { onSessionExpired, refreshAccessToken } from '@/api/http';
import { tokenStore } from '@/api/tokens';
import type { User } from '@/api/schemas';
import { queryClient } from '@/app/queryClient';

type Status = 'unknown' | 'authenticated' | 'anonymous';

interface SessionState {
  status: Status;
  user: User | null;
  expired: boolean;
  bootstrap: () => Promise<void>;
  signIn: (input: { email: string; password: string; rememberMe: boolean }) => Promise<User>;
  signUp: (input: RegisterInput) => Promise<User>;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
  /** Local-only teardown (account deleted, refresh failed). */
  clear: (expired?: boolean) => void;
}

let bootstrapping: Promise<void> | null = null;

export const useSession = create<SessionState>()((set, get) => ({
  status: 'unknown',
  user: null,
  expired: false,

  bootstrap: () => {
    bootstrapping ??= (async () => {
      if (!tokenStore.getAccess() && !(await refreshAccessToken())) {
        set({ status: 'anonymous', user: null });
        return;
      }
      try {
        set({ status: 'authenticated', user: await authApi.me() });
      } catch {
        tokenStore.clear();
        set({ status: 'anonymous', user: null });
      }
    })().finally(() => {
      bootstrapping = null;
    });
    return bootstrapping;
  },

  signIn: async ({ email, password, rememberMe }) => {
    const { user, tokens } = await authApi.login({ email, password, rememberMe });
    tokenStore.set(tokens, rememberMe);
    queryClient.clear();
    set({ status: 'authenticated', user, expired: false });
    return user;
  },

  signUp: async (input) => {
    const { user, tokens } = await authApi.register(input);
    tokenStore.set(tokens, false);
    queryClient.clear();
    set({ status: 'authenticated', user, expired: false });
    return user;
  },

  signOut: async () => {
    try {
      await authApi.logout(tokenStore.getRefresh());
    } catch {
      /* revoke best-effort; local sign-out always proceeds */
    }
    get().clear();
  },

  setUser: (user) => set({ user }),

  clear: (expired = false) => {
    tokenStore.clear();
    queryClient.clear();
    set({ status: 'anonymous', user: null, expired });
  },
}));

onSessionExpired(() => {
  if (useSession.getState().status === 'authenticated') useSession.getState().clear(true);
});
