import { FlatList, StyleSheet } from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { NotificationItem } from '@/components/profile/NotificationItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Spacing } from '@/constants/spacing';
import { useNotifications } from '@/hooks/useNotifications';

export default function NotificationsScreen() {
  const { notifications, status, error, refresh } = useNotifications();

  return (
    <ScreenContainer title="Notifications" showBackButton>
      {(status === 'loading' || status === 'idle') && <Loader />}
      {status === 'error' && <ErrorMessage message={error ?? 'Unable to load notifications.'} onRetry={refresh} />}
      {status === 'success' && notifications.length === 0 && (
        <EmptyState
          icon="notifications-outline"
          title="No notifications yet"
          message="Your bookings and profile changes will show up here."
        />
      )}
      {status === 'success' && notifications.length > 0 && (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          onRefresh={refresh}
          refreshing={false}
          renderItem={({ item }) => <NotificationItem notification={item} />}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
});
