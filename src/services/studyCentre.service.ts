import { request } from '@/services/api';
import { LayoutBlock, LayoutCell } from '@/types/booking';
import { PageResponse } from '@/types/common';
import { Program, StudyCentre, StudyCentreFilters, StudyCentreLocation } from '@/types/studyCentre';

interface ProgramRef {
  programId: number;
  code: string;
  name: string;
}

interface StudyHallSummaryResponse {
  id: number;
  name: string;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  pricePerDay: number;
  pricePerMonth: number | null;
  coverImageUrl: string | null;
  amenities: string[];
  programs: ProgramRef[];
  seatCount: number;
  distanceKm: number | null;
}

interface StudyHallDetailResponse {
  id: number;
  name: string;
  description: string | null;
  rules: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  pricePerDay: number;
  pricePerMonth: number | null;
  images: { id: number; url: string; displayOrder: number; cover: boolean }[];
  amenities: { id: number; name: string }[];
  programs: ProgramRef[];
  operatingHours: { dayOfWeek: string; openTime: string | null; closeTime: string | null; closed: boolean }[];
  totalSeats: number;
}

interface AvailabilityResponse {
  totalSeats: number;
  availableSeats: number;
}

/** studyhall-service SeatResponse */
interface SeatResponse {
  id: number;
  seatNumber: string;
  row: number;
  column: number;
  status: 'AVAILABLE' | 'RESERVED' | 'MAINTENANCE' | 'INACTIVE';
  available?: boolean;
  pricePerDay: number;
  pricePerMonth: number | null;
}

/** studyhall-service SeatMapResponse (GET /api/studyhalls/{id}/seats). */
interface SeatMapResponse {
  blocks: {
    id: number;
    name: string;
    totalRows: number;
    totalColumns: number;
    seats: SeatResponse[];
  }[];
}

const SORT_PARAM: Record<NonNullable<StudyCentreFilters['sortBy']>, string | undefined> = {
  // newest first, so halls vendors just published appear at the top (the backend default is by name)
  recommended: 'createdAt,desc',
  priceLowToHigh: 'pricePerDay,asc',
  priceHighToLow: 'pricePerDay,desc',
};

function joinParts(parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(', ');
}

function toNullableNumber(value: number | null | undefined): number | null {
  return value == null ? null : Number(value);
}

function isOpen24x7(hours: StudyHallDetailResponse['operatingHours']): boolean {
  if (hours.length !== 7) return false;
  return hours.every(
    (day) =>
      !day.closed &&
      !!day.openTime?.startsWith('00:00') &&
      (!!day.closeTime?.startsWith('23:59') || !!day.closeTime?.startsWith('00:00'))
  );
}

function fromSummary(hall: StudyHallSummaryResponse): StudyCentre {
  return {
    id: String(hall.id),
    name: hall.name,
    location: joinParts([hall.addressLine, hall.city]),
    fullAddress: joinParts([hall.addressLine, hall.city, hall.state]),
    city: hall.city,
    description: null,
    rules: null,
    imageUrl: hall.coverImageUrl,
    pricePerDay: Number(hall.pricePerDay),
    pricePerMonth: toNullableNumber(hall.pricePerMonth),
    totalSeats: hall.seatCount,
    distanceKm: toNullableNumber(hall.distanceKm),
    slotsLeft: null,
    isOpen24x7: false,
    amenities: hall.amenities,
    programs: hall.programs.map((program) => ({ id: program.programId, name: program.name })),
  };
}

function fromDetail(hall: StudyHallDetailResponse, availability: AvailabilityResponse | null): StudyCentre {
  const cover =
    hall.images.find((image) => image.cover) ?? [...hall.images].sort((a, b) => a.displayOrder - b.displayOrder)[0];
  return {
    id: String(hall.id),
    name: hall.name,
    location: joinParts([hall.addressLine, hall.city]),
    fullAddress: joinParts([hall.addressLine, hall.city, hall.state, hall.pincode]),
    city: hall.city,
    description: hall.description,
    rules: hall.rules,
    imageUrl: cover?.url ?? null,
    pricePerDay: Number(hall.pricePerDay),
    pricePerMonth: toNullableNumber(hall.pricePerMonth),
    totalSeats: hall.totalSeats,
    distanceKm: null,
    slotsLeft: availability ? availability.availableSeats : null,
    isOpen24x7: isOpen24x7(hall.operatingHours),
    amenities: hall.amenities.map((amenity) => amenity.name),
    programs: hall.programs.map((program) => ({ id: program.programId, name: program.name })),
  };
}

/** GET /api/studyhalls (public). */
export async function getStudyCentres(filters?: StudyCentreFilters): Promise<StudyCentre[]> {
  const page = await request<PageResponse<StudyHallSummaryResponse>>('/api/studyhalls', {
    auth: false,
    query: {
      search: filters?.query?.trim(),
      city: filters?.city,
      programId: filters?.programId,
      latitude: filters?.latitude,
      longitude: filters?.longitude,
      radiusKm: filters?.radiusKm,
      sort: SORT_PARAM[filters?.sortBy ?? 'recommended'],
      size: 100,
    },
  });
  const centres = page.content.map(fromSummary);
  // Nearby searches list the closest first, whatever order the page came back in.
  return filters?.latitude != null
    ? centres.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))
    : centres;
}

/** GET /api/studyhalls/{id} + GET /api/studyhalls/{id}/availability (today). */
export async function getStudyCentreById(id: string): Promise<StudyCentre> {
  const [hall, availability] = await Promise.all([
    request<StudyHallDetailResponse>(`/api/studyhalls/${id}`, { auth: false }),
    request<AvailabilityResponse>(`/api/studyhalls/${id}/availability`, { auth: false }).catch(() => null),
  ]);
  return fromDetail(hall, availability);
}

/**
 * GET /api/studyhalls/{id}/seats?startDate=&endDate= — each block is a totalRows × totalColumns grid
 * with seats at their row and column; empty positions are aisles. Availability for the dates is
 * computed by the server; a seat is selectable only when its status is AVAILABLE and `available` is true.
 */
export async function getSeatLayout(studyCentreId: string, startDate: string, endDate: string): Promise<LayoutBlock[]> {
  const seatMap = await request<SeatMapResponse>(`/api/studyhalls/${studyCentreId}/seats`, {
    auth: false,
    query: { startDate, endDate },
  });
  return seatMap.blocks
    .filter((block) => block.totalRows > 0 && block.totalColumns > 0)
    .map<LayoutBlock>((block) => ({
      id: String(block.id),
      name: block.name,
      floorName: null,
      rows: block.totalRows,
      columns: block.totalColumns,
      fixtures: [],
      cells: block.seats.map<LayoutCell>((seat) => ({
        row: seat.row,
        column: seat.column,
        type: 'SEAT',
        label: null,
        seat: {
          id: String(seat.id),
          label: seat.seatNumber,
          row: seat.row,
          column: seat.column,
          blockId: String(block.id),
          blockName: block.name,
          status: seat.status === 'AVAILABLE' && seat.available === true ? 'AVAILABLE' : 'OCCUPIED',
          pricePerDay: Number(seat.pricePerDay),
          pricePerMonth: toNullableNumber(seat.pricePerMonth),
        },
      })),
    }));
}

/** GET /api/programs (public) — exams/courses. */
export async function getPrograms(): Promise<Program[]> {
  return request<Program[]>('/api/programs', { auth: false });
}

/** Cities that have live study halls, worked out from GET /api/studyhalls (public). */
export async function getLocations(): Promise<StudyCentreLocation[]> {
  const page = await request<PageResponse<StudyHallSummaryResponse>>('/api/studyhalls', {
    auth: false,
    query: { size: 100 },
  });
  const byCity = new Map<string, StudyCentreLocation>();
  for (const hall of page.content) {
    if (!hall.city) continue;
    const location = byCity.get(hall.city) ?? { city: hall.city, state: hall.state, hallCount: 0 };
    byCity.set(hall.city, { ...location, hallCount: location.hallCount + 1 });
  }
  return [...byCity.values()].sort((a, b) => b.hallCount - a.hallCount);
}
