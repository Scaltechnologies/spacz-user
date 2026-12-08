import { request } from '@/services/api';
import { Banner } from '@/types/banner';
import { mediaUrl } from '@/utils/mediaUrl';

/**
 * GET /api/banners (public). Without a hall: banners for every student. With `studyHallId`: also the banners
 * targeted at that hall. Display order is decided by the admin, so the server's order is kept.
 */
export async function getBanners(studyHallId?: number): Promise<Banner[]> {
  const banners = await request<Banner[]>('/api/banners', { auth: false, query: { studyHallId } });
  return banners
    .map((banner) => ({ ...banner, imageUrl: mediaUrl(banner.imageUrl) ?? '' }))
    .filter((banner) => !!banner.imageUrl);
}
