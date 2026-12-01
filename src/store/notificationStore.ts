import { create } from 'zustand';

import * as notificationService from '@/services/notification.service';

interface NotificationState {
  unreadCount: number;
  /** Re-reads the count from the server; failures keep the last known value. */
  refreshUnread: () => Promise<void>;
  setUnread: (count: number) => void;
  reset: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  unreadCount: 0,
  refreshUnread: async () => {
    try {
      set({ unreadCount: await notificationService.getUnreadCount() });
    } catch {
      // The bell keeps its last count; the inbox screen reports errors itself.
    }
  },
  setUnread: (count) => set({ unreadCount: Math.max(0, count) }),
  reset: () => set({ unreadCount: 0 }),
}));
