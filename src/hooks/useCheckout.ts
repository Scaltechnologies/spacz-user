import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import * as paymentService from '@/services/payment.service';
import { useBookingStore } from '@/store/bookingStore';
import { Booking, BookingQuote, CreateBookingRequest, CreateGroupBookingRequest } from '@/types/booking';
import { Payment, PaymentMethod, PaymentMode, RazorpaySuccess } from '@/types/payment';

export type CheckoutPhase =
  | 'loading'
  /** Showing the price; nothing paid yet (the seat may or may not be held already). */
  | 'ready'
  /** A request is in flight (holding the seat, creating the payment, cancelling …). */
  | 'working'
  /** Razorpay Checkout is open. */
  | 'paying'
  /** Razorpay reported success; the backend is verifying it. */
  | 'verifying'
  /** The seat hold ran out before payment completed. */
  | 'expired'
  /** Could not even load the checkout. */
  | 'error';

/** Where to send the student once the outcome is known. */
export type CheckoutOutcome = { bookingId: string; paymentId: number | null };

/** Error codes from studyhall-service that need their own wording. */
function describe(err: unknown): { message: string; seatLost?: boolean; expired?: boolean } {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'SEAT_UNAVAILABLE':
        return {
          message: `${err.message || 'Sorry, a seat you chose was just taken for these dates.'} Please choose another seat.`,
          seatLost: true,
        };
      case 'DUPLICATE_BOOKING':
        return {
          message:
            'You already have a booking at this study center for overlapping dates. Open My Bookings to pay for or cancel it.',
        };
      case 'BOOKING_HOLD_EXPIRED':
        return { message: 'Your 10-minute seat hold has ended and the seats were released.', expired: true };
      case 'PAYMENT_GATEWAY_NOT_CONFIGURED':
        return { message: 'Online payment is not available right now. Please choose Pay at hall or try again later.' };
      case 'ONLINE_PAYMENT_DISABLED':
      case 'PAY_AT_HALL_DISABLED':
        return { message: err.message || 'This payment method is not available right now. Please choose another.' };
      case 'PAYMENT_SIGNATURE_INVALID':
        return { message: 'We could not verify this payment with the bank. If money was deducted it will be refunded automatically.' };
      case 'PAYMENT_ALREADY_PROCESSING':
        return { message: 'Your payment is already being processed. Please wait a moment.' };
      case 'INVALID_DATE_RANGE':
        return { message: err.message || 'These dates can no longer be booked. Please choose new dates.' };
    }
  }
  return { message: errorMessage(err, 'Something went wrong. Please try again.') };
}

const RETRYABLE: Payment['status'][] = ['FAILED', 'CANCELLED', 'EXPIRED'];

/**
 * The whole checkout: server quote → hold the seat (POST /api/bookings) → payment (POST /api/payments with an
 * Idempotency-Key) → Razorpay → server-side verification. Nothing here decides that a payment succeeded:
 * only the backend's verify / payment status does, and the booking is CONFIRMED only by the backend.
 *
 * `resumeBookingId` resumes a booking that is already held (e.g. from My Bookings).
 */
export function useCheckout(resumeBookingId: string | null, onOutcome: (outcome: CheckoutOutcome) => void) {
  const [phase, setPhase] = useState<CheckoutPhase>('loading');
  const [quote, setQuote] = useState<BookingQuote | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [mode, setMode] = useState<PaymentMode | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('ONLINE');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [seatLost, setSeatLost] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  /** Reused only when the previous create call never got an answer; a fresh one for each new attempt. */
  const pendingKey = useRef<string | null>(null);
  const outcome = useRef(onOutcome);
  useEffect(() => {
    outcome.current = onOutcome;
  }, [onOutcome]);

  /** One seat → a normal booking; several → a group booking (all seats or none, one payment). */
  const request = useCallback(():
    | { kind: 'single'; body: CreateBookingRequest }
    | { kind: 'group'; body: CreateGroupBookingRequest }
    | null => {
    const { studyCentreId, selectedSeats, seatCount, validFrom, plan, units } = useBookingStore.getState();
    if (!studyCentreId || !validFrom || selectedSeats.length === 0 || selectedSeats.length !== seatCount) return null;
    if (selectedSeats.length === 1) {
      return { kind: 'single', body: bookingService.buildBookingRequest(studyCentreId, selectedSeats[0].id, plan, units, validFrom) };
    }
    return {
      kind: 'group',
      body: bookingService.buildGroupBookingRequest(studyCentreId, selectedSeats.map((seat) => seat.id), plan, units, validFrom),
    };
  }, []);

  // ── Load: the server's price and the payment methods on offer ────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setPhase('loading');
      setError(null);
      try {
        const modePromise = paymentService.getPaymentMode().catch((err) => {
          if (err instanceof ApiError && err.status === 404) return null;
          throw err;
        });
        if (resumeBookingId) {
          const [held, latest, currentMode] = await Promise.all([
            bookingService.getBookingById(resumeBookingId),
            paymentService.getLatestPaymentForBooking(resumeBookingId),
            modePromise,
          ]);
          if (cancelled) return;
          if (held.status !== 'PENDING' || latest?.status === 'SUCCESS') {
            outcome.current({ bookingId: held.id, paymentId: latest?.paymentId ?? null });
            return;
          }
          setBooking(held);
          setPayment(latest);
          setMode(currentMode);
          setMethod(pickMethod(currentMode, latest?.paymentMethod));
          setPhase(bookingService.isAwaitingPayment(held) ? 'ready' : 'expired');
          return;
        }
        const next = request();
        if (!next) {
          setError('Your booking details are incomplete. Please choose your dates and seats again.');
          setPhase('error');
          return;
        }
        const [serverQuote, currentMode] = await Promise.all([
          next.kind === 'group' ? bookingService.getGroupQuote(next.body) : bookingService.getQuote(next.body),
          modePromise,
        ]);
        if (cancelled) return;
        setQuote(serverQuote);
        setMode(currentMode);
        setMethod(pickMethod(currentMode));
        setPhase('ready');
      } catch (err) {
        if (cancelled) return;
        const described = describe(err);
        setSeatLost(!!described.seatLost);
        setError(described.message);
        setPhase('error');
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [resumeBookingId, request, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  // ── Pay ──────────────────────────────────────────────────────────────────────────────────────────
  const pay = useCallback(async () => {
    setPhase('working');
    setError(null);
    setNotice(null);
    try {
      // 1. Hold the seats (once): every seat is held for 10 minutes from here.
      let held = booking;
      if (!held) {
        const next = request();
        if (!next) throw new Error('Your booking details are incomplete. Please choose your seats again.');
        held =
          next.kind === 'group'
            ? await bookingService.createGroupBooking(next.body)
            : await bookingService.createBooking(next.body);
        setBooking(held);
      }

      // 2. One open payment per booking: switching method closes the other one first.
      let current = payment;
      if (current && paymentService.isOpenPayment(current) && current.paymentMethod !== method) {
        current = await paymentService.cancelPayment(current.paymentId);
        if (current.status === 'SUCCESS') {
          outcome.current({ bookingId: held.id, paymentId: current.paymentId });
          return;
        }
      }
      if (!current || !paymentService.isOpenPayment(current)) {
        if (current && method === 'ONLINE' && current.paymentMethod === 'ONLINE' && RETRYABLE.includes(current.status)) {
          current = await paymentService.retryPayment(current.paymentId);
        } else {
          pendingKey.current ??= paymentService.newIdempotencyKey();
          current = await paymentService.createPayment(held.id, method, pendingKey.current);
          pendingKey.current = null;
        }
      }
      setPayment(current);

      if (current.status === 'SUCCESS') {
        outcome.current({ bookingId: held.id, paymentId: current.paymentId });
        return;
      }
      if (current.paymentMethod === 'PAY_AT_HALL') {
        outcome.current({ bookingId: held.id, paymentId: current.paymentId });
        return;
      }
      if (!current.gatewayOrderId || !current.gatewayKeyId) {
        throw new Error('The payment could not be started. Please try again.');
      }
      setPhase('paying');
    } catch (err) {
      // A create call that got no answer keeps its key, so a retry can't create a second payment.
      if (!(err instanceof ApiError) || err.status === 0) {
        // keep pendingKey
      } else {
        pendingKey.current = null;
      }
      const described = describe(err);
      setSeatLost(!!described.seatLost);
      setError(described.message);
      setPhase(described.expired ? 'expired' : 'ready');
    }
  }, [booking, payment, method, request]);

  // ── Razorpay callbacks ──────────────────────────────────────────────────────────────────────────
  const onRazorpaySuccess = useCallback(
    async (result: RazorpaySuccess) => {
      if (!payment || !booking) return;
      setPhase('verifying');
      try {
        const verified = await paymentService.verifyPayment(payment.paymentId, result);
        setPayment(verified);
        if (verified.status === 'FAILED') {
          setError(`Payment failed${verified.failureReason ? `: ${verified.failureReason}` : ''}. You can try again.`);
          setPhase('ready');
          return;
        }
        // SUCCESS, or PROCESSING (the result screen keeps checking).
        outcome.current({ bookingId: booking.id, paymentId: verified.paymentId });
      } catch (err) {
        if (err instanceof ApiError && err.status !== 0 && err.code === 'PAYMENT_SIGNATURE_INVALID') {
          setError(describe(err).message);
          setPhase('ready');
          return;
        }
        // No clear answer (network): the result screen asks the server for the real status.
        outcome.current({ bookingId: booking.id, paymentId: payment.paymentId });
      }
    },
    [payment, booking]
  );

  const onRazorpayDismiss = useCallback(
    async (lastError: string | null) => {
      if (!payment || !booking) return;
      setPhase('working');
      try {
        // The backend asks Razorpay first: a charge that really happened still ends SUCCESS.
        const closed = await paymentService.cancelPayment(payment.paymentId);
        setPayment(closed);
        if (closed.status === 'SUCCESS' || closed.status === 'PROCESSING') {
          outcome.current({ bookingId: booking.id, paymentId: closed.paymentId });
          return;
        }
      } catch {
        // If cancel fails the payment simply expires on its own; the student can still retry.
      }
      setNotice(
        lastError
          ? `Payment failed: ${lastError}. Your seat is still held — you can try again.`
          : 'Payment was cancelled. Your seat is still held — you can try again.'
      );
      setPhase('ready');
    },
    [payment, booking]
  );

  const onRazorpayError = useCallback(
    async (message: string) => {
      setError(message);
      setPhase('ready');
      if (payment) paymentService.cancelPayment(payment.paymentId).then(setPayment).catch(() => undefined);
    },
    [payment]
  );

  // ── Cancel checkout: close the payment and release the seat ──────────────────────────────────────
  const cancelCheckout = useCallback(async (): Promise<boolean> => {
    setPhase('working');
    setError(null);
    try {
      if (payment && paymentService.isOpenPayment(payment)) {
        const closed = await paymentService.cancelPayment(payment.paymentId);
        if (closed.status === 'SUCCESS') {
          // Money was captured after all: never release a paid seat.
          outcome.current({ bookingId: closed.bookingId.toString(), paymentId: closed.paymentId });
          return false;
        }
        paymentService.forgetPayAtHallPass(payment.paymentId);
      }
      if (booking && booking.status === 'PENDING') {
        await bookingService.cancelBooking(booking.id, 'Checkout cancelled by the student');
      }
      return true;
    } catch (err) {
      setError(describe(err).message);
      setPhase('ready');
      return false;
    }
  }, [payment, booking]);

  const markExpired = useCallback(() => setPhase('expired'), []);

  return {
    phase,
    quote,
    booking,
    payment,
    mode,
    method,
    setMethod,
    error,
    notice,
    seatLost,
    pay,
    reload,
    cancelCheckout,
    markExpired,
    onRazorpaySuccess,
    onRazorpayDismiss,
    onRazorpayError,
  };
}

function pickMethod(mode: PaymentMode | null, preferred?: PaymentMethod): PaymentMethod {
  if (mode === 'PAY_AT_HALL_ONLY') return 'PAY_AT_HALL';
  if (mode === 'ONLINE_ONLY') return 'ONLINE';
  return preferred ?? 'ONLINE';
}
