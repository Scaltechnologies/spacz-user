/** studyhall-service ProgramResponse (GET /api/programs). */
export interface Program {
  id: number;
  code: string;
  name: string;
  description: string | null;
  category: string;
  active: boolean;
}

export interface StudyCentreProgram {
  id: number;
  name: string;
}

export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

export interface OperatingHours {
  dayOfWeek: DayOfWeek;
  /** HH:mm:ss, null when closed */
  openTime: string | null;
  closeTime: string | null;
  closed: boolean;
}

/** A partner's public business links; each null when not set. Absolute https URLs from the server. */
export interface VendorLinks {
  instagramUrl: string | null;
  linkedinUrl: string | null;
  websiteUrl: string | null;
}

export interface StudyCentre {
  id: string;
  name: string;
  location: string;
  fullAddress: string;
  city: string | null;
  description: string | null;
  rules: string | null;
  /** Cover photo (or the first photo). */
  imageUrl: string | null;
  /** Every photo, cover first (detail only; list items carry only the cover). */
  images: string[];
  /** The hall's profile picture (square) set by the partner. */
  logoUrl: string | null;
  /** Wide banner for the top of the hall page (detail only). */
  bannerUrl: string | null;
  /** The partner's public links (detail only). */
  vendorLinks: VendorLinks | null;
  /** What kind of space the partner says it is (Study Hall, Library ...); null when not chosen. */
  spaceType: string | null;
  pricePerDay: number;
  /** null = monthly bookings not offered */
  pricePerMonth: number | null;
  totalSeats: number;
  /** Distance from the student (when their location is known). */
  distanceKm: number | null;
  latitude: number | null;
  longitude: number | null;
  /** Free seats today (detail only; null when unknown). */
  slotsLeft: number | null;
  isOpen24x7: boolean;
  amenities: string[];
  programs: StudyCentreProgram[];
  /** Detail only. */
  operatingHours: OperatingHours[];
  contactPhone: string | null;
  contactEmail: string | null;
  vendorName: string | null;
  createdAt: string | null;
}

export type StudyCentreSort = 'recommended' | 'nearest' | 'priceLowToHigh' | 'priceHighToLow' | 'newest';

export interface StudyCentreFilters {
  query?: string;
  city?: string;
  programId?: number;
  /** Kind of space (GET /api/categories) */
  categoryId?: number;
  /** "Near Me": search centre and radius (km) */
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  /**
   * The student's city, used only for "Near Me": when no hall has coordinates within the radius (halls
   * without a map pin can never match a distance search), halls in this city are shown instead.
   */
  nearCity?: string | null;
  sortBy?: StudyCentreSort;
}

export interface StudyCentrePage {
  items: StudyCentre[];
  page: number;
  totalElements: number;
  last: boolean;
  /** Set when a nearby search fell back to the student's city. */
  matchedCity?: string | null;
}

/** studyhall-service LocationResponse: a city with live halls. */
export interface StudyCentreLocation {
  city: string;
  state: string | null;
  hallCount: number;
}
