import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { PaymentStatusBadge } from '@/components/booking/PaymentStatusBadge';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { formatBookingDuration, isAwaitingPayment } from '@/services/booking.service';
import { Booking } from '@/types/booking';
import { formatDateRange } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';

interface BookingCardProps {
  booking: Booking;
  onPress: () => void;
}

export function BookingCard({ booking, onPress }: BookingCardProps) {
  const awaiting = isAwaitingPayment(booking);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Booking ${booking.reference} at ${booking.studyCentreName}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.top}>
        <View style={styles.imageWrap}>
          <ImagePlaceholder uri={booking.studyCentreImageUrl} icon="business-outline" />
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {booking.studyCentreName}
          </Text>
          <Text style={styles.meta}>
            {formatDateRange(booking.validFrom, booking.validTo)} · {formatBookingDuration(booking)}
          </Text>
          <Text style={styles.meta}>
            Seat {booking.seatNumbers.join(', ')} · {formatCurrency(booking.amount)}
          </Text>
          <Text style={styles.bookingId}>#{booking.reference}</Text>
        </View>
        <PaymentStatusBadge booking={booking} />
      </View>
      {awaiting ? (
        <View style={styles.cta}>
          <Ionicons name="time-outline" size={14} color={Colors.warning} />
          <Text style={styles.ctaText}>Seat on hold — tap to complete payment</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = createStyles(() => ({
  card: {
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  top: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  pressed: {
    opacity: 0.85,
  },
  imageWrap: {
    width: 72,
    height: 72,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  info: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  meta: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  bookingId: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  ctaText: {
    ...Typography.captionBold,
    color: Colors.warning,
  },
}));
