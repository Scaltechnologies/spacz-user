import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer } from '@/components/common/ScreenContainer';
import { PriceBreakupCard } from '@/components/booking/PriceBreakupCard';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Spacing } from '@/constants/spacing';
import { useCreateBooking } from '@/hooks/useBooking';
import * as bookingService from '@/services/booking.service';
import { useBookingStore } from '@/store/bookingStore';

export default function PriceBreakupScreen() {
  const selectedSeats = useBookingStore((state) => state.selectedSeats);
  const validFrom = useBookingStore((state) => state.validFrom);
  const durationDays = useBookingStore((state) => state.durationDays);
  const { submit, isSubmitting, error: submitError } = useCreateBooking();

  const seat = selectedSeats[0];
  const quote =
    seat && validFrom
      ? bookingService.estimateQuote(seat, durationDays, bookingService.getBookingPeriod(validFrom, durationDays))
      : null;

  async function handleBookNow() {
    const bookings = await submit();
    if (bookings) {
      router.replace({
        pathname: '/study-centre/confirmation',
        params: { bookingIds: bookings.map((booking) => booking.id).join(',') },
      });
    }
  }

  if (!quote) return <Loader fullScreen />;

  return (
    <ScreenContainer title="Price Break up" showBackButton>
      <View style={styles.content}>
        <PriceBreakupCard seatNumbers={selectedSeats.map((seat) => seat.label)} quote={quote} />
        {submitError ? <ErrorMessage message={submitError} /> : null}
      </View>
      <Button label="Book Now" onPress={handleBookNow} loading={isSubmitting} style={styles.button} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingTop: Spacing.sm,
  },
  button: {
    marginBottom: Spacing.lg,
  },
});
