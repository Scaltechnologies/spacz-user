import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { AppNotification } from '@/types/notification';
import { formatRelative } from '@/utils/date';
import { createStyles } from '@/constants/theme';

const CATEGORY_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  BOOKING: 'calendar-outline',
  PAYMENT: 'card-outline',
  ACCOUNT: 'person-outline',
  PROMOTION: 'pricetag-outline',
  OFFER: 'pricetag-outline',
  ANNOUNCEMENT: 'megaphone-outline',
  SYSTEM: 'information-circle-outline',
};

interface NotificationItemProps {
  notification: AppNotification;
  onPress: () => void;
  onDelete: () => void;
}

export function NotificationItem({ notification, onPress, onDelete }: NotificationItemProps) {
  const unread = !notification.read;
  // Two sibling pressables (not nested): on web a button inside a button is invalid HTML.
  return (
    <View style={[styles.container, unread && styles.unread]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${unread ? 'Unread. ' : ''}${notification.title}. ${notification.message ?? ''}`}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        <View style={[styles.icon, unread && styles.iconUnread]}>
          <Ionicons
            name={CATEGORY_ICON[notification.category] ?? 'notifications-outline'}
            size={18}
            color={unread ? Colors.primary : Colors.textSecondary}
          />
        </View>
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, unread && styles.titleUnread]} numberOfLines={2}>
              {notification.title}
            </Text>
            {unread ? <View style={styles.dot} /> : null}
          </View>
          {notification.message ? <Text style={styles.message}>{notification.message}</Text> : null}
          <Text style={styles.meta}>{formatRelative(notification.postedOn)}</Text>
        </View>
      </Pressable>
      <Pressable onPress={onDelete} hitSlop={10} accessibilityRole="button" accessibilityLabel="Delete notification">
        <Ionicons name="trash-outline" size={18} color={Colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  unread: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primaryLight,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  pressed: {
    opacity: 0.85,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconUnread: {
    backgroundColor: Colors.background,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.text,
    flexShrink: 1,
  },
  titleUnread: {
    color: Colors.primaryDark,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  message: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  meta: {
    ...Typography.small,
    color: Colors.textMuted,
  },
}));
