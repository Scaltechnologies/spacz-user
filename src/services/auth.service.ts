import { Config } from '@/constants/config';
import { ApiError, AuthTokens, isMockSession, MOCK_SESSION_TOKEN, request } from '@/services/api';
import { addAspiringPrograms, getProfile, splitFullName, updateProfile } from '@/services/profile.service';
import { OtpRequestResult, OtpVerifyResult, RegisterPayload } from '@/types/auth';
import { AspiringCategory } from '@/types/common';
import { User } from '@/types/user';
import { dmyToIso } from '@/utils/date';
import { getRefreshToken, saveTokens } from '@/utils/storage';

interface OtpRequestResponse {
  expiresInSeconds?: number;
  resendAfterSeconds?: number;
  devCode?: string | null;
}

// A new phone number gets 422 REGISTRATION_REQUIRED from /otp/verify and the code
// stays valid, so it's kept here to repeat the same call with the registration details.
let pendingVerification: { phone: string; code: string } | null = null;

async function postOtpVerify(body: Record<string, unknown>): Promise<string> {
  const tokens = await request<AuthTokens>('/api/auth/otp/verify', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(body),
  });
  await saveTokens(tokens.accessToken, tokens.refreshToken);
  pendingVerification = null;
  return tokens.accessToken;
}

export async function requestOtp(phoneNumber: string): Promise<OtpRequestResult> {
  if (phoneNumber === Config.mockLogin?.phone) {
    return {
      phoneNumber,
      expiresInSeconds: Config.otpResendSeconds,
      resendAfterSeconds: Config.otpResendSeconds,
      devCode: Config.mockLogin.otp,
    };
  }
  const result = await request<OtpRequestResponse>('/api/auth/otp/request', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ phone: phoneNumber }),
  });
  return {
    phoneNumber,
    expiresInSeconds: result.expiresInSeconds ?? Config.otpResendSeconds,
    resendAfterSeconds: result.resendAfterSeconds ?? Config.otpResendSeconds,
    devCode: result.devCode ?? null,
  };
}

export async function verifyOtp(phoneNumber: string, otp: string): Promise<OtpVerifyResult> {
  const code = otp.trim();
  if (phoneNumber === Config.mockLogin?.phone) {
    if (code !== Config.mockLogin.otp) throw new Error('Invalid OTP. Please try again.');
    await saveTokens(MOCK_SESSION_TOKEN, MOCK_SESSION_TOKEN);
    return { isNewUser: false, token: MOCK_SESSION_TOKEN };
  }
  try {
    const token = await postOtpVerify({ phone: phoneNumber, code });
    return { isNewUser: false, token };
  } catch (err) {
    if (err instanceof ApiError && err.status === 422 && err.code === 'REGISTRATION_REQUIRED') {
      pendingVerification = { phone: phoneNumber, code };
      return { isNewUser: true, token: null };
    }
    throw err;
  }
}

export async function register(payload: RegisterPayload): Promise<{ user: User; token: string }> {
  if (!pendingVerification) throw new Error('Your OTP session has ended. Please log in again.');

  // OTP registration has no email field and no route to set one afterwards, so
  // payload.email isn't saved until the backend supports it.
  const token = await postOtpVerify({
    ...pendingVerification,
    role: 'USER',
    ...splitFullName(payload.fullName),
  });

  // The account now exists, so a failure saving these extras shouldn't block login.
  const dateOfBirth = dmyToIso(payload.dateOfBirth);
  if (dateOfBirth) await updateProfile({ dateOfBirth }).catch(() => {});
  await addAspiringPrograms(payload.aspiringFor as AspiringCategory[]).catch(() => {});

  return { user: await getProfile(), token };
}

export async function getCurrentUser(): Promise<User> {
  return getProfile();
}

export async function logout(): Promise<void> {
  if (await isMockSession()) return;
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return;
  // Local sign-out must still work offline; the access token expires on its own.
  await request('/api/auth/logout', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ refreshToken }),
  }).catch(() => {});
}
