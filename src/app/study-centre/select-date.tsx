import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarPicker } from '@/components/booking/CalendarPicker';
import { PlanPicker } from '@/components/booking/PlanPicker';
import { ScreenContainer } from '@/components/common/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import * as studyCentreService from '@/services/studyCentre.service';
import { useBookingStore } from '@/store/bookingStore';
import { BookingPlan } from '@/types/booking';
import { StudyCentre } from '@/types/studyCentre';
import { addDays, formatDayAndDate, todayIso } from '@/utils/date';
import { createStyles } from '@/constants/theme';

export default function SelectDateScreen() {
  const studyCentreId = useBookingStore((state) => state.studyCentreId);
  const storedFrom = useBookingStore((state) => state.validFrom);
  const storedPlan = useBookingStore((state) => state.plan);
  const storedUnits = useBookingStore((state) => state.units);
  const setSchedule = useBookingStore((state) => state.setSchedule);
  const insets = useSafeAreaInsets();

  const today = todayIso();
  const maxDate = addDays(today, Config.booking.maxAdvanceDays);
  const [validFrom, setValidFrom] = useState<string | null>(storedFrom && storedFrom >= today ? storedFrom : null);
  const [plan, setPlan] = useState<BookingPlan>(storedPlan);
  const [units, setUnits] = useState(storedUnits);
  const [hall, setHall] = useState<StudyCentre | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Keep the selections in the booking store as they change, so they survive navigating back and forth.
  useEffect(() => {
    if (studyCentreId) setSchedule(validFrom, plan, units);
  }, [studyCentreId, validFrom, plan, units, setSchedule]);

  useEffect(() => {
    if (!studyCentreId) return;
    studyCentreService
      .getStudyCentreById(studyCentreId)
      .then((result) => {
        setHall(result);
        // A hall without a monthly price can only be booked by the day.
        if (result.pricePerMonth == null) setPlan((current) => (current === 'MONTHLY' ? 'DAILY' : current));
      })
      .catch((err) => setError(errorMessage(err, 'Unable to load the study center.')));
  }, [studyCentreId]);

  if (!studyCentreId) {
    return (
      <ScreenContainer title="Select Date" showBackButton>
        <ErrorMessage message="Choose a study center first." onRetry={() => router.replace('/(tabs)/study-centre')} />
      </ScreenContainer>
    );
  }
  if (error) {
    return (
      <ScreenContainer title="Select Date" showBackButton>
        <ErrorMessage message={error} onRetry={() => router.back()} />
      </ScreenContainer>
    );
  }
  if (!hall) return <Loader fullScreen />;

  const period = validFrom ? bookingService.getBookingPeriod(validFrom, plan, units) : null;
  const maxUnits = plan === 'MONTHLY' ? bookingService.MAX_MONTHS : bookingService.MAX_DAYS;
  const planValid = plan === 'DAILY' || hall.pricePerMonth != null;
  const unitsValid = Number.isInteger(units) && units >= 1 && units <= maxUnits;
  const dateValid = !!validFrom && validFrom >= today && validFrom <= maxDate;
  const canContinue = planValid && unitsValid && dateValid;
  const problem = !planValid
    ? 'This study center does not offer monthly plans. Choose Daily.'
    : !unitsValid
      ? `Choose between 1 and ${maxUnits} ${plan === 'MONTHLY' ? 'months' : 'days'}.`
      : !validFrom
        ? 'Pick a start date to continue'
        : !dateValid
          ? 'Past dates cannot be booked. Pick a date from today onwards.'
          : null;

  function handleContinue() {
    if (!canContinue || !validFrom) return;
    // Today may have changed since the date was picked (e.g. the screen stayed open past midnight).
    if (validFrom < todayIso()) {
      setValidFrom(null);
      return;
    }
    setSchedule(validFrom, plan, units);
    router.push('/study-centre/seat-map');
  }

  return (
    <ScreenContainer title="Choose dates" showBackButton contentStyle={styles.screen}>
      {/* flex: 1 bounds the list to the space above the footer, so Continue is never pushed off-screen. */}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.hall} numberOfLines={1}>
          {hall.name}
        </Text>

        <Text style={styles.section}>Plan</Text>
        <PlanPicker
          plan={plan}
          units={units}
          pricePerDay={hall.pricePerDay}
          pricePerMonth={hall.pricePerMonth}
          onChange={(nextPlan, nextUnits) => {
            setPlan(nextPlan);
            setUnits(nextUnits);
          }}
        />

        <Text style={styles.section}>Start date</Text>
        <View style={styles.calendarCard}>
          <CalendarPicker
            value={validFrom}
            minDate={today}
            maxDate={maxDate}
            rangeEnd={period?.endDate ?? null}
            onChange={(date) => setValidFrom(date >= todayIso() ? date : null)}
          />
        </View>
        <Text style={styles.hint}>
          Bookings can start from today up to {Config.booking.maxAdvanceDays} days ahead. Past dates can’t be booked.
        </Text>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.sm) + Spacing.xs }]}>
        <View style={styles.summary}>
          <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
          <Text style={[styles.summaryText, problem && validFrom ? styles.summaryError : null]} numberOfLines={2}>
            {problem ??
              `${formatDayAndDate(period!.startDate)} → ${formatDayAndDate(period!.endDate)} · ${bookingService.formatPlan(plan, units)}`}
          </Text>
        </View>
        <Button
          label="Continue"
          onPress={handleContinue}
          disabled={!canContinue}
          accessibilityLabel="Continue to seat selection"
          icon={<Ionicons name="arrow-forward" size={18} color={Colors.white} />}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = createStyles(() => ({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  hall: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  section: {
    ...Typography.bodyBold,
    color: Colors.text,
    marginTop: Spacing.sm,
  },
  calendarCard: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    padding: Spacing.sm,
  },
  hint: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  footer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  summaryText: {
    ...Typography.captionBold,
    color: Colors.text,
    flex: 1,
  },
  summaryError: {
    color: Colors.error,
  },
}));
