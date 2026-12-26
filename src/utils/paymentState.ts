import { Booking } from '@/types/booking';
import { GatewayPaymentStatus, Payment, PaymentMethod } from '@/types/payment';

export type Tone = 'success' | 'warning' | 'error' | 'neutral' | 'primary';

/**
 * One wording for a booking's payment state everywhere in the app. A booking is "Paid" only once the
 * backend CONFIRMED it (a verified online payment, or a Pay-at-Hall payment the hall recorded).
 */
export function bookingPaymentLabel(
  booking: Pick<Booking, 'status' | 'holdExpiresAt' | 'holdType' | 'releaseCheckPending'>,
  payment?: Pick<Payment, 'status' | 'paymentMethod'> | null
): { label: string; tone: Tone } {
  switch (booking.status) {
    case 'CONFIRMED':
      return { label: 'Paid · Confirmed', tone: 'success' };
    case 'COMPLETED':
      return { label: 'Completed', tone: 'neutral' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'neutral' };
    case 'EXPIRED':
      return { label: 'Expired', tone: 'neutral' };
  }
  // The hold is over, but the seat is released only after the bank confirms that nothing was paid.
  if (booking.releaseCheckPending) return { label: 'Checking payment', tone: 'warning' };
  // An online payment in progress keeps its seat past the hold time, until the bank answers.
  if (booking.holdType !== 'ONLINE_PAYMENT' && booking.holdExpiresAt && new Date(booking.holdExpiresAt).getTime() <= Date.now()) {
    return { label: 'Hold expired', tone: 'neutral' };
  }
  if (payment?.paymentMethod === 'PAY_AT_HALL' && ['PENDING', 'AWAITING_VENDOR_CONFIRMATION'].includes(payment.status)) {
    return { label: 'Pay at hall', tone: 'warning' };
  }
  if (payment && (payment.status === 'PROCESSING' || payment.status === 'PENDING')) {
    return { label: 'Payment processing', tone: 'warning' };
  }
  return { label: 'Payment pending', tone: 'error' };
}

const PAYMENT_STATUS_LABEL: Record<GatewayPaymentStatus, { label: string; tone: Tone }> = {
  CREATED: { label: 'Started', tone: 'neutral' },
  PENDING: { label: 'Pending', tone: 'warning' },
  PROCESSING: { label: 'Processing', tone: 'warning' },
  AWAITING_VENDOR_CONFIRMATION: { label: 'Awaiting hall', tone: 'warning' },
  SUCCESS: { label: 'Successful', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'error' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
  REFUND_PENDING: { label: 'Refund pending', tone: 'warning' },
  REFUNDED: { label: 'Refunded', tone: 'primary' },
};

export function paymentStatusLabel(status: GatewayPaymentStatus) {
  return PAYMENT_STATUS_LABEL[status] ?? { label: status, tone: 'neutral' as Tone };
}

export type CheckoutOutcomeKind = 'confirmed' | 'payAtHall' | 'processing' | 'notPaid' | 'closed';

/** What checkout ended in, from the server's booking and payment alone. */
export function checkoutOutcome(
  booking: Pick<Booking, 'status'>,
  payment: Pick<Payment, 'status' | 'paymentMethod'> | null
): CheckoutOutcomeKind {
  if (booking.status === 'CONFIRMED' || booking.status === 'COMPLETED') return 'confirmed';
  if (booking.status !== 'PENDING') return 'closed';
  // Money arrived but could not be used for this booking: it is going back.
  if (payment?.status === 'REFUND_PENDING' || payment?.status === 'REFUNDED') return 'closed';
  if (payment?.paymentMethod === 'PAY_AT_HALL' && ['PENDING', 'AWAITING_VENDOR_CONFIRMATION'].includes(payment.status)) return 'payAtHall';
  // SUCCESS with a booking that is still PENDING: the confirmation is on its way.
  if (payment && ['CREATED', 'PENDING', 'PROCESSING', 'SUCCESS'].includes(payment.status)) return 'processing';
  return 'notPaid';
}

export function paymentMethodLabel(method: PaymentMethod | null | undefined): string {
  if (method === 'PAY_AT_HALL') return 'Pay at hall';
  if (method === 'ONLINE') return 'Online (Razorpay)';
  return '—';
}
