import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { categoryMeta, formatFullDate } from '@/notifications/meta';
import { hrefFor, openNotification } from '@/notifications/routing';
import { ApiError, errorMessage } from '@/services/api';
import * as notificationService from '@/services/notification.service';
import { useNotificationStore } from '@/store/notificationStore';
import { AppNotification } from '@/types/notification';
import { createStyles } from '@/constants/theme';

const ACTION_LABEL: Record<string, string> = {
  booking: 'View booking',
  enrollments: 'View my bookings',
  explore: 'Explore study centres',
  offers: 'See offers',
  documents: 'Open documents',
  profile: 'Open profile',
};

export default function NotificationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [notification, setNotification] = useState<AppNotification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const n = await notificationService.getNotification(Number(id));
      setNotification(n);
      if (!n.read) {
        const store = useNotificationStore.getState();
        store.adjustUnread(-1);
        notificationService
          .markRead(n.id)
          .catch(() => undefined)
          .finally(() => {
            store.refreshUnread();
            store.inboxChanged();
          });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setGone(true);
      else setError(errorMessage(err, 'Could not load this notification'));
    }
  }, [id]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  async function remove() {
    if (!notification) return;
    setDeleting(true);
    try {
      await notificationService.deleteNotification(notification.id);
      useNotificationStore.getState().inboxChanged();
      router.back();
    } catch (err) {
      setError(errorMessage(err, 'Could not delete'));
      setDeleting(false);
    }
  }

  if (gone) {
    return (
      <ScreenContainer title="Notification" showBackButton>
        <View style={styles.center}>
          <Ionicons name="trash-outline" size={36} color={Colors.textMuted} />
          <Text style={styles.goneText}>This notification is no longer available.</Text>
        </View>
      </ScreenContainer>
    );
  }
  if (error && !notification) return <ErrorMessage message={error} onRetry={load} />;
  if (!notification) return <Loader fullScreen />;

  const meta = categoryMeta(notification.category);
  const screen = notification.data?.screen;
  const action = hrefFor(notification) ? ACTION_LABEL[screen ?? ''] ?? 'Open' : null;

  return (
    <ScreenContainer title="Notification" showBackButton>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: meta.bg }]}>
          <View style={styles.heroIcon}>
            <Ionicons name={meta.icon} size={28} color={meta.fg} />
          </View>
          <Text style={[styles.category, { color: meta.fg }]}>{notification.broadcast ? 'Announcement' : meta.label}</Text>
        </View>

        <Text style={styles.title}>{notification.title}</Text>
        <Text style={styles.date}>{formatFullDate(notification.createdAt)}</Text>

        {notification.imageUrl ? (
          <Image source={{ uri: notification.imageUrl }} style={styles.image} contentFit="cover" transition={200} />
        ) : null}

        <Text style={styles.body} selectable>
          {notification.body}
        </Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>

      <View style={styles.footer}>
        {action ? <Button label={action} onPress={() => openNotification({ ...notification, read: true }, { fromDetail: true })} /> : null}
        <Button label="Delete" variant="outline" onPress={remove} loading={deleting} />
      </View>
    </ScreenContainer>
  );
}

const styles = createStyles(() => ({
  content: {
    gap: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
  hero: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
    borderRadius: Radius.lg,
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  heroIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  category: {
    ...Typography.small,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  title: {
    ...Typography.h2,
    color: Colors.text,
  },
  date: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  image: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  body: {
    ...Typography.body,
    color: Colors.text,
    lineHeight: 24,
  },
  error: {
    ...Typography.caption,
    color: Colors.error,
  },
  footer: {
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  goneText: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
}));
