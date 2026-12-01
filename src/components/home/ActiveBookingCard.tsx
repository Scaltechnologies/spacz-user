import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import { formatBookingDuration, isAwaitingPayment } from '@/services/booking.service';
import { Booking } from '@/types/booking';
import { formatDayAndDate, todayIso } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';

/** The student's most relevant booking: one waiting for payment, else the current or next confirmed one. */
export function ActiveBookingCard({ booking, onPress }: { booking: Booking; onPress: () => void }) {
  const awaiting = isAwaitingPayment(booking);
  const secondsLeft = useCountdown(awaiting ? booking.holdExpiresAt : null);
  const today = todayIso();
  const ongoing = booking.status === 'CONFIRMED' && booking.validFrom <= today;
  const headline = awaiting
    ? 'Complete your payment'
    : ongoing
      ? 'Your seat today'
      : `Starts ${formatDayAndDate(booking.validFrom)}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${headline}. ${booking.studyCentreName}, seat ${booking.seatNumbers.join(', ')}`}
      style={({ pressed }) => [styles.card, awaiting && styles.cardAwaiting, pressed && styles.pressed]}>
      <View style={styles.top}>
        <View style={[styles.icon, awaiting && styles.iconAwaiting]}>
          <Ionicons name={awaiting ? 'time-outline' : 'checkmark-circle-outline'} size={20} color={Colors.white} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.kicker, awaiting && styles.kickerAwaiting]}>{headline}</Text>
          <Text style={styles.hall} numberOfLines={1}>
            {booking.studyCentreName}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.85)" />
      </View>
      <View style={styles.stats}>
        <Stat label="Seat" value={booking.seatNumbers.join(', ')} />
        <Stat label="Until" value={formatDayAndDate(booking.validTo)} />
        <Stat label="Plan" value={formatBookingDuration(booking)} />
      </View>
      {awaiting ? (
        <View style={styles.cta}>
          <Text style={styles.ctaText}>
            Pay {formatCurrency(booking.amount)}
            {secondsLeft != null ? ` · ${formatCountdown(secondsLeft)} left` : ''}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = createStyles(() => ({
  card: {
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
    backgroundColor: Colors.primary,
  },
  cardAwaiting: {
    backgroundColor: Colors.brandDeep,
  },
  pressed: {
    opacity: 0.9,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconAwaiting: {
    backgroundColor: Colors.warning,
  },
  flex: {
    flex: 1,
  },
  kicker: {
    ...Typography.small,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  kickerAwaiting: {
    color: '#FCD34D',
  },
  hall: {
    ...Typography.bodyBold,
    color: Colors.white,
  },
  stats: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  stat: {
    flex: 1,
    padding: Spacing.xs,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  statValue: {
    ...Typography.captionBold,
    color: Colors.white,
  },
  statLabel: {
    ...Typography.small,
    color: 'rgba(255,255,255,0.75)',
  },
  cta: {
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
    backgroundColor: Colors.white,
  },
  ctaText: {
    ...Typography.captionBold,
    color: Colors.brandDeep,
  },
}));
