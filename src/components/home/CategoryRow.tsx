import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { Category } from '@/types/category';

function monogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? words[0]?.[1] ?? '')).toUpperCase();
}

/**
 * "Explore by space": admin-managed categories. The chosen one fills navy, lifts slightly and shows the
 * amber focus dot. Tapping it again clears the choice.
 */
export function CategoryRow({
  categories,
  selectedId,
  onSelect,
}: {
  categories: Category[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
}) {
  const [broken, setBroken] = useState<Record<number, true>>({});
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {categories.map((category) => {
        const selected = category.id === selectedId;
        const showIcon = !!category.iconUrl && !broken[category.id];
        return (
          <Pressable
            key={category.id}
            onPress={() => onSelect(selected ? null : category.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`${category.name}, ${category.hallCount} ${category.hallCount === 1 ? 'place' : 'places'}`}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <View style={[styles.tile, selected && styles.tileSelected]}>
              {showIcon ? (
                <Image
                  source={{ uri: category.iconUrl! }}
                  style={styles.icon}
                  contentFit="contain"
                  tintColor={selected ? Colors.white : undefined}
                  onError={() => setBroken((current) => ({ ...current, [category.id]: true }))}
                />
              ) : (
                <Text style={[styles.monogram, selected && styles.monogramSelected]}>{monogram(category.name)}</Text>
              )}
              {selected ? <View style={styles.dot} /> : null}
            </View>
            <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={2}>
              {category.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = createStyles(() => ({
  row: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg - 4,
  },
  item: {
    width: 76,
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: 2,
  },
  pressed: {
    opacity: 0.85,
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Colors.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileSelected: {
    backgroundColor: Colors.brandDeep,
    transform: [{ translateY: -2 }],
  },
  icon: {
    width: 30,
    height: 30,
  },
  monogram: {
    ...Typography.bodyBold,
    fontSize: 17,
    color: Colors.primaryDark,
    letterSpacing: 0.5,
  },
  monogramSelected: {
    color: Colors.white,
  },
  dot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
  label: {
    ...Typography.small,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '600',
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  labelSelected: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
}));
