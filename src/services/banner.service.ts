import { request } from '@/services/api';
import { Banner } from '@/types/banner';

/**
 * GET /api/banners (public). Without a hall: banners for every student. With `studyHallId`: also the banners
 * targeted at that hall. Display order is decided by the admin, so the server's order is kept.
 */
export async function getBanners(studyHallId?: number): Promise<Banner[]> {
  return request<Banner[]>('/api/banners', { auth: false, query: { studyHallId } });
}
