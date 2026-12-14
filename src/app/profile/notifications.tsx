import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text } from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { NotificationItem } from '@/components/profile/NotificationItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useNotifications } from '@/hooks/useNotifications';
import { AppNotification } from '@/types/notification';
import { createStyles } from '@/constants/theme';

export default function NotificationsScreen() {
  const { notifications, status, error, refresh, loadMore, loadingMore, markRead, markAllRead, remove } =
    useNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const hasUnread = notifications.some((n) => !n.read);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  function open(notification: AppNotification) {
    if (!notification.read) markRead(notification.id);
    if (notification.entityType === 'BOOKING' && notification.entityId) {
      router.push({ pathname: '/bookings/[id]', params: { id: notification.entityId } });
    } else if (notification.entityType === 'BOOKING_TRANSFER') {
      router.push('/transfers');
    } else if (notification.entityType === 'PAYMENT') {
      router.push('/profile/payments');
    }
  }

  return (
    <ScreenContainer
      title="Notifications"
      showBackButton
      headerRight={
        hasUnread ? (
          <Pressable onPress={markAllRead} hitSlop={8} accessibilityRole="button">
            <Text style={styles.markAll}>Mark all read</Text>
          </Pressable>
        ) : undefined
      }>
      {status === 'loading' || status === 'idle' ? <ListSkeleton count={5} /> : null}
      {status === 'error' ? <ErrorMessage message={error ?? 'Unable to load notifications.'} onRetry={refresh} /> : null}
      {status === 'success' ? (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await refresh();
                setRefreshing(false);
              }}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-outline"
              title="You are all caught up"
              message="Booking, payment and account updates will appear here."
            />
          }
          ListFooterComponent={loadingMore ? <ActivityIndicator color={Colors.primary} /> : undefined}
          renderItem={({ item }) => (
            <NotificationItem notification={item} onPress={() => open(item)} onDelete={() => remove(item.id)} />
          )}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = createStyles(() => ({
  list: {
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingBottom: Spacing.xl,
    flexGrow: 1,
  },
  markAll: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
}));
