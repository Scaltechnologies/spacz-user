import { Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Typography } from '@/constants/typography';
import { BookingQuote } from '@/types/booking';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';

interface PriceBreakupCardProps {
  seatNumbers: string[];
  /** Server-computed quote (POST /api/bookings/quote). */
  quote: BookingQuote;
}

export function PriceBreakupCard({ seatNumbers, quote }: PriceBreakupCardProps) {
  const unitLabel =
    quote.plan === 'MONTHLY'
      ? `${quote.units} Month${quote.units === 1 ? '' : 's'}`
      : `${quote.units} Day${quote.units === 1 ? '' : 's'}`;

  const many = seatNumbers.length > 1;
  // The server's discount covers the offer and the coupon; they are shown on separate lines.
  const offerDiscount = Math.max(0, quote.discountAmount - quote.couponDiscount);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Price break-up</Text>
      {quote.seats && quote.seats.length > 1
        ? quote.seats.map((seat) => (
            <Row key={seat.seatId} label={`Seat ${seat.seatNumber} · ${unitLabel}`} value={formatCurrency(seat.totalPrice)} muted />
          ))
        : null}
      <Row
        label={many ? `Seat price (${seatNumbers.length} × ${unitLabel})` : `Seat price (${unitLabel} × ${formatCurrency(quote.unitPrice)})`}
        value={formatCurrency(quote.baseAmount)}
      />
      <Row
        label={quote.offerTitle ? `Discount (${quote.offerTitle})` : 'Discount'}
        value={`-${formatCurrency(offerDiscount)}`}
        muted={offerDiscount === 0}
        good={offerDiscount > 0}
      />
      {quote.couponCode ? (
        <Row label={`Coupon (${quote.couponCode})`} value={`-${formatCurrency(quote.couponDiscount)}`} good />
      ) : null}
      <Row label="Platform charges" value={formatCurrency(quote.platformCharges)} />
      <Row label="Taxes" value={formatCurrency(quote.taxes)} />
      <View style={styles.dashed} />
      <Row label="Total" value={formatCurrency(quote.totalPrice)} bold />
    </View>
  );
}

function Row({ label, value, bold, muted, good }: { label: string; value: string; bold?: boolean; muted?: boolean; good?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, bold && styles.rowLabelBold]}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowValueBold, muted && styles.rowValueMuted, good && styles.rowValueGood]}>{value}</Text>
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    gap: 8,
    padding: 16,
    borderRadius: 18,
    backgroundColor: Colors.surface,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
    marginBottom: 2,
  },
  dashed: {
    marginVertical: 4,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
  },
  rowLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  rowLabelBold: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },
  rowValue: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  rowValueBold: {
    ...Typography.display,
    fontSize: 18,
    color: Colors.primaryDark,
  },
  rowValueMuted: {
    color: Colors.textMuted,
  },
  rowValueGood: {
    color: Colors.successText,
  },
}));
