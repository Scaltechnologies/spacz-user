import { Badge } from '@/components/ui/Badge';
import { Booking } from '@/types/booking';
import { GatewayPaymentStatus, Payment } from '@/types/payment';
import { bookingPaymentLabel, paymentStatusLabel } from '@/utils/paymentState';

/** A booking's payment state (see bookingPaymentLabel). */
export function PaymentStatusBadge({
  booking,
  payment,
}: {
  booking: Pick<Booking, 'status' | 'holdExpiresAt' | 'holdType' | 'releaseCheckPending'>;
  payment?: Pick<Payment, 'status' | 'paymentMethod'> | null;
}) {
  const { label, tone } = bookingPaymentLabel(booking, payment);
  return <Badge label={label} tone={tone} />;
}

/** One payment attempt's own status. */
export function PaymentAttemptBadge({ status }: { status: GatewayPaymentStatus }) {
  const { label, tone } = paymentStatusLabel(status);
  return <Badge label={label} tone={tone} />;
}
