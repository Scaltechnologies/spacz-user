import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Card } from '@/components/ui/Card';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { PayAtHallPass } from '@/types/payment';
import { formatCurrency } from '@/utils/formatting';

interface PayAtHallPassCardProps {
  pass: PayAtHallPass | null;
  amount: number;
  hallName: string;
  /** e.g. "Valid for 3h 12m" */
  validity: string | null;
  verifiedByHall: boolean;
}

/** The QR and the 6-digit code the student shows at the hall's counter. */
export function PayAtHallPassCard({ pass, amount, hallName, validity, verifiedByHall }: PayAtHallPassCardProps) {
  const code = pass ? `${pass.verificationCode.slice(0, 3)} ${pass.verificationCode.slice(3)}` : null;

  return (
    <Card style={styles.card}>
      <Text style={styles.heading}>Show this at the counter</Text>
      <Text style={styles.hall}>{hallName}</Text>

      {pass ? (
        <>
          <View style={styles.qrWrap}>
            <QRCode value={pass.qrPayload} size={196} color={Colors.text} backgroundColor={Colors.white} />
          </View>
          <Text style={styles.orLabel}>or tell them this code</Text>
          <Text style={styles.code} selectable accessibilityLabel={`Payment code ${pass.verificationCode.split('').join(' ')}`}>
            {code}
          </Text>
        </>
      ) : (
        <View style={styles.missing}>
          <Ionicons name="phone-portrait-outline" size={22} color={Colors.warning} />
          <Text style={styles.missingText}>
            The QR code was created on another device or before the app was reinstalled, so it cannot be shown here.
            Cancel this order and choose Pay at Hall again to get a new code.
          </Text>
        </View>
      )}

      <View style={styles.amountRow}>
        <Text style={styles.amountLabel}>Amount to pay at hall</Text>
        <Text style={styles.amount}>{formatCurrency(amount)}</Text>
      </View>

      {verifiedByHall ? (
        <View style={[styles.status, styles.statusVerified]}>
          <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
          <Text style={styles.statusText}>Code verified by the hall. Waiting for them to confirm your payment.</Text>
        </View>
      ) : (
        <View style={styles.status}>
          <Ionicons name="time-outline" size={16} color={Colors.primary} />
          <Text style={styles.statusText}>
            {validity ? `${validity}. ` : ''}Your seat is held until then. The booking is confirmed once the hall confirms
            your payment.
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  heading: {
    ...Typography.h3,
    color: Colors.text,
  },
  hall: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  qrWrap: {
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  orLabel: {
    ...Typography.small,
    color: Colors.textMuted,
    marginTop: Spacing.sm,
  },
  code: {
    ...Typography.h1,
    color: Colors.primaryDark,
    letterSpacing: 6,
  },
  missing: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: '#FEF6E7',
  },
  missingText: {
    ...Typography.caption,
    color: Colors.text,
    flex: 1,
  },
  amountRow: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  amountLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  amount: {
    ...Typography.h3,
    color: Colors.text,
  },
  status: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    marginTop: Spacing.xs,
  },
  statusVerified: {
    backgroundColor: '#E7F8F1',
  },
  statusText: {
    ...Typography.small,
    color: Colors.text,
    flex: 1,
  },
});
