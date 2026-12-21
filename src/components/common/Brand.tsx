// SPACZ brand: the grid mark, the wordmark lockup, the branded loader and the start-up screen.
// Geometry follows the master logo (92-unit box: tiles 44, gap 4, outline 7, corner radius 11), the same
// drawing as the launcher icon and splash in assets/brand. Keep this file identical in spacz-user and
// Spacz_Partner apart from the theme import.
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, Text, View } from 'react-native';

import { useThemeStore } from '@/store/themeStore';

export const BRAND = { navy: '#1C2740', cream: '#F3EFE7', blue: '#1F6BEF' } as const;

/** 'light' = drawn on a light background (navy outlines); 'dark' = on a dark one (cream outlines). */
type Tone = 'light' | 'dark';

function useTone(tone?: Tone): Tone {
  const scheme = useThemeStore((state) => state.scheme);
  return tone ?? (scheme === 'dark' ? 'dark' : 'light');
}

// Grid order [top-left, top-right, bottom-left, bottom-right]; the loader walks it clockwise from bottom-right.
const CELLS = [[0, 0], [1, 0], [0, 1], [1, 1]] as const;
const CLOCKWISE_FROM_BR = [2, 3, 1, 0]; // step at which each cell holds the blue fill

function Grid({ size, tone, fills }: { size: number; tone: Tone; fills: (number | Animated.AnimatedInterpolation<number>)[] }) {
  const u = size / 92;
  const tile = 44 * u;
  const outline = tone === 'dark' ? BRAND.cream : BRAND.navy;
  return (
    <View style={{ width: size, height: size }}>
      {CELLS.map(([i, j], k) => {
        const box = { position: 'absolute' as const, left: i * 48 * u, top: j * 48 * u, width: tile, height: tile, borderRadius: 11 * u };
        const fill = fills[k];
        return (
          <View key={k} style={box}>
            {fill !== 1 && <View style={[box, { left: 0, top: 0, borderWidth: 7 * u, borderColor: outline }]} />}
            {fill !== 0 && <Animated.View style={[box, { left: 0, top: 0, backgroundColor: BRAND.blue, opacity: fill }]} />}
          </View>
        );
      })}
    </View>
  );
}

/** The SPACZ grid mark: three outlined tiles and one blue tile. */
export function BrandMark({ size = 32, tone }: { size?: number; tone?: Tone }) {
  const t = useTone(tone);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Grid size={size} tone={t} fills={[0, 0, 0, 1]} />
    </View>
  );
}

/** Mark + "SPACZ" wordmark, with an optional small tag under it (e.g. "PARTNER"). */
export function BrandLogo({ size = 28, tone, tag }: { size?: number; tone?: Tone; tag?: string }) {
  const t = useTone(tone);
  const fontSize = size * 0.72;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={tag ? `SPACZ ${tag}` : 'SPACZ'}
      style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.4 }}>
      <Grid size={size} tone={t} fills={[0, 0, 0, 1]} />
      <View>
        <Text
          style={{
            fontFamily: 'Montserrat_700Bold',
            fontSize,
            lineHeight: fontSize * 1.15,
            letterSpacing: fontSize * 0.3,
            color: t === 'dark' ? BRAND.cream : BRAND.navy,
          }}>
          SPACZ
        </Text>
        {tag ? (
          <Text
            style={{
              fontFamily: 'Montserrat_600SemiBold',
              fontSize: Math.max(9, size * 0.3),
              letterSpacing: Math.max(9, size * 0.3) * 0.3,
              color: BRAND.blue,
            }}>
            {tag.toUpperCase()}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Branded activity indicator: the blue tile steps clockwise around the grid. */
export function BrandLoader({ size = 40, tone }: { size?: number; tone?: Tone }) {
  const t = useTone(tone);
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 4,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress]);

  // Each cell holds the fill for 60% of its step, then cross-fades into the next cell.
  const fills = useMemo(() => CLOCKWISE_FROM_BR.map((step) => {
    const input: number[] = [];
    const output: number[] = [];
    for (let i = 0; i <= 20; i++) {
      const x = i / 5;
      const d = (((x - step) % 4) + 4) % 4;
      input.push(x);
      output.push(d <= 0.6 ? 1 : d < 1 ? (1 - d) / 0.4 : d >= 3.6 ? (d - 3.6) / 0.4 : 0);
    }
    return progress.interpolate({ inputRange: input, outputRange: output });
  }), [progress]);

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading">
      <Grid size={size} tone={t} fills={fills} />
    </View>
  );
}

/**
 * Start-up screen: navy with the loader drawn exactly where the native splash draws the mark
 * (splash image 180 wide, mark 62% of it), so the hand-off from the splash is seamless.
 */
export function BrandSplash() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND.navy }}>
      <BrandLoader size={112} tone="dark" />
    </View>
  );
}
