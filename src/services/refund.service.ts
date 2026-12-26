import { ApiError, request } from '@/services/api';
import { PageResponse } from '@/types/common';
import { Refund, RefundEligibility, RefundStatus } from '@/types/refund';
import type { Tone } from '@/utils/paymentState';

function toRefund(refund: Refund): Refund {
  return { ...refund, paidAmount: Number(refund.paidAmount), amount: refund.amount == null ? null : Number(refund.amount), history: refund.history ?? [] };
}

/** GET /api/refunds/eligibility — null when the server has no refund support yet. */
export async function getRefundEligibility(bookingId: string): Promise<RefundEligibility | null> {
  try {
    const body = await request<RefundEligibility>('/api/refunds/eligibility', { query: { bookingId } });
    return { ...body, maxAmount: body.maxAmount == null ? null : Number(body.maxAmount), refund: body.refund ? toRefund(body.refund) : null };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/** POST /api/refunds — asks for a refund. SPACZ reviews it; no money moves yet. */
export async function requestRefund(bookingId: string, reason: string): Promise<Refund> {
  return toRefund(await request<Refund>('/api/refunds', { method: 'POST', body: { bookingId: Number(bookingId), reason } }));
}

/** GET /api/refunds/me — newest first. */
export async function getMyRefunds(page = 0): Promise<PageResponse<Refund>> {
  const body = await request<PageResponse<Refund>>('/api/refunds/me', { query: { page, size: 20 } });
  return { ...body, content: body.content.map(toRefund) };
}

/** GET /api/refunds/{id}, with its status history. */
export async function getRefund(id: string): Promise<Refund> {
  return toRefund(await request<Refund>(`/api/refunds/${id}`));
}

const STATUS_LABEL: Record<RefundStatus, { label: string; tone: Tone }> = {
  REQUESTED: { label: 'Refund requested', tone: 'warning' },
  PENDING: { label: 'Refund pending', tone: 'warning' },
  PROCESSING: { label: 'Refund processing', tone: 'primary' },
  SUCCESSFUL: { label: 'Refund successful', tone: 'success' },
  FAILED: { label: 'Refund failed', tone: 'error' },
  REJECTED: { label: 'Refund rejected', tone: 'neutral' },
};

export function refundStatusLabel(status: RefundStatus) {
  return STATUS_LABEL[status] ?? { label: status, tone: 'neutral' as Tone };
}
