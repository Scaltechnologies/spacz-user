/** notification-service NotificationCategory. */
export type NotificationCategory =
  | 'REGISTRATION'
  | 'ACCOUNT'
  | 'APPROVAL'
  | 'REQUEST'
  | 'BOOKING'
  | 'ENROLLMENT'
  | 'UPLOAD'
  | 'PAYOUT'
  | 'OFFER'
  | 'ANNOUNCEMENT'
  | 'ACTIVITY'
  | 'ADMIN'
  | 'SYSTEM';

/** The categories a student receives, in display order (filter chips + settings). */
export const STUDENT_CATEGORIES: NotificationCategory[] = [
  'BOOKING',
  'OFFER',
  'ANNOUNCEMENT',
  'ENROLLMENT',
  'ACCOUNT',
  'UPLOAD',
  'ACTIVITY',
  'REGISTRATION',
];

/** One item of the signed-in student's inbox (GET /api/notifications/inbox). */
export interface AppNotification {
  id: number;
  category: NotificationCategory;
  /** Machine-readable event, e.g. BOOKING_CONFIRMED. */
  type: string;
  title: string;
  body: string;
  imageUrl: string | null;
  entityType: string | null;
  entityId: number | null;
  /** Deep-link data; every value is a string (e.g. { screen: 'booking', bookingId: '5531' }). */
  data: Record<string, string> | null;
  /** true = announcement sent to every student. */
  broadcast: boolean;
  read: boolean;
  createdAt: string;
}

export interface NotificationPreference {
  category: NotificationCategory;
  label: string;
  pushEnabled: boolean;
}

export interface NotificationCategoryInfo {
  category: NotificationCategory;
  label: string;
  androidChannelId: string;
}

export type DevicePlatform = 'ANDROID' | 'IOS' | 'WEB';
