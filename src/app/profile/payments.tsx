import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';

import { PaymentAttemptBadge } from '@/components/booking/PaymentStatusBadge';
import { ScreenContainer } from '@/components/common/ScreenContainer';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { errorMessage } from '@/services/api';
import * as paymentService from '@/services/payment.service';
import { AsyncStatus } from '@/types/common';
import { Payment, Transaction } from '@/types/payment';
import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { paymentMethodLabel } from '@/utils/paymentState';
import { createStyles } from '@/constants/theme';

type Tab = 'Payments' | 'Refunds';
type Row = { kind: 'payment'; item: Payment } | { kind: 'refund'; item: Transaction };

/** Every payment attempt (any status) and every refund, newest first, straight from the payments API. */
export default function PaymentHistoryScreen() {
  const [tab, setTab] = useState<Tab>('Payments');
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [last, setLast] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPage = useCallback(
    async (which: Tab, pageNumber: number) => {
      if (which === 'Payments') {
        const body = await paymentService.getPaymentHistory(pageNumber);
        return { rows: body.content.map<Row>((item) => ({ kind: 'payment', item })), last: body.last };
      }
      const body = await paymentService.getTransactions({ page: pageNumber, type: 'REFUND' });
      return { rows: body.content.map<Row>((item) => ({ kind: 'refund', item })), last: body.last };
    },
    []
  );

  // Refunds are temporarily disabled: the Refunds tab shows "Coming soon" and makes no refund request.
  const refundsUnavailable = tab === 'Refunds' && !Config.features.refunds;

  const load = useCallback(
    async (which: Tab) => {
      if (which === 'Refunds' && !Config.features.refunds) {
        setRows([]);
        setStatus('success');
        return;
      }
      setStatus('loading');
      setError(null);
      try {
        const first = await fetchPage(which, 0);
        setRows(first.rows);
        setPage(0);
        setLast(first.last);
        setStatus('success');
      } catch (err) {
        setError(errorMessage(err, 'Could not load your payments'));
        setStatus('error');
      }
    },
    [fetchPage]
  );

  useFocusEffect(
    useCallback(() => {
      load(tab);
    }, [load, tab])
  );

  async function loadMore() {
    if (last || loadingMore || status !== 'success') return;
    setLoadingMore(true);
    try {
      const next = await fetchPage(tab, page + 1);
      setRows((current) => [...current, ...next.rows]);
      setPage(page + 1);
      setLast(next.last);
    } catch {
      // retried on the next scroll
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <ScreenContainer title="Payments & refunds" showBackButton>
      <SegmentedTabs<Tab> options={['Payments', 'Refunds']} selected={tab} onSelect={setTab} />
      {refundsUnavailable ? (
        <EmptyState icon="time-outline" title="Refunds: coming soon" message={Config.refundsUnavailableMessage} />
      ) : null}
      {!refundsUnavailable && (status === 'loading' || status === 'idle') ? <ListSkeleton count={4} /> : null}
      {!refundsUnavailable && status === 'error' ? <ErrorMessage message={error ?? 'Something went wrong'} onRetry={() => load(tab)} /> : null}
      {!refundsUnavailable && status === 'success' ? (
        <FlatList
          data={rows}
          keyExtractor={(row) => `${row.kind}-${row.kind === 'payment' ? row.item.paymentId : row.item.id}`}
          contentContainerStyle={styles.list}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load(tab);
                setRefreshing(false);
              }}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon={tab === 'Payments' ? 'card-outline' : 'arrow-undo-outline'}
              title={tab === 'Payments' ? 'No payments yet' : 'No refunds'}
              message={
                tab === 'Payments'
                  ? 'Payments for your bookings will be listed here.'
                  : 'If a payment is ever refunded, it will be listed here with its reference.'
              }
            />
          }
          ListFooterComponent={loadingMore ? <ActivityIndicator color={Colors.primary} /> : undefined}
          renderItem={({ item: row }) =>
            row.kind === 'payment' ? <PaymentRow payment={row.item} /> : <RefundRow refund={row.item} />
          }
        />
      ) : null}
    </ScreenContainer>
  );
}

function PaymentRow({ payment }: { payment: Payment }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/bookings/[id]', params: { id: String(payment.bookingId) } })}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.icon}>
        <Ionicons
          name={payment.paymentMethod === 'PAY_AT_HALL' ? 'storefront-outline' : 'card-outline'}
          size={20}
          color={Colors.primary}
        />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>Booking {payment.bookingReference}</Text>
        <Text style={styles.meta}>
          {paymentMethodLabel(payment.paymentMethod)} · Ref #{payment.paymentId}
          {payment.attemptNumber > 1 ? ` · attempt ${payment.attemptNumber}` : ''}
        </Text>
        {payment.confirmedAt ? <Text style={styles.meta}>Paid on {formatDateTime(payment.confirmedAt)}</Text> : null}
        {payment.failureReason ? <Text style={styles.failure}>{payment.failureReason}</Text> : null}
      </View>
      <View style={styles.right}>
        <Text style={styles.amount}>{formatCurrency(payment.amount)}</Text>
        <PaymentAttemptBadge status={payment.status} />
      </View>
    </Pressable>
  );
}

function RefundRow({ refund }: { refund: Transaction }) {
  return (
    <Pressable
      onPress={() =>
        refund.bookingId != null
          ? router.push({ pathname: '/bookings/[id]', params: { id: String(refund.bookingId) } })
          : undefined
      }
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.icon}>
        <Ionicons name="arrow-undo-outline" size={20} color={Colors.primary} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>Refund for {refund.bookingReference ?? 'booking'}</Text>
        <Text style={styles.meta}>Ref {refund.transactionReference}</Text>
        {refund.gatewayRefundId ? <Text style={styles.meta}>Bank ref {refund.gatewayRefundId}</Text> : null}
        <Text style={styles.meta}>{formatDateTime(refund.completedAt ?? refund.occurredAt)}</Text>
      </View>
      <View style={styles.right}>
        <Text style={styles.amount}>{formatCurrency(refund.amount)}</Text>
        <Badge label={refund.status === 'PENDING' ? 'In progress' : 'Refunded'} tone={refund.status === 'PENDING' ? 'warning' : 'primary'} />
      </View>
    </Pressable>
  );
}

const styles = createStyles(() => ({
  list: {
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingBottom: Spacing.xl,
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pressed: {
    opacity: 0.85,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  meta: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  failure: {
    ...Typography.small,
    color: Colors.error,
  },
  right: {
    alignItems: 'flex-end',
    gap: Spacing.xxs,
  },
  amount: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
}));
