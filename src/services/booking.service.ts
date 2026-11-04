import { isMockSession, nullIfNotFound, request, withQuery } from '@/services/api';
import { Booking, BookingStatus, CreateBookingInput, DurationOption, PriceBreakup } from '@/types/booking';
import { PageResponse } from '@/types/common';
import { StudyCentre } from '@/types/studyCentre';
import { addDays } from '@/utils/date';

const DAYS_PER_MONTH_PLAN = 30;
const BOOKINGS_PAGE_SIZE = 100;

interface BookingResponse {
  id: number;
  bookingReference: string | null;
  studyHallId: number;
  studyHallName: string;
  studyHallCity: string | null;
  seatNumber: string;
  plan: 'DAILY' | 'MONTHLY';
  startDate: string;
  endDate: string;
  units: number;
  totalPrice: number;
  status: BookingStatus;
  createdAt: string;
}

function toBooking(booking: BookingResponse): Booking {
  return {
    id: String(booking.id),
    reference: booking.bookingReference ?? String(booking.id),
    status: booking.status,
    type: 'STUDY_CIRCLE',
    studyCentreId: String(booking.studyHallId),
    studyCentreName: booking.studyHallName,
    studyCentreLocation: booking.studyHallCity ?? '',
    studyCentreImageUrl: '',
    seatNumbers: [booking.seatNumber],
    validFrom: booking.startDate,
    validTo: booking.endDate,
    durationDays: booking.plan === 'MONTHLY' ? booking.units * DAYS_PER_MONTH_PLAN : booking.units,
    amount: booking.totalPrice,
    priceBreakup: {
      seatSubtotal: booking.totalPrice,
      discount: 0,
      platformCharges: 0,
      taxes: 0,
      total: booking.totalPrice,
    },
    paymentStatus: booking.status === 'CONFIRMED' || booking.status === 'COMPLETED' ? 'PAID' : 'PENDING',
    createdAt: booking.createdAt,
  };
}

/** Estimate shown before booking; the server calculates the real price when the booking is created. */
export function pricePerSeatForDuration(centre: StudyCentre, durationDays: DurationOption): number {
  return durationDays === DAYS_PER_MONTH_PLAN ? centre.pricePerMonth : centre.pricePerDay * durationDays;
}

export function calculatePriceBreakup(
  pricePerSeat: number,
  seatCount: number,
  discountPercent = 0
): PriceBreakup {
  const seatSubtotal = pricePerSeat * seatCount;
  const discount = Math.round((seatSubtotal * discountPercent) / 100);
  const platformCharges = 0;
  const taxes = 0;
  const total = seatSubtotal - discount + platformCharges + taxes;
  return { seatSubtotal, discount, platformCharges, taxes, total };
}

/** Last booked day for a duration, counting the start date as day one. */
export function bookingEndDate(validFrom: string, durationDays: number): string {
  return addDays(validFrom, durationDays - 1);
}

async function createSeatBooking(input: CreateBookingInput, seatId: string): Promise<Booking> {
  const plan =
    input.durationDays === DAYS_PER_MONTH_PLAN
      ? { plan: 'MONTHLY', months: 1 }
      : { plan: 'DAILY', endDate: bookingEndDate(input.validFrom, input.durationDays) };

  const booking = await request<BookingResponse>('/api/bookings', {
    method: 'POST',
    body: JSON.stringify({
      studyHallId: Number(input.studyCentreId),
      seatId: Number(seatId),
      startDate: input.validFrom,
      ...plan,
    }),
  });
  return toBooking(booking);
}

/**
 * The API books one seat per booking, so several seats mean several bookings.
 * If any seat fails, the ones already held are released: a student asking for
 * seats together shouldn't be left holding only some of them.
 */
export async function createBookings(input: CreateBookingInput): Promise<Booking[]> {
  const created: Booking[] = [];
  try {
    for (const seat of input.seats) {
      created.push(await createSeatBooking(input, seat.id));
    }
    return created;
  } catch (err) {
    await Promise.all(
      created.map((booking) =>
        request(`/api/bookings/${booking.id}/cancel`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'Could not reserve all selected seats' }),
        }).catch(() => {})
      )
    );
    throw err;
  }
}

export async function getMyBookings(): Promise<Booking[]> {
  if (await isMockSession()) return [];

  const page = await request<PageResponse<BookingResponse>>(
    withQuery('/api/bookings/me', { size: BOOKINGS_PAGE_SIZE })
  );
  return page.content.map(toBooking);
}

export async function getBookingById(id: string): Promise<Booking | null> {
  const booking = await nullIfNotFound(request<BookingResponse>(`/api/bookings/${id}`));
  return booking ? toBooking(booking) : null;
}

/**
 * POST /api/bookings/{id}/confirm is the backend's payment-success hook. Calling it
 * from here without a real payment would give students confirmed seats for free,
 * so this stays disabled until a payment gateway is integrated.
 */
export async function payBooking(_id: string): Promise<Booking | null> {
  throw new Error('Online payment is not available yet. Please contact support to complete this booking.');
}
