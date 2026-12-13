import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, ScrollViewInstance, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingSteps, FlowHeader, PrimaryCta, Stepper, StickyFooter } from '@/components/booking/FlowParts';
import { CalendarPicker } from '@/components/booking/CalendarPicker';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Config } from '@/constants/config';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { errorMessage } from '@/services/api';
import * as bookingService from '@/services/booking.service';
import * as studyCentreService from '@/services/studyCentre.service';
import { useBookingStore } from '@/store/bookingStore';
import { BookingPlan } from '@/types/booking';
import { StudyCentre } from '@/types/studyCentre';
import { addDays, daysBetweenInclusive, formatDayAndDate, formatMonthYear, todayIso } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';

const DAY_WIDTH = 52;
const DAY_GAP = 8;
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function weekdayOf(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export default function SelectDateScreen() {
  const studyCentreId = useBookingStore((state) => state.studyCentreId);
  const storedFrom = useBookingStore((state) => state.validFrom);
  const storedPlan = useBookingStore((state) => state.plan);
  const storedUnits = useBookingStore((state) => state.units);
  const setSchedule = useBookingStore((state) => state.setSchedule);

  const today = todayIso();
  const maxDate = addDays(today, Config.booking.maxAdvanceDays);
  const [validFrom, setValidFrom] = useState<string | null>(storedFrom && storedFrom >= today ? storedFrom : today);
  const [plan, setPlan] = useState<BookingPlan>(storedPlan);
  const [units, setUnits] = useState(storedUnits);
  const [hall, setHall] = useState<StudyCentre | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const stripRef = useRef<ScrollViewInstance>(null);

  /** Every bookable start day, today … today + maxAdvanceDays. */
  const days = useMemo(
    () => Array.from({ length: daysBetweenInclusive(today, maxDate) }, (_, index) => addDays(today, index)),
    [today, maxDate]
  );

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

  // Bring the selected day into view (also after picking it in the full calendar).
  useEffect(() => {
    if (!validFrom || !hall) return;
    const index = days.indexOf(validFrom);
    if (index < 0) return;
    const timer = setTimeout(
      () => stripRef.current?.scrollTo({ x: Math.max(0, index * (DAY_WIDTH + DAY_GAP) - 40), animated: true }),
      50
    );
    return () => clearTimeout(timer);
  }, [validFrom, days, hall]);

  if (!studyCentreId) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Plan and dates" />
        <ErrorMessage message="Choose a study center first." onRetry={() => router.replace('/study-centre')} />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Plan and dates" />
        <ErrorMessage message={error} onRetry={() => router.back()} />
      </SafeAreaView>
    );
  }
  if (!hall) return <Loader fullScreen />;

  const monthly = plan === 'MONTHLY';
  const period = validFrom ? bookingService.getBookingPeriod(validFrom, plan, units) : null;
  const maxUnits = monthly ? bookingService.MAX_MONTHS : bookingService.MAX_DAYS;
  const planValid = plan === 'DAILY' || hall.pricePerMonth != null;
  const unitsValid = Number.isInteger(units) && units >= 1 && units <= maxUnits;
  const dateValid = !!validFrom && validFrom >= today && validFrom <= maxDate;
  const canContinue = planValid && unitsValid && dateValid;
  const problem = !planValid
    ? 'This study center does not offer monthly plans. Choose Daily.'
    : !unitsValid
      ? `Choose between 1 and ${maxUnits} ${monthly ? 'months' : 'days'}.`
      : !validFrom
        ? 'Pick a start date to continue.'
        : !dateValid
          ? 'Past dates cannot be booked. Pick a date from today onwards.'
          : null;
  const unitPrice = monthly ? hall.pricePerMonth : hall.pricePerDay;
  const durationLabel = `${units} ${monthly ? 'month' : 'day'}${units === 1 ? '' : 's'}`;

  function choosePlan(next: BookingPlan) {
    if (next === plan) return;
    if (next === 'MONTHLY' && hall?.pricePerMonth == null) return;
    setPlan(next);
    setUnits(1);
  }

  function pickDate(date: string) {
    setValidFrom(date >= todayIso() && date <= maxDate ? date : null);
  }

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
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlowHeader title="Plan and dates" subtitle={hall.name} />
      <BookingSteps step={1} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.section}>Choose a plan</Text>
        <View style={styles.segment} accessibilityRole="radiogroup">
          <PlanOption
            label="Daily"
            price={`${formatCurrency(hall.pricePerDay)}/day`}
            selected={plan === 'DAILY'}
            onPress={() => choosePlan('DAILY')}
          />
          <PlanOption
            label="Monthly"
            price={hall.pricePerMonth != null ? `${formatCurrency(hall.pricePerMonth)}/month` : 'Not offered'}
            selected={monthly}
            disabled={hall.pricePerMonth == null}
            onPress={() => choosePlan('MONTHLY')}
          />
        </View>

        <View style={styles.dateHead}>
          <Text style={styles.section}>Start date</Text>
          <Pressable
            onPress={() => setCalendarOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Open calendar, ${formatMonthYear(validFrom ?? today)}`}
            hitSlop={8}
            style={styles.monthLink}>
            <Ionicons name="calendar-outline" size={16} color="#1565D8" />
            <Text style={styles.monthLinkText}>{formatMonthYear(validFrom ?? today)}</Text>
            <Ionicons name="chevron-down" size={14} color="#1565D8" />
          </Pressable>
        </View>

        <ScrollView
          ref={stripRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
          style={styles.stripScroll}>
          {days.map((day) => {
            const selected = day === validFrom;
            const label = day === today ? 'Today' : weekdayOf(day);
            return (
              <Pressable
                key={day}
                onPress={() => pickDate(day)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={formatDayAndDate(day)}
                style={[styles.day, selected && styles.daySelected]}>
                <Text style={[styles.dayWeek, selected && styles.dayTextSelected]}>{label}</Text>
                <Text style={[styles.dayNumber, selected && styles.dayTextSelected]}>{Number(day.slice(8))}</Text>
                <View style={[styles.dayDot, selected && styles.dayDotOn]} />
              </Pressable>
            );
          })}
        </ScrollView>
        <Text style={styles.helper}>You can book up to {Config.booking.maxAdvanceDays} days ahead.</Text>

        <Text style={[styles.section, styles.sectionGap]}>How long?</Text>
        <View style={styles.duration}>
          <View style={styles.durationText}>
            <Text style={styles.durationValue}>{durationLabel}</Text>
            <Text style={styles.durationEnds} numberOfLines={1}>
              {period ? `Ends ${formatDayAndDate(period.endDate)}` : 'Pick a start date'}
            </Text>
          </View>
          <Stepper
            value={units}
            onChange={setUnits}
            min={1}
            max={maxUnits}
            lessLabel={`One ${monthly ? 'month' : 'day'} less`}
            moreLabel={`One ${monthly ? 'month' : 'day'} more`}
          />
        </View>

        <View style={styles.summary}>
          <View style={styles.summaryIcon}>
            <Ionicons name="calendar" size={18} color={Colors.white} />
          </View>
          <View style={styles.summaryText}>
            {problem ? (
              <Text style={[styles.summaryDates, styles.summaryProblem]}>{problem}</Text>
            ) : (
              <>
                <Text style={styles.summaryDates} numberOfLines={1}>
                  {formatDayAndDate(period!.startDate)} → {formatDayAndDate(period!.endDate)}
                </Text>
                <Text style={styles.summaryPlan} numberOfLines={1}>
                  {bookingService.formatPlan(plan, units)}
                  {unitPrice != null ? ` · ${formatCurrency(unitPrice * units)} per seat` : ''}
                </Text>
              </>
            )}
          </View>
        </View>
      </ScrollView>

      <StickyFooter>
        <PrimaryCta
          label="Choose seats"
          onPress={handleContinue}
          disabled={!canContinue}
          accessibilityLabel="Continue to seat selection"
        />
      </StickyFooter>

      <Modal visible={calendarOpen} transparent animationType="fade" onRequestClose={() => setCalendarOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setCalendarOpen(false)} accessibilityLabel="Close calendar">
          <Pressable style={styles.calendarCard} onPress={() => undefined}>
            <View style={styles.calendarHead}>
              <Text style={styles.calendarTitle}>Pick a start date</Text>
              <Pressable
                onPress={() => setCalendarOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={8}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </Pressable>
            </View>
            <CalendarPicker
              value={validFrom}
              minDate={today}
              maxDate={maxDate}
              rangeEnd={period?.endDate ?? null}
              onChange={(date) => {
                pickDate(date);
                setCalendarOpen(false);
              }}
            />
            <Text style={styles.helper}>
              Bookings can start from today up to {Config.booking.maxAdvanceDays} days ahead.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function PlanOption({
  label,
  price,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  price: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: !!disabled }}
      accessibilityLabel={`${label}, ${price}`}
      style={[styles.planOption, selected && styles.planOptionOn, disabled && styles.planOptionOff]}>
      <Text style={[styles.planLabel, selected && styles.planLabelOn]}>{label}</Text>
      <Text style={[styles.planPrice, selected && styles.planPriceOn]} numberOfLines={1}>
        {price}
      </Text>
    </Pressable>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
  },
  section: {
    ...Typography.bodyBold,
    fontSize: 15,
    color: Colors.primaryDark,
  },
  sectionGap: {
    marginTop: 24,
  },
  segment: {
    marginTop: 10,
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: 16,
    backgroundColor: Colors.field,
  },
  planOption: {
    flex: 1,
    minHeight: 58,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  planOptionOn: {
    backgroundColor: Colors.background,
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 2,
  },
  planOptionOff: {
    opacity: 0.5,
  },
  planLabel: {
    ...Typography.bodyBold,
    fontSize: 14,
    color: Colors.textSecondary,
  },
  planLabelOn: {
    color: Colors.primaryDark,
  },
  planPrice: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  planPriceOn: {
    color: '#1565D8',
    fontFamily: Typography.captionBold.fontFamily,
    fontWeight: '600',
  },
  dateHead: {
    marginTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  monthLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
  },
  monthLinkText: {
    ...Typography.captionBold,
    color: '#1565D8',
  },
  stripScroll: {
    marginTop: 10,
    marginHorizontal: -20,
  },
  strip: {
    paddingHorizontal: 20,
    gap: DAY_GAP,
  },
  day: {
    width: DAY_WIDTH,
    height: 72,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: Colors.background,
  },
  daySelected: {
    backgroundColor: Colors.brandDeep,
    borderColor: Colors.brandDeep,
  },
  dayWeek: {
    ...Typography.small,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  dayNumber: {
    ...Typography.display,
    fontSize: 18,
    lineHeight: 22,
    color: Colors.primaryDark,
  },
  dayTextSelected: {
    color: Colors.white,
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'transparent',
  },
  dayDotOn: {
    backgroundColor: '#F8C76B',
  },
  helper: {
    ...Typography.small,
    fontSize: 12,
    marginTop: 8,
    color: Colors.textSecondary,
  },
  duration: {
    marginTop: 10,
    minHeight: 64,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  durationText: {
    flex: 1,
    minWidth: 0,
  },
  durationValue: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },
  durationEnds: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  summary: {
    marginTop: 20,
    padding: 14,
    borderRadius: 16,
    backgroundColor: Colors.primaryLight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.brandDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: {
    flex: 1,
    minWidth: 0,
  },
  summaryDates: {
    ...Typography.bodyBold,
    fontSize: 14,
    color: Colors.primaryDark,
  },
  summaryProblem: {
    color: Colors.error,
  },
  summaryPlan: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  calendarCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    padding: 16,
    backgroundColor: Colors.background,
  },
  calendarHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calendarTitle: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },
}));
