import { ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { Banner } from '@/types/banner';

/** Admin-managed promotional banners, in the order the admin set. Renders nothing when there are none. */
export function BannerCarousel({ banners, inset = Spacing.lg }: { banners: Banner[]; inset?: number }) {
  const { width } = useWindowDimensions();
  if (!banners.length) return null;
  const cardWidth = banners.length === 1 ? width - inset * 2 : Math.min(width - inset * 2 - Spacing.xl, 420);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={cardWidth + Spacing.md}
      decelerationRate="fast"
      contentContainerStyle={[styles.row, { paddingHorizontal: inset }]}
      accessibilityLabel="Promotions">
      {banners.map((banner) => (
        <View key={banner.id} style={[styles.card, { width: cardWidth }]} accessible accessibilityLabel={banner.title}>
          <View style={styles.image}>
            <ImagePlaceholder uri={banner.imageUrl} icon="megaphone-outline" borderRadius={0} />
          </View>
          <View style={styles.body}>
            <Text style={styles.title} numberOfLines={1}>
              {banner.title}
            </Text>
            {banner.description ? (
              <Text style={styles.description} numberOfLines={2}>
                {banner.description}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = createStyles(() => ({
  row: {
    gap: Spacing.md,
  },
  card: {
    backgroundColor: Colors.brandDeep,
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    aspectRatio: 3,
  },
  body: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.xxs,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.white,
  },
  description: {
    ...Typography.caption,
    color: Colors.white,
    opacity: 0.85,
  },
}));
