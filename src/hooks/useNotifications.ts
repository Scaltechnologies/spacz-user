import { useCallback, useState } from 'react';

import { errorMessage } from '@/services/api';
import * as notificationService from '@/services/notification.service';
import { useNotificationStore } from '@/store/notificationStore';
import { AsyncStatus } from '@/types/common';
import { AppNotification } from '@/types/notification';

/** The student's inbox (notification-service), paged, with read / delete kept in sync with the bell count. */
export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [last, setLast] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const refreshUnread = useNotificationStore((state) => state.refreshUnread);

  const refresh = useCallback(async () => {
    setStatus((current) => (current === 'success' ? current : 'loading'));
    setError(null);
    try {
      const first = await notificationService.getInbox(0);
      setNotifications(first.content);
      setPage(0);
      setLast(first.last);
      setStatus('success');
      refreshUnread();
    } catch (err) {
      setError(errorMessage(err, 'Failed to load notifications'));
      setStatus('error');
    }
  }, [refreshUnread]);

  const loadMore = useCallback(async () => {
    if (last || loadingMore || status !== 'success') return;
    setLoadingMore(true);
    try {
      const next = await notificationService.getInbox(page + 1);
      setNotifications((current) => [...current, ...next.content.filter((n) => !current.some((c) => c.id === n.id))]);
      setPage(page + 1);
      setLast(next.last);
    } catch {
      // keep what we have; the next scroll tries again
    } finally {
      setLoadingMore(false);
    }
  }, [last, loadingMore, page, status]);

  const markRead = useCallback(
    async (id: string) => {
      setNotifications((current) => current.map((n) => (n.id === id ? { ...n, read: true } : n)));
      await notificationService.markRead(id).catch(() => undefined);
      refreshUnread();
    },
    [refreshUnread]
  );

  const markAllRead = useCallback(async () => {
    setNotifications((current) => current.map((n) => ({ ...n, read: true })));
    await notificationService.markAllRead().catch(() => undefined);
    refreshUnread();
  }, [refreshUnread]);

  const remove = useCallback(
    async (id: string) => {
      const before = notifications;
      setNotifications((current) => current.filter((n) => n.id !== id));
      try {
        await notificationService.deleteNotification(id);
        refreshUnread();
      } catch (err) {
        setNotifications(before);
        setError(errorMessage(err, 'Could not delete the notification'));
      }
    },
    [notifications, refreshUnread]
  );

  return { notifications, status, error, refresh, loadMore, loadingMore, markRead, markAllRead, remove };
}
