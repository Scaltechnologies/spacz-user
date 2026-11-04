import { Config } from '@/constants/config';
import { ApiError, request } from '@/services/api';
import { AuthResponse, OtpRequestResult } from '@/types/auth';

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
    throw err;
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
export async function registerWithOtp(
  phone: string,
  code: string,
  firstName: string,
  lastName: string | null
): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/otp/verify', {
    method: 'POST',
    body: { phone, code, role: 'USER', firstName, lastName: lastName || undefined },
    auth: false,
  });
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

export async function logout(refreshToken: string): Promise<void> {
  await request<void>('/api/auth/logout', { method: 'POST', body: { refreshToken }, auth: false });
}
