import { getAuth, getIdToken, signInWithPhoneNumber, signOut } from '@react-native-firebase/auth';
import type { ConfirmationResult, User } from '@react-native-firebase/auth';

/**
 * Phone OTP through Firebase Phone Auth: Firebase sends the SMS and checks the code on the phone. The
 * backend never sees the code: it receives the Firebase ID token (POST /api/auth/otp/firebase) and reads
 * the verified number from it. See spacz-platform docs/FIREBASE.md.
 *
 * Native only (the web build uses firebasePhone.web.ts).
 */
export const phoneAuthAvailable = true;

let confirmation: ConfirmationResult | null = null;
let pendingPhone: string | null = null;

/** 10-digit Indian number (or +91…) → +91XXXXXXXXXX, the form Firebase needs. */
export function toE164(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  return `+91${digits}`;
}

/** Sends (or re-sends) the SMS code. */
export async function sendPhoneCode(phone: string): Promise<void> {
  const e164 = toE164(phone);
  const auth = getAuth();
  if (auth.currentUser) await signOut(auth).catch(() => undefined);
  try {
    confirmation = await signInWithPhoneNumber(auth, e164);
    pendingPhone = e164;
  } catch (err) {
    throw friendlyError(err, 'Could not send OTP. Please try again.');
  }
}

/** Checks the code the user typed and returns the Firebase ID token proving the number is theirs. */
export async function confirmPhoneCode(phone: string, code: string): Promise<string> {
  const e164 = toE164(phone);
  const auth = getAuth();
  // Android can read the SMS itself and sign in before the user types anything.
  let user: User | null = signedInAs(e164);
  if (!user) {
    if (!confirmation || pendingPhone !== e164) throw new Error('Please request a new OTP.');
    try {
      const credential = await confirmation.confirm(code.trim());
      user = credential?.user ?? signedInAs(e164);
    } catch (err) {
      user = signedInAs(e164); // auto-verified meanwhile
      if (!user) throw friendlyError(err, 'Could not verify the OTP. Please try again.');
    }
  }
  if (!user) throw new Error('Could not verify the OTP. Please request a new one.');
  return getIdToken(user, true);
}

/**
 * A fresh ID token for the number verified last (used to finish registration after a 422
 * REGISTRATION_REQUIRED, without a second SMS). Null when nothing is verified any more.
 */
export async function verifiedIdToken(phone: string): Promise<string | null> {
  const user = signedInAs(toE164(phone));
  return user ? getIdToken(user, true) : null;
}

/** Forgets the verification once the backend has issued SPACZ tokens (or on logout). */
export async function finishPhoneVerification(): Promise<void> {
  confirmation = null;
  pendingPhone = null;
  const auth = getAuth();
  if (auth.currentUser) await signOut(auth).catch(() => undefined);
}

function signedInAs(e164: string): User | null {
  const user = getAuth().currentUser;
  return user && user.phoneNumber === e164 ? user : null;
}

function friendlyError(err: unknown, fallback: string): Error {
  const code = (err as { code?: string })?.code ?? '';
  if (__DEV__) console.warn('[firebase-phone]', code, (err as Error)?.message);
  switch (code) {
    case 'auth/invalid-phone-number':
      return new Error('Enter a valid 10-digit mobile number.');
    case 'auth/invalid-verification-code':
      return new Error('That code is incorrect. Check the code or request a new one.');
    case 'auth/session-expired':
    case 'auth/code-expired':
      return new Error('This code has expired. Please request a new OTP.');
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return new Error('Too many attempts. Please wait a while and try again.');
    case 'auth/network-request-failed':
      return new Error('No internet connection. Please check your network and try again.');
    case 'auth/app-not-authorized':
    case 'auth/missing-client-identifier':
    case 'auth/invalid-app-credential':
    case 'auth/operation-not-allowed':
      return new Error('OTP login is not set up for this app yet. Please try again later.');
    default:
      return new Error(fallback);
  }
}
