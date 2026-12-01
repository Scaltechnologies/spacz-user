/** notification-service NotificationResponse (GET /api/notifications/inbox). */
export interface AppNotification {
  id: string;
  category: string;
  /** Machine-readable event, e.g. BOOKING_CONFIRMED. */
  type: string;
  title: string;
  message: string | null;
  imageUrl: string | null;
  /** What it is about, for opening the right screen (e.g. BOOKING + entityId). */
  entityType: string | null;
  entityId: string | null;
  broadcast: boolean;
  read: boolean;
  postedOn: string;
}
