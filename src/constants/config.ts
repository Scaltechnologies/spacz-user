import Constants from 'expo-constants';

/**
 * SPACZ gateway URL — single source: EXPO_PUBLIC_API_BASE_URL (.env, inlined when Metro bundles).
 * - Set (production / preview builds, or to force a host): used as-is.
 * - Empty in development: the gateway on the same PC that serves this bundle, i.e.
 *   http://<metro host>:<EXPO_PUBLIC_API_PORT or 8080>. Expo Go / a dev build on a phone gets the PC's
 *   current Wi-Fi IP from Metro, so a DHCP change of the PC's IP never leaves the app on a stale address.
 *   (Not for tunnel mode — set the URL explicitly there.)
 */
function resolveApiBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  // native: the PC serving the bundle (Expo Go / dev build); web: the page's own host (same PC)
  const metroHost =
    Constants.expoConfig?.hostUri?.split(':')[0] ?? (typeof window !== 'undefined' ? window.location?.hostname : undefined);
  if (__DEV__ && metroHost) return `http://${metroHost}:${process.env.EXPO_PUBLIC_API_PORT || '8080'}`;
  return '';
}

export const Config = {
  apiBaseUrl: resolveApiBaseUrl(),
  otpResendSeconds: 30,
  // Off until production has the routes. (Offers are shown whenever GET /api/offers returns any.)
  features: {
    documents: false,
    feedback: false,
    /**
     * Refunds are TEMPORARILY DISABLED until the refund backend integration is ready: refund options show a
     * "Coming soon" message and no refund request is made. The refund UI and API calls are kept for later.
     */
    refunds: false,
  },
  refundsUnavailableMessage:
    'Refunds are temporarily unavailable in the app. This feature is coming soon. For help with a payment, contact support.',
  booking: {
    /** studyhall-service spacz.booking.max-advance-days: the latest a booking may start. */
    maxAdvanceDays: 90,
    /** How often an open payment's status is re-read while the student waits. */
    paymentPollMs: 3000,
  },
  // Shown in Razorpay Checkout and on legal pages.
  businessName: 'SPACZ',
  // Dev builds only: this number and code log in to a real backend test account from .env.local.
  testLogin: __DEV__
    ? {
        phone: '9876543210',
        otp: '123456',
        email: process.env.EXPO_PUBLIC_TEST_LOGIN_EMAIL ?? '',
        password: process.env.EXPO_PUBLIC_TEST_LOGIN_PASSWORD ?? '',
      }
    : null,
  currencySymbol: 'Rs.',
  supportEmail: 'support@spacz.com',
} as const;
