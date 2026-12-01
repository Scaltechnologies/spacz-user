import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { BookingTimeline } from '@/types/payment';
import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { paymentMethodLabel, paymentStatusLabel } from '@/utils/paymentState';
import { createStyles } from '@/constants/theme';

interface Event {
  at: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  title: string;
  detail: string | null;
}

const STATUS_TITLE: Record<string, string> = {
  PENDING: 'Seat held',
  CONFIRMED: 'Booking confirmed',
  CANCELLED: 'Booking cancelled',
  EXPIRED: 'Seat hold expired',
  COMPLETED: 'Booking completed',
};

/** Everything that happened to a booking, oldest first: status changes, payment attempts, money in and out. */
export function PaymentTimeline({ timeline }: { timeline: BookingTimeline }) {
  const events: Event[] = [
    ...timeline.statusHistory.map<Event>((change) => ({
      at: change.at,
      icon: change.toStatus === 'CONFIRMED' ? 'checkmark-circle' : change.toStatus === 'PENDING' ? 'time' : 'ellipse',
      color:
        change.toStatus === 'CONFIRMED'
          ? Colors.success
          : change.toStatus === 'PENDING'
            ? Colors.warning
            : Colors.textMuted,
      title: STATUS_TITLE[change.toStatus] ?? change.toStatus,
      detail: change.reason,
    })),
    ...timeline.payments.map<Event>((payment) => {
      const status = paymentStatusLabel(payment.status);
      return {
        at: payment.createdAt,
        icon: payment.paymentMethod === 'PAY_AT_HALL' ? 'storefront-outline' : 'card-outline',
        color: status.tone === 'success' ? Colors.success : status.tone === 'error' ? Colors.error : Colors.primary,
        title: `${paymentMethodLabel(payment.paymentMethod)} · ${status.label}`,
        detail: [formatCurrency(payment.amount), payment.failureReason].filter(Boolean).join(' · '),
      };
    }),
    ...timeline.transactions.map<Event>((transaction) => ({
      at: transaction.completedAt ?? transaction.occurredAt,
      icon: transaction.type === 'REFUND' ? 'arrow-undo-circle' : 'cash',
      color: transaction.type === 'REFUND' ? Colors.primary : Colors.success,
      title:
        transaction.type === 'REFUND'
          ? `Refund ${transaction.status === 'PENDING' ? 'initiated' : 'completed'}`
          : 'Payment received',
      detail: `${formatCurrency(transaction.amount)} · Ref ${transaction.transactionReference}`,
    })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  if (events.length === 0) {
    return <Text style={styles.empty}>No activity yet.</Text>;
  }

  return (
    <View>
      {events.map((event, index) => (
        <View key={`${event.at}-${index}`} style={styles.item}>
          <View style={styles.rail}>
            <Ionicons name={event.icon} size={18} color={event.color} />
            {index < events.length - 1 ? <View style={styles.line} /> : null}
          </View>
          <View style={styles.body}>
            <Text style={styles.title}>{event.title}</Text>
            {event.detail ? <Text style={styles.detail}>{event.detail}</Text> : null}
            <Text style={styles.time}>{formatDateTime(event.at)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = createStyles(() => ({
  item: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  rail: {
    alignItems: 'center',
    width: 20,
  },
  line: {
    flex: 1,
    width: 2,
    marginVertical: 2,
    backgroundColor: Colors.border,
  },
  body: {
    flex: 1,
    paddingBottom: Spacing.sm,
    gap: 2,
  },
  title: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  detail: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  time: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  empty: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
}));
