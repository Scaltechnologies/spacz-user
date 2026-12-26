import { ApiError, request } from '@/services/api';
import { BookingPlan } from '@/types/booking';
import { Coupon } from '@/types/coupon';
import { formatCurrency } from '@/utils/formatting';

/**
 * GET /api/coupons/available — usable coupons first. `amount` is the seat price before any discount.
 * null when the server has no coupon support yet (the coupon section is then hidden).
 */
export async function getAvailableCoupons(studyHallId: string, plan: BookingPlan, amount: number): Promise<Coupon[] | null> {
  try {
    return await request<Coupon[]>('/api/coupons/available', { query: { studyHallId, plan, amount } });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export function describeDiscount(coupon: Pick<Coupon, 'discountType' | 'discountValue' | 'maxDiscount'>): string {
  if (coupon.discountType === 'FIXED') return `${formatCurrency(Number(coupon.discountValue))} off`;
  const cap = coupon.maxDiscount ? ` up to ${formatCurrency(Number(coupon.maxDiscount))}` : '';
  return `${Number(coupon.discountValue)}% off${cap}`;
}
