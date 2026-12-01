import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { PayAtHallPass as Pass } from '@/services/payment.service';
import { createStyles } from '@/constants/theme';

/** The QR and 6-digit code the hall scans or types to record a Pay-at-Hall payment. */
export function PayAtHallPass({ pass, amount }: { pass: Pass | null; amount: string }) {
  if (!pass) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Pay {amount} at the counter</Text>
        <Text style={styles.body}>
          Your payment code was shown when you reserved this seat and is not stored on this device. Show your Booking ID at
          the counter, or cancel and reserve again to get a new code.
        </Text>
      </View>
    );
  }
  const code = pass.verificationCode.replace(/\s/g, '');
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Show this at the counter</Text>
      {pass.qrPayload ? (
        <View style={styles.qr} accessibilityLabel="Payment QR code" accessible>
          <QRCode value={pass.qrPayload} size={180} />
        </View>
      ) : null}
      <Text style={styles.codeLabel}>Payment code</Text>
      <Text style={styles.code} selectable accessibilityLabel={`Payment code ${code.split('').join(' ')}`}>
        {code.slice(0, 3)} {code.slice(3)}
      </Text>
      <Text style={styles.body}>Pay {amount} to the study center. Your seat is confirmed once they record the payment.</Text>
    </View>
  );
}

const styles = createStyles(() => ({
  card: {
    width: '100%',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  qr: {
    padding: Spacing.sm,
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
  },
  codeLabel: {
    ...Typography.small,
    color: Colors.textMuted,
    marginTop: Spacing.xs,
  },
  code: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: 4,
    color: Colors.text,
  },
  body: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
}));
