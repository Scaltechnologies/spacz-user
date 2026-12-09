import { Ionicons } from '@expo/vector-icons';

/**
 * A built-in line icon for the usual kinds of space (the admin can upload their own icon per category, which
 * wins). Matching on the name keeps admin-renamed categories ("Public Libraries") on the right icon.
 */
export function spaceTypeIcon(name: string): keyof typeof Ionicons.glyphMap {
  const n = name.toLowerCase();
  if (/librar/.test(n)) return 'library-outline';
  if (/reading/.test(n)) return 'book-outline';
  if (/caf[eé]/.test(n)) return 'cafe-outline';
  if (/co-?\s?work/.test(n)) return 'people-outline';
  if (/coach|tuition|institute/.test(n)) return 'easel-outline';
  if (/study|hall/.test(n)) return 'school-outline';
  return 'business-outline';
}
