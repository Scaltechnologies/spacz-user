/**
 * Web build: React Native Firebase is native only, so phone OTP falls back to the backend's own
 * /api/auth/otp/request + /otp/verify (see auth.service.ts).
 */
export const phoneAuthAvailable = false;

const unsupported = () => Promise.reject(new Error('OTP login is available in the SPACZ mobile app.'));

export function toE164(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return phone.trim().startsWith('+') ? `+${digits}` : `+91${digits.slice(-10)}`;
}

export const sendPhoneCode = (_phone: string): Promise<void> => unsupported();
export const confirmPhoneCode = (_phone: string, _code: string): Promise<string> => unsupported();
export const verifiedIdToken = async (_phone: string): Promise<string | null> => null;
export const finishPhoneVerification = async (): Promise<void> => undefined;
