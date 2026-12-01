import { create } from 'zustand';

import { BookingPlan } from '@/types/booking';

export interface SelectedSeat {
  /** Backend seatId — what the booking API receives. */
  id: string;
  label: string;
  blockId: string;
  blockName: string;
  floorName: string | null;
  pricePerDay: number;
  pricePerMonth: number | null;
}

/** Most seats one student can book in one checkout (matches the backend's group limit). */
export const MAX_SEATS = 10;

/**
 * The booking being put together: hall → date and plan → number of seats → seats → checkout.
 * One seat is a normal booking; 2–10 seats (the student and friends) are booked together as a group and
 * paid with one payment. The backend still allows one booking (group) per student per hall for overlapping
 * dates (409 DUPLICATE_BOOKING).
 */
interface BookingState {
  studyCentreId: string | null;
  studyCentreName: string | null;
  /** Whether the hall offers monthly plans (it has a monthly price). */
  monthlyAvailable: boolean;
  validFrom: string | null;
  plan: BookingPlan;
  /** days (DAILY) or months (MONTHLY) */
  units: number;
  /** How many seats the student wants (1 = just for themselves). */
  seatCount: number;
  /** In the order they were picked; at most `seatCount`. */
  selectedSeats: SelectedSeat[];
  setStudyCentre: (id: string, name: string, monthlyAvailable: boolean) => void;
  /** Saves the dates/plan as the student picks them (validFrom may still be unset). */
  setSchedule: (validFrom: string | null, plan: BookingPlan, units: number) => void;
  /** Changing the count keeps the first `count` picked seats. */
  setSeatCount: (count: number) => void;
  /** Adds the seat, or removes it when already picked. Returns false when the count is already reached. */
  toggleSeat: (seat: SelectedSeat) => boolean;
  /** Drops seats that are no longer free (by ID). */
  removeSeats: (ids: string[]) => void;
  clearSeats: () => void;
  reset: () => void;
}

const initialState = {
  studyCentreId: null,
  studyCentreName: null,
  monthlyAvailable: false,
  validFrom: null,
  plan: 'DAILY' as BookingPlan,
  units: 1,
  seatCount: 1,
  selectedSeats: [] as SelectedSeat[],
};

export const useBookingStore = create<BookingState>((set, get) => ({
  ...initialState,

  setStudyCentre: (id, name, monthlyAvailable) =>
    set({
      ...initialState,
      studyCentreId: id,
      studyCentreName: name,
      monthlyAvailable,
      plan: monthlyAvailable ? 'MONTHLY' : 'DAILY',
    }),

  // Seat availability depends on the dates, so a real schedule change clears the seats;
  // saving the same schedule again (e.g. coming back from the seat map) keeps them.
  setSchedule: (validFrom, plan, units) => {
    const current = get();
    const changed = current.validFrom !== validFrom || current.plan !== plan || current.units !== units;
    set(changed ? { validFrom, plan, units, selectedSeats: [] } : { validFrom, plan, units });
  },

  setSeatCount: (count) => {
    const seatCount = Math.min(MAX_SEATS, Math.max(1, Math.round(count)));
    set({ seatCount, selectedSeats: get().selectedSeats.slice(0, seatCount) });
  },

  toggleSeat: (seat) => {
    const { selectedSeats, seatCount } = get();
    if (selectedSeats.some((s) => s.id === seat.id)) {
      set({ selectedSeats: selectedSeats.filter((s) => s.id !== seat.id) });
      return true;
    }
    if (seatCount === 1) {
      // Just one seat: tapping another seat moves the selection.
      set({ selectedSeats: [seat] });
      return true;
    }
    if (selectedSeats.length >= seatCount) return false;
    set({ selectedSeats: [...selectedSeats, seat] });
    return true;
  },

  removeSeats: (ids) => set({ selectedSeats: get().selectedSeats.filter((s) => !ids.includes(s.id)) }),

  clearSeats: () => set({ selectedSeats: [] }),

  reset: () => set({ ...initialState }),
}));
