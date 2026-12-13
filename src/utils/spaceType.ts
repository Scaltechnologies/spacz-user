import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { Category } from '@/types/category';

export type SpaceKind = 'hall' | 'library' | 'reading' | 'cafe' | 'cowork' | 'coach' | 'other';

/** Which kind a category is, from its (admin-editable) name: "Public Libraries" is still a library. */
export function spaceKind(name: string): SpaceKind {
  const n = name.toLowerCase();
  if (/caf[eé]/.test(n)) return 'cafe';
  if (/librar/.test(n)) return 'library';
  if (/reading/.test(n)) return 'reading';
  if (/co-?\s?work/.test(n)) return 'cowork';
  if (/coach|tuition|institute/.test(n)) return 'coach';
  if (/study|hall/.test(n)) return 'hall';
  return 'other';
}

const ICONS: Record<SpaceKind, keyof typeof Ionicons.glyphMap> = {
  hall: 'school-outline',
  library: 'library-outline',
  reading: 'book-outline',
  cafe: 'cafe-outline',
  cowork: 'people-outline',
  coach: 'easel-outline',
  other: 'business-outline',
};

/**
 * A built-in line icon for the usual kinds of space (the admin can upload their own icon per category, which
 * wins). Matching on the name keeps admin-renamed categories ("Public Libraries") on the right icon.
 */
export function spaceTypeIcon(name: string): keyof typeof Ionicons.glyphMap {
  return ICONS[spaceKind(name)];
}

/** Only study halls can be browsed and booked today; every other kind opens its Coming soon page. */
export const isBookableKind = (name: string) => spaceKind(name) === 'hall';

/**
 * The kinds shown when the server has no categories yet (navigation only: no halls or counts are implied).
 * Negative IDs so they never match a real category.
 */
export const DEFAULT_SPACE_KINDS: Category[] = [
  { id: -1, name: 'Study Halls', iconUrl: null, hallCount: 0 },
  { id: -2, name: 'Libraries', iconUrl: null, hallCount: 0 },
  { id: -3, name: 'Reading Rooms', iconUrl: null, hallCount: 0 },
  { id: -4, name: 'Study Cafés', iconUrl: null, hallCount: 0 },
];

/** Study halls go to the hall listing; the other kinds to their Coming soon page. */
export function openSpaceKind(category: Pick<Category, 'name'>) {
  if (isBookableKind(category.name)) {
    router.push('/study-centre');
  } else {
    router.push({ pathname: '/coming-soon', params: { kind: category.name } });
  }
}
