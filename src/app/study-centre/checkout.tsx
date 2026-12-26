import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingSteps, FlowHeader, PrimaryCta, StickyFooter } from '@/components/booking/FlowParts';
import { CouponSection } from '@/components/booking/CouponSection';
import { PriceBreakupCard } from '@/components/booking/PriceBreakupCard';
import { RazorpayCheckout } from '@/components/payment/RazorpayCheckout';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Skeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import { CheckoutOutcome, useCheckout } from '@/hooks/useCheckout';
import * as bookingService from '@/services/booking.service';
import { useAuthStore } from '@/store/authStore';
import { useBookingStore } from '@/store/bookingStore';
import { BookingQuote } from '@/types/booking';
import { PaymentMethod } from '@/types/payment';
import { formatDayAndDate } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';

export default function CheckoutScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId?: string }>();
  const user = useAuthStore((state) => state.user);
  const store = useBookingStore();
  const [confirmCancel, setConfirmCancel] = useState(false);

  function goToOutcome(outcome: CheckoutOutcome) {
    const params = { bookingId: outcome.bookingId, ...(outcome.paymentId ? { paymentId: String(outcome.paymentId) } : null) };
    if (outcome.notCompleted) {
      router.replace({ pathname: '/study-centre/payment-not-completed', params: { ...params, reason: outcome.notCompleted } });
      return;
    }
    router.replace({ pathname: '/study-centre/confirmation', params });
  }

  const checkout = useCheckout(bookingId ?? null, goToOutcome);
  const { phase, booking, payment, quote, mode, method } = checkout;

  // The server's deadline. An online payment in progress has none: its seat waits for the bank's answer.
  const deadline = booking ? bookingService.holdDeadline(booking) : null;
  const holdSeconds = 60 * (booking?.holdType === 'PAY_AT_HALL' ? Config.booking.payAtHallMinutes : Config.booking.checkoutHoldMinutes);
  const secondsLeft = useCountdown(deadline);
  const { markExpired } = checkout;
  useEffect(() => {
    if (secondsLeft === 0 && booking?.status === 'PENDING' && phase === 'ready') markExpired();
  }, [secondsLeft, booking, phase, markExpired]);

  const group = booking?.group ?? null;
  const pricing: BookingQuote | null =
    quote ??
    (booking
      ? {
          seatNumber: booking.seatNumbers.join(', '),
          seats: group
            ? group.seats
                .filter((seat) => seat.status !== 'CANCELLED' && seat.status !== 'EXPIRED')
                .map((seat) => ({ seatId: seat.seatId, seatNumber: seat.seatNumber, unitPrice: booking.unitPrice, totalPrice: seat.totalPrice }))
            : undefined,
          plan: booking.plan,
          startDate: booking.validFrom,
          endDate: booking.validTo,
          units: booking.units,
          unitPrice: booking.unitPrice,
          baseAmount: group ? group.baseAmount : booking.baseAmount,
          discountAmount: group ? group.discountAmount : booking.discountAmount,
          offerTitle: booking.offerTitle,
          replacedOfferTitle: booking.replacedOfferTitle,
          couponCode: group ? group.couponCode : booking.couponCode,
          couponDiscount: group ? group.couponDiscount : booking.couponDiscount,
          platformCharges: group ? group.platformCharges : booking.platformCharges,
          taxes: group ? group.taxes : booking.taxes,
          totalPrice: bookingService.payableAmount(booking),
        }
      : null);
  const studyHallId = booking?.studyCentreId ?? store.studyCentreId;
  const hallName = booking?.studyCentreName ?? store.studyCentreName ?? 'Study center';
  const seatNumbers = booking?.seatNumbers.length
    ? booking.seatNumbers
    : store.selectedSeats.map((seat) => seat.label);
  const seatCount = seatNumbers.length;
  const seatLabel = seatNumbers.join(', ');
  const seatWord = seatCount === 1 ? 'Seat' : 'Seats';
  const seatWhere = [...new Set(store.selectedSeats.map((seat) => [seat.floorName, seat.blockName].filter(Boolean).join(' · ')))]
    .filter(Boolean)
    .join('; ');

  async function handleCancel() {
    const released = await checkout.cancelCheckout();
    setConfirmCancel(false);
    if (released) {
      useBookingStore.getState().clearSeats();
      if (bookingId) router.replace('/bookings');
      else router.back();
    }
  }

  if (phase === 'loading') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Review and pay" />
        <View style={styles.skeleton}>
          <Skeleton height={88} radius={Radius.lg} />
          <Skeleton height={180} radius={Radius.lg} />
          <Skeleton height={120} radius={Radius.lg} />
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'error' || !pricing) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Review and pay" />
        <ErrorMessage
          message={checkout.error ?? 'Unable to load checkout.'}
          onRetry={checkout.seatLost ? () => router.back() : checkout.reload}
        />
        {checkout.seatLost ? <Text style={styles.centerHint}>Tap “Try again” to go back to the seat map.</Text> : null}
      </SafeAreaView>
    );
  }

  if (phase === 'expired') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Review and pay" />
        <View style={styles.expired}>
          <View style={[styles.iconCircle, { backgroundColor: Colors.warningLight }]}>
            <Ionicons name="time-outline" size={32} color={Colors.warning} />
          </View>
          <Text style={styles.expiredTitle}>Seat hold expired</Text>
          <Text style={styles.expiredText}>
            Seats are held for a limited time while you pay. This hold has ended and {seatCount === 1 ? 'the seat has' : 'the seats have'} been
            released for others.
            {'\n'}No money was taken for this booking.
          </Text>
          <Button
            label={seatCount === 1 ? 'Choose a seat again' : 'Choose seats again'}
            onPress={() => {
              useBookingStore.getState().clearSeats();
              if (bookingId || !store.studyCentreId) router.replace('/study-centre');
              else router.back();
            }}
          />
          <Button label="My bookings" variant="ghost" onPress={() => router.replace('/bookings')} />
        </View>
      </SafeAreaView>
    );
  }

  const busy = checkout.couponBusy || phase === 'working' || phase === 'verifying' || phase === 'paying';
  const allowed: PaymentMethod[] =
    mode === 'PAY_AT_HALL_ONLY' ? ['PAY_AT_HALL'] : mode === 'ONLINE_ONLY' ? ['ONLINE'] : ['ONLINE', 'PAY_AT_HALL'];
  const retrying = !!payment && ['FAILED', 'CANCELLED', 'EXPIRED'].includes(payment.status);
  const payLabel =
    method === 'PAY_AT_HALL'
      ? booking
        ? 'Get pay-at-hall code'
        : 'Reserve & pay at hall'
      : `${retrying ? 'Retry payment' : 'Pay'} ${formatCurrency(pricing.totalPrice)}`;

  const holding = booking?.status === 'PENDING' && secondsLeft != null;
  const urgent = holding && secondsLeft! < 120;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlowHeader title="Review and pay" subtitle={hallName} />
      <BookingSteps step={3} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {holding ? (
          <View style={[styles.hold, urgent && styles.holdUrgent]} accessibilityLiveRegion="polite">
            <View style={styles.holdTop}>
              <Ionicons name="timer-outline" size={20} color={urgent ? Colors.error : '#B45309'} />
              <Text style={styles.holdText}>
                {seatWord} held for you · <Text style={styles.holdTime}>{formatCountdown(secondsLeft!)}</Text> left
              </Text>
            </View>
            <View style={styles.holdTrack}>
              <View
                style={[
                  styles.holdBar,
                  urgent && styles.holdBarUrgent,
                  { width: `${Math.max(0, Math.min(100, (secondsLeft! / holdSeconds) * 100))}%` },
                ]}
              />
            </View>
            <Text style={styles.holdNote}>Finish paying before the timer runs out, or the {seatCount === 1 ? 'seat is' : 'seats are'} released.</Text>
          </View>
        ) : null}

        <View style={styles.hallCard}>
          <View style={styles.hallTop}>
            <View style={styles.thumb}>
              <Ionicons name="business" size={24} color={Colors.white} />
            </View>
            <View style={styles.hallText}>
              <Text style={styles.hall} numberOfLines={2}>
                {hallName}
              </Text>
              {booking ? (
                <Text style={styles.reference} numberOfLines={1}>
                  {group ? `Group ${group.reference} · ${group.seats.length} bookings` : `Booking ID ${booking.reference}`}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.rows}>
            <DetailRow label={seatWord} value={`${seatLabel}${seatWhere ? ` · ${seatWhere}` : ''}`} />
            <DetailRow label="Plan" value={bookingService.formatPlan(pricing.plan, pricing.units)} />
            <DetailRow label="Dates" value={`${formatDayAndDate(pricing.startDate)} → ${formatDayAndDate(pricing.endDate)}`} />
            {user?.fullName ? <DetailRow label="Booked for" value={user.fullName} /> : null}
          </View>
        </View>

        {studyHallId ? (
          <CouponSection
            studyHallId={studyHallId}
            plan={pricing.plan}
            baseAmount={pricing.baseAmount}
            applied={
              pricing.couponCode
                ? { code: pricing.couponCode, discount: pricing.couponDiscount, replacedOffer: pricing.replacedOfferTitle }
                : null
            }
            busy={checkout.couponBusy}
            disabled={busy}
            error={checkout.couponError}
            onChange={checkout.changeCoupon}
          />
        ) : null}

        <PriceBreakupCard seatNumbers={seatNumbers} quote={pricing} />
        <Text style={styles.fineprint}>Calculated by SPACZ at the current rates. You pay exactly this amount.</Text>

        <Text style={styles.sectionTitle}>Pay with</Text>
        {mode == null ? (
          <Text style={styles.warning}>Payments are not available on this server yet. Please try again later.</Text>
        ) : (
          <View style={styles.methods} accessibilityRole="radiogroup">
            {allowed.map((option) => (
              <MethodOption
                key={option}
                method={option}
                selected={method === option}
                disabled={busy}
                onPress={() => checkout.setMethod(option)}
              />
            ))}
          </View>
        )}

        {checkout.notice ? (
          <View style={[styles.message, styles.messageNotice]}>
            <Ionicons name="information-circle-outline" size={18} color={Colors.warning} />
            <Text style={styles.messageText}>{checkout.notice}</Text>
          </View>
        ) : null}
        {checkout.error ? (
          <View style={[styles.message, styles.messageError]} accessibilityRole="alert">
            <Ionicons name="alert-circle-outline" size={18} color={Colors.error} />
            <Text style={styles.messageText}>{checkout.error}</Text>
          </View>
        ) : null}
        {checkout.seatLost ? (
          <Button
            label={seatCount === 1 ? 'Choose another seat' : 'Change seats'}
            variant="outline"
            onPress={() => {
              const lost = useBookingStore.getState();
              if (lost.seatCount === 1) lost.clearSeats();
              router.back();
            }}
          />
        ) : null}

        <View style={styles.refund}>
          <Ionicons name="shield-checkmark-outline" size={16} color={Colors.textSecondary} />
          <Text style={styles.refundText}>
            {method === 'PAY_AT_HALL'
              ? `Your seat is held for ${Config.booking.payAtHallMinutes} minutes. Pay at the study center counter in that time; it is confirmed once the hall records your payment.`
              : 'Online payments are processed by Razorpay. Your seat is confirmed once SPACZ verifies the payment.'}
          </Text>
        </View>

        {booking ? (
          <Pressable
            onPress={() => setConfirmCancel(true)}
            disabled={busy}
            accessibilityRole="button"
            style={styles.cancelLink}
            hitSlop={6}>
            <Text style={[styles.cancelText, busy && styles.cancelTextOff]}>
              {seatCount === 1 ? 'Cancel booking' : 'Cancel all seats'}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <StickyFooter>
        <PrimaryCta
          label={phase === 'verifying' ? 'Verifying payment…' : method === 'PAY_AT_HALL' ? payLabel : `${payLabel} securely`}
          onPress={checkout.pay}
          loading={busy}
          disabled={mode == null || checkout.seatLost}
          icon={method === 'PAY_AT_HALL' ? 'storefront-outline' : 'lock-closed'}
          iconPosition="start"
        />
      </StickyFooter>

      <RazorpayCheckout
        payment={payment}
        visible={phase === 'paying'}
        prefill={{ name: user?.fullName, contact: user?.phoneNumber ?? undefined, email: user?.email ?? undefined }}
        onSuccess={checkout.onRazorpaySuccess}
        onDismiss={checkout.onRazorpayDismiss}
        onError={checkout.onRazorpayError}
      />

      <ConfirmDialog
        visible={confirmCancel}
        title={seatCount === 1 ? 'Cancel this booking?' : `Cancel all ${seatCount} seats?`}
        message={`${seatWord} ${seatLabel} will be released for others and any unfinished payment will be closed. No money has been taken.`}
        confirmLabel={seatCount === 1 ? 'Cancel booking' : 'Cancel seats'}
        cancelLabel={seatCount === 1 ? 'Keep seat' : 'Keep seats'}
        destructive
        loading={phase === 'working'}
        error={confirmCancel ? checkout.error : null}
        onConfirm={handleCancel}
        onCancel={() => setConfirmCancel(false)}
      />
    </SafeAreaView>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const METHOD_INFO: Record<PaymentMethod, { title: string; body: string; icon: keyof typeof Ionicons.glyphMap }> = {
  ONLINE: {
    title: 'Pay online',
    body: 'UPI, cards, net banking or wallets via Razorpay. Your seat is confirmed as soon as the payment is verified.',
    icon: 'card-outline',
  },
  PAY_AT_HALL: {
    title: 'Pay at the hall',
    body: `Pay at the study center counter within ${Config.booking.payAtHallMinutes} minutes, or the seat is released. Best when you are already there.`,
    icon: 'storefront-outline',
  },
};

function MethodOption({
  method,
  selected,
  disabled,
  onPress,
}: {
  method: PaymentMethod;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const info = METHOD_INFO[method];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      style={[styles.method, selected && styles.methodSelected]}>
      <View style={[styles.methodIcon, selected && styles.methodIconOn]}>
        <Ionicons name={info.icon} size={20} color={selected ? Colors.white : Colors.primaryDark} />
      </View>
      <View style={styles.methodText}>
        <Text style={styles.methodTitle}>{info.title}</Text>
        <Text style={styles.methodBody}>{info.body}</Text>
      </View>
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={22}
        color={selected ? Colors.brandDeep : Colors.textMuted}
      />
    </Pressable>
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
  skeleton: {
    gap: 16,
    padding: 20,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
    gap: 14,
  },
  hold: {
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#FEF5E7',
    gap: 8,
  },
  holdUrgent: {
    backgroundColor: Colors.errorLight,
  },
  holdTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  holdText: {
    ...Typography.captionBold,
    color: '#7C4A03',
    flex: 1,
  },
  holdTime: {
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '800',
  },
  holdTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(180, 83, 9, 0.15)',
    overflow: 'hidden',
  },
  holdBar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
  },
  holdBarUrgent: {
    backgroundColor: Colors.error,
  },
  holdNote: {
    ...Typography.small,
    fontSize: 12,
    color: '#7C4A03',
  },
  hallCard: {
    borderRadius: 20,
    padding: 16,
    gap: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 2,
  },
  hallTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: Colors.brandDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hallText: {
    flex: 1,
    minWidth: 0,
  },
  hall: {
    ...Typography.bodyBold,
    fontSize: 16,
    color: Colors.primaryDark,
  },
  reference: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  rows: {
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    gap: 12,
  },
  detailLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
    width: 84,
  },
  detailValue: {
    ...Typography.captionBold,
    color: Colors.text,
    flex: 1,
    textAlign: 'right',
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
    marginTop: 4,
  },
  fineprint: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: -6,
  },
  warning: {
    ...Typography.caption,
    color: Colors.error,
  },
  methods: {
    gap: 10,
  },
  method: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  methodSelected: {
    borderWidth: 2,
    borderColor: Colors.brandDeep,
    backgroundColor: '#F5F9FF',
    padding: 13,
  },
  methodIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodIconOn: {
    backgroundColor: Colors.brandDeep,
  },
  methodText: {
    flex: 1,
    gap: 2,
  },
  methodTitle: {
    ...Typography.bodyBold,
    fontSize: 15,
    color: Colors.primaryDark,
  },
  methodBody: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  message: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: 14,
  },
  messageNotice: {
    backgroundColor: Colors.warningLight,
  },
  messageError: {
    backgroundColor: Colors.errorLight,
  },
  messageText: {
    ...Typography.caption,
    color: Colors.text,
    flex: 1,
  },
  refund: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  refundText: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
    flex: 1,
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
  cancelTextOff: {
    opacity: 0.5,
  },
  expired: {
    alignItems: 'center',
    gap: 12,
    paddingTop: 48,
    paddingHorizontal: 20,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expiredTitle: {
    ...Typography.h2,
    color: Colors.text,
  },
  expiredText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 16,
  },
  centerHint: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
}));
