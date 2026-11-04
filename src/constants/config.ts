export const Config = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  mockNetworkDelayMs: 400,
  // Skips the backend for this one number. Dev builds only, so it can't be used to log in to production.
  mockLogin: __DEV__ ? { phone: '9876543210', otp: '123456' } : null,
  otpResendSeconds: 300,
  currencySymbol: 'Rs.',
  supportEmail: 'support@spacz.com',
} as const;
