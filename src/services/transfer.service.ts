import { request } from '@/services/api';
import { BookingPlan } from '@/types/booking';
import { PageResponse } from '@/types/common';
import { BookingTransferInfo, MembershipTransfer, TransferRecipient, TransferStatus } from '@/types/transfer';

interface TransferResponse {
  id: number;
  transferReference: string;
  status: TransferStatus;
  bookingId: number;
  bookingReference: string;
  studyHallId: number;
  studyHallName: string;
  seatNumber: string;
  plan: BookingPlan;
  startDate: string;
  endDate: string;
  recipientName: string | null;
  recipientSpaczId: string;
  requestedAt: string;
  reviewedAt: string | null;
  cancelledAt: string | null;
  rejectionReason: string | null;
}

interface BookingTransferInfoResponse {
  bookingId: number;
  owner: boolean;
  eligible: boolean;
  ineligibleReason: string | null;
  latestRequest: TransferResponse | null;
  receivedFrom: { displayName: string; transferredAt: string } | null;
}

function toTransfer(t: TransferResponse): MembershipTransfer {
  return {
    id: String(t.id),
    reference: t.transferReference,
    status: t.status,
    bookingId: String(t.bookingId),
    bookingReference: t.bookingReference,
    studyCentreId: String(t.studyHallId),
    studyCentreName: t.studyHallName,
    seatNumber: t.seatNumber,
    plan: t.plan,
    validFrom: t.startDate,
    validTo: t.endDate,
    recipientName: t.recipientName ?? 'SPACZ user',
    recipientSpaczId: t.recipientSpaczId,
    requestedAt: t.requestedAt,
    reviewedAt: t.reviewedAt,
    cancelledAt: t.cancelledAt,
    rejectionReason: t.rejectionReason,
  };
}

/** GET /api/bookings/{id}/transfer — can it be transferred, my latest request, and who gave it to me. */
export async function getBookingTransferInfo(bookingId: string): Promise<BookingTransferInfo> {
  const info = await request<BookingTransferInfoResponse>(`/api/bookings/${bookingId}/transfer`);
  return {
    bookingId: String(info.bookingId),
    owner: info.owner,
    eligible: info.eligible,
    ineligibleReason: info.ineligibleReason,
    latestRequest: info.latestRequest ? toTransfer(info.latestRequest) : null,
    receivedFrom: info.receivedFrom,
  };
}

/** POST /api/bookings/{id}/transfer/validate-recipient — checks the SPACZ ID; creates nothing. */
export async function validateRecipient(bookingId: string, spaczId: string): Promise<TransferRecipient> {
  return request<TransferRecipient>(`/api/bookings/${bookingId}/transfer/validate-recipient`, {
    method: 'POST',
    body: { spaczId: spaczId.trim() },
  });
}

/** POST /api/bookings/{id}/transfer — asks the hall to transfer the booking. It stays mine until they accept. */
export async function requestTransfer(bookingId: string, spaczId: string): Promise<MembershipTransfer> {
  return toTransfer(
    await request<TransferResponse>(`/api/bookings/${bookingId}/transfer`, { method: 'POST', body: { spaczId: spaczId.trim() } })
  );
}

/** GET /api/bookings/transfers/me — the transfer requests I made, newest first. */
export async function getMyTransfers(): Promise<MembershipTransfer[]> {
  const page = await request<PageResponse<TransferResponse>>('/api/bookings/transfers/me', { query: { size: 50 } });
  return page.content.map(toTransfer);
}

/** POST /api/bookings/transfers/{id}/cancel — withdraws a PENDING request. */
export async function cancelTransfer(transferId: string): Promise<MembershipTransfer> {
  return toTransfer(await request<TransferResponse>(`/api/bookings/transfers/${transferId}/cancel`, { method: 'POST' }));
}

export const TRANSFER_STATUS_LABEL: Record<TransferStatus, string> = {
  PENDING: 'Waiting for the hall',
  APPROVED: 'Transferred',
  REJECTED: 'Not approved',
  CANCELLED: 'Cancelled',
};

export const TRANSFER_STATUS_TONE: Record<TransferStatus, 'warning' | 'success' | 'error' | 'neutral'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  CANCELLED: 'neutral',
};

/** Accepts what people type ("spz 4k7q x2m"); the server is the authority on validity. */
export function looksLikeSpaczId(input: string): boolean {
  return /^SPZ[0-9A-Z]{7}$/.test(input.replace(/[\s-]/g, '').toUpperCase());
}
