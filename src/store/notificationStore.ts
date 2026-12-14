import { create } from 'zustand';

import { getSession } from '@/services/api';
import * as notificationService from '@/services/notification.service';

/** A push that arrived while the app was open, shown as an in-app banner. */
export interface NotificationBanner {
  key: number;
  title: string;
  body?: string;
  category?: string;
  /** Push data (string values), used to open the right screen on tap. */
  data: Record<string, string>;
}

interface NotificationState {
  unread: number;
  /** Bumps when the inbox changed elsewhere (push received, read-all …): open lists reload. */
  version: number;
  banner: NotificationBanner | null;
  setUnread: (n: number) => void;
  adjustUnread: (delta: number) => void;
  refreshUnread: () => Promise<void>;
  inboxChanged: () => void;
  showBanner: (banner: Omit<NotificationBanner, 'key'>) => void;
  hideBanner: () => void;
  reset: () => void;
}

let inflight: Promise<void> | null = null;

export const useNotificationStore = create<NotificationState>((set, get) => ({
  unread: 0,
  version: 0,
  banner: null,
  setUnread: (n) => set({ unread: Math.max(0, n) }),
  adjustUnread: (delta) => set({ unread: Math.max(0, get().unread + delta) }),
  /** GET /inbox/unread-count; silent on failure (the badge keeps its value). */
  refreshUnread: () => {
    if (!getSession()) {
      set({ unread: 0 });
      return Promise.resolve();
    }
    inflight ??= notificationService
      .getUnreadCount()
      .then((n) => set({ unread: Math.max(0, n) }))
      .catch(() => undefined)
      .finally(() => {
        inflight = null;
      });
    return inflight;
  },
  inboxChanged: () => set({ version: get().version + 1 }),
  showBanner: (banner) => set({ banner: { ...banner, key: Date.now() } }),
  hideBanner: () => set({ banner: null }),
  reset: () => set({ unread: 0, banner: null, version: get().version + 1 }),
}));
