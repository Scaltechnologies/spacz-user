import { useState } from 'react';
import { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView, Text, View } from 'react-native';

import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';

/** Swipeable photos with page dots and a counter. Falls back to a placeholder when the hall has none. */
export function ImageGallery({ images, height = 260 }: { images: string[]; height?: number }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);

  function onLayout(event: LayoutChangeEvent) {
    setWidth(event.nativeEvent.layout.width);
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!width) return;
    setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
  }

  if (images.length === 0) {
    return (
      <View style={{ height }}>
        <ImagePlaceholder icon="business-outline" borderRadius={0} />
      </View>
    );
  }

  return (
    <View style={{ height }} onLayout={onLayout}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        accessibilityLabel={`Photo ${index + 1} of ${images.length}`}>
        {images.map((uri) => (
          <View key={uri} style={{ width: width || 1, height }}>
            <ImagePlaceholder uri={uri} borderRadius={0} />
          </View>
        ))}
      </ScrollView>
      {images.length > 1 ? (
        <>
          <View style={styles.dots} pointerEvents="none">
            {images.map((uri, dot) => (
              <View key={uri} style={[styles.dot, dot === index && styles.dotActive]} />
            ))}
          </View>
          <View style={styles.counter} pointerEvents="none">
            <Text style={styles.counterText}>
              {index + 1}/{images.length}
            </Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = createStyles(() => ({
  dots: {
    position: 'absolute',
    bottom: Spacing.sm,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  dotActive: {
    width: 18,
    backgroundColor: Colors.white,
  },
  counter: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.md,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  counterText: {
    ...Typography.small,
    color: Colors.white,
    fontWeight: '700',
  },
}));
