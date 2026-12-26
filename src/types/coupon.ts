import { BookingPlan } from '@/types/booking';

/** GET /api/coupons/available — a coupon and whether this student can use it on this booking. */
export interface Coupon {
  id: number;
  code: string;
  title: string;
  description: string | null;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  maxDiscount: number | null;
  minBookingAmount: number | null;
  expiresAt: string;
  /** null = daily and monthly bookings */
  applicablePlan: BookingPlan | null;
  allHalls: boolean;
  eligible: boolean;
  /** In words, when not eligible. */
  ineligibleReason: string | null;
  /** An estimate for the list; the booking quote has the exact price. */
  estimatedDiscount: number | null;
}
