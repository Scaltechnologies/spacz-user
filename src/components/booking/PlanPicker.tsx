import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { DAILY_OPTIONS, MAX_DAYS, MAX_MONTHS, MONTHLY_OPTIONS, formatPlan } from '@/services/booking.service';
import { BookingPlan } from '@/types/booking';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';

interface PlanPickerProps {
  plan: BookingPlan;
  units: number;
  pricePerDay: number;
  pricePerMonth: number | null;
  onChange: (plan: BookingPlan, units: number) => void;
}

/** Daily or monthly plan with a quick-pick and a +/- stepper for any length the backend accepts. */
export function PlanPicker({ plan, units, pricePerDay, pricePerMonth, onChange }: PlanPickerProps) {
  const monthlyAvailable = pricePerMonth != null;
  const options: readonly number[] = plan === 'MONTHLY' ? MONTHLY_OPTIONS : DAILY_OPTIONS;
  const max = plan === 'MONTHLY' ? MAX_MONTHS : MAX_DAYS;

  return (
    <View style={styles.container}>
      <View style={styles.planRow}>
        <PlanCard
          title="Daily"
          price={`${formatCurrency(pricePerDay)}/day`}
          icon="sunny-outline"
          selected={plan === 'DAILY'}
          onPress={() => onChange('DAILY', DAILY_OPTIONS[1])}
        />
        <PlanCard
          title="Monthly"
          price={monthlyAvailable ? `${formatCurrency(pricePerMonth!)}/month` : 'Not offered here'}
          icon="calendar-outline"
          selected={plan === 'MONTHLY'}
          disabled={!monthlyAvailable}
          onPress={() => onChange('MONTHLY', 1)}
        />
      </View>

      <Text style={styles.label}>{plan === 'MONTHLY' ? 'How many months?' : 'How many days?'}</Text>
      <View style={styles.optionRow}>
        {options.map((option) => (
          <Pressable
            key={option}
            onPress={() => onChange(plan, option)}
            accessibilityRole="button"
            accessibilityState={{ selected: units === option }}
            style={[styles.option, units === option && styles.optionSelected]}>
            <Text style={[styles.optionLabel, units === option && styles.optionLabelSelected]}>
              {formatPlan(plan, option)}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.stepper}>
        <Pressable
          onPress={() => onChange(plan, Math.max(1, units - 1))}
          disabled={units <= 1}
          accessibilityRole="button"
          accessibilityLabel="Fewer"
          style={[styles.stepButton, units <= 1 && styles.stepDisabled]}>
          <Ionicons name="remove" size={18} color={Colors.primary} />
        </Pressable>
        <Text style={styles.stepValue} accessibilityLiveRegion="polite">
          {formatPlan(plan, units)}
        </Text>
        <Pressable
          onPress={() => onChange(plan, Math.min(max, units + 1))}
          disabled={units >= max}
          accessibilityRole="button"
          accessibilityLabel="More"
          style={[styles.stepButton, units >= max && styles.stepDisabled]}>
          <Ionicons name="add" size={18} color={Colors.primary} />
        </Pressable>
      </View>
    </View>
  );
}

function PlanCard({
  title,
  price,
  icon,
  selected,
  disabled,
  onPress,
}: {
  title: string;
  price: string;
  icon: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      style={[styles.planCard, selected && styles.planCardSelected, disabled && styles.planCardDisabled]}>
      <Ionicons name={icon} size={20} color={selected ? Colors.primary : Colors.textSecondary} />
      <Text style={[styles.planTitle, selected && styles.planTitleSelected]}>{title}</Text>
      <Text style={styles.planPrice}>{price}</Text>
    </Pressable>
  );
}

const styles = createStyles(() => ({
  container: {
    gap: Spacing.sm,
  },
  planRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  planCard: {
    flex: 1,
    padding: Spacing.sm,
    gap: 2,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  planCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  planCardDisabled: {
    opacity: 0.5,
  },
  planTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  planTitleSelected: {
    color: Colors.primary,
  },
  planPrice: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  label: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  option: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  optionSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  optionLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  optionLabelSelected: {
    color: Colors.white,
    fontWeight: '600',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    marginTop: Spacing.xxs,
  },
  stepButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: {
    opacity: 0.35,
  },
  stepValue: {
    ...Typography.h3,
    color: Colors.text,
    minWidth: 110,
    textAlign: 'center',
  },
}));
