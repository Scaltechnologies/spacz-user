import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { categoryMeta, timeAgo } from '@/notifications/meta';
import { hrefFor } from '@/notifications/routing';
import { AppNotification } from '@/types/notification';
import { createStyles } from '@/constants/theme';

interface NotificationRowProps {
  notification: AppNotification;
  onPress: (n: AppNotification) => void;
  onLongPress: (n: AppNotification) => void;
}

export const NotificationRow = memo(function NotificationRow({ notification: n, onPress, onLongPress }: NotificationRowProps) {
  const meta = categoryMeta(n.category);
  const opensScreen = hrefFor(n) != null;

  return (
    <Pressable
      onPress={() => onPress(n)}
      onLongPress={() => onLongPress(n)}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityHint="Long press for more options"
      accessibilityLabel={`${n.read ? '' : 'Unread. '}${n.title}. ${n.body}`}
      style={({ pressed }) => [styles.row, !n.read && styles.unreadRow, pressed && styles.pressed]}>
      <View style={[styles.icon, { backgroundColor: meta.bg }]}>
        <Ionicons name={meta.icon} size={20} color={meta.fg} />
      </View>

      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text style={[styles.category, { color: meta.fg }]} numberOfLines={1}>
            {n.broadcast ? 'Announcement' : meta.label}
          </Text>
          <Text style={styles.time}>{timeAgo(n.createdAt)}</Text>
        </View>
        <Text style={[styles.title, !n.read && styles.titleUnread]} numberOfLines={2}>
          {n.title}
        </Text>
        <Text style={styles.text} numberOfLines={3}>
          {n.body}
        </Text>
        {n.imageUrl ? <Image source={{ uri: n.imageUrl }} style={styles.image} contentFit="cover" transition={150} /> : null}
        {opensScreen ? (
          <View style={styles.cta}>
            <Text style={styles.ctaText}>View details</Text>
            <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
          </View>
        ) : null}
      </View>

      {!n.read ? <View style={styles.dot} accessibilityElementsHidden /> : null}
    </Pressable>
  );
});

const styles = createStyles(() => ({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  unreadRow: {
    backgroundColor: '#F5F9FF',
    borderColor: '#CFE1FB',
  },
  pressed: {
    opacity: 0.8,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 3,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  category: {
    ...Typography.small,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  time: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  title: {
    ...Typography.captionBold,
    color: Colors.text,
    fontSize: 14,
  },
  titleUnread: {
    fontWeight: '700',
  },
  text: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  image: {
    width: '100%',
    height: 120,
    borderRadius: Radius.md,
    marginTop: Spacing.xs,
    backgroundColor: Colors.surface,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
  },
  ctaText: {
    ...Typography.small,
    color: Colors.primary,
    fontWeight: '600',
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: Colors.primary,
    marginTop: 4,
  },
}));
