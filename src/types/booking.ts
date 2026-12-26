/**
 * How a seat shows on the map for the chosen dates (studyhall-service GET /layout):
 * - AVAILABLE:   bookable
 * - SELECTED:    the student's current pick
 * - OCCUPIED:    another booking holds it for these dates — confirmed, or held while its student pays
 *                (the API does not say which, deliberately: it never exposes other students' bookings)
 * - BLOCKED:     the hall has reserved it (walk-in / offline student)
 * - UNAVAILABLE: under maintenance or out of service
 */
export type SeatStatus = 'AVAILABLE' | 'SELECTED' | 'OCCUPIED' | 'BLOCKED' | 'UNAVAILABLE';

export type Direction = 'NORTH' | 'EAST' | 'SOUTH' | 'WEST' | 'CENTER';

export interface Seat {
  id: string;
  label: string;
  row: number;
  column: number;
  blockId: string;
  blockName: string;
  floorName: string | null;
  status: SeatStatus;
  /** Which way the student faces when seated, when the hall set it. */
  facing: Direction | null;
  pricePerDay: number;
  /** null = monthly bookings not offered for this seat */
  pricePerMonth: number | null;
}

/** studyhall-service LayoutCellType: SEAT cells are bookable, the rest are physical features. */
export type LayoutCellType =
  | 'EMPTY'
  | 'SEAT'
  | 'WALKWAY'
  | 'ENTRANCE'
  | 'EXIT'
  | 'TABLE'
  | 'WALL'
  | 'PILLAR'
  | 'RECEPTION'
  | 'STAIRS'
  | 'LIFT'
  | 'RESTROOM'
  | 'AC'
  | 'OTHER';

export interface LayoutCell {
  row: number;
  column: number;
  type: LayoutCellType;
  label: string | null;
  /** Entrances and other features can point a way (e.g. a door opening south). */
  direction: Direction | null;
  seat: Seat | null;
}

/**
 * A fixture (currently AC) mounted on a block edge or its centre. It takes no grid position, so it never
 * replaces a seat and is never bookable. `offset` is the column (NORTH/SOUTH) or row (EAST/WEST) along the edge;
 * null = centred on that edge.
 */
export interface LayoutFixture {
  type: 'AC';
  position: 'NORTH' | 'SOUTH' | 'EAST' | 'WEST' | 'CENTER';
  offset: number | null;
  direction: Direction | null;
  label: string | null;
}

/** One vendor-configured block: a rows × columns grid exactly as the vendor laid it out. */
export interface LayoutBlock {
  id: string;
  name: string;
  floorName: string | null;
  rows: number;
  columns: number;
  /** Facilities (AC) around the grid; not seats. */
  fixtures: LayoutFixture[];
  cells: LayoutCell[];
}

export interface LayoutFloor {
  id: string;
  name: string;
  blocks: LayoutBlock[];
}

/** studyhall-service BookingStatus. */
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'EXPIRED';

export type BookingPlan = 'DAILY' | 'MONTHLY';

/**
 * Why the seat of a PENDING booking is held. CHECKOUT (choosing how to pay) and PAY_AT_HALL end at
 * `holdExpiresAt`; an ONLINE_PAYMENT hold ends only with the payment's outcome, so it has no countdown.
 */
export type HoldType = 'CHECKOUT' | 'ONLINE_PAYMENT' | 'PAY_AT_HALL';

export interface Booking {
  id: string;
  reference: string;
  studyCentreId: string;
  studyCentreName: string;
  studyCentreLocation: string;
  studyCentreImageUrl: string | null;
  seatNumbers: string[];
  validFrom: string;
  validTo: string;
  plan: BookingPlan;
  /** days (DAILY) or months (MONTHLY) */
  units: number;
  unitPrice: number;
  baseAmount: number;
  /** Every discount: the automatic offer plus `couponDiscount`. */
  discountAmount: number;
  offerTitle: string | null;
  /** The automatic offer given up for the coupon, when the two can't be combined. */
  replacedOfferTitle: string | null;
  couponCode: string | null;
  couponDiscount: number;
  platformCharges: number;
  taxes: number;
  /** Server-computed total: baseAmount - discountAmount + platformCharges + taxes */
  amount: number;
  status: BookingStatus;
  /** While PENDING: when the seat is released unless payment completes. */
  holdExpiresAt: string | null;
  holdType: HoldType | null;
  /** Hold time over, but the server keeps the seat until Razorpay confirms that no payment is on its way. */
  releaseCheckPending: boolean;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  /** Set when this seat was booked together with others (one payment for all). */
  groupReference: string | null;
  /** The whole group (only on single-booking reads and creation). */
  group: BookingGroup | null;
}

/** Seats booked together in one checkout; the totals are what the one payment charges. */
export interface BookingGroup {
  reference: string;
  /** The booking the group payment is attached to. */
  primaryBookingId: string;
  seats: { bookingId: string; reference: string; seatId: string; seatNumber: string; status: BookingStatus; totalPrice: number }[];
  baseAmount: number;
  discountAmount: number;
  couponCode: string | null;
  couponDiscount: number;
  platformCharges: number;
  taxes: number;
  totalPrice: number;
}

/** studyhall-service CreateGroupBookingRequest: 2–10 seats, same hall, dates and plan. */
export interface CreateGroupBookingRequest extends Omit<CreateBookingRequest, 'seatId'> {
  seatIds: number[];
}

/** studyhall-service CreateBookingRequest (one seat per booking). */
export interface CreateBookingRequest {
  studyHallId: number;
  seatId: number;
  plan: BookingPlan;
  startDate: string;
  endDate?: string;
  months?: number;
  programId?: number;
  /** Checked and priced by the server; the app never computes a discount. */
  couponCode?: string;
}

/** POST /api/bookings/quote — the server's price for a prospective booking (nothing is held). */
export interface BookingQuote {
  /** One seat's number, or every seat's for a group ("A1, A2"). */
  seatNumber: string;
  /** Per-seat prices of a group quote (seats in different blocks can cost differently). */
  seats?: { seatId: string; seatNumber: string; unitPrice: number; totalPrice: number }[];
  plan: BookingPlan;
  startDate: string;
  endDate: string;
  units: number;
  unitPrice: number;
  baseAmount: number;
  /** Every discount: the automatic offer plus `couponDiscount`. */
  discountAmount: number;
  offerTitle: string | null;
  /** The automatic offer given up for the coupon, when the two can't be combined. */
  replacedOfferTitle: string | null;
  couponCode: string | null;
  couponDiscount: number;
  platformCharges: number;
  taxes: number;
  totalPrice: number;
}
