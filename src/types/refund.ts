import { BookingStatus } from '@/types/booking';

export type RefundStatus = 'REQUESTED' | 'PENDING' | 'PROCESSING' | 'SUCCESSFUL' | 'FAILED' | 'REJECTED';

/** studyhall-service RefundView. */
export interface Refund {
  id: number;
  refundReference: string;
  status: RefundStatus;
  /** The status in words, from the server. */
  statusMessage: string;
  /** SYSTEM: money that arrived but could not confirm a booking; returned without a request. */
  source: 'USER_REQUEST' | 'ADMIN' | 'SYSTEM';
  bookingId: number;
  bookingReference: string;
  bookingStatus: BookingStatus;
  studyHallName: string;
  seatNumber: string;
  startDate: string;
  endDate: string;
  paidAmount: number;
  /** null until SPACZ decided how much is returned. */
  amount: number | null;
  reason: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  gatewayRefundId: string | null;
  requestedAt: string;
  completedAt: string | null;
  /** Oldest first; only on GET /api/refunds/{id}. */
  history: { status: RefundStatus; at: string }[];
}

/** GET /api/refunds/eligibility — may this booking be refunded (or cancelled), and if not, why. The rules are SPACZ’s settings. */
export interface RefundEligibility {
  bookingId: number;
  eligible: boolean;
  /** Set when not eligible, e.g. PAID_AT_HALL, CANCELLED_TOO_LATE, REFUND_IN_PROGRESS. */
  code: string | null;
  message: string | null;
  maxAmount: number | null;
  refund: Refund | null;
  /** For a confirmed booking you hold that has not started: may it be cancelled, and what happens to the money. */
  cancellation?: { allowed: boolean; code: string | null; message: string | null; refundOutlook: string } | null;
}
