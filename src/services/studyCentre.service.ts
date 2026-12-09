import { ApiError, request } from '@/services/api';
import { mediaUrl } from '@/utils/mediaUrl';
import { Direction, LayoutBlock, LayoutCell, LayoutCellType, LayoutFixture, LayoutFloor, SeatStatus } from '@/types/booking';
import { PageResponse } from '@/types/common';
import {
  VendorLinks,
  OperatingHours,
  Program,
  StudyCentre,
  StudyCentreFilters,
  StudyCentreLocation,
  StudyCentrePage,
} from '@/types/studyCentre';

interface ProgramRef {
  programId: number;
  code: string;
  name: string;
}

interface StudyHallSummaryResponse {
  id: number;
  vendorBusinessName: string | null;
  name: string;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  pricePerDay: number;
  pricePerMonth: number | null;
  coverImageUrl: string | null;
  logoUrl?: string | null;
  spaceType?: { id: number; name: string } | null;
  amenities: string[];
  programs: ProgramRef[];
  seatCount: number;
  distanceKm: number | null;
}

interface StudyHallDetailResponse {
  id: number;
  vendorBusinessName: string | null;
  name: string;
  description: string | null;
  rules: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  contactPhone: string | null;
  contactEmail: string | null;
  pricePerDay: number;
  pricePerMonth: number | null;
  images: { id: number; url: string; displayOrder: number; cover: boolean }[];
  logoUrl?: string | null;
  bannerUrl?: string | null;
  vendorLinks?: VendorLinks | null;
  spaceType?: { id: number; name: string } | null;
  amenities: { id: number; name: string }[];
  programs: ProgramRef[];
  operatingHours: OperatingHours[];
  totalSeats: number;
  createdAt: string | null;
}

interface AvailabilityResponse {
  totalSeats: number;
  availableSeats: number;
}

/** GET /api/studyhalls/{id}/layout — floors → blocks → every grid position, with availability for the dates. */
interface HallLayoutResponse {
  studyHallId: number;
  startDate: string;
  endDate: string;
  floors: {
    id: number;
    floorNumber: number;
    name: string;
    displayOrder: number;
    blocks: {
      id: number;
      name: string;
      displayOrder: number;
      layout: {
        rows: number;
        columns: number;
        fixtures: { type: 'AC'; position: LayoutFixture['position']; offset?: number | null; direction?: Direction | null; label?: string | null }[];
        cells: {
          row: number;
          column: number;
          type: LayoutCellType;
          label?: string | null;
          seatId?: number | null;
          seatNumber?: string | null;
          status?: 'AVAILABLE' | 'RESERVED' | 'MAINTENANCE' | 'INACTIVE' | null;
          available?: boolean | null;
          pricePerDay?: number | null;
          pricePerMonth?: number | null;
          direction?: Direction | null;
        }[];
      } | null;
    }[];
  }[];
}

const SORT_PARAM: Record<NonNullable<StudyCentreFilters['sortBy']>, string> = {
  recommended: 'createdAt,desc',
  newest: 'createdAt,desc',
  // the server can't order by distance; nearby searches are sorted on the device
  nearest: 'name,asc',
  priceLowToHigh: 'pricePerDay,asc',
  priceHighToLow: 'pricePerDay,desc',
};

export const PAGE_SIZE = 20;
export const FEATURED_LIMIT = 5;

function joinParts(parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(', ');
}

function toNullableNumber(value: number | null | undefined): number | null {
  return value == null ? null : Number(value);
}

/** Great-circle distance in km. */
export function distanceKm(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(to.latitude - from.latitude);
  const dLon = rad(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isOpen24x7(hours: OperatingHours[]): boolean {
  if (hours.length !== 7) return false;
  return hours.every(
    (day) =>
      !day.closed &&
      !!day.openTime?.startsWith('00:00') &&
      (!!day.closeTime?.startsWith('23:59') || !!day.closeTime?.startsWith('00:00'))
  );
}

function fromSummary(hall: StudyHallSummaryResponse, origin?: { latitude: number; longitude: number }): StudyCentre {
  const latitude = toNullableNumber(hall.latitude);
  const longitude = toNullableNumber(hall.longitude);
  const serverDistance = toNullableNumber(hall.distanceKm);
  return {
    id: String(hall.id),
    name: hall.name,
    location: joinParts([hall.addressLine, hall.city]),
    fullAddress: joinParts([hall.addressLine, hall.city, hall.state]),
    city: hall.city,
    description: null,
    rules: null,
    imageUrl: mediaUrl(hall.coverImageUrl),
    images: hall.coverImageUrl ? [mediaUrl(hall.coverImageUrl)!] : [],
    logoUrl: mediaUrl(hall.logoUrl),
    bannerUrl: null,
    vendorLinks: null,
    spaceType: hall.spaceType?.name ?? null,
    pricePerDay: Number(hall.pricePerDay),
    pricePerMonth: toNullableNumber(hall.pricePerMonth),
    totalSeats: hall.seatCount,
    distanceKm:
      serverDistance ??
      (origin && latitude != null && longitude != null ? distanceKm(origin, { latitude, longitude }) : null),
    latitude,
    longitude,
    slotsLeft: null,
    isOpen24x7: false,
    amenities: hall.amenities,
    programs: hall.programs.map((program) => ({ id: program.programId, name: program.name })),
    operatingHours: [],
    contactPhone: null,
    contactEmail: null,
    vendorName: hall.vendorBusinessName,
    createdAt: null,
  };
}

function fromDetail(hall: StudyHallDetailResponse, availability: AvailabilityResponse | null): StudyCentre {
  const ordered = [...hall.images].sort(
    (a, b) => Number(b.cover) - Number(a.cover) || a.displayOrder - b.displayOrder
  );
  return {
    id: String(hall.id),
    name: hall.name,
    location: joinParts([hall.addressLine, hall.city]),
    fullAddress: joinParts([hall.addressLine, hall.city, hall.state, hall.pincode]),
    city: hall.city,
    description: hall.description,
    rules: hall.rules,
    imageUrl: mediaUrl(ordered[0]?.url),
    images: ordered.map((image) => mediaUrl(image.url)).filter((u): u is string => !!u),
    logoUrl: mediaUrl(hall.logoUrl),
    bannerUrl: mediaUrl(hall.bannerUrl),
    vendorLinks: hall.vendorLinks ?? null,
    spaceType: hall.spaceType?.name ?? null,
    pricePerDay: Number(hall.pricePerDay),
    pricePerMonth: toNullableNumber(hall.pricePerMonth),
    totalSeats: hall.totalSeats,
    distanceKm: null,
    latitude: toNullableNumber(hall.latitude),
    longitude: toNullableNumber(hall.longitude),
    slotsLeft: availability ? availability.availableSeats : null,
    isOpen24x7: isOpen24x7(hall.operatingHours),
    amenities: hall.amenities.map((amenity) => amenity.name),
    programs: hall.programs.map((program) => ({ id: program.programId, name: program.name })),
    operatingHours: hall.operatingHours,
    contactPhone: hall.contactPhone,
    contactEmail: hall.contactEmail,
    vendorName: hall.vendorBusinessName,
    createdAt: hall.createdAt,
  };
}

/**
 * GET /api/studyhalls (public), one page. `origin` (the student's position) adds a distance to every
 * hall that has coordinates, without restricting results the way a nearby search does.
 */
export async function getStudyCentrePage(
  filters: StudyCentreFilters = {},
  page = 0,
  origin?: { latitude: number; longitude: number },
  size = PAGE_SIZE
): Promise<StudyCentrePage> {
  const nearby = filters.latitude != null && filters.longitude != null;
  // Distance order is worked out on the device, so it needs every candidate in one page.
  const singlePage = nearby || filters.sortBy === 'nearest';
  const body = await request<PageResponse<StudyHallSummaryResponse>>('/api/studyhalls', {
    auth: false,
    query: {
      search: filters.query?.trim(),
      city: filters.city,
      programId: filters.programId,
      categoryId: filters.categoryId,
      latitude: filters.latitude,
      longitude: filters.longitude,
      radiusKm: filters.radiusKm,
      sort: SORT_PARAM[filters.sortBy ?? 'recommended'],
      page,
      size: singlePage ? 100 : size,
    },
  });
  const from = nearby ? { latitude: filters.latitude!, longitude: filters.longitude! } : origin;

  // Nearby search found nothing: halls without coordinates can never match a radius, so show the
  // student's own city instead (clearly labelled by the screen through matchedCity).
  if (nearby && body.content.length === 0 && filters.nearCity) {
    const { latitude, longitude, radiusKm, nearCity, ...rest } = filters;
    const byCity = await getStudyCentrePage({ ...rest, city: nearCity }, 0, from, size);
    return { ...byCity, matchedCity: byCity.items.length ? nearCity : null };
  }

  let items = body.content.map((hall) => fromSummary(hall, from));
  if (singlePage) {
    items = [...items].sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
  }
  return { items, page: body.page, totalElements: body.totalElements, last: singlePage ? true : body.last };
}

/** First page only (kept for callers that need a short list). */
export async function getStudyCentres(filters?: StudyCentreFilters): Promise<StudyCentre[]> {
  return (await getStudyCentrePage(filters)).items;
}

/** GET /api/studyhalls/{id} + GET /api/studyhalls/{id}/availability (today). */
export async function getStudyCentreById(id: string): Promise<StudyCentre> {
  const [hall, availability] = await Promise.all([
    request<StudyHallDetailResponse>(`/api/studyhalls/${id}`, { auth: false }),
    request<AvailabilityResponse>(`/api/studyhalls/${id}/availability`, { auth: false }).catch(() => null),
  ]);
  const centre = fromDetail(hall, availability);
  coverCache.set(id, centre.imageUrl);
  return centre;
}

const coverCache = new Map<string, string | null>();

/** A hall's cover photo (cached for the session), e.g. for booking cards. */
export async function getStudyCentreCoverImage(id: string): Promise<string | null> {
  if (coverCache.has(id)) return coverCache.get(id) ?? null;
  const hall = await request<StudyHallDetailResponse>(`/api/studyhalls/${id}`, { auth: false });
  const cover = hall.images.find((image) => image.cover) ?? [...hall.images].sort((a, b) => a.displayOrder - b.displayOrder)[0];
  coverCache.set(id, cover?.url ?? null);
  return cover?.url ?? null;
}

function seatStatus(status: string | null | undefined, available: boolean | null | undefined): SeatStatus {
  if (status === 'RESERVED') return 'BLOCKED';
  if (status === 'MAINTENANCE' || status === 'INACTIVE') return 'UNAVAILABLE';
  return status === 'AVAILABLE' && available === true ? 'AVAILABLE' : 'OCCUPIED';
}

/**
 * GET /api/studyhalls/{id}/layout?startDate=&endDate= — the hall exactly as the vendor laid it out: floors,
 * blocks, seats, walkways, entrances, AC fixtures and seat facing. Availability for the dates is the server's.
 */
export async function getHallLayout(studyCentreId: string, startDate: string, endDate: string): Promise<LayoutFloor[]> {
  const body = await request<HallLayoutResponse>(`/api/studyhalls/${studyCentreId}/layout`, {
    auth: false,
    query: { startDate, endDate },
  });
  return [...body.floors]
    .sort((a, b) => a.displayOrder - b.displayOrder || a.floorNumber - b.floorNumber)
    .map<LayoutFloor>((floor) => ({
      id: String(floor.id),
      name: floor.name,
      blocks: [...floor.blocks]
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .filter((block) => block.layout && block.layout.rows > 0 && block.layout.columns > 0)
        .map<LayoutBlock>((block) => {
          const layout = block.layout!;
          return {
            id: String(block.id),
            name: block.name,
            floorName: floor.name,
            rows: layout.rows,
            columns: layout.columns,
            fixtures: (layout.fixtures ?? []).map((fixture) => ({
              type: fixture.type,
              position: fixture.position,
              offset: fixture.offset ?? null,
              direction: fixture.direction ?? null,
              label: fixture.label ?? null,
            })),
            cells: layout.cells.map<LayoutCell>((cell) => ({
              row: cell.row,
              column: cell.column,
              type: cell.type,
              label: cell.label ?? null,
              direction: cell.direction ?? null,
              seat:
                cell.type === 'SEAT' && cell.seatId != null
                  ? {
                      id: String(cell.seatId),
                      label: cell.seatNumber ?? '',
                      row: cell.row,
                      column: cell.column,
                      blockId: String(block.id),
                      blockName: block.name,
                      floorName: floor.name,
                      status: seatStatus(cell.status, cell.available),
                      facing: cell.direction ?? null,
                      pricePerDay: Number(cell.pricePerDay ?? 0),
                      pricePerMonth: toNullableNumber(cell.pricePerMonth),
                    }
                  : null,
            })),
          };
        }),
    }))
    .filter((floor) => floor.blocks.length > 0);
}

/** GET /api/programs (public) — exams/courses. */
export async function getPrograms(): Promise<Program[]> {
  return request<Program[]>('/api/programs', { auth: false });
}

/** GET /api/studyhalls/locations — cities with live halls; worked out from the hall list on older servers. */
export async function getLocations(): Promise<StudyCentreLocation[]> {
  try {
    return await request<StudyCentreLocation[]>('/api/studyhalls/locations', { auth: false });
  } catch (err) {
    if (!(err instanceof ApiError) || (err.status !== 404 && err.status !== 400)) throw err;
  }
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
