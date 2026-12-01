import { ApiError, request } from '@/services/api';
import { PageResponse } from '@/types/common';
import {
  BookingTimeline,
  GatewayPaymentStatus,
  Payment,
  PaymentMethod,
  PaymentMode,
  RazorpaySuccess,
  Transaction,
} from '@/types/payment';
import { getItem, removeItem, setItem } from '@/utils/storage';

const money = (value: number | string | null | undefined) => Number(value ?? 0);

function toPayment(payment: Payment): Payment {
  return { ...payment, amount: money(payment.amount) };
}

function toTransaction(transaction: Transaction): Transaction {
  return { ...transaction, amount: money(transaction.amount) };
}

/** A fresh key per checkout visit: repeating the create call with it returns the same payment, never a second one. */
export function newIdempotencyKey(): string {
  const random = () => Math.random().toString(16).slice(2, 10);
  return `spacz-${Date.now().toString(16)}-${random()}-${random()}`;
}

/** GET /api/payments/mode — the same setting payment creation enforces. */
export async function getPaymentMode(): Promise<PaymentMode> {
  const body = await request<{ paymentMode: PaymentMode }>('/api/payments/mode');
  return body.paymentMode;
}

/**
 * POST /api/payments — starts paying for a PENDING booking. There is no amount: the server charges the
 * booking's own server-computed total. An open payment for the booking is returned instead of a new one.
 */
export async function createPayment(bookingId: string, method: PaymentMethod, idempotencyKey: string): Promise<Payment> {
  const payment = toPayment(
    await request<Payment>('/api/payments', {
      method: 'POST',
      body: { bookingId: Number(bookingId), paymentMethod: method },
      headers: { 'Idempotency-Key': idempotencyKey },
    })
  );
  // The Pay-at-Hall QR and code are returned exactly once; keep them so the student can show them at the counter.
  if (payment.paymentMethod === 'PAY_AT_HALL' && payment.verificationCode) {
    await savePayAtHallPass(payment.paymentId, {
      qrPayload: payment.qrPayload ?? null,
      verificationCode: payment.verificationCode,
    });
  }
  return payment;
}

/** GET /api/payments/{id} — poll while a payment is open. */
export async function getPayment(paymentId: number): Promise<Payment> {
  return toPayment(await request<Payment>(`/api/payments/${paymentId}`));
}

/** GET /api/payments/booking/{bookingId} — the latest payment of a booking, or null if none was started. */
export async function getLatestPaymentForBooking(bookingId: string): Promise<Payment | null> {
  try {
    return toPayment(await request<Payment>(`/api/payments/booking/${bookingId}`));
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/** POST /api/payments/{id}/verify — the backend checks the signature AND asks Razorpay for the real status. */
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

/** POST /api/payments/{id}/cancel — checkout dismissed. A charge that really happened still ends SUCCESS. */
export async function cancelPayment(paymentId: number): Promise<Payment> {
  return toPayment(await request<Payment>(`/api/payments/${paymentId}/cancel`, { method: 'POST' }));
}

/** POST /api/payments/{id}/retry — a new gateway attempt after FAILED / CANCELLED / EXPIRED (ONLINE only). */
export async function retryPayment(paymentId: number): Promise<Payment> {
  return toPayment(await request<Payment>(`/api/payments/${paymentId}/retry`, { method: 'POST' }));
}

/** GET /api/payments/history — every payment of every status, newest first. */
export async function getPaymentHistory(page = 0, status?: GatewayPaymentStatus): Promise<PageResponse<Payment>> {
  const body = await request<PageResponse<Payment>>('/api/payments/history', { query: { page, size: 20, status } });
  return { ...body, content: body.content.map(toPayment) };
}

/** GET /api/payments/transactions — money that actually moved: payments and refunds. */
export async function getTransactions(
  options: { page?: number; type?: 'PAYMENT' | 'REFUND'; bookingId?: string } = {}
): Promise<PageResponse<Transaction>> {
  const body = await request<PageResponse<Transaction>>('/api/payments/transactions', {
    query: { page: options.page ?? 0, size: 20, type: options.type, bookingId: options.bookingId },
  });
  return { ...body, content: body.content.map(toTransaction) };
}

/** GET /api/bookings/{id}/history — status changes, payment attempts and ledger entries. */
export async function getBookingTimeline(bookingId: string): Promise<BookingTimeline> {
  const body = await request<BookingTimeline>(`/api/bookings/${bookingId}/history`);
  return {
    ...body,
    totalPrice: money(body.totalPrice),
    payments: body.payments.map((payment) => ({ ...payment, amount: money(payment.amount) })),
    transactions: body.transactions.map(toTransaction),
  };
}

export function isOpenPayment(payment: Pick<Payment, 'status'> | null | undefined): boolean {
  return (
    !!payment &&
    ['CREATED', 'PENDING', 'PROCESSING', 'AWAITING_VENDOR_CONFIRMATION'].includes(payment.status)
  );
}

// ── Pay-at-Hall pass, kept on the device (SecureStore on native, localStorage on web) ──────────────

export interface PayAtHallPass {
  qrPayload: string | null;
  verificationCode: string;
}

const passKey = (paymentId: number) => `spacz.payAtHall.${paymentId}`;

async function savePayAtHallPass(paymentId: number, pass: PayAtHallPass): Promise<void> {
  try {
    await setItem(passKey(paymentId), JSON.stringify(pass));
  } catch {
    // Not fatal: the student still sees the pass on this screen.
  }
}

export async function getPayAtHallPass(paymentId: number): Promise<PayAtHallPass | null> {
  try {
    const raw = await getItem(passKey(paymentId));
    return raw ? (JSON.parse(raw) as PayAtHallPass) : null;
  } catch {
    return null;
  }
}

export async function forgetPayAtHallPass(paymentId: number): Promise<void> {
  await removeItem(passKey(paymentId)).catch(() => undefined);
}
