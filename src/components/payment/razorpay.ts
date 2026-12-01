import { Config } from '@/constants/config';
import { Payment, RazorpaySuccess } from '@/types/payment';

export const RAZORPAY_CHECKOUT_JS = 'https://checkout.razorpay.com/v1/checkout.js';

export interface RazorpayCheckoutProps {
  /** The open ONLINE payment returned by POST /api/payments (or /retry). */
  payment: Payment | null;
  visible: boolean;
  prefill?: { name?: string; contact?: string; email?: string };
  /** Razorpay's success handler fired. NOT proof of payment: pass it to the backend to verify. */
  onSuccess: (result: RazorpaySuccess) => void;
  /** The student closed checkout. `lastError` is Razorpay's description of a failed attempt, if any. */
  onDismiss: (lastError: string | null) => void;
  /** Checkout could not be opened at all (script blocked, offline …). */
  onError: (message: string) => void;
}

/** Options for Razorpay Checkout. Only the PUBLIC key id is ever sent to the device. */
export function checkoutOptions(payment: Payment, prefill: RazorpayCheckoutProps['prefill']) {
  return {
    key: payment.gatewayKeyId,
    order_id: payment.gatewayOrderId,
    amount: Math.round(payment.amount * 100),
    currency: payment.currency || 'INR',
    name: Config.businessName,
    description: payment.description ?? `Booking ${payment.bookingReference}`,
    prefill: {
      name: prefill?.name ?? '',
      contact: prefill?.contact ?? '',
      email: prefill?.email ?? '',
    },
    notes: { bookingReference: payment.bookingReference },
    theme: { color: '#1976ED' },
  };
}

/** Razorpay's success payload, validated before it goes anywhere. */
export function toSuccess(payload: unknown): RazorpaySuccess | null {
  if (!payload || typeof payload !== 'object') return null;
  const value = payload as Record<string, unknown>;
  const orderId = value.razorpay_order_id;
  const paymentId = value.razorpay_payment_id;
  const signature = value.razorpay_signature;
  if (typeof orderId !== 'string' || typeof paymentId !== 'string' || typeof signature !== 'string') return null;
  return { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature };
}
