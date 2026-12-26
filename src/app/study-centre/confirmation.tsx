import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PaymentStatusBadge } from '@/components/booking/PaymentStatusBadge';
import { PayAtHallPass } from '@/components/payment/PayAtHallPass';
import { PrimaryCta } from '@/components/booking/FlowParts';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Typography } from '@/constants/typography';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import { usePaymentOutcome } from '@/hooks/usePaymentOutcome';
import * as bookingService from '@/services/booking.service';
import * as paymentService from '@/services/payment.service';
import { useBookingStore } from '@/store/bookingStore';
import { formatDateTime, formatDayAndDate } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { checkoutOutcome, paymentMethodLabel, paymentStatusLabel } from '@/utils/paymentState';
import { createStyles } from '@/constants/theme';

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

  const outcome = checkoutOutcome(booking, payment);
  if (outcome === 'notPaid') {
    return (
      <Redirect
        href={{
          pathname: '/study-centre/payment-not-completed',
          params: { bookingId: booking.id, ...(payment ? { paymentId: String(payment.paymentId) } : null) },
        }}
      />
    );
  }
  const refunding = !!payment && (payment.status === 'REFUND_PENDING' || payment.status === 'REFUNDED');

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
    closed: {
      icon: 'alert' as const,
      color: Colors.textMuted,
      title: refunding ? 'Payment is being returned' : booking.status === 'EXPIRED' ? 'Seat hold expired' : 'Booking cancelled',
      text: refunding
        ? 'Your payment arrived but the seat could no longer be booked. The full amount is being returned; follow it under Payments & refunds.'
        : payment?.paymentMethod === 'PAY_AT_HALL'
          ? 'It was not paid at the hall in time, so the seat was released for others.'
          : 'This booking was not completed and the seat was released. No money was taken.',
    },
  }[outcome];

  const seatText = `${booking.seatNumbers.length === 1 ? 'Seat' : 'Seats'} ${booking.seatNumbers.join(', ')}`;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.halo, { backgroundColor: `${view.color}22` }]}>
          <View style={[styles.icon, { backgroundColor: view.color }]}>
            {outcome === 'processing' ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <Ionicons name={view.icon} size={34} color={Colors.white} />
            )}
          </View>
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {view.title}
        </Text>
        <Text style={styles.subtitle}>{view.text}</Text>

        {outcome === 'payAtHall' ? (
          <View style={styles.full}>
            <PayAtHallPass pass={pass} amount={formatCurrency(bookingService.payableAmount(booking))} />
            {passDeadline != null ? (
              <Text style={styles.deadline}>
                {passDeadline > 0
                  ? `Pay within ${formatCountdown(passDeadline)} or the seat is released.`
                  : 'This payment window has ended.'}
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.ticket}>
          <View style={styles.ticketHead}>
            <View style={styles.flex}>
              <Text style={styles.ticketHall} numberOfLines={2}>
                {booking.studyCentreName}
              </Text>
              {booking.studyCentreLocation ? (
                <Text style={styles.ticketPlace} numberOfLines={1}>
                  {booking.studyCentreLocation}
                </Text>
              ) : null}
            </View>
            <PaymentStatusBadge booking={booking} payment={payment} />
          </View>
          <View style={styles.ticketSeat}>
            <Ionicons name={booking.seatNumbers.length === 1 ? 'body-outline' : 'people-outline'} size={18} color="#F8C76B" />
            <Text style={styles.ticketSeatText}>{seatText}</Text>
          </View>

          <View style={styles.perforation}>
            <View style={[styles.notch, styles.notchLeft]} />
            <View style={styles.perforationLine} />
            <View style={[styles.notch, styles.notchRight]} />
          </View>

          <View style={styles.ticketBody}>
            <Row label="Dates" value={`${formatDayAndDate(booking.validFrom)} → ${formatDayAndDate(booking.validTo)}`} />
            <Row label="Plan" value={bookingService.formatBookingDuration(booking)} />
            <Row label="Amount" value={formatCurrency(bookingService.payableAmount(booking))} bold />
            {(booking.group?.couponCode ?? booking.couponCode) ? (
              <Row
                label={`Coupon ${booking.group?.couponCode ?? booking.couponCode}`}
                value={`You saved ${formatCurrency(booking.group?.couponDiscount ?? booking.couponDiscount)}`}
              />
            ) : null}
            <Row label="Booking ID" value={booking.reference} />
            {payment ? (
              <>
                <Row label="Method" value={paymentMethodLabel(payment.paymentMethod)} />
                <Row label="Status" value={paymentStatusLabel(payment.status).label} />
                <Row
                  label="Payment ref."
                  value={`#${payment.paymentId}${payment.attemptNumber > 1 ? ` (attempt ${payment.attemptNumber})` : ''}`}
                />
                {payment.confirmedAt ? <Row label="Paid on" value={formatDateTime(payment.confirmedAt)} /> : null}
              </>
            ) : null}
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.support}>Need help? Contact {Config.supportEmail}</Text>
      </ScrollView>

      <View style={styles.actions}>
        <PrimaryCta
          label="View booking"
          onPress={() => router.replace({ pathname: '/bookings/[id]', params: { id: booking.id } })}
        />
        <Pressable onPress={home} accessibilityRole="button" style={styles.ghost}>
          <Text style={styles.ghostText}>Back to home</Text>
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
    paddingTop: 36,
    paddingBottom: 24,
    gap: 10,
  },
  full: {
    width: '100%',
    gap: 8,
  },
  halo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  icon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...Typography.display,
    fontSize: 22,
    lineHeight: 28,
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
    maxWidth: 340,
  },
  deadline: {
    ...Typography.captionBold,
    color: Colors.warning,
    textAlign: 'center',
  },
  ticket: {
    width: '100%',
    borderRadius: 20,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 3,
  },
  ticketHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Colors.brandDeep,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  ticketHall: {
    ...Typography.bodyBold,
    fontSize: 16,
    color: Colors.white,
  },
  ticketPlace: {
    ...Typography.small,
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
  },
  ticketSeat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.brandDeep,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  ticketSeatText: {
    ...Typography.display,
    fontSize: 20,
    color: Colors.white,
  },
  perforation: {
    height: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  perforationLine: {
    flex: 1,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.border,
  },
  notch: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  notchLeft: {
    marginLeft: -11,
  },
  notchRight: {
    marginRight: -11,
  },
  ticketBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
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
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
  support: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
  actions: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
    gap: 8,
  },
  ghost: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: {
    ...Typography.captionBold,
    color: '#1565D8',
  },
}));
