import { getItem, setItem, StorageKeys } from '@/utils/storage';
import { StudyCentre } from '@/types/studyCentre';

/** A hall the student opened, kept on this device only (cleared on sign-out). */
export interface RecentlyViewed {
  id: string;
  name: string;
  imageUrl: string | null;
  viewedAt: string;
}

const MAX_ITEMS = 6;
/** SecureStore warns above 2 KB per value; drop photos first, then older entries, to stay under it. */
const MAX_BYTES = 1900;

function fit(items: RecentlyViewed[]): string {
  let list = items.slice(0, MAX_ITEMS);
  let json = JSON.stringify(list);
  if (json.length > MAX_BYTES) {
    list = list.map((item) => ({ ...item, imageUrl: null }));
    json = JSON.stringify(list);
  }
  while (json.length > MAX_BYTES && list.length > 1) {
    list = list.slice(0, -1);
    json = JSON.stringify(list);
  }
  return json;
}

export async function getRecentlyViewed(): Promise<RecentlyViewed[]> {
  try {
    const raw = await getItem(StorageKeys.recentlyViewed);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is RecentlyViewed => typeof item?.id === 'string' && typeof item?.name === 'string')
      : [];
  } catch {
    return [];
  }
}

export async function recordView(centre: Pick<StudyCentre, 'id' | 'name' | 'imageUrl'>): Promise<void> {
  try {
    const current = await getRecentlyViewed();
    const next = [
      { id: centre.id, name: centre.name, imageUrl: centre.imageUrl, viewedAt: new Date().toISOString() },
      ...current.filter((item) => item.id !== centre.id),
    ];
    await setItem(StorageKeys.recentlyViewed, fit(next));
  } catch {
    // Best effort: browsing works without it.
  }
}

/** "Viewed today", "Viewed yesterday", "Viewed 3 days ago". */
export function viewedLabel(iso: string, now = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(new Date(iso))) / 86_400_000);
  if (days <= 0) return 'Viewed today';
  if (days === 1) return 'Viewed yesterday';
  return `Viewed ${days} days ago`;
}
