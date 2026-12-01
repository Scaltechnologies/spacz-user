import { useEffect, useState } from 'react';
import { Animated, DimensionValue, StyleProp, View, ViewStyle } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';

interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** A softly pulsing placeholder shown while content loads. */
export function Skeleton({ width = '100%', height = 16, radius = Radius.sm, style }: SkeletonProps) {
  const [opacity] = useState(() => new Animated.Value(0.5));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius, backgroundColor: Colors.surfaceAlt, opacity }, style]}
    />
  );
}

/** Placeholder for a horizontal row of hall cards. */
export function CardRowSkeleton({ count = 2, width = 220 }: { count?: number; width?: number }) {
  return (
    <View style={styles.row}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.card, { width }]}>
          <Skeleton height={110} radius={Radius.md} />
          <Skeleton width="80%" />
          <Skeleton width="50%" height={12} />
        </View>
      ))}
    </View>
  );
}

/** Placeholder for a vertical list of rows. */
export function ListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.listRow}>
          <Skeleton width={72} height={72} radius={Radius.md} />
          <View style={styles.listText}>
            <Skeleton width="70%" />
            <Skeleton width="45%" height={12} />
            <Skeleton width="30%" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = createStyles(() => ({
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  card: {
    gap: Spacing.xs,
  },
  list: {
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  listRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  listText: {
    flex: 1,
    gap: Spacing.xs,
  },
}));
