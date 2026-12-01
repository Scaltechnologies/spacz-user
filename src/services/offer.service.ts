import { request } from '@/services/api';
import { Offer } from '@/types/offer';

/**
 * GET /api/offers — admin-managed offers that are live right now, highest priority first. The token is sent
 * when signed in so offers targeted at this student are included; `studyHallId` adds offers for that hall
 * (and its vendor). Targeting is enforced again by the server when a booking is priced.
 */
export async function getActiveOffers(studyHallId?: number): Promise<Offer[]> {
  const offers = await request<Offer[]>('/api/offers', { query: { studyHallId } });
  return offers.map((offer) => ({
    ...offer,
    discountValue: Number(offer.discountValue),
    maxDiscount: offer.maxDiscount == null ? null : Number(offer.maxDiscount),
    minBookingAmount: offer.minBookingAmount == null ? null : Number(offer.minBookingAmount),
  }));
}
