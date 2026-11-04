import { router } from 'expo-router';
import { create } from 'zustand';

import { setSessionExpiredHandler } from '@/services/api';
import * as authService from '@/services/auth.service';
import { OtpRequestResult } from '@/types/auth';
import { User } from '@/types/user';
import { clearTokens, getToken } from '@/utils/storage';

interface AuthState {
  isHydrated: boolean;
  isAuthenticated: boolean;
  token: string | null;
  user: User | null;
  pendingPhoneNumber: string | null;
  otpRequest: OtpRequestResult | null;
  hydrate: () => Promise<void>;
  setPendingOtp: (result: OtpRequestResult) => void;
  loginSuccess: (user: User, token: string) => void;
  updateUser: (user: User) => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  isHydrated: false,
  isAuthenticated: false,
  token: null,
  user: null,
  pendingPhoneNumber: null,
  otpRequest: null,

  hydrate: async () => {
    const token = await getToken();
    if (!token) {
      set({ isHydrated: true, isAuthenticated: false, token: null });
      return;
    }
    try {
      const user = await authService.getCurrentUser();
      set({ isHydrated: true, isAuthenticated: true, token, user });
    } catch {
      // Offline at launch keeps the session, but a rejected refresh has already
      // cleared the stored tokens and must not be turned back into a login.
      const stillLoggedIn = Boolean(await getToken());
      set({ isHydrated: true, isAuthenticated: stillLoggedIn, token: stillLoggedIn ? token : null });
    }
  },

  setPendingOtp: (result) => set({ pendingPhoneNumber: result.phoneNumber, otpRequest: result }),

  loginSuccess: (user, token) => {
    set({ user, token, isAuthenticated: true, pendingPhoneNumber: null, otpRequest: null });
  },

  updateUser: (user) => set({ user }),

  logout: async () => {
    await clearTokens();
    set({ user: null, token: null, isAuthenticated: false });
  },
}));

setSessionExpiredHandler(() => {
  const { isHydrated, logout } = useAuthStore.getState();
  logout();
  // Before hydration the navigator isn't mounted yet; app/index.tsx redirects instead.
  if (isHydrated) router.replace('/(auth)/intro');
});
