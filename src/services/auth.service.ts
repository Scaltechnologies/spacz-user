import { Config } from '@/constants/config';
import { ApiError, request } from '@/services/api';
import { AuthResponse, FirebaseClientConfig, OtpRequestResult } from '@/types/auth';

/** auth-service phone OTP flow (via gateway). See spacz-platform docs/FRONTEND_INTEGRATION.md §2. */
export async function requestOtp(phone: string): Promise<OtpRequestResult> {
  if (phone === Config.testLogin?.phone) {
    return { phone, expiresInSeconds: 300, resendAfterSeconds: Config.otpResendSeconds, devCode: Config.testLogin.otp };
  }
  return request<OtpRequestResult>('/api/auth/otp/request', { method: 'POST', body: { phone }, auth: false });
}

/**
 * Verifies the code. Resolves with tokens for an existing account, or `null` when the
 * backend answers 422 REGISTRATION_REQUIRED (new number — the code stays valid).
 */
export async function verifyOtp(phone: string, code: string): Promise<AuthResponse | null> {
  if (phone === Config.testLogin?.phone) {
    if (code !== Config.testLogin.otp) throw new Error('Invalid OTP. Please try again.');
    return loginToTestAccount(Config.testLogin.email, Config.testLogin.password);
  }
  try {
    return await request<AuthResponse>('/api/auth/otp/verify', { method: 'POST', body: { phone, code }, auth: false });
  } catch (err) {
    if (err instanceof ApiError && err.code === 'REGISTRATION_REQUIRED') return null;
    throw otpError(err);
  }
}

/** Dev-only: logs in to the backend test account, creating it on first use. */
async function loginToTestAccount(email: string, password: string): Promise<AuthResponse> {
  if (!email || !password) {
    throw new Error('Test login is not set up. Add the test account to .env.local and restart Metro.');
  }
  try {
    return await loginWithPassword(email, password);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return registerWithPassword(email, password, 'Test', 'User');
    }
    throw err;
  }
}

/** Registers a new student: the same verify call repeated with the same code plus role and name. */
/**
 * A 401 from OTP verify means a wrong or expired code, not an expired session (which is what the generic
 * 401 message would otherwise say).
 */
function otpError(err: unknown): unknown {
  if (err instanceof ApiError && err.status === 401) {
    return new Error('That code is incorrect or has expired. Check the code or request a new one.');
  }
  return err;
}

export async function registerWithOtp(
  phone: string,
  code: string,
  firstName: string,
  lastName: string | null
): Promise<AuthResponse> {
  try {
    return await request<AuthResponse>('/api/auth/otp/verify', {
      method: 'POST',
      body: { phone, code, role: 'USER', firstName, lastName: lastName || undefined },
      auth: false,
    });
  } catch (err) {
    throw otpError(err);
  }
}

/** POST /api/auth/login — only used by the dev-only test login screen. */
export async function loginWithPassword(email: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/login', { method: 'POST', body: { email, password }, auth: false });
}

/** POST /api/auth/register/user — only used by the dev-only test login screen. */
export async function registerWithPassword(
  email: string,
  password: string,
  firstName: string,
  lastName: string | null
): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/register/user', {
    method: 'POST',
    body: { email, password, firstName, lastName: lastName || undefined },
    auth: false,
  });
}

/** A 401 from PIN login means a wrong email/phone or PIN, not an expired session. */
function pinError(err: unknown): unknown {
  if (err instanceof ApiError && err.status === 401) {
    return new Error('Incorrect email/phone or PIN. Please try again.');
  }
  return err;
}

/** POST /api/auth/pin/login. The account type is in the response (user.role). */
export async function loginWithPin(identifier: string, pin: string): Promise<AuthResponse> {
  try {
    return await request<AuthResponse>('/api/auth/pin/login', {
      method: 'POST',
      body: { identifier: identifier.trim(), pin },
      auth: false,
    });
  } catch (err) {
    throw pinError(err);
  }
}

/** POST /api/auth/pin/register: a new student account. The PIN is hashed by the server. */
export async function registerWithPin(input: {
  name: string;
  email: string | null;
  phone: string | null;
  pin: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/pin/register', {
    method: 'POST',
    body: {
      accountType: 'USER',
      name: input.name.trim(),
      email: input.email ?? undefined,
      phone: input.phone ?? undefined,
      pin: input.pin,
    },
    auth: false,
  });
}

/** GET /api/auth/firebase/config: whether phone verification is available, and what Firebase needs to start. */
export async function getFirebaseConfig(): Promise<FirebaseClientConfig> {
  return request<FirebaseClientConfig>('/api/auth/firebase/config', { auth: false });
}

/** The phone was verified more than 10 minutes ago (or the proof was refused): it must be verified again. */
export class VerificationExpiredError extends Error {
  constructor() {
    super('Your verification has expired. Please verify your mobile number again.');
    this.name = 'VerificationExpiredError';
  }
}

/**
 * POST /api/auth/pin/forgot: sets a new PIN for the student account that owns the phone number proved by the
 * Firebase ID token. The server clears a lockout, signs out every other session and answers with a new session.
 */
export async function resetForgottenPin(idToken: string, newPin: string): Promise<AuthResponse> {
  try {
    return await request<AuthResponse>('/api/auth/pin/forgot', {
      method: 'POST',
      body: { idToken, newPin, accountType: 'USER' },
      auth: false,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) throw new VerificationExpiredError();
    throw err;
  }
}

export async function logout(refreshToken: string): Promise<void> {
  await request<void>('/api/auth/logout', { method: 'POST', body: { refreshToken }, auth: false });
}

/**
 * DELETE /api/auth/me — permanently closes the student's account: the profile and identity documents are
 * erased, the phone number is released and every session is signed out. Bookings and payments remain only
 * as anonymous financial records.
 */
export async function deleteAccount(): Promise<void> {
  await request<void>('/api/auth/me', { method: 'DELETE' });
}
