import { Ionicons } from '@expo/vector-icons';

import { Colors } from '@/constants/colors';

export interface CategoryMeta {
  label: string;
  /** Short label for filter chips. */
  chip: string;
  icon: keyof typeof Ionicons.glyphMap;
  fg: string;
  bg: string;
}

const META: Record<string, CategoryMeta> = {
  BOOKING: { label: 'Bookings', chip: 'Bookings', icon: 'calendar', fg: Colors.primary, bg: Colors.primaryLight },
  OFFER: { label: 'Offers', chip: 'Offers', icon: 'pricetag', fg: '#C2410C', bg: '#FFF1E7' },
  ANNOUNCEMENT: { label: 'Announcements', chip: 'News', icon: 'megaphone', fg: '#6D4ED8', bg: '#EFEAFE' },
  ENROLLMENT: { label: 'Enrollments', chip: 'Enrollments', icon: 'school', fg: '#0E7C86', bg: '#E1F5F6' },
  ACCOUNT: { label: 'Account status', chip: 'Account', icon: 'person-circle', fg: Colors.error, bg: '#FDECEC' },
  UPLOAD: { label: 'Uploads', chip: 'Uploads', icon: 'cloud-upload', fg: '#0E7C86', bg: '#E1F5F6' },
  ACTIVITY: { label: 'Your activity', chip: 'Activity', icon: 'pulse', fg: '#B45309', bg: '#FEF6E7' },
  REGISTRATION: { label: 'Welcome', chip: 'Welcome', icon: 'sparkles', fg: Colors.primary, bg: Colors.primaryLight },
};

const FALLBACK: CategoryMeta = {
  label: 'General',
  chip: 'General',
  icon: 'notifications',
  fg: Colors.textSecondary,
  bg: Colors.surfaceAlt,
};

export function categoryMeta(category?: string | null): CategoryMeta {
  return (category && META[category]) || FALLBACK;
}

/** "Just now", "5m", "3h", "Yesterday", "4d", "21 Nov". */
export function timeAgo(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'Just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'Yesterday';
  if (d < 7) return `${d}d ago`;
  const date = new Date(t);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}),
  });
}

/** Section header for the inbox list. */
export function dayBucket(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Earlier';
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diffDays = Math.round((start.getTime() - day.getTime()) / 86400000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return 'This week';
  return 'Earlier';
}

export function formatFullDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
