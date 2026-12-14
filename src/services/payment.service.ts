import { ApiError, request } from '@/services/api';
import { OPEN_PAYMENT_STATUSES, PayAtHallPass, Payment, PaymentMethod, PaymentMode, RazorpaySuccess } from '@/types/payment';
import { getItem, removeItem, setItem, StorageKeys } from '@/utils/storage';

/**
 * Student side of the payments API (studyhall-service, routed by the gateway at /api/payments).
 * The client never sends a price: the amount is always the booking's server-computed total, and a
 * booking becomes CONFIRMED only when its payment succeeds.
 */

const toPayment = (payment: Payment): Payment => ({ ...payment, amount: Number(payment.amount ?? 0) });

export function isOpen(payment: Pick<Payment, 'status'>): boolean {
  return OPEN_PAYMENT_STATUSES.includes(payment.status);
}

/** GET /api/payments/mode — the same cached value the server enforces when a payment is created. */
export async function getPaymentMode(): Promise<PaymentMode> {
  const body = await request<{ paymentMode: PaymentMode }>('/api/payments/mode');
  return body.paymentMode ?? 'BOTH';
}

export function methodsForMode(mode: PaymentMode): PaymentMethod[] {
  if (mode === 'ONLINE_ONLY') return ['ONLINE'];
  if (mode === 'PAY_AT_HALL_ONLY') return ['PAY_AT_HALL'];
  return ['ONLINE', 'PAY_AT_HALL'];
}

/** A fresh key per checkout screen visit, so a double tap cannot open two payments. */
export function newIdempotencyKey(): string {
  const random = () => Math.random().toString(36).slice(2, 10);
  return `chk-${Date.now().toString(36)}-${random()}${random()}`;
}

/** POST /api/payments — returns the open payment instead when the booking already has one. */
export async function createPayment(
  bookingId: string,
  paymentMethod: PaymentMethod,
  idempotencyKey: string
): Promise<Payment> {
  const payment = toPayment(
    await request<Payment>('/api/payments', {
      method: 'POST',
      body: { bookingId: Number(bookingId), paymentMethod },
      headers: { 'Idempotency-Key': `${idempotencyKey}-${paymentMethod}` },
    })
  );
  if (payment.paymentMethod === 'PAY_AT_HALL' && payment.qrPayload && payment.verificationCode) {
    await savePayAtHallPass(payment.paymentId, {
      qrPayload: payment.qrPayload,
      verificationCode: payment.verificationCode,
    });
  }
  return payment;
}

/** GET /api/payments/{id} */
export async function getPayment(paymentId: number): Promise<Payment> {
  return toPayment(await request<Payment>(`/api/payments/${paymentId}`));
}

/** GET /api/payments/booking/{bookingId} — the latest payment, or null when there is none yet. */
export async function getLatestPaymentForBooking(bookingId: string): Promise<Payment | null> {
  try {
    return toPayment(await request<Payment>(`/api/payments/booking/${bookingId}`));
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/** POST /api/payments/{id}/verify — the backend checks the signature and asks Razorpay for the live status. */
export async function verifyPayment(paymentId: number, result: RazorpaySuccess): Promise<Payment> {
  return toPayment(
    await request<Payment>(`/api/payments/${paymentId}/verify`, {
      method: 'POST',
      body: {
        gatewayOrderId: result.razorpay_order_id,
        gatewayPaymentId: result.razorpay_payment_id,
        gatewaySignature: result.razorpay_signature,
      },
    })
  );
}

/** POST /api/payments/{id}/cancel — a charge that really happened still comes back SUCCESS. */
export async function cancelPayment(paymentId: number): Promise<Payment> {
  const payment = toPayment(await request<Payment>(`/api/payments/${paymentId}/cancel`, { method: 'POST' }));
  if (!isOpen(payment)) await clearPayAtHallPass(paymentId);
  return payment;
}

/** POST /api/payments/{id}/retry — ONLINE only; a new Razorpay order on the same payment. */
export async function retryPayment(paymentId: number): Promise<Payment> {
  return toPayment(await request<Payment>(`/api/payments/${paymentId}/retry`, { method: 'POST' }));
}

const passKey = (paymentId: number) => `${StorageKeys.payAtHallPassPrefix}${paymentId}`;

export async function savePayAtHallPass(paymentId: number, pass: PayAtHallPass): Promise<void> {
  await setItem(passKey(paymentId), JSON.stringify(pass));
}

export async function getPayAtHallPass(paymentId: number): Promise<PayAtHallPass | null> {
  const raw = await getItem(passKey(paymentId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PayAtHallPass;
  } catch {
    return null;
  }
}

export async function clearPayAtHallPass(paymentId: number): Promise<void> {
  await removeItem(passKey(paymentId)).catch(() => undefined);
}

/** User-facing text for the payment error codes in docs/PAYMENTS.md. */
export function paymentErrorMessage(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null;
  switch (err.code) {
    case 'BOOKING_HOLD_EXPIRED':
      return 'Your seat hold has expired. Please select the seat again.';
    case 'BOOKING_NOT_PAYABLE':
      return 'This booking can no longer be paid for.';
    case 'PAYMENT_ALREADY_SUCCESSFUL':
      return 'This booking is already paid.';
    case 'PAYMENT_ALREADY_PROCESSING':
      return 'A payment for this booking is already in progress. Please wait a moment.';
    case 'ONLINE_PAYMENT_DISABLED':
      return 'Online payment is turned off right now. Please choose Pay at Hall.';
    case 'PAY_AT_HALL_DISABLED':
      return 'This study hall does not accept Pay at Hall. Please pay online.';
    case 'PAYMENT_GATEWAY_NOT_CONFIGURED':
      return 'Online payment is not available right now. Please try Pay at Hall or try again later.';
    case 'PAYMENT_GATEWAY_ERROR':
      return 'The payment gateway did not respond. Please try again.';
    case 'PAYMENT_SIGNATURE_INVALID':
      return 'We could not verify this payment. If money was deducted, it will be refunded automatically.';
    case 'PAYMENT_EXPIRED':
      return 'This payment session has expired. Please start again.';
    default:
      return null;
  }
}
