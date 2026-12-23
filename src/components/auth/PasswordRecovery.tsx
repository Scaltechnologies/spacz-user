import { createContext, ReactNode, useContext, useRef, useState } from 'react';

import { CANCELLED, PhoneAuthError, PhoneVerifierHandle, toFirebaseOptions } from '@/components/auth/phoneAuth';
import { PhoneVerifier } from '@/components/auth/PhoneVerifier';
import { Config } from '@/constants/config';
import { errorMessage } from '@/services/api';
import * as authService from '@/services/auth.service';

/** The backend accepts a phone verification for 10 minutes; stop a little earlier than that. */
const VERIFICATION_TTL_MS = 9.5 * 60 * 1000;

interface PasswordRecoveryValue {
  /** The 10-digit number the last OTP was sent to. */
  phone: string | null;
  /** ISO time from which another OTP may be requested. */
  resendAt: string | null;
  isVerified: boolean;
  isComplete: boolean;
  sendOtp: (phone: string) => Promise<void>;
  verifyOtp: (code: string) => Promise<void>;
  resetPin: (newPin: string) => Promise<void>;
}

const PasswordRecoveryContext = createContext<PasswordRecoveryValue | null>(null);

/**
 * State of one password recovery, shared by the forgot-password screens. The proof of verification lives only in
 * memory here: it is never stored, put in a route parameter or logged, and it is gone when the user leaves.
 */
export function PasswordRecoveryProvider({ children }: { children: ReactNode }) {
  const verifier = useRef<PhoneVerifierHandle>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState<string | null>(null);
  const [proof, setProof] = useState<{ idToken: string; verifiedAt: number } | null>(null);
  const [isComplete, setIsComplete] = useState(false);

  async function sendOtp(nextPhone: string) {
    const options = toFirebaseOptions(await authService.getFirebaseConfig());
    if (!verifier.current) throw new PhoneAuthError(CANCELLED);
    await verifier.current.sendCode(options, `+91${nextPhone}`);
    setProof(null);
    setIsComplete(false);
    setPhone(nextPhone);
    setResendAt(new Date(Date.now() + Config.otpResendSeconds * 1000).toISOString());
  }

  async function verifyOtp(code: string) {
    if (!verifier.current) throw new PhoneAuthError(CANCELLED);
    const idToken = await verifier.current.confirmCode(code);
    setProof({ idToken, verifiedAt: Date.now() });
  }

  async function resetPin(newPin: string) {
    if (!proof || Date.now() - proof.verifiedAt > VERIFICATION_TTL_MS) {
      throw new authService.VerificationExpiredError();
    }
    const session = await authService.resetForgottenPin(proof.idToken, newPin);
    setProof(null);
    setIsComplete(true);
    // The API answers with a new session, but this flow ends at the login screen: sign it out, never store it.
    authService.logout(session.refreshToken).catch(() => undefined);
  }

  return (
    <PasswordRecoveryContext.Provider
      value={{ phone, resendAt, isVerified: proof !== null, isComplete, sendOtp, verifyOtp, resetPin }}>
      {children}
      <PhoneVerifier ref={verifier} />
    </PasswordRecoveryContext.Provider>
  );
}

export function usePasswordRecovery(): PasswordRecoveryValue {
  const value = useContext(PasswordRecoveryContext);
  if (!value) throw new Error('usePasswordRecovery must be used inside PasswordRecoveryProvider');
  return value;
}

/** Message for a failed step, or null when the user cancelled it themselves. */
export function recoveryErrorMessage(err: unknown, fallback: string): string | null {
  if (err instanceof PhoneAuthError && err.code === CANCELLED) return null;
  return errorMessage(err, fallback);
}
