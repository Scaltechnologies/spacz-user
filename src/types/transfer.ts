import { BookingPlan } from '@/types/booking';

/** studyhall-service TransferStatus. */
export type TransferStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

/** A membership transfer request, as the student who made it sees it. */
export interface MembershipTransfer {
  id: string;
  reference: string;
  status: TransferStatus;
  bookingId: string;
  bookingReference: string;
  studyCentreId: string;
  studyCentreName: string;
  seatNumber: string;
  plan: BookingPlan;
  validFrom: string;
  validTo: string;
  /** Short display name only ("Priya S."): the API never returns the recipient's contact details. */
  recipientName: string;
  recipientSpaczId: string;
  requestedAt: string;
  reviewedAt: string | null;
  cancelledAt: string | null;
  rejectionReason: string | null;
}

/** Transfer state of one booking for the signed-in student. */
export interface BookingTransferInfo {
  bookingId: string;
  /** false: the student transferred this booking away and only sees their own request. */
  owner: boolean;
  eligible: boolean;
  ineligibleReason: string | null;
  latestRequest: MembershipTransfer | null;
  /** Set when the booking reached the student through an approved transfer. */
  receivedFrom: { displayName: string; transferredAt: string } | null;
}

/** A verified recipient: SPACZ ID and short display name. */
export interface TransferRecipient {
  spaczId: string;
  displayName: string;
}
