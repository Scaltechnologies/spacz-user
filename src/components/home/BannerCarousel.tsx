import { Image, ImageLoadEventData } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  View,
  useWindowDimensions,
} from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Banner } from '@/types/banner';

/** Used until the image reports its real size (the Admin panel asks for wide banners, about 3:1). */
const DEFAULT_RATIO = 3;
/** Keeps an unusually tall or thin upload from taking over the screen; the whole image still shows (contain). */
const MIN_RATIO = 1.2;
const MAX_RATIO = 5;
const AUTOPLAY_MS = 4500;
/** After the student swipes, wait this long before sliding on our own again. */
const RESUME_AFTER_MS = 8000;
const GAP = Spacing.md;

/** Holds autoplay back for a while after the student takes over. */
function pause(until: { current: number }) {
  until.current = Date.now() + RESUME_AFTER_MS;
}

/**
 * Admin-managed promotional banners, in the order the admin set: the uploaded image only, with no title,
 * description or any text drawn on or around it. Each banner is sized to its image's own aspect ratio and
 * drawn with `contain`, so nothing is cropped. One at a time, sliding on every few seconds (not when the
 * system asks to reduce motion), with dots below. Renders nothing when there are none.
 */
export function BannerCarousel({ banners, inset = Spacing.lg }: { banners: Banner[]; inset?: number }) {
  const { width } = useWindowDimensions();
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const [failed, setFailed] = useState<Record<number, true>>({});
  const [index, setIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const pausedUntil = useRef(0);
  const indexRef = useRef(0);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const visible = banners.filter((banner) => banner.imageUrl && !failed[banner.id]);
  const count = visible.length;
  const cardWidth = Math.min(width - inset * 2, 560);
  const step = cardWidth + GAP;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => mounted && setReduceMotion(value));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  // A banner failing to load can shrink the list under the current index.
  const current = count ? Math.min(index, count - 1) : 0;

  useEffect(() => {
    if (count < 2 || reduceMotion) return;
    const timer = setInterval(() => {
      if (Date.now() < pausedUntil.current) return;
      const next = (Math.min(indexRef.current, count - 1) + 1) % count;
      scrollRef.current?.scrollTo({ x: next * step, animated: true });
      setIndex(next);
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [count, reduceMotion, step]);

  if (!count) return null;

  function onLoad(id: number, event: ImageLoadEventData) {
    const { width: w, height: h } = event.source;
    if (!w || !h) return;
    const ratio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, w / h));
    setRatios((currentRatios) => (currentRatios[id] === ratio ? currentRatios : { ...currentRatios, [id]: ratio }));
  }

  function onSettle(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.round(event.nativeEvent.contentOffset.x / step);
    setIndex(Math.max(0, Math.min(count - 1, next)));
  }

  function goTo(i: number) {
    pause(pausedUntil);
    setIndex(i);
    scrollRef.current?.scrollTo({ x: i * step, animated: !reduceMotion });
  }

  return (
    <View accessibilityLabel="Promotions">
      <ScrollView
        ref={scrollRef}
        horizontal
        scrollEnabled={count > 1}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        onScrollBeginDrag={() => pause(pausedUntil)}
        onMomentumScrollEnd={onSettle}
        contentContainerStyle={[styles.row, { paddingHorizontal: inset }]}>
        {visible.map((banner, i) => (
          <View
            key={banner.id}
            style={[styles.card, { width: cardWidth, aspectRatio: ratios[banner.id] ?? DEFAULT_RATIO }]}
            // Not shown on screen: only read out by screen readers.
            accessible
            accessibilityRole="image"
            accessibilityLabel={`${banner.title}${count > 1 ? `, ${i + 1} of ${count}` : ''}`}>
            <Image
              source={{ uri: banner.imageUrl }}
              style={styles.image}
              contentFit="contain"
              transition={150}
              onLoad={(event) => onLoad(banner.id, event)}
              onError={() => setFailed((currentFailed) => ({ ...currentFailed, [banner.id]: true }))}
            />
          </View>
        ))}
      </ScrollView>
      {count > 1 ? (
        <View style={styles.dots}>
          {visible.map((banner, i) => (
            <Pressable
              key={banner.id}
              onPress={() => goTo(i)}
              hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
              accessibilityRole="button"
              accessibilityLabel={`Show banner ${i + 1} of ${count}`}
              accessibilityState={{ selected: i === current }}
              style={[styles.dot, i === current && styles.dotActive]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = createStyles(() => ({
  row: {
    gap: GAP,
    alignItems: 'flex-start',
  },
  card: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceAlt,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
  },
  dotActive: {
    width: 18,
    backgroundColor: Colors.primary,
  },
}));
