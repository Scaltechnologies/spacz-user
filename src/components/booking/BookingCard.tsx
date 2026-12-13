import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { PaymentStatusBadge } from '@/components/booking/PaymentStatusBadge';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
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
          <Text style={styles.name} numberOfLines={2}>
            {booking.studyCentreName}
          </Text>
          <Text style={styles.bookingId} numberOfLines={1}>
            #{booking.reference}
          </Text>
        </View>
        <PaymentStatusBadge booking={booking} />
      </View>
      <View style={styles.facts}>
        <Fact icon="calendar-outline" text={`${formatDateRange(booking.validFrom, booking.validTo)} · ${formatBookingDuration(booking)}`} />
        <Fact icon={booking.seatNumbers.length === 1 ? 'body-outline' : 'people-outline'} text={`Seat ${booking.seatNumbers.join(', ')}`} />
        <Text style={styles.amount}>{formatCurrency(booking.amount)}</Text>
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

function Fact({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={14} color={Colors.primaryDark} />
      <Text style={styles.factText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = createStyles(() => ({
  card: {
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 2,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    opacity: 0.85,
  },
  imageWrap: {
    width: 56,
    height: 56,
    borderRadius: 14,
    overflow: 'hidden',
  },
  info: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },
  bookingId: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textMuted,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 14,
    backgroundColor: Colors.surface,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  factText: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.text,
    flexShrink: 1,
  },
  amount: {
    ...Typography.captionBold,
    color: Colors.primaryDark,
    marginLeft: 'auto',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ctaText: {
    ...Typography.captionBold,
    color: Colors.warning,
  },
}));
