import { Href, router } from 'expo-router';

import { getSession } from '@/services/api';
import * as notificationService from '@/services/notification.service';
import { useNotificationStore } from '@/store/notificationStore';

/** What a tap needs: an inbox item, a push payload or an in-app banner all map to this. */
export interface TapTarget {
  id?: number;
  type?: string;
  entityId?: number | null;
  read?: boolean;
  data?: Record<string, string> | null;
}

const num = (v?: string | number | null) => {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) ? n : undefined;
};

/** Push data (all strings, includes notificationId/type/category/entityId) → TapTarget. */
export function targetFromPushData(data: Record<string, unknown> | null | undefined): TapTarget {
  const d: Record<string, string> = {};
  Object.entries(data ?? {}).forEach(([k, v]) => {
    if (v != null) d[k] = String(v);
  });
  return { id: num(d.notificationId), type: d.type, entityId: num(d.entityId) ?? null, data: d };
}

/**
 * The screen a notification opens (data.screen, see backend docs/NOTIFICATIONS.md §3), or null when it
 * has no destination of its own, in which case its detail screen is shown.
 */
export function hrefFor(n: TapTarget): Href | null {
  const data = n.data ?? {};
  switch (data.screen) {
    case 'booking': {
      const bookingId = num(data.bookingId) ?? num(n.entityId);
      return bookingId ? `/bookings/${bookingId}` : '/bookings';
    }
    case 'refunds': {
      const refundId = num(data.refundId) ?? num(n.entityId);
      return refundId ? { pathname: '/refunds/[id]', params: { id: String(refundId) } } : '/profile/payments?tab=Refunds';
    }
    case 'enrollments':
      return '/bookings';
    case 'explore': {
      const hallId = num(data.studyHallId);
      return hallId ? `/study-centre/${hallId}` : '/study-centre';
    }
    case 'offers':
      return '/offers';
    case 'documents':
      return '/profile/documents';
    case 'profile':
      return '/(tabs)/profile';
    default:
      return null;
  }
}

/** Mark as read (optimistic badge), then open its screen. */
export function openNotification(n: TapTarget, opts: { fromDetail?: boolean } = {}) {
  const store = useNotificationStore.getState();
  if (n.id != null && n.read !== true) {
    if (n.read === false) store.adjustUnread(-1);
    notificationService
      .markRead(n.id)
      .catch(() => undefined)
      .finally(() => {
        store.refreshUnread();
        store.inboxChanged();
      });
  }
  if (!getSession()) return; // signed out: stay on the login flow
  const href = hrefFor(n);
  if (href) router.push(href);
  else if (n.id != null && !opts.fromDetail) router.push(`/notifications/${n.id}`);
}
