import { request } from '@/services/api';
import { PageResponse } from '@/types/common';
import { AppNotification } from '@/types/notification';

interface ActivityResponse {
  id: number;
  type: string;
  description: string | null;
  createdAt: string;
}

/** "BOOKING_CONFIRMED" -> "Booking confirmed" */
function titleForType(type: string): string {
  const words = type.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** GET /api/users/me/activity — the student's history, newest first. */
export async function getNotifications(): Promise<AppNotification[]> {
  const page = await request<PageResponse<ActivityResponse>>('/api/users/me/activity', { query: { size: 50 } });
  return page.content.map((item) => ({
    id: String(item.id),
    title: titleForType(item.type),
    message: item.description,
    postedOn: item.createdAt,
    validTill: null,
  }));
}
