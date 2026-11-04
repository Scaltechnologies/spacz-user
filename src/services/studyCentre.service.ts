import { ASPIRING_PROGRAM_CODES, categoriesForProgramCodes } from '@/constants/programs';
import { nullIfNotFound, request, withQuery } from '@/services/api';
import { Seat } from '@/types/booking';
import { PageResponse } from '@/types/common';
import { StudyCentre, StudyCentreFilters } from '@/types/studyCentre';

const LIST_PAGE_SIZE = 100;
const FALLBACK_SEATS_PER_ROW = 6;

interface StudyHallResponse {
  id: number;
  name: string;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  pricePerDay: number | null;
  pricePerMonth: number | null;
  coverImageUrl?: string | null;
  images?: { imageUrl: string | null }[];
  amenities?: (string | { name?: string })[];
  programs?: { code: string }[];
}

// The API spec doesn't document this route's response, and no live hall exists
// yet to check it against, so this covers the likely shapes based on the seat
// fields used by the block and seat admin routes. Verify once a hall is live.
interface SeatMapSeat {
  seatId?: number;
  id?: number;
  seatNumber?: string;
  row?: number;
  column?: number;
  status?: string;
  available?: boolean;
  reserved?: boolean;
}

type SeatMapResponse = SeatMapSeat[] | { seats?: SeatMapSeat[]; blocks?: { seats?: SeatMapSeat[] }[] };

function toStudyCentre(hall: StudyHallResponse): StudyCentre {
  const address = [hall.addressLine, hall.city, hall.state].filter(Boolean).join(', ');
  return {
    id: String(hall.id),
    name: hall.name,
    location: [hall.city, hall.state].filter(Boolean).join(', '),
    fullAddress: address,
    imageUrl: hall.coverImageUrl ?? hall.images?.[0]?.imageUrl ?? '',
    // Ratings, reviews, discounts and live seat counts aren't provided by the backend yet.
    rating: 0,
    ratingCount: 0,
    pricePerDay: hall.pricePerDay ?? 0,
    pricePerMonth: hall.pricePerMonth ?? 0,
    originalPricePerMonth: null,
    discountLabel: null,
    slotsLeft: null,
    isOpen24x7: false,
    amenities: (hall.amenities ?? [])
      .map((amenity) => (typeof amenity === 'string' ? amenity : (amenity.name ?? '')))
      .filter(Boolean),
    aspiringFor: categoriesForProgramCodes((hall.programs ?? []).map((program) => program.code)),
    reviews: [],
  };
}

function sortParam(sortBy: StudyCentreFilters['sortBy']): string | undefined {
  if (sortBy === 'priceLowToHigh') return 'pricePerMonth,asc';
  if (sortBy === 'priceHighToLow') return 'pricePerMonth,desc';
  return undefined;
}

export async function getStudyCentres(filters?: StudyCentreFilters): Promise<StudyCentre[]> {
  const page = await request<PageResponse<StudyHallResponse>>(
    withQuery('/api/studyhalls', {
      search: filters?.query,
      // Locations look like "Ameerpet, Hyderabad"; the API filters on the exact city.
      city: filters?.location?.split(',').pop()?.trim(),
      sort: sortParam(filters?.sortBy),
      size: LIST_PAGE_SIZE,
    })
  );

  // One chip maps to several programs but the API filters on a single programId.
  const category = filters?.aspiringFor;
  const halls = category
    ? page.content.filter((hall) =>
        (hall.programs ?? []).some((program) => ASPIRING_PROGRAM_CODES[category].includes(program.code))
      )
    : page.content;

  return halls.map(toStudyCentre);
}

export async function getStudyCentreById(id: string): Promise<StudyCentre | null> {
  const hall = await nullIfNotFound(request<StudyHallResponse>(`/api/studyhalls/${id}`));
  return hall ? toStudyCentre(hall) : null;
}

function isSeatFree(seat: SeatMapSeat): boolean {
  if (seat.available !== undefined) return seat.available;
  if (seat.status !== undefined) return seat.status === 'AVAILABLE';
  return !seat.reserved;
}

export async function getSeatMap(studyCentreId: string, startDate?: string, endDate?: string): Promise<Seat[]> {
  const response = await request<SeatMapResponse>(
    withQuery(`/api/studyhalls/${studyCentreId}/seats`, { startDate, endDate })
  );
  const groups: SeatMapSeat[][] = Array.isArray(response)
    ? [response]
    : response.blocks?.map((block) => block.seats ?? []) ?? [response.seats ?? []];

  const seats: Seat[] = [];
  // Each block numbers its rows from 1, so offset them to keep blocks from merging.
  let rowOffset = 0;
  for (const group of groups) {
    let lastRow = 0;
    group.forEach((seat, index) => {
      const row = seat.row ?? Math.floor(index / FALLBACK_SEATS_PER_ROW) + 1;
      lastRow = Math.max(lastRow, row);
      seats.push({
        id: String(seat.seatId ?? seat.id),
        label: seat.seatNumber ?? '',
        row: rowOffset + row,
        column: seat.column ?? (index % FALLBACK_SEATS_PER_ROW) + 1,
        status: isSeatFree(seat) ? 'AVAILABLE' : 'OCCUPIED',
      });
    });
    rowOffset += lastRow;
  }
  return seats;
}
