import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Shadow, createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { categoryMeta } from '@/notifications/meta';
import { openNotification, targetFromPushData } from '@/notifications/routing';
import { useNotificationStore } from '@/store/notificationStore';

const VISIBLE_MS = 5000;

/** Slides in from the top when a push arrives while the app is open. Tap opens it; the close button hides it. */
export function InAppBanner() {
  const banner = useNotificationStore((state) => state.banner);
  const hideBanner = useNotificationStore((state) => state.hideBanner);
  const insets = useSafeAreaInsets();
  const [translate] = useState(() => new Animated.Value(-160));

  useEffect(() => {
    if (!banner) return;
    translate.setValue(-160);
    Animated.spring(translate, { toValue: 0, useNativeDriver: true, friction: 8 }).start();
    const timer = setTimeout(() => {
      Animated.timing(translate, { toValue: -160, duration: 200, useNativeDriver: true }).start(() => hideBanner());
    }, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [banner, translate, hideBanner]);

  if (!banner) return null;
  const meta = categoryMeta(banner.category);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.wrap, { top: insets.top + Spacing.xs, transform: [{ translateY: translate }] }]}>
      <Pressable
        onPress={() => {
          hideBanner();
          openNotification(targetFromPushData(banner.data));
        }}
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}>
        <View style={[styles.icon, { backgroundColor: meta.bg }]}>
          <Ionicons name={meta.icon} size={18} color={meta.fg} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {banner.title}
          </Text>
          {banner.body ? (
            <Text style={styles.body} numberOfLines={2}>
              {banner.body}
            </Text>
          ) : null}
        </View>
        <Pressable onPress={hideBanner} hitSlop={10} accessibilityLabel="Dismiss">
          <Ionicons name="close" size={18} color={Colors.textMuted} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = createStyles(() => ({
  wrap: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    zIndex: 1000,
    elevation: 20,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadow.card,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  body: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
}));
