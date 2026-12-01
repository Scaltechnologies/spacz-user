import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';

interface ProfileMenuItemProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  /** A count shown as a pill (e.g. unread notifications); hidden when 0. */
  badge?: number;
  /** Current setting shown before the chevron (e.g. "Dark Mode"). */
  value?: string;
}

export function ProfileMenuItem({ icon, label, onPress, destructive, badge, value }: ProfileMenuItemProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} unread` : value ? `${label}, ${value}` : label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Ionicons name={icon} size={20} color={destructive ? Colors.error : Colors.textSecondary} />
      <Text style={[styles.label, destructive && styles.labelDestructive]}>{label}</Text>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
      {!destructive && <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />}
    </Pressable>
  );
}

const styles = createStyles(() => ({
  value: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  badge: {
    minWidth: 22,
    paddingHorizontal: 6,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...Typography.small,
    fontWeight: '700',
    color: Colors.white,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    ...Typography.body,
    color: Colors.text,
    flex: 1,
  },
  labelDestructive: {
    color: Colors.error,
  },
}));
