import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';

import { PaymentStatusBadge } from '@/components/booking/PaymentStatusBadge';
import { PaymentTimeline } from '@/components/booking/PaymentTimeline';
import { PriceBreakupCard } from '@/components/booking/PriceBreakupCard';
import { ScreenContainer } from '@/components/common/ScreenContainer';
import { PayAtHallPass } from '@/components/payment/PayAtHallPass';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { ListSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import * as paymentService from '@/services/payment.service';
import { Booking } from '@/types/booking';
import { BookingTimeline, Payment } from '@/types/payment';
import { formatDayAndDate, todayIso } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';

export default function BookingDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [timeline, setTimeline] = useState<BookingTimeline | null>(null);
  const [pass, setPass] = useState<paymentService.PayAtHallPass | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const holdLeft = useCountdown(booking?.status === 'PENDING' ? booking.holdExpiresAt : null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoadError(null);
    try {
      const [nextBooking, nextPayment, nextTimeline] = await Promise.all([
        bookingService.getBookingById(id, { withImage: true }),
        paymentService.getLatestPaymentForBooking(id).catch(() => null),
        paymentService.getBookingTimeline(id).catch(() => null),
      ]);
      setBooking(nextBooking);
      setPayment(nextPayment);
      setTimeline(nextTimeline);
      if (nextPayment?.paymentMethod === 'PAY_AT_HALL') {
        setPass(await paymentService.getPayAtHallPass(nextPayment.paymentId));
      }
    } catch (err) {
      setLoadError(errorMessage(err, 'Booking not found'));
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function handleCancel() {
    if (!booking) return;
    setIsCancelling(true);
    setCancelError(null);
    try {
      // Close an unfinished payment first so the hall can't record money against a released seat.
      if (payment && paymentService.isOpenPayment(payment)) {
        const closed = await paymentService.cancelPayment(payment.paymentId);
        if (closed.status === 'SUCCESS') {
          setCancelError('This payment has just gone through, so the booking was not cancelled.');
          await load();
          return;
        }
        paymentService.forgetPayAtHallPass(payment.paymentId);
      }
      await bookingService.cancelBooking(booking.id, reason.trim() || undefined);
      setConfirmCancel(false);
      setReason('');
      await load();
    } catch (err) {
      setCancelError(errorMessage(err, 'Could not cancel booking'));
    } finally {
      setIsCancelling(false);
    }
  }

  if (loadError) {
    return (
      <ScreenContainer title="Booking Details" showBackButton>
        <ErrorMessage message={loadError} onRetry={load} />
      </ScreenContainer>
    );
  }
  if (!booking) {
    return (
      <ScreenContainer title="Booking Details" showBackButton>
        <Skeleton height={160} radius={Radius.lg} />
        <ListSkeleton count={2} />
      </ScreenContainer>
    );
  }

  const today = todayIso();
  const canCancel = bookingService.canCancel(booking, today);
  const awaitingPayment = bookingService.isAwaitingPayment(booking);
  const payAtHallOpen = payment?.paymentMethod === 'PAY_AT_HALL' && paymentService.isOpenPayment(payment);
  const paid = booking.status === 'CONFIRMED' || booking.status === 'COMPLETED';
  // A multi-seat booking: this booking is one seat; an unpaid group is paid (or cancelled) as a whole.
  const group = booking.group;
  const ownSeat = group?.seats.find((seat) => seat.bookingId === booking.id)?.seatNumber ?? booking.seatNumbers[0];
  const otherSeats = group ? group.seats.filter((seat) => seat.bookingId !== booking.id) : [];
  const payable = bookingService.payableAmount(booking);
  const groupSeatCount = booking.seatNumbers.length;
  const cancelMessage = paid
    ? `Seat ${ownSeat} will be released.${otherSeats.length ? ' Your other seats in this booking stay booked.' : ''} ${Config.features.refunds ? `Cancelling does not refund your payment automatically — contact ${Config.supportEmail} about a refund under the study center's policy.` : `No refund will be made: refunds are temporarily unavailable (coming soon). Contact ${Config.supportEmail} for help.`}`
    : `${groupSeatCount > 1 ? `Seats ${booking.seatNumbers.join(', ')} (booked together) will all` : `Seat ${ownSeat} will`} be released for others${payment && paymentService.isOpenPayment(payment) ? ' and the unfinished payment will be closed' : ''}. No money has been taken.`;

  return (
    <ScreenContainer title="Booking Details" showBackButton>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        <View style={styles.imageWrap}>
          <ImagePlaceholder uri={booking.studyCentreImageUrl} icon="business-outline" borderRadius={Radius.lg} />
        </View>

        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={styles.centreName}>{booking.studyCentreName}</Text>
            {booking.studyCentreLocation ? <Text style={styles.muted}>{booking.studyCentreLocation}</Text> : null}
          </View>
          <PaymentStatusBadge booking={booking} payment={payment} />
        </View>

        {booking.status === 'PENDING' && holdLeft != null && holdLeft > 0 ? (
          <View style={styles.holdBanner}>
            <Ionicons name="time-outline" size={18} color={Colors.warning} />
            <Text style={styles.holdText}>
              {payAtHallOpen ? 'Pay at the hall within ' : groupSeatCount > 1 ? `${groupSeatCount} seats held for ` : 'Seat held for '}
              <Text style={styles.bold}>{formatCountdown(holdLeft)}</Text>
              {payAtHallOpen ? '' : ' — complete payment to confirm it'}
            </Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <InfoRow icon="pricetag-outline" label="Booking ID" value={booking.reference} />
          <InfoRow icon="body-outline" label="Seat" value={ownSeat} />
          {otherSeats.length ? (
            <InfoRow
              icon="people-outline"
              label="Booked together"
              value={`${otherSeats.map((seat) => seat.seatNumber).join(', ')} · ${group!.reference}`}
            />
          ) : null}
          <InfoRow
            icon="calendar-outline"
            label="Dates"
            value={`${formatDayAndDate(booking.validFrom)} → ${formatDayAndDate(booking.validTo)}`}
          />
          <InfoRow icon="time-outline" label="Plan" value={bookingService.formatBookingDuration(booking)} />
          {booking.cancellationReason ? (
            <InfoRow icon="information-circle-outline" label="Cancellation" value={booking.cancellationReason} />
          ) : null}
        </View>

        {payAtHallOpen ? <PayAtHallPass pass={pass} amount={formatCurrency(payable)} /> : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Price details</Text>
          <PriceBreakupCard
            seatNumbers={[ownSeat]}
            quote={{
              seatNumber: ownSeat,
              plan: booking.plan,
              startDate: booking.validFrom,
              endDate: booking.validTo,
              units: booking.units,
              unitPrice: booking.unitPrice,
              baseAmount: booking.baseAmount,
              discountAmount: booking.discountAmount,
              offerTitle: booking.offerTitle,
              platformCharges: booking.platformCharges,
              taxes: booking.taxes,
              totalPrice: booking.amount,
            }}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment timeline</Text>
          {timeline ? (
            <PaymentTimeline timeline={timeline} />
          ) : (
            <Text style={styles.muted}>The payment history for this booking is not available right now.</Text>
          )}
        </View>

        {awaitingPayment && !payAtHallOpen ? (
          <Button
            label={`Complete payment${groupSeatCount > 1 ? ` for ${groupSeatCount} seats` : ''} · ${formatCurrency(payable)}`}
            onPress={() => router.push({ pathname: '/study-centre/checkout', params: { bookingId: booking.id } })}
          />
        ) : null}
        {awaitingPayment && payAtHallOpen ? (
          <Button
            label="Pay online instead"
            variant="outline"
            onPress={() => router.push({ pathname: '/study-centre/checkout', params: { bookingId: booking.id } })}
          />
        ) : null}
        {canCancel ? (
          <Button
            label="Cancel booking"
            variant="ghost"
            onPress={() => {
              setCancelError(null);
              setConfirmCancel(true);
            }}
          />
        ) : null}

        <Text style={styles.support}>For support contact {Config.supportEmail}</Text>
      </ScrollView>

      <ConfirmDialog
        visible={confirmCancel}
        title="Cancel this booking?"
        message={cancelMessage}
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        destructive
        loading={isCancelling}
        error={cancelError}
        onConfirm={handleCancel}
        onCancel={() => setConfirmCancel(false)}>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Reason (optional)"
          placeholderTextColor={Colors.textMuted}
          maxLength={500}
          style={styles.reasonInput}
          accessibilityLabel="Cancellation reason"
        />
      </ConfirmDialog>
    </ScreenContainer>
  );
}

function InfoRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={16} color={Colors.primary} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = createStyles(() => ({
  content: {
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  imageWrap: {
    width: '100%',
    height: 160,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  flex: {
    flex: 1,
  },
  centreName: {
    ...Typography.h3,
    color: Colors.text,
  },
  muted: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  holdBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.warningLight,
  },
  holdText: {
    ...Typography.caption,
    color: Colors.text,
    flex: 1,
  },
  bold: {
    ...Typography.captionBold,
  },
  card: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
    marginBottom: Spacing.xxs,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  infoLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
    width: 90,
  },
  infoValue: {
    ...Typography.captionBold,
    color: Colors.text,
    flex: 1,
  },
  reasonInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    ...Typography.body,
    color: Colors.text,
  },
  support: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
  },
}));
