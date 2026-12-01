import { request } from '@/services/api';
import { PageResponse } from '@/types/common';
import { AppNotification } from '@/types/notification';

interface NotificationResponse {
  id: number;
  category: string;
  type: string;
  title: string;
  body: string | null;
  imageUrl: string | null;
  entityType: string | null;
  entityId: number | null;
  broadcast: boolean;
  read: boolean;
  createdAt: string;
}

function toNotification(item: NotificationResponse): AppNotification {
  return {
    id: String(item.id),
    category: item.category,
    type: item.type,
    title: item.title,
    message: item.body,
    imageUrl: item.imageUrl,
    entityType: item.entityType,
    entityId: item.entityId == null ? null : String(item.entityId),
    broadcast: item.broadcast,
    read: item.read,
    postedOn: item.createdAt,
  };
}

/** GET /api/notifications/inbox — newest first. */
export async function getInbox(page = 0, unreadOnly = false): Promise<PageResponse<AppNotification>> {
  const body = await request<PageResponse<NotificationResponse>>('/api/notifications/inbox', {
    query: { page, size: 20, unreadOnly: unreadOnly || undefined },
  });
  return { ...body, content: body.content.map(toNotification) };
}

/** GET /api/notifications/inbox/unread-count */
export async function getUnreadCount(): Promise<number> {
  const body = await request<{ unread: number }>('/api/notifications/inbox/unread-count');
  return Number(body.unread ?? 0);
}

/** POST /api/notifications/inbox/{id}/read */
export async function markRead(id: string): Promise<void> {
  await request<void>(`/api/notifications/inbox/${id}/read`, { method: 'POST' });
}

/** POST /api/notifications/inbox/read-all */
export async function markAllRead(): Promise<void> {
  await request<void>('/api/notifications/inbox/read-all', { method: 'POST' });
}

/** DELETE /api/notifications/inbox/{id} — removes it from my inbox. */
export async function deleteNotification(id: string): Promise<void> {
  await request<void>(`/api/notifications/inbox/${id}`, { method: 'DELETE' });
}
