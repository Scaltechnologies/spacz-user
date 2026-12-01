import { StyleSheet } from 'react-native';

import { Colors, DarkColors, LightColors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';

export type ColorScheme = 'light' | 'dark';

let activeScheme: ColorScheme = 'light';
/** Bumped on every palette change so createStyles knows to rebuild. */
let paletteVersion = 0;

/** Swaps the active palette. The app root remounts after this so every screen renders with it. */
export function applyColorScheme(scheme: ColorScheme) {
  if (scheme === activeScheme && paletteVersion > 0) return;
  Object.assign(Colors, scheme === 'dark' ? DarkColors : LightColors);
  activeScheme = scheme;
  paletteVersion += 1;
}

export function getColorScheme(): ColorScheme {
  return activeScheme;
}

type StyleInput = Parameters<typeof StyleSheet.create>[0];

/**
 * StyleSheet.create for styles that use theme colours. The factory runs again the first time a style is
 * read after a theme change, so module-level `styles` always reflect the active palette.
 */
export function createStyles<T extends StyleInput>(factory: () => T & StyleInput): Readonly<T> {
  let builtFor = -1;
  let sheet = {} as Readonly<T>;
  const current = () => {
    if (builtFor !== paletteVersion) {
      sheet = StyleSheet.create(factory());
      builtFor = paletteVersion;
    }
    return sheet;
  };
  return new Proxy({} as Readonly<T>, {
    get: (_target, key) => current()[key as keyof T],
    has: (_target, key) => key in current(),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_target, key) => Reflect.getOwnPropertyDescriptor(current(), key),
  });
}

export const Shadow = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
} as const;

export const Theme = {
  colors: Colors,
  spacing: Spacing,
  radius: Radius,
  typography: Typography,
  shadow: Shadow,
} as const;

export const BottomTabInset = 72;
export const MaxContentWidth = 800;
