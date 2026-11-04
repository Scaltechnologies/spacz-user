import { useCallback, useEffect, useState } from 'react';

import * as bookingService from '@/services/booking.service';
import * as studyCentreService from '@/services/studyCentre.service';
import { useBookingStore } from '@/store/bookingStore';
import { Booking, Seat } from '@/types/booking';

export function useSeatMap(studyCentreId: string | null) {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedSeats = useBookingStore((state) => state.selectedSeats);
  const validFrom = useBookingStore((state) => state.validFrom);
  const durationDays = useBookingStore((state) => state.durationDays);

  useEffect(() => {
    if (!studyCentreId) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setIsLoading(true);
    });
    studyCentreService
      .getSeatMap(
        studyCentreId,
        validFrom ?? undefined,
        validFrom ? bookingService.bookingEndDate(validFrom, durationDays) : undefined
      )
      .then((results) => {
        if (!cancelled) setSeats(results);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load seat map');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studyCentreId, validFrom, durationDays]);

  const seatsWithSelection: Seat[] = seats.map((seat) =>
    selectedSeats.some((item) => item.id === seat.id) ? { ...seat, status: 'SELECTED' } : seat
  );

  return { seats: seatsWithSelection, isLoading, error };
}

export function useCreateBooking() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const bookingState = useBookingStore();

  const submit = useCallback(async () => {
    const { studyCentreId, selectedSeats, validFrom, durationDays, seatCount } = useBookingStore.getState();

    if (!studyCentreId || !validFrom) {
      setError('Booking details are incomplete');
      return null;
    }
    if (selectedSeats.length !== seatCount) {
      setError(`Please select ${seatCount} seat(s)`);
      return null;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const result = await bookingService.createBookings({
        studyCentreId,
        seats: selectedSeats,
        validFrom,
        durationDays,
      });
      setBookings(result);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete booking');
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return { submit, isSubmitting, error, bookings, bookingState };
}
