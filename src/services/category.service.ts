import { request } from '@/services/api';
import { mediaUrl } from '@/utils/mediaUrl';
import { Category } from '@/types/category';

/** GET /api/categories (public): the admin-managed kinds of space, in display order. */
export async function getCategories(): Promise<Category[]> {
  const items = await request<(Category & { displayOrder?: number; active?: boolean })[]>('/api/categories', { auth: false });
  return items.map(({ id, name, iconUrl, hallCount }) => ({ id, name, iconUrl: mediaUrl(iconUrl), hallCount: hallCount ?? 0 }));
}
