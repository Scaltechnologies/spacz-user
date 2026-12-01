/** studyhall-service payments API (see PaymentController / PaymentResponse). */

export type PaymentMethod = 'ONLINE' | 'PAY_AT_HALL';

/** Platform-wide setting an ADMIN controls: which methods checkout may offer. */
export type PaymentMode = 'ONLINE_ONLY' | 'PAY_AT_HALL_ONLY' | 'BOTH';

/**
 * ONLINE:      CREATED → PENDING → PROCESSING → SUCCESS | FAILED | CANCELLED | EXPIRED | REFUND_PENDING
 * PAY_AT_HALL: PENDING → [AWAITING_VENDOR_CONFIRMATION] → SUCCESS | CANCELLED | EXPIRED
 */
export type GatewayPaymentStatus =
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

export const OPEN_PAYMENT_STATUSES: GatewayPaymentStatus[] = [
  'CREATED',
  'PENDING',
  'PROCESSING',
  'AWAITING_VENDOR_CONFIRMATION',
];

export interface Payment {
  paymentId: number;
  status: GatewayPaymentStatus;
  paymentMethod: PaymentMethod;
  bookingId: number;
  bookingReference: string;
  studyHallId: number;
  seatId: number;
  description: string | null;
  amount: number;
  currency: string;
  failureReason: string | null;
  /** When the open checkout session / Pay-at-Hall code stops being valid. */
  expiresAt: string | null;
  confirmedAt: string | null;
  gatewayProvider: string | null;
  /** Present while an ONLINE payment is open: what Razorpay Checkout needs. */
  gatewayOrderId: string | null;
  /** The gateway's PUBLIC key id (never the secret). */
  gatewayKeyId: string | null;
  attemptNumber: number;
  /** Pay at Hall: returned only by the create call. The app keeps it on the device. */
  qrPayload?: string | null;
  verificationCode?: string | null;
}

/** What Razorpay Checkout's success handler returns; only the backend decides whether it is genuine. */
export interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export type TransactionType = 'PAYMENT' | 'REFUND';

/** A money movement in the ledger (GET /api/payments/transactions). */
export interface Transaction {
  id: number;
  transactionReference: string;
  type: TransactionType;
  status: 'PENDING' | 'SUCCESS';
  paymentId: number | null;
  bookingId: number | null;
  bookingReference: string | null;
  studyHallId: number | null;
  paymentMethod: PaymentMethod | null;
  amount: number;
  currency: string;
  gatewayPaymentId: string | null;
  gatewayRefundId: string | null;
  description: string | null;
  occurredAt: string;
  completedAt: string | null;
}

/** GET /api/bookings/{id}/history — status changes, payment attempts and ledger entries, oldest first. */
export interface BookingTimeline {
  bookingId: number;
  bookingReference: string;
  currentStatus: string;
  totalPrice: number;
  statusHistory: {
    fromStatus: string | null;
    toStatus: string;
    actorType: string;
    reason: string | null;
    paymentId: number | null;
    at: string;
  }[];
  payments: {
    paymentId: number;
    paymentMethod: PaymentMethod;
    status: GatewayPaymentStatus;
    amount: number;
    currency: string;
    failureReason: string | null;
    createdAt: string;
    updatedAt: string;
  }[];
  transactions: Transaction[];
}
