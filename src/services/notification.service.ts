import { request } from '@/services/api';
import { PageResponse } from '@/types/common';
import {
  AppNotification,
  DevicePlatform,
  NotificationCategory,
  NotificationCategoryInfo,
  NotificationPreference,
} from '@/types/notification';

/**
 * The signed-in student's notifications (notification-service, /api/notifications/…).
 * Never call the bare GET /api/notifications: that is admin-service's offers + updates feed.
 */
const BASE = '/api/notifications';

/** Public: labels and Android channel ids. */
export function getCategories(): Promise<NotificationCategoryInfo[]> {
  return request<NotificationCategoryInfo[]>(`${BASE}/categories`, { auth: false });
}

/** Inbox page, newest first (personal notifications + student announcements). */
export function getInbox(params: {
  category?: NotificationCategory;
  unreadOnly?: boolean;
  page?: number;
  size?: number;
}): Promise<PageResponse<AppNotification>> {
  return request<PageResponse<AppNotification>>(`${BASE}/inbox`, {
    query: {
      category: params.category,
      unreadOnly: params.unreadOnly || undefined,
      page: params.page ?? 0,
      size: params.size ?? 20,
    },
  });
}

export async function getUnreadCount(): Promise<number> {
  const body = await request<{ unread: number }>(`${BASE}/inbox/unread-count`);
  return body.unread ?? 0;
}

/** One notification; 404 when it is no longer in this inbox. */
export function getNotification(id: number): Promise<AppNotification> {
  return request<AppNotification>(`${BASE}/inbox/${id}`);
}

export function markRead(id: number): Promise<AppNotification> {
  return request<AppNotification>(`${BASE}/inbox/${id}/read`, { method: 'POST' });
}

export async function markAllRead(): Promise<number> {
  const body = await request<{ updated: number }>(`${BASE}/inbox/read-all`, { method: 'POST' });
  return body.updated ?? 0;
}

export function deleteNotification(id: number): Promise<void> {
  return request<void>(`${BASE}/inbox/${id}`, { method: 'DELETE' });
}

/** Register this phone's FCM token for push (safe to repeat). */
export function registerDevice(input: { token: string; platform: DevicePlatform; appVersion?: string }) {
  return request(`${BASE}/devices`, { method: 'POST', body: { ...input, app: 'USER_APP' } });
}

/** Stop push to this phone. Needs auth: call before the session is cleared. */
export function unregisterDevice(token: string) {
  return request(`${BASE}/devices/unregister`, { method: 'POST', body: { token } });
}

export function getPreferences(): Promise<NotificationPreference[]> {
  return request<NotificationPreference[]>(`${BASE}/preferences`);
}

/** Send only the categories that changed; returns the full list. */
export function updatePreferences(
  changes: { category: NotificationCategory; pushEnabled: boolean }[]
): Promise<NotificationPreference[]> {
  return request<NotificationPreference[]>(`${BASE}/preferences`, { method: 'PUT', body: { preferences: changes } });
}
