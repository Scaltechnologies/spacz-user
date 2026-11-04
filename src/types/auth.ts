export interface OtpRequestResult {
  phoneNumber: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  /** Only returned by non-production backends, so testers can log in without an SMS. */
  devCode: string | null;
}

export type OtpVerifyResult =
  | { isNewUser: false; token: string }
  | { isNewUser: true; token: null };

export interface RegisterPayload {
  fullName: string;
  email: string;
  dateOfBirth: string;
  aspiringFor: string[];
}
