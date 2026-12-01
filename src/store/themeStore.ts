import { Appearance } from 'react-native';
import { create } from 'zustand';

import { applyColorScheme, ColorScheme } from '@/constants/theme';
import { getItem, setItem } from '@/utils/storage';

export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_LABELS: Record<ThemePreference, string> = {
  light: 'Light Mode',
  dark: 'Dark Mode',
  system: 'System Default',
};

/** Device-only preference. Kept apart from the session keys, so logout and login never reset it. */
const STORAGE_KEY = 'spacz.theme';

function deviceScheme(): ColorScheme {
  return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
}

function resolve(preference: ThemePreference): ColorScheme {
  return preference === 'system' ? deviceScheme() : preference;
}

function isPreference(value: string | null): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

interface ThemeState {
  preference: ThemePreference;
  /** The scheme in use (System Default resolved against the device). */
  scheme: ColorScheme;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setPreference: (preference: ThemePreference) => Promise<void>;
}

export const useThemeStore = create<ThemeState>((set) => ({
  preference: 'system',
  scheme: 'light',
  isHydrated: false,

  hydrate: async () => {
    const saved = await getItem(STORAGE_KEY).catch(() => null);
    const preference = isPreference(saved) ? saved : 'system';
    const scheme = resolve(preference);
    applyColorScheme(scheme);
    set({ preference, scheme, isHydrated: true });
  },

  setPreference: async (preference) => {
    const scheme = resolve(preference);
    applyColorScheme(scheme);
    set({ preference, scheme });
    await setItem(STORAGE_KEY, preference).catch(() => undefined);
  },
}));

// System Default follows the device live (Android/iOS dark mode, or the browser's prefers-color-scheme).
Appearance.addChangeListener(({ colorScheme }) => {
  if (useThemeStore.getState().preference !== 'system') return;
  const scheme: ColorScheme = colorScheme === 'dark' ? 'dark' : 'light';
  applyColorScheme(scheme);
  useThemeStore.setState({ scheme });
});
