import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';

import { BookingCard } from '@/components/booking/BookingCard';
import { ScreenContainer } from '@/components/common/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { Spacing } from '@/constants/spacing';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import { AsyncStatus } from '@/types/common';
import { Booking } from '@/types/booking';
import { todayIso } from '@/utils/date';
import { createStyles } from '@/constants/theme';

type StatusFilter = 'All' | 'Active' | 'Past';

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
    <ScreenContainer title="My Bookings" showBackButton>
      <SegmentedTabs<StatusFilter> options={['All', 'Active', 'Past']} selected={statusFilter} onSelect={setStatusFilter} />

      {status === 'loading' || status === 'idle' ? <ListSkeleton count={4} /> : null}
      {status === 'error' ? <ErrorMessage message={error ?? 'Something went wrong'} onRetry={() => load()} /> : null}
      {status === 'success' ? (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <>
              <EmptyState
                icon="calendar-outline"
                title={statusFilter === 'All' ? 'No bookings yet' : `No ${statusFilter.toLowerCase()} bookings`}
                message="Find a study center near you and book your seat in a minute."
              />
              {statusFilter === 'All' ? (
                <Button label="Find a study center" onPress={() => router.push('/(tabs)/study-centre')} />
              ) : null}
            </>
          }
          renderItem={({ item }) => (
            <BookingCard booking={item} onPress={() => router.push({ pathname: '/bookings/[id]', params: { id: item.id } })} />
          )}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = createStyles(() => ({
  list: {
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingBottom: Spacing.xl,
    flexGrow: 1,
  },
}));
