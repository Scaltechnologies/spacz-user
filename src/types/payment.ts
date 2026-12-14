/** studyhall-service payment enums (see backend docs/PAYMENTS.md). */
export type PaymentMethod = 'ONLINE' | 'PAY_AT_HALL';

/** Platform-wide switch set by an admin: which method(s) checkout accepts. */
export type PaymentMode = 'ONLINE_ONLY' | 'PAY_AT_HALL_ONLY' | 'BOTH';

export type PaymentRecordStatus =
  | 'CREATED'
  | 'PENDING'
  | 'PROCESSING'
  | 'AWAITING_VENDOR_CONFIRMATION'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export const OPEN_PAYMENT_STATUSES: PaymentRecordStatus[] = [
  'CREATED',
  'PENDING',
  'PROCESSING',
  'AWAITING_VENDOR_CONFIRMATION',
];

/** studyhall-service PaymentResponse. */
export interface Payment {
  paymentId: number;
  status: PaymentRecordStatus;
  paymentMethod: PaymentMethod;
  bookingId: number;
  bookingReference: string;
  studyHallId: number;
  seatId: number;
  vendorId: number;
  description: string | null;
  amount: number;
  currency: string;
  failureReason: string | null;
  expiresAt: string | null;
  confirmedAt: string | null;
  gatewayProvider: string | null;
  /** Present while an ONLINE payment is open: what Razorpay Checkout needs. */
  gatewayOrderId: string | null;
  /** Razorpay PUBLIC key id (never the secret). */
  gatewayKeyId: string | null;
  attemptNumber: number;
  /** Pay at Hall: returned ONLY by the create call. Kept on the device afterwards. */
  qrPayload?: string;
  verificationCode?: string;
}

/** The fields Razorpay Checkout's success handler returns. */
export interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

/** The one-time Pay at Hall secrets, stored on the device so the pass can be shown again. */
export interface PayAtHallPass {
  qrPayload: string;
  verificationCode: string;
}
