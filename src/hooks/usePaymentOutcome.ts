import { useCallback, useEffect, useRef, useState } from 'react';

import { Config } from '@/constants/config';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import * as paymentService from '@/services/payment.service';
import { Booking } from '@/types/booking';
import { Payment } from '@/types/payment';

/**
 * The booking and its latest payment, re-read every few seconds while the outcome is still open
 * (online payment being verified, or Pay-at-Hall waiting for the hall). Only the server's answer counts.
 */
export function usePaymentOutcome(bookingId: string | null, paymentId: number | null) {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!bookingId) return;
    try {
      const [nextBooking, nextPayment] = await Promise.all([
        bookingService.getBookingById(bookingId, { withImage: true }),
        paymentId != null
          ? paymentService.getPayment(paymentId)
          : paymentService.getLatestPaymentForBooking(bookingId),
      ]);
      setBooking(nextBooking);
      setPayment(nextPayment);
      setError(null);
      return { nextBooking, nextPayment };
    } catch (err) {
      setError(errorMessage(err, 'Could not check your payment status.'));
      return null;
    } finally {
      setLoading(false);
    }
  }, [bookingId, paymentId]);

  useEffect(() => {
    let stopped = false;
    async function tick() {
      const result = await load();
      if (stopped) return;
      const stillOpen =
        !result ||
        (result.nextBooking.status === 'PENDING' &&
          (!result.nextPayment || paymentService.isOpenPayment(result.nextPayment)));
      // Waiting for the hall can take hours: check less often than for an online payment.
      // Payment over but the booking still PENDING: the seat is held, then confirmed or released by the server.
      const seatOpen = result?.nextBooking.status === 'PENDING';
      const slow = result?.nextPayment?.paymentMethod === 'PAY_AT_HALL' || !stillOpen;
      const delay = slow ? 15000 : Config.booking.paymentPollMs;
      if (stillOpen || seatOpen) timer.current = setTimeout(tick, delay);
    }
    tick();
    return () => {
      stopped = true;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);

  return { booking, payment, error, loading, refresh: load };
}
