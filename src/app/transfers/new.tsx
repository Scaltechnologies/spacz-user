import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FlowHeader, PrimaryCta } from '@/components/booking/FlowParts';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Input } from '@/components/ui/Input';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import * as transferService from '@/services/transfer.service';
import { Booking } from '@/types/booking';
import { BookingTransferInfo, MembershipTransfer, TransferRecipient } from '@/types/transfer';
import { formatDayAndDate } from '@/utils/date';

/**
 * Transfer a booking (seat membership) to another SPACZ user: check their SPACZ ID, confirm, and send the request
 * to the hall. Nothing changes until the hall accepts it.
 */
export default function NewTransferScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [info, setInfo] = useState<BookingTransferInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [spaczId, setSpaczId] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [recipient, setRecipient] = useState<TransferRecipient | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sent, setSent] = useState<MembershipTransfer | null>(null);

  const load = useCallback(async () => {
    if (!bookingId) return;
    setLoadError(null);
    try {
      const [nextBooking, nextInfo] = await Promise.all([
        bookingService.getBookingById(bookingId),
        transferService.getBookingTransferInfo(bookingId),
      ]);
      setBooking(nextBooking);
      setInfo(nextInfo);
    } catch (err) {
      setLoadError(errorMessage(err, 'Could not load this booking'));
    }
  }, [bookingId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function verify() {
    if (!booking) return;
    setRecipient(null);
    if (!transferService.looksLikeSpaczId(spaczId)) {
      setInputError('A SPACZ ID is SPZ followed by 7 letters or numbers, e.g. SPZ4K7QX2M.');
      return;
    }
    setInputError(null);
    setVerifying(true);
    try {
      setRecipient(await transferService.validateRecipient(booking.id, spaczId));
    } catch (err) {
      setInputError(errorMessage(err, 'Could not check this SPACZ ID'));
    } finally {
      setVerifying(false);
    }
  }

  async function submit() {
    if (!booking || !recipient) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      setSent(await transferService.requestTransfer(booking.id, recipient.spaczId));
      setConfirming(false);
    } catch (err) {
      setSubmitError(errorMessage(err, 'Could not send the transfer request'));
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Transfer membership" />
        <ErrorMessage message={loadError} onRetry={load} />
      </SafeAreaView>
    );
  }
  if (!booking || !info) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Transfer membership" />
        <View style={styles.content}>
          <ListSkeleton count={2} />
        </View>
      </SafeAreaView>
    );
  }

  const seat = booking.group?.seats.find((s) => s.bookingId === booking.id)?.seatNumber ?? booking.seatNumbers[0];

  if (sent) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Transfer membership" subtitle={`#${booking.reference}`} />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.doneHalo}>
            <Ionicons name="paper-plane" size={34} color={Colors.primaryDark} />
          </View>
          <Text style={styles.doneTitle}>Request sent to {booking.studyCentreName}</Text>
          <Text style={styles.doneText}>
            Seat {seat} will move to {sent.recipientName} ({sent.recipientSpaczId}) once the hall accepts. Until then it
            stays yours, and you can withdraw the request.
          </Text>
          <View style={styles.card}>
            <Row label="Request" value={sent.reference} />
            <Row label="Recipient" value={`${sent.recipientName} · ${sent.recipientSpaczId}`} />
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Status</Text>
              <Badge label={transferService.TRANSFER_STATUS_LABEL[sent.status]} tone={transferService.TRANSFER_STATUS_TONE[sent.status]} />
            </View>
          </View>
          <PrimaryCta label="View my transfer requests" onPress={() => router.replace('/transfers')} />
          <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.link}>
            <Text style={styles.linkText}>Back to booking</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlowHeader title="Transfer membership" subtitle={`#${booking.reference}`} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{booking.studyCentreName}</Text>
          <Row label="Seat" value={seat} />
          <Row label="Membership" value={`${booking.plan === 'MONTHLY' ? 'Monthly' : 'Daily'} · ${bookingService.formatBookingDuration(booking)}`} />
          <Row label="Starts" value={formatDayAndDate(booking.validFrom)} />
          <Row label="Expires" value={formatDayAndDate(booking.validTo)} />
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Status</Text>
            <Badge label={booking.status === 'CONFIRMED' ? 'Confirmed' : booking.status} tone={booking.status === 'CONFIRMED' ? 'success' : 'neutral'} />
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Transfer</Text>
            <Badge label={info.eligible ? 'Eligible' : 'Not available'} tone={info.eligible ? 'success' : 'warning'} />
          </View>
        </View>

        {!info.eligible ? (
          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={18} color={Colors.warningText} />
            <Text style={styles.noticeText}>{info.ineligibleReason ?? 'This booking cannot be transferred right now.'}</Text>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Input
                label="Enter Recipient's SPACZ User ID"
                value={spaczId}
                onChangeText={(text) => {
                  setSpaczId(text);
                  setRecipient(null);
                  setInputError(null);
                }}
                placeholder="e.g. SPZ4K7QX2M"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={20}
                error={inputError}
                accessibilityLabel="Recipient's SPACZ User ID"
                onSubmitEditing={verify}
                returnKeyType="search"
              />
              <Text style={styles.hint}>Ask them for it: it is on their SPACZ profile.</Text>
              {recipient ? (
                <View style={styles.verified}>
                  <Ionicons name="checkmark-circle" size={22} color={Colors.success} />
                  <View style={styles.flex}>
                    <Text style={styles.verifiedName}>{recipient.displayName}</Text>
                    <Text style={styles.verifiedId}>{recipient.spaczId} · verified SPACZ user</Text>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={verify}
                  disabled={verifying || !spaczId.trim()}
                  accessibilityRole="button"
                  style={[styles.verifyButton, (verifying || !spaczId.trim()) && styles.disabled]}>
                  <Text style={styles.verifyText}>{verifying ? 'Checking…' : 'Verify recipient'}</Text>
                </Pressable>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Before you transfer</Text>
              <Bullet text={`${booking.studyCentreName} has to accept the transfer. Until then the seat stays yours.`} />
              <Bullet text="Once accepted, the membership belongs to the recipient and you lose access to it." />
              <Bullet text="It can't be used by both of you at the same time." />
              <Bullet text="The seat, dates and what you paid stay the same. Nobody is charged and nothing is refunded." />
            </View>

            <PrimaryCta
              label="Transfer membership"
              icon="swap-horizontal"
              iconPosition="start"
              disabled={!recipient}
              onPress={() => {
                setSubmitError(null);
                setConfirming(true);
              }}
            />
          </>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={confirming}
        title="Transfer this membership?"
        message={
          recipient
            ? `Are you sure you want to transfer this membership to ${recipient.displayName} (${recipient.spaczId})?\n\n` +
              `• It will belong to ${recipient.displayName} after ${booking.studyCentreName} approves.\n` +
              '• You will lose access to it once it is approved.\n' +
              "• It can't be used by both of you at the same time."
            : undefined
        }
        confirmLabel="Confirm Transfer"
        cancelLabel="Cancel"
        loading={submitting}
        error={submitError}
        onConfirm={submit}
        onCancel={() => setConfirming(false)}
      />
    </SafeAreaView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Bullet({ text }: { text: string }) {
  return (
    <View style={styles.bullet}>
      <View style={styles.dot} />
      <Text style={styles.bulletText}>{text}</Text>
    </View>
  );
}

const styles = createStyles(() => ({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { gap: 14, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  flex: { flex: 1 },
  card: { borderWidth: 1, borderColor: Colors.border, borderRadius: 20, padding: 16, gap: 10, backgroundColor: Colors.background },
  cardTitle: { ...Typography.bodyBold, color: Colors.primaryDark },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  rowLabel: { ...Typography.caption, color: Colors.textSecondary },
  rowValue: { ...Typography.captionBold, color: Colors.text, flexShrink: 1, textAlign: 'right' },
  hint: { ...Typography.small, color: Colors.textSecondary, marginTop: -4 },
  verifyButton: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.brandDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyText: { ...Typography.button, color: Colors.primaryDark },
  disabled: { opacity: 0.5 },
  verified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.successLight,
  },
  verifiedName: { ...Typography.bodyBold, color: Colors.text },
  verifiedId: { ...Typography.small, color: Colors.successText },
  notice: {
    flexDirection: 'row',
    gap: Spacing.xs,
    padding: 14,
    borderRadius: 16,
    backgroundColor: Colors.warningLight,
  },
  noticeText: { ...Typography.caption, color: Colors.text, flex: 1 },
  bullet: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.primaryDark, marginTop: 7 },
  bulletText: { ...Typography.caption, color: Colors.text, flex: 1 },
  doneHalo: {
    alignSelf: 'center',
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: Colors.tile,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  doneTitle: { ...Typography.display, color: Colors.primaryDark, textAlign: 'center' },
  doneText: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center' },
  link: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  linkText: { ...Typography.captionBold, color: Colors.primaryDark },
}));
