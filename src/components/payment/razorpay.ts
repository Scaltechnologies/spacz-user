import { RazorpaySuccess } from '@/types/payment';

export const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

/** What the checkout screen hands to Razorpay. The amount comes from the server-side order. */
export interface RazorpayRequest {
  keyId: string;
  orderId: string;
  description: string;
  prefill?: { name?: string; email?: string; contact?: string };
}

export interface RazorpayCheckoutProps {
  /** Opens checkout while set; the parent clears it from any of the callbacks. */
  request: RazorpayRequest | null;
  onSuccess: (result: RazorpaySuccess) => void;
  /** Closed without a successful payment (the backend is asked whether money moved anyway). */
  onDismiss: () => void;
  /** Razorpay reported a failed attempt; checkout stays open so the student can try again. */
  onFailedAttempt?: (reason: string) => void;
}

/** Razorpay Checkout options shared by the web and native implementations. */
export function checkoutOptions(request: RazorpayRequest) {
  return {
    key: request.keyId,
    order_id: request.orderId,
    name: 'SPACZ',
    description: request.description,
    prefill: request.prefill ?? {},
    theme: { color: '#1976ED' },
    retry: { enabled: true },
  };
}
