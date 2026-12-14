import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FlowHeader } from '@/components/booking/FlowParts';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';
import { errorMessage } from '@/services/api';
import * as transferService from '@/services/transfer.service';
import { MembershipTransfer } from '@/types/transfer';
import { formatDateTime, formatDayAndDate } from '@/utils/date';

/** The membership transfer requests the student made, with their status, newest first. */
export default function MyTransfersScreen() {
  const [items, setItems] = useState<MembershipTransfer[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState<MembershipTransfer | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setItems(await transferService.getMyTransfers());
    } catch (err) {
      setLoadError(errorMessage(err, 'Could not load your transfer requests'));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function confirmCancel() {
    if (!cancelling) return;
    setBusy(true);
    setCancelError(null);
    try {
      await transferService.cancelTransfer(cancelling.id);
      setCancelling(null);
      await load();
    } catch (err) {
      setCancelError(errorMessage(err, 'Could not cancel the request'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlowHeader title="Transfer requests" subtitle="Seats you asked to hand to someone else" />
      {loadError ? (
        <ErrorMessage message={loadError} onRetry={load} />
      ) : !items ? (
        <View style={styles.content}>
          <ListSkeleton count={3} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(t) => t.id}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <EmptyState
              icon="swap-horizontal-outline"
              title="No transfer requests"
              message="To give a confirmed booking to another SPACZ user, open it from My bookings and choose Transfer membership."
            />
          }
          renderItem={({ item }) => (
            <TransferCard
              transfer={item}
              onCancel={() => {
                setCancelError(null);
                setCancelling(item);
              }}
            />
          )}
        />
      )}

      <ConfirmDialog
        visible={!!cancelling}
        title="Cancel this transfer request?"
        message={cancelling ? `Seat ${cancelling.seatNumber} at ${cancelling.studyCentreName} stays yours and ${cancelling.recipientName} won't receive it.` : undefined}
        confirmLabel="Cancel request"
        cancelLabel="Keep request"
        destructive
        loading={busy}
        error={cancelError}
        onConfirm={confirmCancel}
        onCancel={() => setCancelling(null)}
      />
    </SafeAreaView>
  );
}

function TransferCard({ transfer: t, onCancel }: { transfer: MembershipTransfer; onCancel: () => void }) {
  const open = t.status !== 'APPROVED';
  return (
    <Pressable
      onPress={open ? () => router.push({ pathname: '/bookings/[id]', params: { id: t.bookingId } }) : undefined}
      disabled={!open}
      accessibilityRole={open ? 'button' : undefined}
      style={styles.card}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text style={styles.hall} numberOfLines={1}>{t.studyCentreName}</Text>
          <Text style={styles.muted}>Seat {t.seatNumber} · #{t.bookingReference}</Text>
        </View>
        <Badge label={transferService.TRANSFER_STATUS_LABEL[t.status]} tone={transferService.TRANSFER_STATUS_TONE[t.status]} />
      </View>
      <View style={styles.recipient}>
        <Ionicons name="arrow-forward-circle-outline" size={18} color={Colors.primaryDark} />
        <Text style={styles.recipientText}>
          To <Text style={styles.bold}>{t.recipientName}</Text> · {t.recipientSpaczId}
        </Text>
      </View>
      <Text style={styles.muted}>
        {formatDayAndDate(t.validFrom)} → {formatDayAndDate(t.validTo)} · requested {formatDateTime(t.requestedAt)}
      </Text>
      {t.status === 'PENDING' ? (
        <View style={styles.footer}>
          <Text style={styles.note}>Waiting for the hall to accept. The seat is still yours.</Text>
          <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={6}>
            <Text style={styles.cancel}>Cancel request</Text>
          </Pressable>
        </View>
      ) : null}
      {t.status === 'APPROVED' ? (
        <Text style={styles.note}>
          Transferred{t.reviewedAt ? ` on ${formatDateTime(t.reviewedAt)}` : ''}. The membership now belongs to {t.recipientName} and no
          longer appears in your bookings.
        </Text>
      ) : null}
      {t.status === 'REJECTED' ? (
        <Text style={styles.note}>
          The hall did not approve this transfer. The seat is still yours.
          {t.rejectionReason ? `\nReason: ${t.rejectionReason}` : ''}
        </Text>
      ) : null}
      {t.status === 'CANCELLED' ? <Text style={styles.note}>You withdrew this request.</Text> : null}
    </Pressable>
  );
}

const styles = createStyles(() => ({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, flexGrow: 1 },
  flex: { flex: 1 },
  card: { borderWidth: 1, borderColor: Colors.border, borderRadius: 20, padding: 16, gap: 8, backgroundColor: Colors.background },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  hall: { ...Typography.bodyBold, color: Colors.primaryDark },
  muted: { ...Typography.small, color: Colors.textSecondary },
  recipient: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  recipientText: { ...Typography.caption, color: Colors.text, flex: 1 },
  bold: { ...Typography.captionBold },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  note: { ...Typography.caption, color: Colors.textSecondary, flex: 1 },
  cancel: { ...Typography.captionBold, color: Colors.error },
}));
