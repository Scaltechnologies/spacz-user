import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import { holdDeadline, isAwaitingPayment } from '@/services/booking.service';
import { Booking } from '@/types/booking';
import { formatDayAndDate, todayIso } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';

const AMBER_INK = '#F8C76B';
const SOFT_INK = '#C9DAF5';

function daysBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/**
 * The booking pass on Home: a ticket with a seat stub. One slot, chosen from the student's real bookings:
 * seats on hold (live countdown) → booking in use today → the next confirmed one.
 */
export function ActiveBookingCard({ booking, groupSeats, groupAmount, onPress, moreCount = 0, onMorePress }: {
  booking: Booking;
  /** All seats of the booking's group (the list endpoint returns one booking per seat) */
  groupSeats?: string[];
  /** What the one group payment charges */
  groupAmount?: number;
  onPress: () => void;
  /** Other active bookings not shown on the pass */
  moreCount?: number;
  onMorePress?: () => void;
}) {
  const awaiting = isAwaitingPayment(booking);
  const secondsLeft = useCountdown(awaiting ? holdDeadline(booking) : null);
  const today = todayIso();
  const ongoing = booking.status === 'CONFIRMED' && booking.validFrom <= today;
  const monthly = booking.plan === 'MONTHLY';
  const seats = groupSeats?.length ? groupSeats : (booking.group?.seats.map((seat) => seat.seatNumber) ?? booking.seatNumbers);
  const daysLeft = daysBetween(today, booking.validTo);

  let kicker: string;
  let headline: string;
  let footer: string;
  let cta: string;
  let footerWarn = false;
  if (awaiting) {
    kicker = 'PAYMENT PENDING';
    headline = seats.length > 1 ? `${seats.length} seats held for you` : 'Your seat is held for you';
    footer = secondsLeft != null ? `${formatCountdown(secondsLeft)} left` : 'Pay to confirm';
    footerWarn = true;
    cta = `Pay ${formatCurrency(groupAmount ?? booking.group?.totalPrice ?? booking.amount)}`;
  } else if (ongoing) {
    kicker = monthly ? 'MONTHLY PLAN · ACTIVE' : 'TODAY · DAY PASS';
    headline = monthly ? 'Your study space is waiting for you!' : 'Your study spot is ready!';
    if (daysLeft <= 0) footer = 'Valid today';
    else if (daysLeft <= 3) {
      footer = `Ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
      footerWarn = true;
    } else footer = `Valid until ${formatDayAndDate(booking.validTo)}`;
    cta = monthly ? 'Manage booking' : 'View booking';
  } else {
    kicker = monthly ? 'UPCOMING · MONTHLY PLAN' : 'UPCOMING · DAY PASS';
    headline = 'Your seat is booked';
    footer = `Starts ${formatDayAndDate(booking.validFrom)}`;
    cta = 'View booking';
  }

  const seatLabel = seats.length > 1 ? `${seats[0]} +${seats.length - 1}` : (seats[0] ?? '—');

  return (
    <View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${kicker}. ${headline}. ${booking.studyCentreName}. Seat ${seats.join(', ')}. ${footer}. ${cta}`}
        style={({ pressed }) => [styles.pass, pressed && styles.pressed]}>
        <View style={styles.body}>
          <View>
            <View style={styles.kickerRow}>
              {awaiting ? <View style={styles.liveDot} /> : null}
              <Text style={styles.kicker} numberOfLines={1}>
                {kicker}
              </Text>
            </View>
            <Text style={styles.headline} numberOfLines={2}>
              {headline}
            </Text>
            <Text style={styles.hall} numberOfLines={1}>
              {booking.studyCentreName}
            </Text>
          </View>
          <View style={styles.footer}>
            <Text style={[styles.footerText, footerWarn && styles.footerWarn]} numberOfLines={1}>
              {footer}
            </Text>
            <View style={styles.cta}>
              <Text style={styles.ctaText} numberOfLines={1}>
                {cta}
              </Text>
              <Ionicons name="arrow-forward" size={15} color={Colors.accent} />
            </View>
          </View>
        </View>
        <View style={styles.stub}>
          <Text style={styles.stubLabel}>{seats.length > 1 ? 'SEATS' : 'SEAT'}</Text>
          <Text style={styles.stubSeat} numberOfLines={1} adjustsFontSizeToFit>
            {seatLabel}
          </Text>
          <Text style={styles.stubPlan}>{monthly ? 'Monthly' : 'Daily'}</Text>
        </View>
        {/* ticket notches */}
        <View style={[styles.notch, styles.notchTop]} />
        <View style={[styles.notch, styles.notchBottom]} />
      </Pressable>
      {moreCount > 0 && onMorePress ? (
        <Pressable onPress={onMorePress} accessibilityRole="link" hitSlop={8} style={styles.more}>
          <Text style={styles.moreText}>+{moreCount} more in My bookings</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Light card for students with no active booking, so it never shouts. */
export function NoBookingCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.empty, pressed && styles.pressed]}>
      <View style={styles.emptyText}>
        <Text style={styles.emptyTitle}>Your next productive day starts here.</Text>
        <Text style={styles.emptySub}>Find a comfortable study space near you.</Text>
        <View style={styles.emptyCta}>
          <Text style={styles.emptyCtaText}>Explore study halls</Text>
          <Ionicons name="arrow-forward" size={15} color={Colors.primary} />
        </View>
      </View>
      <View style={styles.emptyIcon}>
        <Ionicons name="library-outline" size={30} color={Colors.primaryDark} />
      </View>
    </Pressable>
  );
}

const STUB_WIDTH = 96;

const styles = createStyles(() => ({
  pass: {
    minHeight: 156,
    flexDirection: 'row',
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: Colors.brandDeep,
  },
  pressed: {
    opacity: 0.92,
  },
  body: {
    flex: 1,
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 14,
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
  kicker: {
    ...Typography.small,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: AMBER_INK,
  },
  headline: {
    ...Typography.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    color: Colors.white,
    marginTop: 6,
  },
  hall: {
    ...Typography.caption,
    fontSize: 12.5,
    color: SOFT_INK,
    marginTop: 4,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  footerText: {
    ...Typography.small,
    fontSize: 12,
    fontWeight: '600',
    color: SOFT_INK,
    flexShrink: 1,
  },
  footerWarn: {
    color: AMBER_INK,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
  },
  ctaText: {
    ...Typography.captionBold,
    fontWeight: '700',
    color: Colors.white,
  },
  stub: {
    width: STUB_WIDTH,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
    borderLeftColor: 'rgba(255,255,255,0.28)',
    backgroundColor: '#1976ED',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 6,
  },
  stubLabel: {
    ...Typography.small,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#DCEAFD',
  },
  stubSeat: {
    ...Typography.h2,
    fontSize: 22,
    color: Colors.white,
  },
  stubPlan: {
    ...Typography.small,
    fontWeight: '600',
    color: '#DCEAFD',
  },
  notch: {
    position: 'absolute',
    right: STUB_WIDTH - 10,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.background,
  },
  notchTop: {
    top: -10,
  },
  notchBottom: {
    bottom: -10,
  },
  more: {
    alignSelf: 'flex-end',
    marginTop: Spacing.xs,
  },
  moreText: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: 18,
    borderRadius: 22,
    backgroundColor: Colors.tile,
  },
  emptyText: {
    flex: 1,
    gap: 4,
  },
  emptyTitle: {
    ...Typography.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    color: Colors.primaryDark,
  },
  emptySub: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: Spacing.xs,
  },
  emptyCtaText: {
    ...Typography.captionBold,
    fontWeight: '700',
    color: Colors.primary,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
