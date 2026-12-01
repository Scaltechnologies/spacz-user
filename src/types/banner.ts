/** admin-service PublicBanner (GET /api/banners returns only approved, enabled banners inside their dates). */
export interface Banner {
  id: number;
  title: string;
  description: string | null;
  imageUrl: string;
  /** Empty for banners shown to every student. */
  studyHallIds: number[];
}
