import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { addMonths, formatDayAndDate, formatMonthYear, monthGrid, startOfMonth } from '@/utils/date';
import { createStyles } from '@/constants/theme';

interface CalendarPickerProps {
  value: string | null;
  /** Earliest selectable day (YYYY-MM-DD), normally today. */
  minDate: string;
  /** Latest selectable day (YYYY-MM-DD). */
  maxDate: string;
  /** Days that become part of the booking, highlighted as a range. */
  rangeEnd?: string | null;
  onChange: (isoDate: string) => void;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** A month calendar. Days before `minDate` or after `maxDate` cannot be picked. */
export function CalendarPicker({ value, minDate, maxDate, rangeEnd, onChange }: CalendarPickerProps) {
  const [month, setMonth] = useState(() => startOfMonth(value ?? minDate));
  const canGoBack = month > startOfMonth(minDate);
  const canGoForward = month < startOfMonth(maxDate);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={() => canGoBack && setMonth(addMonths(month, -1))}
          disabled={!canGoBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          style={[styles.nav, !canGoBack && styles.navDisabled]}>
          <Ionicons name="chevron-back" size={18} color={Colors.text} />
        </Pressable>
        <Text style={styles.month}>{formatMonthYear(month)}</Text>
        <Pressable
          onPress={() => canGoForward && setMonth(addMonths(month, 1))}
          disabled={!canGoForward}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          style={[styles.nav, !canGoForward && styles.navDisabled]}>
          <Ionicons name="chevron-forward" size={18} color={Colors.text} />
        </Pressable>
      </View>

      <View style={styles.week}>
        {WEEKDAYS.map((day) => (
          <Text key={day} style={styles.weekday}>
            {day}
          </Text>
        ))}
      </View>

      {monthGrid(month).map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map((day, dayIndex) => {
            if (!day) return <View key={dayIndex} style={styles.day} />;
            const disabled = day < minDate || day > maxDate;
            const selected = day === value;
            const inRange = !!value && !!rangeEnd && day > value && day <= rangeEnd;
            return (
              <Pressable
                key={day}
                onPress={() => onChange(day)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={`${formatDayAndDate(day)}${disabled ? ', not available' : ''}`}
                accessibilityState={{ selected, disabled }}
                style={[styles.day, inRange && styles.dayInRange, selected && styles.daySelected]}>
                <Text
                  style={[
                    styles.dayLabel,
                    disabled && styles.dayDisabled,
                    inRange && styles.dayLabelInRange,
                    selected && styles.dayLabelSelected,
                  ]}>
                  {Number(day.slice(8))}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    gap: Spacing.xxs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  nav: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navDisabled: {
    opacity: 0.35,
  },
  month: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  week: {
    flexDirection: 'row',
  },
  weekday: {
    ...Typography.small,
    flex: 1,
    textAlign: 'center',
    color: Colors.textMuted,
  },
  day: {
    flex: 1,
    aspectRatio: 1,
    maxHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  dayInRange: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 0,
  },
  daySelected: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.sm,
  },
  dayLabel: {
    ...Typography.body,
    color: Colors.text,
  },
  dayDisabled: {
    color: Colors.textMuted,
    opacity: 0.45,
    textDecorationLine: 'line-through',
  },
  dayLabelInRange: {
    color: Colors.primary,
  },
  dayLabelSelected: {
    color: Colors.white,
    fontWeight: '700',
  },
}));
