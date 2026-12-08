/** Light theme (the original SPACZ palette). */
export const LightColors = {
  primary: '#1976ED',
  /** Strong brand text colour (headings, highlighted labels). */
  primaryDark: '#123B6D',
  primaryLight: '#E8F1FD',
  /** Deep brand surface that stays dark in both themes (with white text on it). */
  brandDeep: '#123B6D',
  /** Amber "focus dot" from the S mark: marks what is active or selected. */
  accent: '#F59E0B',
  /** Category tiles and soft brand surfaces. */
  tile: '#F0F4FA',
  /** Search box and unselected chips. */
  field: '#F2F4F7',

  background: '#FFFFFF',
  surface: '#F6F7F9',
  surfaceAlt: '#EEF1F5',

  text: '#1A1D1F',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',
  textInverse: '#FFFFFF',

  border: '#E5E7EB',
  divider: '#EDEFF2',

  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',

  overlay: 'rgba(17, 24, 39, 0.5)',

  seatAvailable: '#FFFFFF',
  seatAvailableBorder: '#9CC3F5',
  seatOccupied: '#F3D9DC',
  seatOccupiedText: '#B4535F',
  seatBlocked: '#4B5563',
  seatUnavailable: '#E5E7EB',
  seatSelected: '#1976ED',

  successLight: '#E7F8F1',
  warningLight: '#FEF5E7',
  errorLight: '#FDECEC',
  /** Readable text on the *Light backgrounds above. */
  successText: '#047857',
  warningText: '#B45309',
  errorText: '#B91C1C',

  /** Always white / black: text on brand colours, QR backgrounds. */
  white: '#FFFFFF',
  black: '#000000',
};

export type Palette = { [K in keyof typeof LightColors]: string };

/** Dark theme: same roles, dark surfaces and light text. */
export const DarkColors: Palette = {
  primary: '#4C93F5',
  primaryDark: '#A8CBFA',
  primaryLight: '#17304F',
  brandDeep: '#123B6D',
  accent: '#FBBF24',
  tile: '#1A2433',
  field: '#1E222A',

  background: '#0F1115',
  surface: '#181B21',
  surfaceAlt: '#222630',

  text: '#ECEEF2',
  textSecondary: '#A3AAB8',
  textMuted: '#6F7685',
  textInverse: '#0F1115',

  border: '#2C313B',
  divider: '#232730',

  success: '#34D399',
  warning: '#FBBF24',
  error: '#F87171',

  overlay: 'rgba(0, 0, 0, 0.65)',

  seatAvailable: '#181B21',
  seatAvailableBorder: '#3D6DB0',
  seatOccupied: '#4A2A2F',
  seatOccupiedText: '#F2A7B0',
  seatBlocked: '#6B7280',
  seatUnavailable: '#2C313B',
  seatSelected: '#4C93F5',

  successLight: '#123326',
  warningLight: '#3A2C10',
  errorLight: '#3D1C1C',
  successText: '#6EE7B7',
  warningText: '#FCD34D',
  errorText: '#FCA5A5',

  white: '#FFFFFF',
  black: '#000000',
};

/**
 * The active palette. Its values are swapped in place when the theme changes (see applyColorScheme in
 * theme.ts), so `Colors.x` read during render is always current. Never cache a colour at module level.
 */
export const Colors: Palette = { ...LightColors };

export type ColorName = keyof Palette;
