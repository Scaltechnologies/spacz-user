import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FlowHeader, PrimaryCta } from '@/components/booking/FlowParts';
import { Badge } from '@/components/ui/Badge';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Skeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { errorMessage } from '@/services/api';
import * as refundService from '@/services/refund.service';
import { Refund } from '@/types/refund';
import { formatDateTime, formatDayAndDate } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';

/** One refund: how much, where it stands, why, and every step with its time. */
export default function RefundDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [refund, setRefund] = useState<Refund | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      setRefund(await refundService.getRefund(id));
    } catch (err) {
      setError(errorMessage(err, 'Could not load this refund'));
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const status = refund ? refundService.refundStatusLabel(refund.status) : null;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlowHeader title="Refund details" subtitle={refund ? refund.refundReference : undefined} />
      {error && !refund ? <ErrorMessage message={error} onRetry={load} /> : null}
      {!refund && !error ? (
        <View style={styles.content}>
          <Skeleton height={140} radius={20} />
          <Skeleton height={220} radius={20} />
        </View>
      ) : null}
      {refund && status ? (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }>
          <View style={styles.card}>
            <View style={styles.head}>
              <Text style={styles.amount}>{refund.amount == null ? 'Amount in review' : formatCurrency(refund.amount)}</Text>
              <Badge label={status.label} tone={status.tone} />
            </View>
            <Text style={styles.muted}>{refund.statusMessage}</Text>
            {refund.rejectionReason ? <Text style={styles.reason}>Reason: {refund.rejectionReason}</Text> : null}
          </View>

          <View style={styles.card}>
            <Row label="Booking ID" value={refund.bookingReference} />
            <Row label="Study center" value={refund.studyHallName} />
            <Row label="Seat" value={refund.seatNumber} />
            <Row label="Dates" value={`${formatDayAndDate(refund.startDate)} → ${formatDayAndDate(refund.endDate)}`} />
            <Row label="You paid" value={formatCurrency(refund.paidAmount)} />
            {refund.reason ? <Row label="Reason" value={refund.reason} /> : null}
            {refund.cancelledAt ? <Row label="Cancelled" value={formatDateTime(refund.cancelledAt)} /> : null}
            {refund.gatewayRefundId ? <Row label="Bank reference" value={refund.gatewayRefundId} /> : null}
          </View>

          {refund.history.length ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Refund history</Text>
              {refund.history.map((step, index) => {
                const { label, tone } = refundService.refundStatusLabel(step.status);
                const color = { success: Colors.success, error: Colors.error, warning: Colors.warning, primary: Colors.primary, neutral: Colors.textMuted }[tone];
                return (
                  <View key={`${step.at}-${index}`} style={styles.step}>
                    <Ionicons name={step.status === 'SUCCESSFUL' ? 'checkmark-circle' : 'ellipse'} size={16} color={color} />
                    <Text style={styles.stepLabel}>{label}</Text>
                    <Text style={styles.stepTime}>{formatDateTime(step.at)}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          <PrimaryCta label="View booking" onPress={() => router.push({ pathname: '/bookings/[id]', params: { id: String(refund.bookingId) } })} />
          <Text style={styles.support}>Need help? Contact {Config.supportEmail}</Text>
        </ScrollView>
      ) : null}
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

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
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
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  amount: {
    ...Typography.display,
    fontSize: 22,
    lineHeight: 28,
    color: Colors.primaryDark,
  },
  muted: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  reason: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  rowValue: {
    ...Typography.captionBold,
    color: Colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepLabel: {
    ...Typography.captionBold,
    color: Colors.text,
    flex: 1,
  },
  stepTime: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  support: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
  },
}));
