export type SeatStatus = 'AVAILABLE' | 'OCCUPIED' | 'SELECTED';

export interface Seat {
  id: string;
  label: string;
  row: number;
  column: number;
  status: SeatStatus;
}

export type PaymentStatus = 'PAID' | 'PENDING';

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'EXPIRED';

export type BookingType = 'STUDY_CIRCLE' | 'MEAL_CARD';

export type DurationOption = 15 | 30;

export interface PriceBreakup {
  seatSubtotal: number;
  discount: number;
  platformCharges: number;
  taxes: number;
  total: number;
}

export interface Booking {
  id: string;
  reference: string;
  status: BookingStatus;
  type: BookingType;
  studyCentreId: string;
  studyCentreName: string;
  studyCentreLocation: string;
  studyCentreImageUrl: string;
  seatNumbers: string[];
  validFrom: string;
  validTo: string;
  durationDays: number;
  amount: number;
  priceBreakup: PriceBreakup;
  paymentStatus: PaymentStatus;
  createdAt: string;
}

export interface CreateBookingInput {
  studyCentreId: string;
  seats: { id: string; label: string }[];
  validFrom: string;
  durationDays: DurationOption;
}
