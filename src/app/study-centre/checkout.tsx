import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PriceBreakupCard } from '@/components/booking/PriceBreakupCard';
import { ScreenContainer } from '@/components/common/ScreenContainer';
import { RazorpayCheckout } from '@/components/payment/RazorpayCheckout';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Skeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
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
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const store = useBookingStore();
  const [confirmCancel, setConfirmCancel] = useState(false);

  function goToOutcome(outcome: CheckoutOutcome) {
    router.replace({
      pathname: '/study-centre/confirmation',
      params: { bookingId: outcome.bookingId, ...(outcome.paymentId ? { paymentId: String(outcome.paymentId) } : null) },
    });
  }

  const checkout = useCheckout(bookingId ?? null, goToOutcome);
  const { phase, booking, payment, quote, mode, method } = checkout;

  // Seats are held for exactly 10 minutes from the start of checkout; paying never extends the hold.
  const deadline = booking?.status === 'PENDING' ? booking.holdExpiresAt : null;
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
          platformCharges: group ? group.platformCharges : booking.platformCharges,
          taxes: group ? group.taxes : booking.taxes,
          totalPrice: bookingService.payableAmount(booking),
        }
      : null);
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
      <ScreenContainer title="Checkout" showBackButton>
        <View style={styles.skeleton}>
          <Skeleton height={88} radius={Radius.lg} />
          <Skeleton height={180} radius={Radius.lg} />
          <Skeleton height={120} radius={Radius.lg} />
        </View>
      </ScreenContainer>
    );
  }

  if (phase === 'error' || !pricing) {
    return (
      <ScreenContainer title="Checkout" showBackButton>
        <ErrorMessage
          message={checkout.error ?? 'Unable to load checkout.'}
          onRetry={checkout.seatLost ? () => router.back() : checkout.reload}
        />
        {checkout.seatLost ? <Text style={styles.centerHint}>Tap “Try again” to go back to the seat map.</Text> : null}
      </ScreenContainer>
    );
  }

  if (phase === 'expired') {
    return (
      <ScreenContainer title="Checkout" showBackButton>
        <View style={styles.expired}>
          <View style={[styles.iconCircle, { backgroundColor: Colors.warningLight }]}>
            <Ionicons name="time-outline" size={32} color={Colors.warning} />
          </View>
          <Text style={styles.expiredTitle}>Seat hold expired</Text>
          <Text style={styles.expiredText}>
            Seats are held for 10 minutes while you pay. This hold has ended and {seatCount === 1 ? 'the seat has' : 'the seats have'} been
            released for others.
            {'\n'}No money was taken for this booking.
          </Text>
          <Button
            label={seatCount === 1 ? 'Choose a seat again' : 'Choose seats again'}
            onPress={() => {
              useBookingStore.getState().clearSeats();
              if (bookingId || !store.studyCentreId) router.replace('/(tabs)/study-centre');
              else router.back();
            }}
          />
          <Button label="My bookings" variant="ghost" onPress={() => router.replace('/bookings')} />
        </View>
      </ScreenContainer>
    );
  }

  const busy = phase === 'working' || phase === 'verifying' || phase === 'paying';
  const allowed: PaymentMethod[] =
    mode === 'PAY_AT_HALL_ONLY' ? ['PAY_AT_HALL'] : mode === 'ONLINE_ONLY' ? ['ONLINE'] : ['ONLINE', 'PAY_AT_HALL'];
  const retrying = !!payment && ['FAILED', 'CANCELLED', 'EXPIRED'].includes(payment.status);
  const payLabel =
    method === 'PAY_AT_HALL'
      ? booking
        ? 'Get pay-at-hall code'
        : 'Reserve & pay at hall'
      : `${retrying ? 'Retry payment' : 'Pay'} ${formatCurrency(pricing.totalPrice)}`;

  return (
    <ScreenContainer title="Checkout" showBackButton contentStyle={styles.screen}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {booking?.status === 'PENDING' && secondsLeft != null ? (
          <View style={[styles.holdBanner, secondsLeft < 120 && styles.holdBannerUrgent]} accessibilityLiveRegion="polite">
            <Ionicons name="time-outline" size={18} color={secondsLeft < 120 ? Colors.error : Colors.warning} />
            <Text style={styles.holdText}>
              {seatWord} {seatLabel} {seatCount === 1 ? 'is' : 'are'} held for you ·{' '}
              <Text style={styles.holdTime}>{formatCountdown(secondsLeft)}</Text> left to pay
            </Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.hall} numberOfLines={2}>
            {hallName}
          </Text>
          <View style={styles.detailRow}>
            <Ionicons name={seatCount === 1 ? 'body-outline' : 'people-outline'} size={16} color={Colors.primary} />
            <Text style={styles.detail}>
              {seatCount > 1 ? `${seatCount} seats: ` : 'Seat '}
              {seatLabel}
              {seatWhere ? ` · ${seatWhere}` : ''}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
            <Text style={styles.detail}>
              {formatDayAndDate(pricing.startDate)} → {formatDayAndDate(pricing.endDate)} ·{' '}
              {bookingService.formatPlan(pricing.plan, pricing.units)}
            </Text>
          </View>
          {booking ? (
            <Text style={styles.reference}>
              {group ? `Group ${group.reference} · ${group.seats.length} bookings` : `Booking ID ${booking.reference}`}
            </Text>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Price details</Text>
          <PriceBreakupCard seatNumbers={seatNumbers} quote={pricing} />
          <Text style={styles.fineprint}>Calculated by SPACZ at the current rates. You pay exactly this amount.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment method</Text>
          {mode == null ? (
            <Text style={styles.warning}>Payments are not available on this server yet. Please try again later.</Text>
          ) : (
            allowed.map((option) => (
              <MethodOption
                key={option}
                method={option}
                selected={method === option}
                disabled={busy}
                onPress={() => checkout.setMethod(option)}
              />
            ))
          )}
        </View>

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
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.sm) + Spacing.xs }]}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.total}>{formatCurrency(pricing.totalPrice)}</Text>
        </View>
        <Button
          label={phase === 'verifying' ? 'Verifying payment…' : payLabel}
          onPress={checkout.pay}
          loading={busy}
          disabled={mode == null || checkout.seatLost}
        />
        {booking ? (
          <Button
            label={seatCount === 1 ? 'Cancel booking' : 'Cancel all seats'}
            variant="ghost"
            onPress={() => setConfirmCancel(true)}
            disabled={busy}
          />
        ) : null}
      </View>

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
    </ScreenContainer>
  );
}

const METHOD_INFO: Record<PaymentMethod, { title: string; body: string; icon: keyof typeof Ionicons.glyphMap }> = {
  ONLINE: {
    title: 'Pay online',
    body: 'UPI, cards, net banking or wallets via Razorpay. Your seat is confirmed as soon as the payment is verified.',
    icon: 'card-outline',
  },
  PAY_AT_HALL: {
    title: 'Pay at hall',
    body: 'Reserve now and pay at the study center counter. Your seat is confirmed once the hall records your payment.',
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
      <Ionicons name={info.icon} size={22} color={selected ? Colors.primary : Colors.textSecondary} />
      <View style={styles.methodText}>
        <Text style={styles.methodTitle}>{info.title}</Text>
        <Text style={styles.methodBody}>{info.body}</Text>
      </View>
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={20}
        color={selected ? Colors.primary : Colors.textMuted}
      />
    </Pressable>
  );
}

const styles = createStyles(() => ({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
  scroll: {
    flex: 1,
  },
  skeleton: {
    gap: Spacing.md,
    paddingTop: Spacing.sm,
  },
  content: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.md,
  },
  holdBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.warningLight,
  },
  holdBannerUrgent: {
    backgroundColor: Colors.errorLight,
  },
  holdText: {
    ...Typography.caption,
    color: Colors.text,
    flex: 1,
  },
  holdTime: {
    ...Typography.captionBold,
  },
  card: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  hall: {
    ...Typography.h3,
    color: Colors.text,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  detail: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  reference: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
    marginBottom: Spacing.xxs,
  },
  fineprint: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  warning: {
    ...Typography.caption,
    color: Colors.error,
  },
  method: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  methodSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  methodText: {
    flex: 1,
    gap: 2,
  },
  methodTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  methodBody: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  message: {
    flexDirection: 'row',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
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
  footer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  totalLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  total: {
    ...Typography.h2,
    color: Colors.text,
  },
  expired: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.xxl,
    paddingHorizontal: Spacing.md,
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
    marginBottom: Spacing.md,
  },
  centerHint: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
}));
