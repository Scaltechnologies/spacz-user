import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PaymentStatusBadge } from '@/components/booking/PaymentStatusBadge';
import { PayAtHallPass } from '@/components/payment/PayAtHallPass';
import { Button } from '@/components/ui/Button';
import { Divider } from '@/components/ui/Divider';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import { usePaymentOutcome } from '@/hooks/usePaymentOutcome';
import * as bookingService from '@/services/booking.service';
import * as paymentService from '@/services/payment.service';
import { useBookingStore } from '@/store/bookingStore';
import { formatDateTime, formatDayAndDate } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { paymentMethodLabel, paymentStatusLabel } from '@/utils/paymentState';
import { createStyles } from '@/constants/theme';

type Outcome = 'confirmed' | 'payAtHall' | 'processing' | 'notPaid' | 'closed';

/** The result of checkout, as the server sees it. "Booking confirmed" appears only for a CONFIRMED booking. */
export default function PaymentOutcomeScreen() {
  const { bookingId, paymentId } = useLocalSearchParams<{ bookingId: string; paymentId?: string }>();
  const { booking, payment, error, loading, refresh } = usePaymentOutcome(
    bookingId ?? null,
    paymentId ? Number(paymentId) : null
  );
  const [pass, setPass] = useState<paymentService.PayAtHallPass | null>(null);
  const passDeadline = useCountdown(payment?.paymentMethod === 'PAY_AT_HALL' ? payment.expiresAt : null);

  useEffect(() => {
    if (payment?.paymentMethod === 'PAY_AT_HALL') paymentService.getPayAtHallPass(payment.paymentId).then(setPass);
  }, [payment?.paymentId, payment?.paymentMethod]);

  useEffect(() => {
    if (booking?.status === 'CONFIRMED') {
      useBookingStore.getState().reset();
      if (payment) paymentService.forgetPayAtHallPass(payment.paymentId);
    }
  }, [booking?.status, payment]);

  function home() {
    useBookingStore.getState().reset();
    router.replace('/(tabs)/home');
  }

  if (loading && !booking) return <Loader fullScreen />;
  if (!booking) return <ErrorMessage message={error ?? 'Booking not found.'} onRetry={refresh} />;

  const outcome: Outcome =
    booking.status === 'CONFIRMED' || booking.status === 'COMPLETED'
      ? 'confirmed'
      : booking.status !== 'PENDING'
        ? 'closed'
        : payment?.paymentMethod === 'PAY_AT_HALL' && paymentService.isOpenPayment(payment)
          ? 'payAtHall'
          : payment && ['CREATED', 'PENDING', 'PROCESSING'].includes(payment.status)
            ? 'processing'
            : 'notPaid';

  const view = {
    confirmed: {
      icon: 'checkmark' as const,
      color: Colors.success,
      title: 'Booking confirmed',
      text: 'Your payment was verified and your seat is booked.',
    },
    payAtHall: {
      icon: 'storefront-outline' as const,
      color: Colors.warning,
      title: 'Seat reserved — pay at the hall',
      text: 'Your seat is held. It becomes a confirmed booking once the study center records your payment.',
    },
    processing: {
      icon: 'hourglass-outline' as const,
      color: Colors.primary,
      title: 'Confirming your payment…',
      text: 'We are checking with the bank. This usually takes a few seconds — please don’t pay again.',
    },
    notPaid: {
      icon: 'close' as const,
      color: Colors.error,
      title: 'Payment not completed',
      text: payment?.failureReason
        ? `The payment did not go through: ${payment.failureReason}.`
        : 'The payment did not go through. If money was deducted, it will be refunded automatically.',
    },
    closed: {
      icon: 'alert' as const,
      color: Colors.textMuted,
      title: booking.status === 'EXPIRED' ? 'Seat hold expired' : 'Booking cancelled',
      text:
        payment && (payment.status === 'REFUND_PENDING' || payment.status === 'REFUNDED')
          ? 'Your payment arrived after the seat was released, so it is being refunded in full.'
          : 'This booking was not completed and the seat was released. No money was taken.',
    },
  }[outcome];

  const canRetry = outcome === 'notPaid' && bookingService.isAwaitingPayment(booking);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.icon, { backgroundColor: view.color }]}>
          {outcome === 'processing' ? (
            <ActivityIndicator color={Colors.white} />
          ) : (
            <Ionicons name={view.icon} size={30} color={Colors.white} />
          )}
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {view.title}
        </Text>
        <Text style={styles.subtitle}>{view.text}</Text>

        {outcome === 'payAtHall' ? (
          <>
            <PayAtHallPass pass={pass} amount={formatCurrency(booking.amount)} />
            {passDeadline != null ? (
              <Text style={styles.deadline}>
                {passDeadline > 0
                  ? `Pay within ${formatCountdown(passDeadline)} or the seat is released.`
                  : 'This payment window has ended.'}
              </Text>
            ) : null}
          </>
        ) : null}

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="body-outline" size={20} color={Colors.white} />
            <View style={styles.flex}>
              <Text style={styles.seat}>Seat {booking.seatNumbers.join(', ')}</Text>
              <Text style={styles.cardHeaderSub}>Booking ID {booking.reference}</Text>
            </View>
            <PaymentStatusBadge booking={booking} payment={payment} />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.hall}>{booking.studyCentreName}</Text>
            {booking.studyCentreLocation ? <Text style={styles.muted}>{booking.studyCentreLocation}</Text> : null}
            <Row label="Dates" value={`${formatDayAndDate(booking.validFrom)} → ${formatDayAndDate(booking.validTo)}`} />
            <Row label="Plan" value={bookingService.formatBookingDuration(booking)} />
            <Row label="Amount" value={formatCurrency(booking.amount)} bold />
            {payment ? (
              <>
                <Divider style={styles.divider} />
                <Text style={styles.sectionLabel}>Transaction</Text>
                <Row label="Method" value={paymentMethodLabel(payment.paymentMethod)} />
                <Row label="Status" value={paymentStatusLabel(payment.status).label} />
                <Row label="Payment ref." value={`#${payment.paymentId}${payment.attemptNumber > 1 ? ` (attempt ${payment.attemptNumber})` : ''}`} />
                {payment.confirmedAt ? <Row label="Paid on" value={formatDateTime(payment.confirmedAt)} /> : null}
              </>
            ) : null}
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.support}>Need help? Contact {Config.supportEmail}</Text>
      </ScrollView>

      <View style={styles.actions}>
        {canRetry ? (
          <Button
            label="Try payment again"
            onPress={() => router.replace({ pathname: '/study-centre/checkout', params: { bookingId: booking.id } })}
          />
        ) : null}
        <Button
          label="View booking"
          variant={canRetry ? 'outline' : 'primary'}
          onPress={() => router.replace({ pathname: '/bookings/[id]', params: { id: booking.id } })}
        />
        <Button label="Back to home" variant="ghost" onPress={home} />
      </View>
    </SafeAreaView>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowValueBold]}>{value}</Text>
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...Typography.h2,
    color: Colors.text,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  deadline: {
    ...Typography.captionBold,
    color: Colors.warning,
  },
  card: {
    width: '100%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
    padding: Spacing.md,
  },
  flex: {
    flex: 1,
  },
  seat: {
    ...Typography.h3,
    color: Colors.white,
  },
  cardHeaderSub: {
    ...Typography.small,
    color: 'rgba(255,255,255,0.85)',
  },
  cardBody: {
    padding: Spacing.md,
    gap: 6,
  },
  hall: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  muted: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  sectionLabel: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  rowLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  rowValue: {
    ...Typography.caption,
    color: Colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  rowValueBold: {
    ...Typography.captionBold,
  },
  divider: {
    marginVertical: Spacing.xs,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
  support: {
    ...Typography.small,
    color: Colors.textMuted,
    marginTop: Spacing.sm,
  },
  actions: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    gap: Spacing.xs,
  },
}));
