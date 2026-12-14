import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingCard } from '@/components/booking/BookingCard';
import { FlowHeader, PrimaryCta } from '@/components/booking/FlowParts';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Typography } from '@/constants/typography';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import { AsyncStatus } from '@/types/common';
import { Booking } from '@/types/booking';
import { todayIso } from '@/utils/date';
import { createStyles } from '@/constants/theme';

type StatusFilter = 'All' | 'Active' | 'Past';
const FILTERS: StatusFilter[] = ['All', 'Active', 'Past'];

export default function MyBookingsScreen() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');

  const load = useCallback(async (silent = false) => {
    if (!silent) setStatus((current) => (current === 'success' ? current : 'loading'));
    setError(null);
    try {
      setBookings(await bookingService.getMyBookings());
      setStatus('success');
    } catch (err) {
      setError(errorMessage(err, 'Failed to load bookings'));
      setStatus('error');
    }
  }, []);

  // Reload on focus so a booking paid or cancelled elsewhere shows its new status.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function onRefresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  const today = todayIso();
  const filtered = bookings.filter((booking) => {
    const isActive = bookingService.isActiveBooking(booking, today);
    if (statusFilter === 'Active') return isActive;
    if (statusFilter === 'Past') return !isActive;
    return true;
  });

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlowHeader
        title="My bookings"
        subtitle={status === 'success' ? `${bookings.length} booking${bookings.length === 1 ? '' : 's'}` : null}
        right={
          <Pressable
            onPress={() => router.push('/transfers')}
            accessibilityRole="button"
            accessibilityLabel="My transfer requests"
            hitSlop={6}
            style={styles.transfersLink}>
            <Ionicons name="swap-horizontal" size={16} color={Colors.primaryDark} />
            <Text style={styles.transfersText}>Transfers</Text>
          </Pressable>
        }
      />
      <View style={styles.tabs} accessibilityRole="tablist">
        {FILTERS.map((option) => {
          const on = option === statusFilter;
          return (
            <Pressable
              key={option}
              onPress={() => setStatusFilter(option)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.tab, on && styles.tabOn]}>
              <Text style={[styles.tabLabel, on && styles.tabLabelOn]}>{option}</Text>
            </Pressable>
          );
        })}
      </View>

      {status === 'loading' || status === 'idle' ? <ListSkeleton count={4} /> : null}
      {status === 'error' ? <ErrorMessage message={error ?? 'Something went wrong'} onRetry={() => load()} /> : null}
      {status === 'success' ? (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                icon="calendar-outline"
                title={statusFilter === 'All' ? 'No bookings yet' : `No ${statusFilter.toLowerCase()} bookings`}
                message="Find a study center near you and book your seat in a minute."
              />
              {statusFilter === 'All' ? (
                <PrimaryCta label="Find a study hall" onPress={() => router.push('/study-centre')} />
              ) : null}
            </View>
          }
          renderItem={({ item }) => (
            <BookingCard booking={item} onPress={() => router.push({ pathname: '/bookings/[id]', params: { id: item.id } })} />
          )}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = createStyles(() => ({
  transfersLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: Colors.tile,
  },
  transfersText: {
    ...Typography.captionBold,
    color: Colors.primaryDark,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  tabs: {
    marginTop: 12,
    marginHorizontal: 20,
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: 14,
    backgroundColor: Colors.field,
  },
  tab: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabOn: {
    backgroundColor: Colors.background,
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  tabLabel: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
  },
  tabLabelOn: {
    color: Colors.primaryDark,
  },
  list: {
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    flexGrow: 1,
  },
  empty: {
    gap: 16,
  },
}));
