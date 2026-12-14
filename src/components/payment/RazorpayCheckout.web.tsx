import { useEffect, useRef } from 'react';

import { checkoutOptions, RAZORPAY_SCRIPT_URL, RazorpayCheckoutProps } from '@/components/payment/razorpay';
import { RazorpaySuccess } from '@/types/payment';

type RazorpayInstance = { open: () => void; on: (event: string, cb: (res: any) => void) => void };
type RazorpayCtor = new (options: object) => RazorpayInstance;

let scriptPromise: Promise<RazorpayCtor> | null = null;

function loadRazorpay(): Promise<RazorpayCtor> {
  const existing = (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
  if (existing) return Promise.resolve(existing);
  scriptPromise ??= new Promise<RazorpayCtor>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve((window as unknown as { Razorpay: RazorpayCtor }).Razorpay);
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Could not load Razorpay checkout'));
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

/** Razorpay Checkout on web: Razorpay's own checkout.js overlay. Renders nothing itself. */
export function RazorpayCheckout({ request, onSuccess, onDismiss, onFailedAttempt }: RazorpayCheckoutProps) {
  const callbacks = useRef({ onSuccess, onDismiss, onFailedAttempt });
  useEffect(() => {
    callbacks.current = { onSuccess, onDismiss, onFailedAttempt };
  });

  useEffect(() => {
    if (!request) return;
    let settled = false;
    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      cb();
    };
    loadRazorpay()
      .then((Razorpay) => {
        const rzp = new Razorpay({
          ...checkoutOptions(request),
          handler: (res: RazorpaySuccess) => finish(() => callbacks.current.onSuccess(res)),
          modal: { ondismiss: () => finish(callbacks.current.onDismiss), confirm_close: true },
        });
        rzp.on('payment.failed', (res) =>
          callbacks.current.onFailedAttempt?.(res?.error?.description ?? 'Payment failed')
        );
        rzp.open();
      })
      .catch((err: Error) => {
        callbacks.current.onFailedAttempt?.(err.message);
        finish(callbacks.current.onDismiss);
      });
  }, [request]);

  return null;
}
