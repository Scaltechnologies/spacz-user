import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { errorMessage } from '@/services/api';
import * as refundService from '@/services/refund.service';
import { RefundEligibility } from '@/types/refund';
import { formatCurrency } from '@/utils/formatting';

interface RefundSectionProps {
  bookingId: string;
  eligibility: RefundEligibility;
  /** The request was accepted (or refused because something changed): reload the booking. */
  onRequested: () => Promise<void> | void;
}

/** On a cancelled booking: its refund, the way to ask for one, or why there is none. */
export function RefundSection({ bookingId, eligibility, onRequested }: RefundSectionProps) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { refund, eligible, code, message, maxAmount } = eligibility;

  // Never paid: there is nothing to say about a refund.
  if (!eligible && !refund && code === 'NO_PAYMENT') return null;

  async function send() {
    setSending(true);
    setError(null);
    try {
      await refundService.requestRefund(bookingId, reason.trim());
      setAsking(false);
      setReason('');
      await onRequested();
    } catch (err) {
      setError(errorMessage(err, 'Could not send your request. Please try again.'));
    } finally {
      setSending(false);
    }
  }

  const status = refund ? refundService.refundStatusLabel(refund.status) : null;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="arrow-undo-outline" size={18} color={Colors.primaryDark} />
        <Text style={styles.title}>Refund</Text>
        {status ? <Badge label={status.label} tone={status.tone} /> : null}
      </View>

      {refund ? (
        <>
          <Text style={styles.text}>
            {refund.amount != null ? `${formatCurrency(refund.amount)}. ` : ''}
            {refund.statusMessage}
          </Text>
          {refund.rejectionReason ? <Text style={styles.text}>Reason: {refund.rejectionReason}</Text> : null}
          <Pressable
            onPress={() => router.push({ pathname: '/refunds/[id]', params: { id: String(refund.id) } })}
            accessibilityRole="button"
            style={styles.link}>
            <Text style={styles.linkText}>View refund details</Text>
          </Pressable>
        </>
      ) : eligible ? (
        <>
          <Text style={styles.text}>
            You paid {formatCurrency(maxAmount ?? 0)} online for this seat. You can ask for a refund; SPACZ reviews the request and
            decides the amount.
          </Text>
          <Pressable
            onPress={() => {
              setError(null);
              setAsking(true);
            }}
            accessibilityRole="button"
            style={styles.button}>
            <Text style={styles.buttonText}>Request a refund</Text>
          </Pressable>
        </>
      ) : (
        <Text style={styles.text}>{message ?? 'This booking can’t be refunded.'}</Text>
      )}

      {eligible ? <ConfirmDialog
        visible={asking}
        title="Request a refund?"
        message={`SPACZ reviews your request and decides how much of the ${formatCurrency(maxAmount ?? 0)} is returned. The money goes back to the way you paid.`}
        confirmLabel="Send request"
        cancelLabel="Not now"
        loading={sending}
        confirmDisabled={!reason.trim()}
        error={error}
        onConfirm={send}
        onCancel={() => setAsking(false)}>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Why are you asking for a refund?"
          placeholderTextColor={Colors.textMuted}
          maxLength={500}
          multiline
          style={styles.input}
          accessibilityLabel="Refund reason"
        />
      </ConfirmDialog> : null}
    </View>
  );
}

const styles = createStyles(() => ({
  card: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 20,
    padding: 16,
    gap: 10,
    backgroundColor: Colors.background,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
    flex: 1,
  },
  text: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  link: {
    alignSelf: 'flex-start',
    minHeight: 36,
    justifyContent: 'center',
  },
  linkText: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  button: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    ...Typography.button,
    color: Colors.primaryDark,
  },
  input: {
    ...Typography.body,
    minHeight: 84,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Colors.text,
  },
}));
