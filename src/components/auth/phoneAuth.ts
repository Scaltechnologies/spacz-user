import { FirebaseClientConfig } from '@/types/auth';

/**
 * Phone verification with Firebase Phone Auth, as required by POST /api/auth/pin/forgot (spacz-platform
 * docs/FIREBASE.md §2). Firebase sends the SMS and checks the code; the SPACZ API only receives the resulting
 * ID token. Shared by PhoneVerifier (WebView on phones) and PhoneVerifier.web.
 */
const SDK_VERSION = '12.12.0';
export const FIREBASE_SCRIPTS = [
  `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-app-compat.js`,
  `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-auth-compat.js`,
];

export interface FirebaseOptions {
  apiKey: string;
  authDomain: string;
  projectId: string;
}

export interface PhoneVerifierHandle {
  /** Sends the SMS. `phone` is in +91XXXXXXXXXX form. */
  sendCode: (options: FirebaseOptions, phone: string) => Promise<void>;
  /** Checks the code of the last SMS and resolves with the Firebase ID token. */
  confirmCode: (code: string) => Promise<string>;
}

export class PhoneAuthError extends Error {
  code: string;

  constructor(code: string) {
    super(messageFor(code));
    this.name = 'PhoneAuthError';
    this.code = code;
  }
}

/** The user closed the security check: not a failure, nothing to report. */
export const CANCELLED = 'spacz/cancelled';
export const UNAVAILABLE = 'spacz/unavailable';
export const LOAD_FAILED = 'spacz/load-failed';
export const TIMED_OUT = 'spacz/timeout';

function messageFor(code: string): string {
  switch (code) {
    case CANCELLED:
      return 'The security check was cancelled.';
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'Enter a valid 10-digit mobile number';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
    case 'auth/error-code:-39':
      return 'Too many OTP requests. Please wait a while before trying again.';
    case 'auth/invalid-verification-code':
    case 'auth/missing-verification-code':
      return 'Incorrect OTP. Check the code and try again.';
    case 'auth/code-expired':
    case 'auth/invalid-verification-id':
    case 'auth/missing-verification-id':
      return 'This OTP has expired. Tap Resend OTP to get a new one.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
    case 'auth/missing-app-credential':
      return 'The security check failed. Please try again.';
    case 'auth/network-request-failed':
    case 'auth/timeout':
    case LOAD_FAILED:
    case TIMED_OUT:
      return 'Could not connect. Check your internet connection and try again.';
    case 'auth/user-disabled':
      return 'This mobile number has been blocked. Please contact support.';
    default:
      return 'Password recovery is unavailable right now. Please try again later.';
  }
}

export function toPhoneAuthError(err: unknown): PhoneAuthError {
  if (err instanceof PhoneAuthError) return err;
  const code = (err as { code?: unknown } | null)?.code;
  return new PhoneAuthError(typeof code === 'string' && code ? code : UNAVAILABLE);
}

/** Throws when an admin has not enabled phone verification, or its app config is incomplete. */
export function toFirebaseOptions(config: FirebaseClientConfig): FirebaseOptions {
  const { phoneAuthEnabled, apiKey, projectId, authDomain } = config;
  if (!phoneAuthEnabled || !apiKey || !projectId) {
    if (__DEV__) console.warn('[PHONE AUTH] /api/auth/firebase/config is disabled or has no apiKey / projectId');
    throw new PhoneAuthError(UNAVAILABLE);
  }
  return { apiKey, projectId, authDomain: authDomain || `${projectId}.firebaseapp.com` };
}
