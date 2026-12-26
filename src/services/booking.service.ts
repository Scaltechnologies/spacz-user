import { request } from '@/services/api';
import * as studyCentreService from '@/services/studyCentre.service';
import {
  Booking,
  BookingPlan,
  BookingQuote,
  BookingStatus,
  CreateBookingRequest,
  CreateGroupBookingRequest,
  HoldType,
} from '@/types/booking';
import { PageResponse } from '@/types/common';
import { addDays, addMonths, daysBetweenInclusive } from '@/utils/date';

interface BookingResponse {
  id: number;
  bookingReference: string;
  studyHallId: number;
  studyHallName: string;
  studyHallCity: string | null;
  seatNumber: string;
  plan: BookingPlan;
  startDate: string;
  endDate: string;
  units: number;
  unitPrice: number;
  baseAmount: number;
  discountAmount: number;
  offerTitle: string | null;
  platformCharges: number;
  taxes: number;
  totalPrice: number;
  status: BookingStatus;
  holdExpiresAt: string | null;
  /** Coupons and hold types: absent on servers without coupon support. */
  holdType?: HoldType | null;
  releaseCheckPending?: boolean;
  couponCode?: string | null;
  couponDiscount?: number | null;
  replacedOfferTitle?: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  groupReference?: string | null;
  group?: {
    reference: string;
    primaryBookingId: number;
    seats: { bookingId: number; bookingReference: string; seatId: number; seatNumber: string; status: BookingStatus; totalPrice: number }[];
    baseAmount: number;
    discountAmount: number;
    platformCharges: number;
    taxes: number;
    totalPrice: number;
    couponCode?: string | null;
    couponDiscount?: number | null;
  } | null;
}

interface GroupQuoteResponse {
  plan: BookingPlan;
  startDate: string;
  endDate: string;
  units: number;
  seats: QuoteResponse[];
  baseAmount: number;
  discountAmount: number;
  platformCharges: number;
  taxes: number;
  totalPrice: number;
  couponCode?: string | null;
  couponDiscount?: number | null;
}

interface QuoteResponse extends Omit<BookingQuote, 'seatNumber' | 'seats' | 'couponCode' | 'couponDiscount' | 'replacedOfferTitle'> {
  couponCode?: string | null;
  couponDiscount?: number | null;
  replacedOfferTitle?: string | null;
  seatId: number;
  seatNumber: string;
}

const money = (value: number | null | undefined) => Number(value ?? 0);

function toBooking(booking: BookingResponse): Booking {
  return {
    id: String(booking.id),
    reference: booking.bookingReference,
    studyCentreId: String(booking.studyHallId),
    studyCentreName: booking.studyHallName,
    studyCentreLocation: booking.studyHallCity ?? '',
    studyCentreImageUrl: null,
    seatNumbers: booking.group
      ? booking.group.seats.filter((seat) => seat.status !== 'CANCELLED' && seat.status !== 'EXPIRED').map((seat) => seat.seatNumber)
      : [booking.seatNumber],
    validFrom: booking.startDate,
    validTo: booking.endDate,
    plan: booking.plan,
    units: booking.units,
    unitPrice: money(booking.unitPrice),
    baseAmount: money(booking.baseAmount ?? booking.totalPrice),
    discountAmount: money(booking.discountAmount),
    offerTitle: booking.offerTitle,
    replacedOfferTitle: booking.replacedOfferTitle ?? null,
    couponCode: booking.couponCode ?? null,
    couponDiscount: money(booking.couponDiscount),
    platformCharges: money(booking.platformCharges),
    taxes: money(booking.taxes),
    amount: money(booking.totalPrice),
    status: booking.status,
    holdExpiresAt: booking.holdExpiresAt,
    holdType: booking.holdType ?? null,
    releaseCheckPending: booking.releaseCheckPending ?? false,
    confirmedAt: booking.confirmedAt ?? null,
    cancelledAt: booking.cancelledAt ?? null,
    cancellationReason: booking.cancellationReason ?? null,
    createdAt: booking.createdAt,
    groupReference: booking.groupReference ?? null,
    group: booking.group
      ? {
          reference: booking.group.reference,
          primaryBookingId: String(booking.group.primaryBookingId),
          seats: booking.group.seats.map((seat) => ({
            bookingId: String(seat.bookingId),
            reference: seat.bookingReference,
            seatId: String(seat.seatId),
            seatNumber: seat.seatNumber,
            status: seat.status,
            totalPrice: money(seat.totalPrice),
          })),
          baseAmount: money(booking.group.baseAmount),
          discountAmount: money(booking.group.discountAmount),
          couponCode: booking.group.couponCode ?? null,
          couponDiscount: money(booking.group.couponDiscount),
          platformCharges: money(booking.group.platformCharges),
          taxes: money(booking.group.taxes),
          totalPrice: money(booking.group.totalPrice),
        }
      : null,
  };
}

/** Cover photos of the halls the bookings are at (public hall details; one request per hall, cached). */
async function withHallImages(bookings: Booking[]): Promise<Booking[]> {
  const ids = [...new Set(bookings.map((booking) => booking.studyCentreId))];
  const covers = new Map<string, string | null>();
  await Promise.all(
    ids.map(async (id) => {
      covers.set(id, await studyCentreService.getStudyCentreCoverImage(id).catch(() => null));
    })
  );
  return bookings.map((booking) => ({ ...booking, studyCentreImageUrl: covers.get(booking.studyCentreId) ?? null }));
}

/** POST /api/bookings/quote — the server's price (offer discount, platform charges, taxes). Holds nothing. */
export async function getQuote(input: CreateBookingRequest): Promise<BookingQuote> {
  const quote = await request<QuoteResponse>('/api/bookings/quote', { method: 'POST', body: input });
  return {
    seatNumber: quote.seatNumber,
    plan: quote.plan,
    startDate: quote.startDate,
    endDate: quote.endDate,
    units: quote.units,
    unitPrice: money(quote.unitPrice),
    baseAmount: money(quote.baseAmount),
    discountAmount: money(quote.discountAmount),
    couponCode: quote.couponCode ?? null,
    couponDiscount: money(quote.couponDiscount),
    offerTitle: quote.offerTitle,
    replacedOfferTitle: quote.replacedOfferTitle ?? null,
    platformCharges: money(quote.platformCharges),
    taxes: money(quote.taxes),
    totalPrice: money(quote.totalPrice),
  };
}

/**
 * POST /api/bookings/group/quote — the server's price for several seats booked together: per seat and in total.
 * A first-booking-only offer discounts one seat, never all of them.
 */
export async function getGroupQuote(input: CreateGroupBookingRequest): Promise<BookingQuote> {
  const quote = await request<GroupQuoteResponse>('/api/bookings/group/quote', { method: 'POST', body: input });
  const offers = [...new Set(quote.seats.map((seat) => seat.offerTitle).filter(Boolean))];
  return {
    seatNumber: quote.seats.map((seat) => seat.seatNumber).join(', '),
    seats: quote.seats.map((seat) => ({
      seatId: String(seat.seatId),
      seatNumber: seat.seatNumber,
      unitPrice: money(seat.unitPrice),
      totalPrice: money(seat.totalPrice),
    })),
    plan: quote.plan,
    startDate: quote.startDate,
    endDate: quote.endDate,
    units: quote.units,
    unitPrice: money(quote.seats[0]?.unitPrice),
    baseAmount: money(quote.baseAmount),
    discountAmount: money(quote.discountAmount),
    couponCode: quote.couponCode ?? null,
    couponDiscount: money(quote.couponDiscount),
    offerTitle: offers.length ? offers.join(', ') : null,
    replacedOfferTitle: quote.seats.find((seat) => seat.replacedOfferTitle)?.replacedOfferTitle ?? null,
    platformCharges: money(quote.platformCharges),
    taxes: money(quote.taxes),
    totalPrice: money(quote.totalPrice),
  };
}

/**
 * POST /api/bookings/group — holds every seat (one PENDING booking each, all or none) for 10 minutes. Returns
 * the primary booking with the whole group; one payment for any of its bookings pays for all seats.
 */
export async function createGroupBooking(input: CreateGroupBookingRequest): Promise<Booking> {
  return toBooking(await request<BookingResponse>('/api/bookings/group', { method: 'POST', body: input }));
}

/** POST /api/bookings — holds one seat (status PENDING) for 10 minutes until it is paid or the hold expires. */
export async function createBooking(input: CreateBookingRequest): Promise<Booking> {
  return toBooking(await request<BookingResponse>('/api/bookings', { method: 'POST', body: input }));
}

/** GET /api/bookings/me, newest first, with each hall's cover photo. */
export async function getMyBookings(status?: BookingStatus): Promise<Booking[]> {
  const page = await request<PageResponse<BookingResponse>>('/api/bookings/me', {
    query: { status, size: 100, sort: 'createdAt,desc' },
  });
  return withHallImages(page.content.map(toBooking));
}

/** GET /api/bookings/{id}, with the hall's cover photo. */
export async function getBookingById(id: string, options: { withImage?: boolean } = {}): Promise<Booking> {
  const booking = toBooking(await request<BookingResponse>(`/api/bookings/${id}`));
  if (!options.withImage) return booking;
  const [withImage] = await withHallImages([booking]);
  return withImage;
}

/** PUT /api/bookings/{id}/coupon — applies a coupon to a held, unpaid booking (its whole group). Returns the new price. */
export async function applyCoupon(id: string, code: string): Promise<Booking> {
  return toBooking(await request<BookingResponse>(`/api/bookings/${id}/coupon`, { method: 'PUT', body: { code } }));
}

/** DELETE /api/bookings/{id}/coupon — back to the price without the coupon. */
export async function removeCoupon(id: string): Promise<Booking> {
  return toBooking(await request<BookingResponse>(`/api/bookings/${id}/coupon`, { method: 'DELETE' }));
}

/** POST /api/bookings/{id}/cancel — releases the seat (PENDING, or CONFIRMED before its start date). */
export async function cancelBooking(id: string, reason?: string): Promise<Booking> {
  return toBooking(
    await request<BookingResponse>(`/api/bookings/${id}/cancel`, { method: 'POST', body: { reason } })
  );
}

// ── Plans ───────────────────────────────────────────────────────────────────────────────────────────

export const DAILY_OPTIONS = [1, 7, 15, 30] as const;
export const MONTHLY_OPTIONS = [1, 3, 6] as const;
/** The backend accepts 1–12 months; daily ranges are bounded only by sensible UI limits. */
export const MAX_DAYS = 60;
export const MAX_MONTHS = 12;

export interface BookingPeriod {
  startDate: string;
  /** inclusive */
  endDate: string;
  days: number;
}

/** DAILY: `units` days from the start date. MONTHLY: Java's startDate.plusMonths(units).minusDays(1). */
export function getBookingPeriod(startDate: string, plan: BookingPlan, units: number): BookingPeriod {
  const endDate = plan === 'MONTHLY' ? addDays(addMonths(startDate, units), -1) : addDays(startDate, units - 1);
  return { startDate, endDate, days: daysBetweenInclusive(startDate, endDate) };
}

export function buildBookingRequest(
  studyHallId: string,
  seatId: string,
  plan: BookingPlan,
  units: number,
  startDate: string
): CreateBookingRequest {
  const period = getBookingPeriod(startDate, plan, units);
  return {
    studyHallId: Number(studyHallId),
    seatId: Number(seatId),
    plan,
    startDate,
    ...(plan === 'MONTHLY' ? { months: units } : { endDate: period.endDate }),
  };
}

/** Same as {@link buildBookingRequest} for several seats. */
export function buildGroupBookingRequest(
  studyHallId: string,
  seatIds: string[],
  plan: BookingPlan,
  units: number,
  startDate: string
): CreateGroupBookingRequest {
  const { seatId: _single, ...rest } = buildBookingRequest(studyHallId, seatIds[0], plan, units, startDate);
  return { ...rest, seatIds: seatIds.map(Number) };
}

/** What the student pays for a booking: the whole group's total for a multi-seat booking. */
export function payableAmount(booking: Booking): number {
  return booking.group ? booking.group.totalPrice : booking.amount;
}

export function formatPlan(plan: BookingPlan, units: number): string {
  if (plan === 'MONTHLY') return `${units} Month${units === 1 ? '' : 's'}`;
  return `${units} Day${units === 1 ? '' : 's'}`;
}

export function formatBookingDuration(booking: Pick<Booking, 'plan' | 'units'>): string {
  return formatPlan(booking.plan, booking.units);
}

/** A booking the student can still use or still needs to act on. */
export function isActiveBooking(booking: Booking, today: string): boolean {
  return (booking.status === 'PENDING' || booking.status === 'CONFIRMED') && booking.validTo >= today;
}

/** The API cancels PENDING bookings, and CONFIRMED ones before their start date. */
export function canCancel(booking: Booking, today: string): boolean {
  return booking.status === 'PENDING' || (booking.status === 'CONFIRMED' && booking.validFrom > today);
}

/** When the seat is released, or null: not on hold, or being paid online (then only the payment's outcome counts). */
export function holdDeadline(booking: Pick<Booking, 'status' | 'holdExpiresAt' | 'holdType'>): string | null {
  return booking.status === 'PENDING' && booking.holdType !== 'ONLINE_PAYMENT' ? booking.holdExpiresAt : null;
}

/** A PENDING booking whose hold has not run out yet can still be paid. */
export function isAwaitingPayment(booking: Booking, now = Date.now()): boolean {
  if (booking.status !== 'PENDING') return false;
  const deadline = holdDeadline(booking);
  return !deadline || new Date(deadline).getTime() > now;
}
