import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { PaymentMethod } from '@/types/payment';

const DETAILS: Record<PaymentMethod, { title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap }> = {
  ONLINE: {
    title: 'Pay Online',
    subtitle: 'UPI, cards, net banking. Your seat is confirmed right away.',
    icon: 'card-outline',
  },
  PAY_AT_HALL: {
    title: 'Pay at Hall',
    subtitle: 'Show a QR code at the counter and pay by cash or UPI there.',
    icon: 'storefront-outline',
  },
};

interface PaymentMethodOptionProps {
  method: PaymentMethod;
  selected: boolean;
  disabledReason?: string | null;
  onSelect: () => void;
}

export function PaymentMethodOption({ method, selected, disabledReason, onSelect }: PaymentMethodOptionProps) {
  const { title, subtitle, icon } = DETAILS[method];
  const disabled = !!disabledReason;

  return (
    <Pressable
      onPress={onSelect}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.option,
        selected && styles.selected,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}>
      <View style={[styles.icon, selected && styles.iconSelected]}>
        <Ionicons name={icon} size={22} color={selected ? Colors.white : Colors.primary} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{disabledReason ?? subtitle}</Text>
      </View>
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={22}
        color={selected ? Colors.primary : Colors.textMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  selected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.85,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryLight,
  },
  iconSelected: {
    backgroundColor: Colors.primary,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  subtitle: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
});
