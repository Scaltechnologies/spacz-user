import { useEffect, useRef } from 'react';

import {
  RAZORPAY_CHECKOUT_JS,
  RazorpayCheckoutProps,
  checkoutOptions,
  toSuccess,
} from '@/components/payment/razorpay';

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let scriptPromise: Promise<void> | null = null;

/** Loads Razorpay's official checkout.js once per page. */
function loadCheckoutScript(): Promise<void> {
  if (typeof window !== 'undefined' && window.Razorpay) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_JS;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Could not load Razorpay Checkout. Check your internet connection or ad blocker.'));
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

/** Web: Razorpay Checkout opens as its own overlay on the page. Renders nothing itself. */
export function RazorpayCheckout({ payment, visible, prefill, onSuccess, onDismiss, onError }: RazorpayCheckoutProps) {
  const handlers = useRef({ onSuccess, onDismiss, onError });
  useEffect(() => {
    handlers.current = { onSuccess, onDismiss, onError };
  }, [onSuccess, onDismiss, onError]);

  useEffect(() => {
    if (!visible || !payment) return;
    let finished = false;
    let lastError: string | null = null;
    loadCheckoutScript()
      .then(() => {
        if (!window.Razorpay) throw new Error('Razorpay Checkout is not available.');
        const rzp = new window.Razorpay({
          ...checkoutOptions(payment, prefill),
          handler: (response: unknown) => {
            if (finished) return;
            finished = true;
            const success = toSuccess(response);
            if (success) handlers.current.onSuccess(success);
            else handlers.current.onError('Razorpay returned an incomplete response. Your payment status will be checked.');
          },
          modal: {
            confirm_close: true,
            ondismiss: () => {
              if (finished) return;
              finished = true;
              handlers.current.onDismiss(lastError);
            },
          },
        });
        rzp.on('payment.failed', (response) => {
          lastError = response?.error?.description ?? 'Payment failed';
        });
        rzp.open();
      })
      .catch((err: Error) => {
        if (finished) return;
        finished = true;
        handlers.current.onError(err.message);
      });
    // one checkout per open payment attempt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, payment?.paymentId, payment?.gatewayOrderId]);

  return null;
}
