import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FlowHeader, PrimaryCta } from '@/components/booking/FlowParts';
import { PaymentStatusBadge } from '@/components/booking/PaymentStatusBadge';
import { PaymentTimeline } from '@/components/booking/PaymentTimeline';
import { PriceBreakupCard } from '@/components/booking/PriceBreakupCard';
import { RefundSection } from '@/components/booking/RefundSection';
import { PayAtHallPass } from '@/components/payment/PayAtHallPass';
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
import * as refundService from '@/services/refund.service';
import * as transferService from '@/services/transfer.service';
import { Booking } from '@/types/booking';
import { BookingTimeline, Payment } from '@/types/payment';
import { RefundEligibility } from '@/types/refund';
import { BookingTransferInfo } from '@/types/transfer';
import { formatDateTime, formatDayAndDate, todayIso } from '@/utils/date';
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
  const [refund, setRefund] = useState<RefundEligibility | null>(null);
  const [transfer, setTransfer] = useState<BookingTransferInfo | null>(null);
  // Set when this booking was transferred to someone else: the student only sees their request.
  const [transferredAway, setTransferredAway] = useState<BookingTransferInfo | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const holdLeft = useCountdown(booking ? bookingService.holdDeadline(booking) : null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoadError(null);
    try {
      const [nextBooking, nextPayment, nextTimeline, nextTransfer] = await Promise.all([
        bookingService.getBookingById(id, { withImage: true }),
        paymentService.getLatestPaymentForBooking(id).catch(() => null),
        paymentService.getBookingTimeline(id).catch(() => null),
        transferService.getBookingTransferInfo(id).catch(() => null),
      ]);
      // Cancelled: may it be refunded? Confirmed: may it be cancelled, and what happens to the money?
      setRefund(
        nextBooking.status === 'CANCELLED' || nextBooking.status === 'CONFIRMED'
          ? await refundService.getRefundEligibility(id).catch(() => null)
          : null
      );
      setBooking(nextBooking);
      setPayment(nextPayment);
      setTimeline(nextTimeline);
      setTransfer(nextTransfer);
      setTransferredAway(null);
      if (nextPayment?.paymentMethod === 'PAY_AT_HALL') {
        setPass(await paymentService.getPayAtHallPass(nextPayment.paymentId));
      }
    } catch (err) {
      // A booking the student transferred to someone else is no longer theirs to open; say what happened.
      const info = await transferService.getBookingTransferInfo(id).catch(() => null);
      if (info && !info.owner) {
        // Whoever paid is the one who can ask for the money back, also after handing the seat on.
        setRefund(await refundService.getRefundEligibility(id).catch(() => null));
        setTransferredAway(info);
        setBooking(null);
      } else {
        setLoadError(errorMessage(err, 'Booking not found'));
      }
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

  async function withdrawTransfer() {
    const request = transfer?.latestRequest;
    if (!request) return;
    setWithdrawing(true);
    setWithdrawError(null);
    try {
      await transferService.cancelTransfer(request.id);
      setConfirmWithdraw(false);
      await load();
    } catch (err) {
      setWithdrawError(errorMessage(err, 'Could not cancel the transfer request'));
      await load();
    } finally {
      setWithdrawing(false);
    }
  }

  if (transferredAway) {
    const request = transferredAway.latestRequest;
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Booking details" subtitle={request ? `#${request.bookingReference}` : undefined} />
        <View style={styles.content}>
          <View style={styles.card}>
            <View style={styles.transferHead}>
              <Ionicons name="swap-horizontal" size={20} color={Colors.primaryDark} />
              <Text style={styles.sectionTitle}>Membership transferred</Text>
            </View>
            {request ? (
              <Text style={styles.muted}>
                Seat {request.seatNumber} at {request.studyCentreName} now belongs to {request.recipientName} (
                {request.recipientSpaczId}){request.reviewedAt ? ` since ${formatDateTime(request.reviewedAt)}` : ''}. It no
                longer appears in your bookings.
              </Text>
            ) : null}
          </View>
          {refund?.eligible || refund?.refund ? <RefundSection bookingId={id} eligibility={refund} onRequested={load} /> : null}
          <PrimaryCta label="View my transfer requests" onPress={() => router.replace('/transfers')} />
        </View>
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Booking details" />
        <ErrorMessage message={loadError} onRetry={load} />
      </SafeAreaView>
    );
  }
  if (!booking) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Booking details" />
        <View style={styles.skeleton}>
          <Skeleton height={160} radius={Radius.lg} />
          <ListSkeleton count={2} />
        </View>
      </SafeAreaView>
    );
  }

  const today = todayIso();
  const pendingTransfer = transfer?.latestRequest?.status === 'PENDING' ? transfer.latestRequest : null;
  const lastTransfer = transfer?.latestRequest ?? null;
  // The API refuses to cancel a booking while a transfer request waits for the hall.
  const cancellable = bookingService.canCancel(booking, today) && !pendingTransfer;
  // SPACZ's cancellation rules, for paid bookings; the server applies them whatever the app shows.
  const cancellation = booking.status === 'CONFIRMED' ? refund?.cancellation : null;
  const canCancel = cancellable && cancellation?.allowed !== false;
  const showTransfer =
    !!transfer && (booking.status === 'CONFIRMED' || !!transfer.receivedFrom || !!lastTransfer) && booking.validTo >= today;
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
    ? `Seat ${ownSeat} will be released.${otherSeats.length ? ' Your other seats in this booking stay booked.' : ''} ${cancellation?.refundOutlook ?? (payment?.paymentMethod === 'PAY_AT_HALL' ? 'You paid at the study hall, so please contact the hall about a refund.' : 'Cancelling does not refund your payment by itself.')}`
    : `${groupSeatCount > 1 ? `Seats ${booking.seatNumbers.join(', ')} (booked together) will all` : `Seat ${ownSeat} will`} be released for others${payment && paymentService.isOpenPayment(payment) ? ' and the unfinished payment will be closed' : ''}. No money has been taken.`;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlowHeader title="Booking details" subtitle={`#${booking.reference}`} />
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

        {transfer?.receivedFrom ? (
          <View style={styles.receivedBanner}>
            <Ionicons name="gift-outline" size={18} color={Colors.successText} />
            <Text style={styles.holdText}>
              Transferred to you by <Text style={styles.bold}>{transfer.receivedFrom.displayName}</Text> on{' '}
              {formatDateTime(transfer.receivedFrom.transferredAt)}.
            </Text>
          </View>
        ) : null}

        {showTransfer && transfer ? (
          <View style={styles.card}>
            <View style={styles.transferHead}>
              <Ionicons name="swap-horizontal" size={18} color={Colors.primaryDark} />
              <Text style={styles.sectionTitle}>Membership transfer</Text>
            </View>
            {pendingTransfer ? (
              <>
                <Text style={styles.muted}>
                  Waiting for the hall to accept your request to transfer this seat to{' '}
                  <Text style={styles.bold}>{pendingTransfer.recipientName}</Text> ({pendingTransfer.recipientSpaczId}). It stays
                  yours until then.
                </Text>
                <Pressable
                  onPress={() => {
                    setWithdrawError(null);
                    setConfirmWithdraw(true);
                  }}
                  accessibilityRole="button"
                  style={styles.inlineLink}>
                  <Text style={styles.cancelText}>Cancel transfer request</Text>
                </Pressable>
              </>
            ) : (
              <>
                {lastTransfer?.status === 'REJECTED' ? (
                  <Text style={styles.muted}>
                    The hall did not approve your transfer to {lastTransfer.recipientName}.
                    {lastTransfer.rejectionReason ? ` Reason: ${lastTransfer.rejectionReason}` : ''}
                  </Text>
                ) : null}
                {transfer.eligible ? (
                  <>
                    <Text style={styles.muted}>{"Can't use this seat? Hand it to another SPACZ user with their SPACZ ID."}</Text>
                    <Pressable
                      onPress={() => router.push({ pathname: '/transfers/new', params: { bookingId: booking.id } })}
                      accessibilityRole="button"
                      style={styles.outline}>
                      <Text style={styles.outlineText}>Transfer membership</Text>
                    </Pressable>
                  </>
                ) : transfer.ineligibleReason ? (
                  <Text style={styles.muted}>{transfer.ineligibleReason}</Text>
                ) : null}
              </>
            )}
          </View>
        ) : null}

        {payAtHallOpen ? <PayAtHallPass pass={pass} amount={formatCurrency(payable)} /> : null}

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
              replacedOfferTitle: booking.replacedOfferTitle,
              couponCode: booking.couponCode,
              couponDiscount: booking.couponDiscount,
              platformCharges: booking.platformCharges,
              taxes: booking.taxes,
              totalPrice: booking.amount,
            }}
          />

        {refund && booking.status === 'CANCELLED' ? <RefundSection bookingId={booking.id} eligibility={refund} onRequested={load} /> : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment timeline</Text>
          {timeline ? (
            <PaymentTimeline timeline={timeline} />
          ) : (
            <Text style={styles.muted}>The payment history for this booking is not available right now.</Text>
          )}
        </View>

        {awaitingPayment && !payAtHallOpen ? (
          <PrimaryCta
            label={`Complete payment${groupSeatCount > 1 ? ` for ${groupSeatCount} seats` : ''} · ${formatCurrency(payable)}`}
            icon="lock-closed"
            iconPosition="start"
            onPress={() => router.push({ pathname: '/study-centre/checkout', params: { bookingId: booking.id } })}
          />
        ) : null}
        {awaitingPayment && payAtHallOpen ? (
          <Pressable
            onPress={() => router.push({ pathname: '/study-centre/checkout', params: { bookingId: booking.id } })}
            accessibilityRole="button"
            style={styles.outline}>
            <Text style={styles.outlineText}>Pay online instead</Text>
          </Pressable>
        ) : null}
        {canCancel ? (
          <Pressable
            onPress={() => {
              setCancelError(null);
              setConfirmCancel(true);
            }}
            accessibilityRole="button"
            style={styles.cancelLink}>
            <Text style={styles.cancelText}>Cancel booking</Text>
          </Pressable>
        ) : cancellable && cancellation?.message ? (
          <Text style={styles.muted}>{cancellation.message}</Text>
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

      <ConfirmDialog
        visible={confirmWithdraw}
        title="Cancel the transfer request?"
        message={pendingTransfer ? `The seat stays yours and ${pendingTransfer.recipientName} won't receive it.` : undefined}
        confirmLabel="Cancel request"
        cancelLabel="Keep request"
        destructive
        loading={withdrawing}
        error={withdrawError}
        onConfirm={withdrawTransfer}
        onCancel={() => setConfirmWithdraw(false)}
      />
    </SafeAreaView>
  );
}

function InfoRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={16} color={Colors.primaryDark} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  skeleton: {
    padding: 20,
    gap: 16,
  },
  content: {
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  imageWrap: {
    width: '100%',
    height: 170,
    borderRadius: 20,
    overflow: 'hidden',
  },
  outline: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.brandDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: {
    ...Typography.button,
    color: Colors.primaryDark,
  },
  cancelLink: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cancelText: {
    ...Typography.captionBold,
    color: Colors.error,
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
    ...Typography.display,
    fontSize: 18,
    lineHeight: 23,
    color: Colors.primaryDark,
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
    borderRadius: 16,
    backgroundColor: '#FEF5E7',
  },
  holdText: {
    ...Typography.caption,
    color: Colors.text,
    flex: 1,
  },
  bold: {
    ...Typography.captionBold,
  },
  receivedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: 16,
    backgroundColor: Colors.successLight,
  },
  transferHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  inlineLink: {
    alignSelf: 'flex-start',
    minHeight: 36,
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 20,
    padding: 16,
    gap: 10,
    backgroundColor: Colors.background,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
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
