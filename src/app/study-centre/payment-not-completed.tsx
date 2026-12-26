import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryCta } from '@/components/booking/FlowParts';
import { Badge } from '@/components/ui/Badge';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import type { NotCompletedReason } from '@/hooks/useCheckout';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import { usePaymentOutcome } from '@/hooks/usePaymentOutcome';
import * as bookingService from '@/services/booking.service';
import { useBookingStore } from '@/store/bookingStore';
import { Payment } from '@/types/payment';
import { formatCurrency } from '@/utils/formatting';
import { checkoutOutcome, paymentMethodLabel, Tone } from '@/utils/paymentState';

/** The status in words. The server's answer wins; `reason` only explains what it left open. */
function describeStatus(payment: Payment | null, reason?: NotCompletedReason): { label: string; tone: Tone; detail: string | null } {
  if (reason === 'verification') {
    return {
      label: 'Verification failed',
      tone: 'error',
      detail: `We could not verify this payment, so it was not accepted. If money left your account, contact ${Config.supportEmail} with the booking ID.`,
    };
  }
  switch (payment?.status) {
    case 'FAILED':
      return { label: 'Payment failed', tone: 'error', detail: payment.failureReason };
    case 'EXPIRED':
      return { label: 'Payment expired', tone: 'neutral', detail: 'The time to complete this payment ran out.' };
    case 'CANCELLED':
      return reason === 'failed'
        ? { label: 'Payment failed', tone: 'error', detail: payment.failureReason ?? 'The bank or payment app declined the payment.' }
        : reason === 'error'
          ? { label: 'Payment not started', tone: 'neutral', detail: 'The payment page could not be opened. Check your internet connection.' }
          : { label: 'Payment cancelled', tone: 'neutral', detail: 'You closed the payment before it was completed.' };
    case 'CREATED':
    case 'PENDING':
      return { label: 'Payment pending', tone: 'warning', detail: 'We are still checking with the bank. This page updates by itself.' };
    default:
      return { label: 'Not paid', tone: 'neutral', detail: null };
  }
}

/** Checkout ended without a payment: cancelled, failed, refused or closed. Never shown for money that arrived. */
export default function PaymentNotCompletedScreen() {
  const { bookingId, paymentId, reason } = useLocalSearchParams<{ bookingId: string; paymentId?: string; reason?: NotCompletedReason }>();
  const { booking, payment, error, loading, refresh } = usePaymentOutcome(bookingId ?? null, paymentId ? Number(paymentId) : null);
  const secondsLeft = useCountdown(booking ? bookingService.holdDeadline(booking) : null);

  if (loading && !booking) return <Loader fullScreen />;
  if (!booking) return <ErrorMessage message={error ?? 'Booking not found.'} onRetry={refresh} />;

  const outcome = checkoutOutcome(booking, payment);
  const moneyArrived = !!payment && ['PROCESSING', 'SUCCESS', 'REFUND_PENDING', 'REFUNDED'].includes(payment.status);
  if (outcome === 'confirmed' || outcome === 'payAtHall' || moneyArrived) {
    // It went through after all: show the real result.
    return (
      <Redirect
        href={{
          pathname: '/study-centre/confirmation',
          params: { bookingId: booking.id, ...(payment ? { paymentId: String(payment.paymentId) } : null) },
        }}
      />
    );
  }

  const status = describeStatus(payment, reason);
  const canRetry = bookingService.isAwaitingPayment(booking);

  // Time is over, but the server has not released the seat yet: it asks Razorpay once more first.
  const checking = !canRetry && booking.status === 'PENDING';

  function tryAgain() {
    if (canRetry) {
      router.replace({ pathname: '/study-centre/checkout', params: { bookingId: booking!.id } });
      return;
    }
    useBookingStore.getState().reset();
    router.replace({ pathname: '/study-centre/[id]', params: { id: booking!.studyCentreId } });
  }

  function home() {
    useBookingStore.getState().reset();
    router.replace('/(tabs)/home');
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.halo}>
          <View style={styles.icon}>
            <Ionicons name="close" size={36} color={Colors.white} />
          </View>
        </View>
        <Text style={styles.title} accessibilityRole="header">
          Payment Not Completed
        </Text>
        <Text style={styles.subtitle}>Your payment was not completed. No successful payment has been recorded.</Text>

        <View style={styles.card}>
          <Row label="Booking ID" value={booking.reference} />
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Payment status</Text>
            <Badge label={status.label} tone={status.tone} />
          </View>
          <Row label="Amount" value={formatCurrency(payment?.amount ?? bookingService.payableAmount(booking))} bold />
          <Row label="Payment method" value={paymentMethodLabel(payment?.paymentMethod)} />
          <Row label="Study center" value={booking.studyCentreName} />
          <Row label={booking.seatNumbers.length === 1 ? 'Seat' : 'Seats'} value={booking.seatNumbers.join(', ')} />
          {status.detail ? <Text style={styles.detail}>{status.detail}</Text> : null}
        </View>

        <View style={[styles.hold, !canRetry && styles.holdOver]}>
          <Ionicons name="time-outline" size={18} color={canRetry ? Colors.warningText : Colors.textSecondary} />
          <Text style={[styles.holdText, !canRetry && styles.holdTextOver]}>
            {checking
              ? 'The hold time is over. We are checking with the bank before your seat is released. This page updates by itself.'
              : !canRetry
              ? 'The seat was released for others. You can choose a seat again.'
              : secondsLeft != null
                ? `Your seat is still held for ${formatCountdown(secondsLeft)}.`
                : 'Your seat is still held.'}
          </Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>

      <View style={styles.actions}>
        <PrimaryCta label={canRetry ? 'Try Again' : 'Choose a seat again'} icon="refresh" onPress={tryAgain} />
        <Pressable onPress={() => router.replace('/bookings')} accessibilityRole="button" style={styles.outline}>
          <Text style={styles.outlineText}>My Bookings</Text>
        </Pressable>
        <Pressable onPress={home} accessibilityRole="button" style={styles.ghost}>
          <Text style={styles.ghostText}>Return to Home</Text>
        </Pressable>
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
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 24,
    gap: 12,
  },
  halo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    backgroundColor: Colors.errorLight,
  },
  icon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.error,
  },
  title: {
    ...Typography.display,
    fontSize: 22,
    lineHeight: 28,
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    maxWidth: 340,
    marginBottom: 6,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  rowValue: {
    ...Typography.captionBold,
    color: Colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  rowValueBold: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },
  detail: {
    ...Typography.caption,
    color: Colors.textSecondary,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  hold: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.warningLight,
  },
  holdOver: {
    backgroundColor: Colors.surface,
  },
  holdText: {
    ...Typography.caption,
    color: Colors.warningText,
    flex: 1,
  },
  holdTextOver: {
    color: Colors.textSecondary,
  },
  error: {
    ...Typography.caption,
    color: Colors.errorText,
    textAlign: 'center',
  },
  actions: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
    gap: 8,
  },
  outline: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: {
    ...Typography.button,
    color: Colors.primaryDark,
  },
  ghost: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
}));
