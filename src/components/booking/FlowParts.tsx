import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';

/** Back chevron + navy title + grey subtitle, as on every booking-flow screen. */
export function FlowHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string | null;
  onBack?: () => void;
  right?: ReactNode;
}) {
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home')));
  return (
    <View style={styles.header}>
      <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Back" hitSlop={4} style={styles.back}>
        <Ionicons name="chevron-back" size={24} color={Colors.primaryDark} />
      </Pressable>
      <View style={styles.headerText}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const STEPS = ['Plan', 'Seats', 'Pay'];

/** 1 · Plan, 2 · Seats, 3 · Pay: done and current steps have a navy bar, the current label is bold. */
export function BookingSteps({ step }: { step: 1 | 2 | 3 }) {
  return (
    <View style={styles.steps} accessibilityLabel={`Step ${step} of 3, ${STEPS[step - 1]}`}>
      {STEPS.map((label, index) => {
        const n = index + 1;
        return (
          <View key={label} style={styles.step}>
            <View style={[styles.stepBar, n <= step && styles.stepBarOn]} />
            <Text style={[styles.stepLabel, n === step && styles.stepLabelOn]}>
              {n} · {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** White bar pinned to the bottom with a soft upward shadow; respects the home indicator. */
export function StickyFooter({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>{children}</View>;
}

/** The blue 52 px call to action of the designs (amber arrow or lock icon). */
export function PrimaryCta({
  label,
  onPress,
  disabled,
  loading,
  icon = 'arrow-forward',
  iconPosition = 'end',
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap | null;
  iconPosition?: 'start' | 'end';
  accessibilityLabel?: string;
}) {
  const off = disabled || loading;
  const glyph = icon ? <Ionicons name={icon} size={18} color={off ? Colors.textSecondary : '#F8C76B'} /> : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [styles.cta, off && styles.ctaOff, pressed && !off && styles.ctaPressed]}>
      {loading ? <ActivityIndicator color={Colors.white} /> : null}
      {!loading && iconPosition === 'start' ? glyph : null}
      <Text style={[styles.ctaLabel, off && styles.ctaLabelOff]}>{label}</Text>
      {!loading && iconPosition === 'end' ? glyph : null}
    </Pressable>
  );
}

/** Grey rounded −/+ stepper used for months, days and seat count. */
export function Stepper({
  value,
  onChange,
  min,
  max,
  lessLabel,
  moreLabel,
  showValue = false,
}: {
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  lessLabel: string;
  moreLabel: string;
  showValue?: boolean;
}) {
  const canLess = value > min;
  const canMore = value < max;
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={() => canLess && onChange(value - 1)}
        disabled={!canLess}
        accessibilityRole="button"
        accessibilityLabel={lessLabel}
        style={[styles.stepButton, styles.stepLess]}>
        <Ionicons name="remove" size={20} color={canLess ? Colors.primaryDark : Colors.textMuted} />
      </Pressable>
      {showValue ? (
        <Text style={styles.stepValue} accessibilityLiveRegion="polite">
          {value}
        </Text>
      ) : null}
      <Pressable
        onPress={() => canMore && onChange(value + 1)}
        disabled={!canMore}
        accessibilityRole="button"
        accessibilityLabel={moreLabel}
        style={[styles.stepButton, canMore ? styles.stepMore : styles.stepMoreOff]}>
        <Ionicons name="add" size={20} color={canMore ? Colors.white : Colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = createStyles(() => ({
  header: {
    minHeight: 60,
    paddingTop: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...Typography.display,
    fontSize: 18,
    lineHeight: 23,
    color: Colors.primaryDark,
  },
  subtitle: {
    ...Typography.small,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Typography.captionBold.fontFamily,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  steps: {
    marginTop: 16,
    marginHorizontal: 20,
    flexDirection: 'row',
    gap: 6,
  },
  step: {
    flex: 1,
    gap: 6,
  },
  stepBar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  stepBarOn: {
    backgroundColor: Colors.primaryDark,
  },
  stepLabel: {
    ...Typography.small,
    fontSize: 12,
    fontFamily: Typography.captionBold.fontFamily,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  stepLabelOn: {
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 20,
    backgroundColor: Colors.background,
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 12,
  },
  cta: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#1565D8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  ctaOff: {
    backgroundColor: Colors.border,
  },
  ctaPressed: {
    opacity: 0.9,
  },
  ctaLabel: {
    ...Typography.button,
    fontSize: 15,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.white,
  },
  ctaLabelOff: {
    color: Colors.textSecondary,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLess: {
    backgroundColor: Colors.background,
  },
  stepMore: {
    backgroundColor: Colors.brandDeep,
  },
  stepMoreOff: {
    backgroundColor: Colors.surfaceAlt,
  },
  stepValue: {
    ...Typography.display,
    minWidth: 22,
    textAlign: 'center',
    color: Colors.primaryDark,
  },
}));
