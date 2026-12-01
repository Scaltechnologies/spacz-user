import { Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';

export type BadgeTone = 'primary' | 'success' | 'warning' | 'error' | 'neutral';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

/** Built at render time so badges follow the active theme. */
const toneStyles = (): Record<BadgeTone, { background: string; text: string }> => ({
  primary: { background: Colors.primaryLight, text: Colors.primary },
  success: { background: Colors.successLight, text: Colors.successText },
  warning: { background: Colors.warningLight, text: Colors.warningText },
  error: { background: Colors.errorLight, text: Colors.errorText },
  neutral: { background: Colors.surfaceAlt, text: Colors.textSecondary },
});

export function Badge({ label, tone = 'neutral' }: BadgeProps) {
  const colors = toneStyles()[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors.background }]}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

const styles = createStyles(() => ({
  badge: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 4,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
  },
  label: {
    ...Typography.small,
    fontWeight: '700',
  },
}));
