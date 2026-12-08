import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';

const FEATURES: { icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { icon: 'chatbox-ellipses-outline', label: 'Share updates' },
  { icon: 'help-circle-outline', label: 'Ask and answer' },
  { icon: 'location-outline', label: 'Local happenings' },
];

/** A gentle up-and-down drift; still when the system asks to reduce motion. */
/** `animate` is null until the reduce-motion setting is known. */
function useFloat(delayMs: number, periodMs: number, animate: boolean | null) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!animate) return;
    let loop: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(value, { toValue: 1, duration: periodMs / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(value, { toValue: 0, duration: periodMs / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])
      );
      loop.start();
    }, delayMs);
    return () => {
      clearTimeout(timer);
      loop?.stop();
    };
  }, [value, delayMs, periodMs, animate]);
  return value.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
}

/** Students around a city sharing messages (the Around illustration). */
function CityIllustration({ width }: { width: number }) {
  const [animate, setAnimate] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => mounted && setAnimate(!reduce))
      .catch(() => mounted && setAnimate(true));
    return () => {
      mounted = false;
    };
  }, []);
  const float1 = useFloat(0, 4200, animate);
  const float2 = useFloat(800, 5000, animate);
  const float3 = useFloat(1600, 4600, animate);
  const height = (width * 250) / 390;
  const layer = { position: 'absolute' as const, left: 0, top: 0, width, height };
  const view = '0 0 390 250';

  return (
    <View style={{ width, height }} accessible accessibilityRole="image" accessibilityLabel="Students around a city sharing messages">
      <Svg width={width} height={height} viewBox={view}>
        <Circle cx={195} cy={120} r={112} fill="#F4F8FE" />
        <Circle cx={195} cy={120} r={78} fill="none" stroke="#DCE8F8" strokeWidth={1.5} strokeDasharray="4 6" />
        <Circle cx={195} cy={120} r={112} fill="none" stroke="#DCE8F8" strokeWidth={1.5} strokeDasharray="4 6" />
        <G fill="#DCE8F8">
          <Rect x={92} y={170} width={26} height={50} rx={2} />
          <Rect x={122} y={150} width={30} height={70} rx={2} />
          <Rect x={236} y={158} width={28} height={62} rx={2} />
          <Rect x={268} y={176} width={32} height={44} rx={2} />
        </G>
        <G fill="#C9DAF5">
          <Path d="M160 220v-48h70v48z" />
          <Path d="M170 172a25 25 0 0 1 50 0z" />
          <Rect x={191} y={136} width={8} height={12} rx={1} />
        </G>
        <G fill="#FFFFFF">
          <Rect x={178} y={186} width={8} height={12} rx={4} />
          <Rect x={191} y={186} width={8} height={12} rx={4} />
          <Rect x={204} y={186} width={8} height={12} rx={4} />
          <Rect x={128} y={160} width={6} height={8} />
          <Rect x={140} y={160} width={6} height={8} />
          <Rect x={128} y={176} width={6} height={8} />
          <Rect x={140} y={176} width={6} height={8} />
          <Rect x={244} y={168} width={6} height={8} />
          <Rect x={254} y={168} width={6} height={8} />
          <Rect x={244} y={184} width={6} height={8} />
        </G>
        <Path d="M60 220h270" stroke="#C9DAF5" strokeWidth={2} strokeLinecap="round" />
        <Path d="M195 102L106 70M195 102L292 64M195 102L96 140M195 102L300 138" stroke="#9CC3F5" strokeWidth={1.5} strokeDasharray="3 5" />
        <Circle cx={195} cy={102} r={22} fill="#F59E0B" opacity={0.25} />
        <Path d="M195 128s-16-14-16-26a16 16 0 0 1 32 0c0 12-16 26-16 26z" fill="#123B6D" />
        <Circle cx={195} cy={102} r={6} fill="#F59E0B" />
      </Svg>
      <Animated.View style={[layer, { transform: [{ translateY: float1 }] }]} pointerEvents="none">
        <Svg width={width} height={height} viewBox={view}>
          <Circle cx={106} cy={70} r={17} fill="#1976ED" />
          <SvgText x={106} y={75} textAnchor="middle" fontFamily="Montserrat_700Bold" fontSize={13} fontWeight="700" fill="#FFFFFF">SK</SvgText>
          <Rect x={22} y={22} width={78} height={30} rx={12} fill="#FFFFFF" stroke="#E5E7EB" />
          <Rect x={32} y={31} width={52} height={5} rx={2.5} fill="#123B6D" />
          <Rect x={32} y={40} width={34} height={5} rx={2.5} fill="#C9DAF5" />
        </Svg>
      </Animated.View>
      <Animated.View style={[layer, { transform: [{ translateY: float2 }] }]} pointerEvents="none">
        <Svg width={width} height={height} viewBox={view}>
          <Circle cx={292} cy={64} r={17} fill="#F59E0B" />
          <SvgText x={292} y={69} textAnchor="middle" fontFamily="Montserrat_700Bold" fontSize={13} fontWeight="700" fill="#123B6D">AR</SvgText>
          <Rect x={292} y={16} width={84} height={30} rx={12} fill="#123B6D" />
          <Rect x={302} y={25} width={56} height={5} rx={2.5} fill="#FFFFFF" />
          <Rect x={302} y={34} width={38} height={5} rx={2.5} fill="#7DB4F5" />
        </Svg>
      </Animated.View>
      <Animated.View style={[layer, { transform: [{ translateY: float3 }] }]} pointerEvents="none">
        <Svg width={width} height={height} viewBox={view}>
          <Circle cx={96} cy={140} r={15} fill="#4E8A5A" />
          <SvgText x={96} y={145} textAnchor="middle" fontFamily="Montserrat_700Bold" fontSize={12} fontWeight="700" fill="#FFFFFF">PM</SvgText>
          <Circle cx={300} cy={138} r={15} fill="#123B6D" />
          <SvgText x={300} y={143} textAnchor="middle" fontFamily="Montserrat_700Bold" fontSize={12} fontWeight="700" fill="#FFFFFF">VK</SvgText>
          <Rect x={318} y={112} width={58} height={26} rx={11} fill="#FEF5E7" />
          <Path d="M330 125l5 5 9-10" stroke="#B45309" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Rect x={350} y={122} width={18} height={5} rx={2.5} fill="#B45309" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Around: the community space is not built yet, so this says what is coming and points back to booking. */
export default function AroundScreen() {
  const { width } = useWindowDimensions();
  const artWidth = Math.min(width, 520);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title} accessibilityRole="header">
          Around
        </Text>
        <View style={styles.art}>
          <CityIllustration width={artWidth} />
        </View>
        <View style={styles.copy}>
          <View style={styles.soon}>
            <View style={styles.soonDot} />
            <Text style={styles.soonText}>COMING SOON</Text>
          </View>
          <Text style={styles.headline} accessibilityRole="header">
            Your Campus.{'\n'}Your City.{'\n'}Your Community.
          </Text>
          <Text style={styles.body}>
            What&apos;s happening around you? Soon you&apos;ll have a space to share thoughts, discover local updates and
            connect with students near you.
          </Text>
        </View>
        <View style={styles.features}>
          {FEATURES.map((feature) => (
            <View key={feature.label} style={styles.feature}>
              <Ionicons name={feature.icon} size={22} color={Colors.primary} />
              <Text style={styles.featureText}>{feature.label}</Text>
            </View>
          ))}
        </View>
        <Pressable
          onPress={() => router.navigate('/(tabs)/home')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cta, pressed && styles.pressed]}>
          <Text style={styles.ctaText}>Meanwhile, find a study space</Text>
          <Ionicons name="arrow-forward" size={18} color={Colors.primary} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  title: {
    ...Typography.h2,
    fontSize: 24,
    lineHeight: 30,
    color: Colors.primaryDark,
    paddingHorizontal: Spacing.lg - 4,
  },
  art: {
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  copy: {
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
  },
  soon: {
    height: 28,
    paddingHorizontal: Spacing.sm,
    borderRadius: 14,
    backgroundColor: Colors.brandDeep,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  soonDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F59E0B',
  },
  soonText: {
    ...Typography.small,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: Colors.white,
  },
  headline: {
    ...Typography.h1,
    fontSize: 26,
    lineHeight: 32,
    color: Colors.primaryDark,
    textAlign: 'center',
    marginTop: Spacing.md,
  },
  body: {
    ...Typography.body,
    fontSize: 14,
    lineHeight: 21,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 10,
    maxWidth: 420,
  },
  features: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
    paddingHorizontal: Spacing.lg - 4,
  },
  feature: {
    flex: 1,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    gap: 6,
  },
  featureText: {
    ...Typography.small,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
  },
  cta: {
    marginTop: 18,
    minHeight: 44,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ctaText: {
    ...Typography.bodyBold,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  pressed: {
    opacity: 0.8,
  },
}));
