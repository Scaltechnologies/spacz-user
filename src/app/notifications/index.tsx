import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  Text,
  View,
} from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { NotificationRow } from '@/components/notifications/NotificationRow';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { categoryMeta, dayBucket } from '@/notifications/meta';
import { openNotification } from '@/notifications/routing';
import { errorMessage } from '@/services/api';
import * as notificationService from '@/services/notification.service';
import { useNotificationStore } from '@/store/notificationStore';
import { AppNotification, NotificationCategory, STUDENT_CATEGORIES } from '@/types/notification';
import { createStyles } from '@/constants/theme';

type Filter = 'ALL' | 'UNREAD' | NotificationCategory;
const FILTERS: Filter[] = ['ALL', 'UNREAD', ...STUDENT_CATEGORIES];
const PAGE_SIZE = 20;

export default function NotificationsScreen() {
  const [filter, setFilter] = useState<Filter>('ALL');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [page, setPage] = useState(0);
  const [last, setLast] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const unread = useNotificationStore((state) => state.unread);
  const version = useNotificationStore((state) => state.version);
  const { refreshUnread, adjustUnread, setUnread, inboxChanged } = useNotificationStore.getState();
  const request = useRef(0);

  const load = useCallback(
    async (nextPage: number, mode: 'replace' | 'append' = 'replace') => {
      const id = ++request.current;
      try {
        const res = await notificationService.getInbox({
          category: filter === 'ALL' || filter === 'UNREAD' ? undefined : filter,
          unreadOnly: filter === 'UNREAD',
          page: nextPage,
          size: PAGE_SIZE,
        });
        if (id !== request.current) return; // a newer filter/refresh won
        setItems((prev) => (mode === 'append' ? dedupe([...prev, ...res.content]) : res.content));
        setPage(res.page ?? nextPage);
        setLast(res.last);
        setError(null);
      } catch (err) {
        if (id === request.current) setError(errorMessage(err, 'Could not load notifications'));
      }
    },
    [filter]
  );

  // Initial load + every filter change.
  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      await load(0);
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [load]);

  // A push arrived or the inbox changed elsewhere: reload quietly.
  const firstVersion = useRef(version);
  useEffect(() => {
    if (version === firstVersion.current) return;
    load(0);
  }, [version, load]);

  useFocusEffect(
    useCallback(() => {
      refreshUnread();
    }, [refreshUnread])
  );

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([load(0), refreshUnread()]);
    setRefreshing(false);
  }

  async function onEndReached() {
    if (last || loadingMore || loading) return;
    setLoadingMore(true);
    await load(page + 1, 'append');
    setLoadingMore(false);
  }

  function onPress(n: AppNotification) {
    if (!n.read) setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    openNotification(n);
  }

  async function markOneRead(n: AppNotification) {
    if (n.read) return;
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    adjustUnread(-1);
    await notificationService.markRead(n.id).catch(() => undefined);
    refreshUnread();
  }

  async function remove(n: AppNotification) {
    setItems((prev) => prev.filter((x) => x.id !== n.id));
    if (!n.read) adjustUnread(-1);
    try {
      await notificationService.deleteNotification(n.id);
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the notification'));
      load(0);
    } finally {
      refreshUnread();
    }
  }

  function onLongPress(n: AppNotification) {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Delete "${n.title}"?`)) remove(n);
      return;
    }
    Alert.alert(n.title, undefined, [
      ...(n.read ? [] : [{ text: 'Mark as read', onPress: () => markOneRead(n) }]),
      { text: 'Delete', style: 'destructive' as const, onPress: () => remove(n) },
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  async function markAll() {
    if (!unread || markingAll) return;
    setMarkingAll(true);
    setItems((prev) => (filter === 'UNREAD' ? [] : prev.map((x) => ({ ...x, read: true }))));
    setUnread(0);
    try {
      await notificationService.markAllRead();
    } catch (err) {
      setError(errorMessage(err, 'Could not mark all as read'));
    } finally {
      setMarkingAll(false);
      refreshUnread();
      inboxChanged();
    }
  }

  const sections = useMemo(() => {
    const groups = new Map<string, AppNotification[]>();
    items.forEach((n) => {
      const key = dayBucket(n.createdAt);
      groups.set(key, [...(groups.get(key) ?? []), n]);
    });
    return [...groups.entries()].map(([title, data]) => ({ title, data }));
  }, [items]);

  return (
    <ScreenContainer
      title="Notifications"
      showBackButton
      headerRight={
        <Pressable
          onPress={() => router.push('/notifications/settings')}
          hitSlop={8}
          accessibilityLabel="Notification settings"
          style={styles.iconButton}>
          <Ionicons name="settings-outline" size={20} color={Colors.text} />
        </Pressable>
      }>
      <View style={styles.summary}>
        <Text style={styles.summaryText}>
          {unread ? `${unread} unread notification${unread === 1 ? '' : 's'}` : "You're all caught up"}
        </Text>
        {unread > 0 ? (
          <Pressable onPress={markAll} disabled={markingAll} hitSlop={6} style={styles.markAll}>
            <Ionicons name="checkmark-done" size={16} color={Colors.primary} />
            <Text style={styles.markAllText}>Mark all read</Text>
          </Pressable>
        ) : null}
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {FILTERS.map((f) => {
            const selected = f === filter;
            const label = f === 'ALL' ? 'All' : f === 'UNREAD' ? `Unread${unread ? ` · ${unread}` : ''}` : categoryMeta(f).chip;
            return (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[styles.chip, selected && styles.chipSelected]}>
                {f !== 'ALL' && f !== 'UNREAD' ? (
                  <Ionicons name={categoryMeta(f).icon} size={13} color={selected ? Colors.white : categoryMeta(f).fg} />
                ) : null}
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <Loader />
      ) : error && items.length === 0 ? (
        <ErrorMessage message={error} onRetry={() => load(0)} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <NotificationRow notification={item} onPress={onPress} onLongPress={onLongPress} />}
          renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
          ItemSeparatorComponent={() => <View style={{ height: Spacing.sm }} />}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={[styles.list, items.length === 0 && styles.listEmpty]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={<Empty filter={filter} />}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={Colors.primary} style={{ marginVertical: Spacing.md }} />
            ) : items.length > 0 && last ? (
              <Text style={styles.footer}>Long press a notification to delete it</Text>
            ) : undefined
          }
        />
      )}
    </ScreenContainer>
  );
}

function Empty({ filter }: { filter: Filter }) {
  const unreadOnly = filter === 'UNREAD';
  const category = filter !== 'ALL' && filter !== 'UNREAD' ? categoryMeta(filter) : null;
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={unreadOnly ? 'checkmark-done' : category?.icon ?? 'notifications-outline'} size={30} color={Colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{unreadOnly ? 'No unread notifications' : category ? `No ${category.label.toLowerCase()} yet` : 'No notifications yet'}</Text>
      <Text style={styles.emptyText}>
        {unreadOnly
          ? 'You have read everything. Nice!'
          : 'Booking updates, offers and announcements from SPACZ will show up here.'}
      </Text>
    </View>
  );
}

function dedupe(list: AppNotification[]): AppNotification[] {
  const seen = new Set<number>();
  return list.filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
}

const styles = createStyles(() => ({
  iconButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  summaryText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  markAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  markAllText: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  chips: {
    gap: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm,
    height: 34,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    ...Typography.small,
    fontWeight: '600',
    color: Colors.text,
  },
  chipTextSelected: {
    color: Colors.white,
  },
  list: {
    paddingBottom: Spacing.xl,
  },
  listEmpty: {
    flexGrow: 1,
  },
  sectionHeader: {
    ...Typography.small,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  footer: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: Spacing.lg,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl * 2,
    gap: Spacing.xs,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  emptyText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
    maxWidth: 280,
  },
}));
