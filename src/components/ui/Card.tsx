import { View, ViewProps } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles, Shadow } from '@/constants/theme';

interface CardProps extends ViewProps {
  noPadding?: boolean;
}

export function Card({ style, noPadding, ...rest }: CardProps) {
  return <View style={[styles.card, noPadding ? undefined : styles.padding, style]} {...rest} />;
}

const styles = createStyles(() => ({
  card: {
    backgroundColor: Colors.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadow.card,
  },
  padding: {
    padding: Spacing.md,
  },
}));
