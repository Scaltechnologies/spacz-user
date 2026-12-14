import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { PayAtHallPassCard } from '@/components/payment/PayAtHallPassCard';
import { PaymentMethodOption } from '@/components/payment/PaymentMethodOption';
import { RazorpayRequest } from '@/components/payment/razorpay';
import { RazorpayCheckout } from '@/components/payment/RazorpayCheckout';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { ApiError, errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import * as paymentService from '@/services/payment.service';
import { useAuthStore } from '@/store/authStore';
import { Booking } from '@/types/booking';
import { PayAtHallPass, Payment, PaymentMethod, PaymentMode, RazorpaySuccess } from '@/types/payment';
import { formatDate } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';

/**
 * Checkout for one PENDING booking: Pay Online (Razorpay) or Pay at Hall (QR + 6-digit code), as the
 * admin's payment mode allows. The booking is confirmed by the server only when its payment succeeds.
 */
type Phase = 'loading' | 'choose' | 'verifying' | 'processing' | 'hall' | 'success' | 'closed';

const ONLINE_POLL_MS = 4000;
const HALL_POLL_MS = 12000;

export default function CheckoutScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const user = useAuthStore((state) => state.user);

  const [phase, setPhase] = useState<Phase>('loading');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [mode, setMode] = useState<PaymentMode>('BOTH');
  const [payment, setPayment] = useState<Payment | null>(null);
  const [pass, setPass] = useState<PayAtHallPass | null>(null);
  const [selected, setSelected] = useState<PaymentMethod | null>(null);
  const [unavailable, setUnavailable] = useState<Partial<Record<PaymentMethod, string>>>({});
  const [rzpRequest, setRzpRequest] = useState<RazorpayRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [holdExpired, setHoldExpired] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // One key per checkout attempt; rotated after a cancel so a new attempt is not answered with the old payment.
  const idempotencyKey = useRef(paymentService.newIdempotencyKey());
  const now = useNow(phase === 'choose' || phase === 'hall');

  const methods = paymentService.methodsForMode(mode);

  const showSuccess = useCallback(async (paid?: Payment | null) => {
    if (paid) await paymentService.clearPayAtHallPass(paid.paymentId);
    setRzpRequest(null);
    setPhase('success');
  }, []);

  const load = useCallback(async () => {
    if (!bookingId) return;
    setLoadError(null);
    try {
      const [loadedBooking, loadedMode, latest] = await Promise.all([
        bookingService.getBookingById(bookingId),
        paymentService.getPaymentMode().catch((): PaymentMode => 'BOTH'),
        paymentService.getLatestPaymentForBooking(bookingId),
      ]);
      setBooking(loadedBooking);
      setMode(loadedMode);
      setPayment(latest);
      const allowed = paymentService.methodsForMode(loadedMode);
      setSelected((current) => (current && allowed.includes(current) ? current : allowed[0]));

      if (loadedBooking.status === 'CONFIRMED' || loadedBooking.status === 'COMPLETED' || latest?.status === 'SUCCESS') {
        await showSuccess(latest);
      } else if (loadedBooking.status !== 'PENDING') {
        setPhase('closed');
      } else if (latest && paymentService.isOpen(latest) && latest.paymentMethod === 'PAY_AT_HALL') {
        setPass(await paymentService.getPayAtHallPass(latest.paymentId));
        setPhase('hall');
      } else if (latest && latest.status === 'PROCESSING') {
        setPhase('processing');
      } else {
        setPhase('choose');
      }
    } catch (err) {
      setLoadError(errorMessage(err, 'Could not load this booking'));
    }
  }, [bookingId, showSuccess]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  /** Maps a payment API error to what the screen shows. */
  function handleError(err: unknown, fallback: string) {
    if (err instanceof ApiError) {
      if (err.code === 'PAYMENT_ALREADY_SUCCESSFUL') {
        showSuccess(payment);
        return;
      }
      if (err.code === 'BOOKING_HOLD_EXPIRED' || err.code === 'BOOKING_NOT_PAYABLE') setHoldExpired(true);
      if (err.code === 'ONLINE_PAYMENT_DISABLED' || err.code === 'PAYMENT_GATEWAY_NOT_CONFIGURED') {
        markUnavailable('ONLINE', 'Online payment is not available right now.');
      }
      if (err.code === 'PAY_AT_HALL_DISABLED') markUnavailable('PAY_AT_HALL', 'This hall does not accept Pay at Hall.');
    }
    setNotice(paymentService.paymentErrorMessage(err) ?? errorMessage(err, fallback));
  }

  function markUnavailable(method: PaymentMethod, reason: string) {
    setUnavailable((current) => ({ ...current, [method]: reason }));
    const other = methods.find((item) => item !== method);
    if (other) setSelected(other);
    paymentService.getPaymentMode().then(setMode).catch(() => undefined);
  }

  function openCheckout(open: Payment) {
    if (!open.gatewayKeyId || !open.gatewayOrderId) {
      setNotice('Online payment is not available right now. Please try again shortly.');
      return;
    }
    setRzpRequest({
      keyId: open.gatewayKeyId,
      orderId: open.gatewayOrderId,
      description: open.description ?? `Booking ${open.bookingReference}`,
      prefill: {
        name: user?.fullName || undefined,
        email: user?.email || undefined,
        contact: user?.phoneNumber || undefined,
      },
    });
  }

  async function handlePay() {
    if (!booking || !selected) return;
    setBusy(true);
    setNotice(null);
    try {
      if (selected === 'ONLINE') {
        let online: Payment;
        if (payment?.paymentMethod === 'ONLINE' && paymentService.isOpen(payment) && payment.gatewayOrderId) {
          online = payment; // resume the open attempt
        } else if (
          payment?.paymentMethod === 'ONLINE' &&
          (payment.status === 'FAILED' || payment.status === 'CANCELLED' || payment.status === 'EXPIRED')
        ) {
          online = await paymentService.retryPayment(payment.paymentId);
        } else {
          online = await paymentService.createPayment(booking.id, 'ONLINE', idempotencyKey.current);
        }
        setPayment(online);
        if (online.status === 'SUCCESS') return void (await showSuccess(online));
        openCheckout(online);
      } else {
        if (payment?.paymentMethod === 'ONLINE' && paymentService.isOpen(payment)) {
          const cancelled = await paymentService.cancelPayment(payment.paymentId);
          if (cancelled.status === 'SUCCESS') return void (await showSuccess(cancelled));
          idempotencyKey.current = paymentService.newIdempotencyKey();
        }
        const hall = await paymentService.createPayment(booking.id, 'PAY_AT_HALL', idempotencyKey.current);
        setPayment(hall);
        setPass(await paymentService.getPayAtHallPass(hall.paymentId));
        setPhase('hall');
      }
    } catch (err) {
      handleError(err, 'Could not start the payment');
    } finally {
      setBusy(false);
    }
  }

  async function handleRazorpaySuccess(result: RazorpaySuccess) {
    setRzpRequest(null);
    if (!payment) return;
    setPhase('verifying');
    try {
      const verified = await paymentService.verifyPayment(payment.paymentId, result);
      setPayment(verified);
      if (verified.status === 'SUCCESS') await showSuccess(verified);
      else if (verified.status === 'FAILED') {
        setNotice(verified.failureReason ?? 'The payment failed. You can try again.');
        setPhase('choose');
      } else setPhase('processing');
    } catch (err) {
      // The webhook and the reconciliation sweep still settle a real charge; keep checking.
      handleError(err, 'Could not verify the payment');
      setPhase('processing');
    }
  }

  async function handleRazorpayDismiss() {
    setRzpRequest(null);
    if (!payment) return;
    setBusy(true);
    try {
      // The backend asks Razorpay first: a charge that went through still comes back SUCCESS.
      const result = await paymentService.cancelPayment(payment.paymentId);
      setPayment(result);
      if (result.status === 'SUCCESS') return void (await showSuccess(result));
      if (result.status === 'PROCESSING') return setPhase('processing');
      idempotencyKey.current = paymentService.newIdempotencyKey();
      setNotice('Payment was not completed. You can try again or choose another option.');
    } catch (err) {
      handleError(err, 'Could not update the payment');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelHallOrder() {
    if (!payment) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await paymentService.cancelPayment(payment.paymentId);
      setPayment(result);
      if (result.status === 'SUCCESS') return void (await showSuccess(result));
      setPass(null);
      idempotencyKey.current = paymentService.newIdempotencyKey();
      setPhase('choose');
    } catch (err) {
      handleError(err, 'Could not cancel the order');
    } finally {
      setBusy(false);
    }
  }

  // Poll while the result depends on the gateway (online) or on the hall's counter (Pay at Hall).
  const pollId = payment?.paymentId;
  useEffect(() => {
    if (!pollId || (phase !== 'processing' && phase !== 'hall')) return;
    const timer = setInterval(async () => {
      try {
        const latest = await paymentService.getPayment(pollId);
        setPayment(latest);
        if (latest.status === 'SUCCESS') return void (await showSuccess(latest));
        if (!paymentService.isOpen(latest)) {
          if (latest.paymentMethod === 'PAY_AT_HALL') await paymentService.clearPayAtHallPass(latest.paymentId);
          idempotencyKey.current = paymentService.newIdempotencyKey();
          setPass(null);
          setNotice(
            latest.status === 'REFUND_PENDING' || latest.status === 'REFUNDED'
              ? 'Your payment could not be applied to this booking, so it is being refunded in full.'
              : latest.failureReason ?? `The payment ${latest.status === 'EXPIRED' ? 'expired' : 'was not completed'}.`
          );
          setPhase('choose');
        }
      } catch {
        // keep polling; a transient network error must not end the payment
      }
    }, phase === 'hall' ? HALL_POLL_MS : ONLINE_POLL_MS);
    return () => clearInterval(timer);
  }, [phase, pollId, showSuccess]);

  function handleDone() {
    if (router.canGoBack()) router.back();
    else router.replace(`/bookings/${bookingId}`);
  }

  if (loadError) return <ErrorMessage message={loadError} onRetry={load} />;
  if (phase === 'loading' || !booking) return <Loader fullScreen />;

  const holdUntil = payment && paymentService.isOpen(payment) ? payment.expiresAt : booking.holdExpiresAt;
  const remaining = holdUntil ? new Date(holdUntil).getTime() - now : null;
  const timeLeft = remaining != null && remaining > 0 ? formatRemaining(remaining) : null;

  if (phase === 'success') {
    return (
      <ScreenContainer title="Payment" showBackButton onBackPress={handleDone}>
        <View style={styles.centered}>
          <View style={[styles.bigIcon, { backgroundColor: Colors.success }]}>
            <Ionicons name="checkmark" size={34} color={Colors.white} />
          </View>
          <Text style={styles.resultTitle}>Payment Successful</Text>
          <Text style={styles.resultText}>
            Seat {booking.seatNumbers.join(', ')} at {booking.studyCentreName} is confirmed.
          </Text>
          <Text style={styles.reference}>Booking ID {booking.reference}</Text>
        </View>
        <View style={styles.footer}>
          <Button label="View Booking" variant="outline" onPress={() => router.replace(`/bookings/${booking.id}`)} />
          <Button label="Done" onPress={handleDone} />
        </View>
      </ScreenContainer>
    );
  }

  if (phase === 'closed') {
    return (
      <ScreenContainer title="Payment" showBackButton>
        <View style={styles.centered}>
          <View style={[styles.bigIcon, { backgroundColor: Colors.textMuted }]}>
            <Ionicons name="close" size={34} color={Colors.white} />
          </View>
          <Text style={styles.resultTitle}>Booking {booking.status === 'EXPIRED' ? 'expired' : 'closed'}</Text>
          <Text style={styles.resultText}>This booking can no longer be paid for. Please book the seat again.</Text>
        </View>
        <View style={styles.footer}>
          <Button label="Choose a Seat" onPress={() => router.replace(`/study-centre/${booking.studyCentreId}`)} />
        </View>
      </ScreenContainer>
    );
  }

  if (phase === 'verifying' || phase === 'processing') {
    return (
      <ScreenContainer title="Payment">
        <View style={styles.centered}>
          <Loader />
          <Text style={styles.resultTitle}>{phase === 'verifying' ? 'Verifying payment…' : 'Confirming with your bank…'}</Text>
          <Text style={styles.resultText}>
            Please don&apos;t close the app. This usually takes a few seconds. If money was deducted and the booking
            cannot be confirmed, it is refunded automatically.
          </Text>
          {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title={phase === 'hall' ? 'Pay at Hall' : 'Payment'} showBackButton>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.primary} />}>
        <Card style={styles.summary}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryText}>
              <Text style={styles.hallName}>{booking.studyCentreName}</Text>
              <Text style={styles.meta}>
                Seat {booking.seatNumbers.join(', ')} · {formatDate(booking.validFrom)} – {formatDate(booking.validTo)}
              </Text>
              <Text style={styles.meta}>{bookingService.formatBookingDuration(booking)}</Text>
            </View>
            <View style={styles.totalBox}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.total}>{formatCurrency(booking.amount)}</Text>
            </View>
          </View>
          {timeLeft && phase === 'choose' ? (
            <View style={styles.holdRow}>
              <Ionicons name="time-outline" size={14} color={Colors.warning} />
              <Text style={styles.holdText}>Seat held for {timeLeft}. Pay before it runs out.</Text>
            </View>
          ) : null}
        </Card>

        {phase === 'hall' ? (
          <>
            <PayAtHallPassCard
              pass={pass}
              amount={booking.amount}
              hallName={booking.studyCentreName}
              validity={timeLeft ? `Valid for ${timeLeft}` : null}
              verifiedByHall={payment?.status === 'AWAITING_VENDOR_CONFIRMATION'}
            />
            {notice ? <Notice text={notice} /> : null}
          </>
        ) : (
          <>
            <Text style={styles.sectionTitle}>Choose how to pay</Text>
            <View style={styles.options}>
              {methods.map((method) => (
                <PaymentMethodOption
                  key={method}
                  method={method}
                  selected={selected === method}
                  disabledReason={unavailable[method]}
                  onSelect={() => setSelected(method)}
                />
              ))}
            </View>
            {methods.length === 1 ? (
              <Text style={styles.helper}>
                {methods[0] === 'ONLINE' ? 'Only online payment is accepted right now.' : 'Only Pay at Hall is available right now.'}
              </Text>
            ) : null}
            {notice ? <Notice text={notice} /> : null}
            {holdExpired ? (
              <Button
                label="Choose Seat Again"
                variant="outline"
                onPress={() => router.replace(`/study-centre/${booking.studyCentreId}`)}
              />
            ) : null}
          </>
        )}

        <Text style={styles.support}>
          <Ionicons name="shield-checkmark-outline" size={12} color={Colors.textMuted} /> Payments are verified by SPACZ.
          For help contact {Config.supportEmail}
        </Text>
      </ScrollView>

      <View style={styles.footer}>
        {phase === 'hall' ? (
          <>
            <Button label="Cancel Order" variant="outline" onPress={handleCancelHallOrder} loading={busy} />
            <Button label="Done" onPress={handleDone} />
          </>
        ) : (
          <Button
            label={
              selected === 'PAY_AT_HALL'
                ? 'Get Pay at Hall Code'
                : `Pay ${formatCurrency(booking.amount)}`
            }
            onPress={handlePay}
            loading={busy}
            disabled={!selected || !!(selected && unavailable[selected]) || holdExpired}
          />
        )}
      </View>

      <RazorpayCheckout
        request={rzpRequest}
        onSuccess={handleRazorpaySuccess}
        onDismiss={handleRazorpayDismiss}
        onFailedAttempt={(reason) => setNotice(reason)}
      />
    </ScreenContainer>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <View style={styles.notice}>
      <Ionicons name="information-circle-outline" size={18} color={Colors.error} />
      <Text style={styles.noticeText}>{text}</Text>
    </View>
  );
}

/** Current time, ticking every second while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  summary: {
    gap: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  summaryText: {
    flex: 1,
    gap: 2,
  },
  hallName: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  meta: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  totalBox: {
    alignItems: 'flex-end',
  },
  totalLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  total: {
    ...Typography.h3,
    color: Colors.primaryDark,
  },
  holdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  holdText: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  options: {
    gap: Spacing.sm,
  },
  helper: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  notice: {
    flexDirection: 'row',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: '#FDECEC',
  },
  noticeText: {
    ...Typography.caption,
    color: Colors.text,
    flex: 1,
    textAlign: 'left',
  },
  support: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  footer: {
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  bigIcon: {
    width: 72,
    height: 72,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  resultTitle: {
    ...Typography.h2,
    color: Colors.text,
    textAlign: 'center',
  },
  resultText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  reference: {
    ...Typography.captionBold,
    color: Colors.text,
    marginTop: Spacing.xs,
  },
});
