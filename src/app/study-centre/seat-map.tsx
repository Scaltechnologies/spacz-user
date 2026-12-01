import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SeatLegend } from '@/components/booking/SeatLegend';
import { SeatMap } from '@/components/booking/SeatMap';
import { ScreenContainer } from '@/components/common/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useSeatMap } from '@/hooks/useBooking';
import * as bookingService from '@/services/booking.service';
import { MAX_SEATS, useBookingStore } from '@/store/bookingStore';
import { Seat } from '@/types/booking';
import { formatDayAndDate } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';

const ZOOM_LEVELS = [28, 36, 44, 56];

export default function SeatMapScreen() {
  const studyCentreId = useBookingStore((state) => state.studyCentreId);
  const studyCentreName = useBookingStore((state) => state.studyCentreName);
  const validFrom = useBookingStore((state) => state.validFrom);
  const plan = useBookingStore((state) => state.plan);
  const units = useBookingStore((state) => state.units);
  const seatCount = useBookingStore((state) => state.seatCount);
  const setSeatCount = useBookingStore((state) => state.setSeatCount);
  const selectedSeats = useBookingStore((state) => state.selectedSeats);
  const toggleSeat = useBookingStore((state) => state.toggleSeat);
  const removeSeats = useBookingStore((state) => state.removeSeats);
  const insets = useSafeAreaInsets();
  const [hint, setHint] = useState<string | null>(null);
  const selectedIds = useMemo(() => selectedSeats.map((seat) => seat.id), [selectedSeats]);

  const period = useMemo(
    () => (validFrom ? bookingService.getBookingPeriod(validFrom, plan, units) : null),
    [validFrom, plan, units]
  );
  const { floors, isLoading, error, refresh } = useSeatMap(
    studyCentreId,
    period?.startDate ?? null,
    period?.endDate ?? null,
    selectedIds
  );
  const [floorIndex, setFloorIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const firstFocus = useRef(true);

  // Coming back from checkout: re-read availability, since seats may have been taken meanwhile.
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refresh();
    }, [refresh])
  );

  // If a chosen seat is no longer free for these dates, drop it rather than send a doomed request.
  useEffect(() => {
    if (selectedIds.length === 0 || isLoading) return;
    const stillFree = new Set<string>();
    floors.forEach((floor) =>
      floor.blocks.forEach((block) =>
        block.cells.forEach((cell) => {
          if (cell.seat?.status === 'SELECTED') stillFree.add(cell.seat.id);
        })
      )
    );
    const gone = selectedIds.filter((id) => !stillFree.has(id));
    if (gone.length) {
      removeSeats(gone);
      const message = gone.length === 1 ? 'A seat you picked was just taken. Please pick another.' : 'Some seats you picked were just taken. Please pick others.';
      Promise.resolve().then(() => setHint(message));
    }
  }, [floors, isLoading, selectedIds, removeSeats]);

  if (!studyCentreId || !period) {
    return (
      <ScreenContainer title="Choose a seat" showBackButton>
        <ErrorMessage message="Choose your dates first." onRetry={() => router.back()} />
      </ScreenContainer>
    );
  }

  const floor = floors[Math.min(floorIndex, Math.max(0, floors.length - 1))];
  const cellSize = ZOOM_LEVELS[zoom];
  const hasFacing = floors.some((f) => f.blocks.some((b) => b.cells.some((c) => c.seat?.facing && c.seat.facing !== 'CENTER')));
  const hasAc = floors.some((f) => f.blocks.some((b) => b.fixtures.length > 0));
  const freeSeats = floors.reduce(
    (sum, f) => sum + f.blocks.reduce((s, b) => s + b.cells.filter((c) => c.seat && (c.seat.status === 'AVAILABLE' || c.seat.status === 'SELECTED')).length, 0),
    0
  );
  const priceOf = (seat: { pricePerDay: number; pricePerMonth: number | null }) =>
    plan === 'MONTHLY' && seat.pricePerMonth != null ? seat.pricePerMonth : seat.pricePerDay;
  const priceUnit = plan === 'MONTHLY' ? 'month' : 'day';
  // Indicative only (list prices); the server computes the real total, with offers, fees and taxes, at checkout.
  const selectedPrice = selectedSeats.reduce((sum, seat) => sum + priceOf(seat), 0);
  const notEnoughSeats = !isLoading && floors.length > 0 && freeSeats < seatCount;
  const remaining = seatCount - selectedSeats.length;
  const ready = selectedSeats.length === seatCount && !notEnoughSeats;

  function handleSeatPress(seat: Seat) {
    if (seat.status !== 'AVAILABLE' && seat.status !== 'SELECTED') return;
    const added = toggleSeat({
      id: seat.id,
      label: seat.label,
      blockId: seat.blockId,
      blockName: seat.blockName,
      floorName: seat.floorName,
      pricePerDay: seat.pricePerDay,
      pricePerMonth: seat.pricePerMonth,
    });
    setHint(added ? null : `You have picked ${seatCount} seat${seatCount === 1 ? '' : 's'}. Tap a picked seat to swap it, or increase the number of seats.`);
  }

  function changeCount(next: number) {
    setHint(null);
    setSeatCount(next);
  }

  return (
    <ScreenContainer title={studyCentreName ?? 'Choose a seat'} showBackButton contentStyle={styles.screen}>
      <Pressable style={styles.summary} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Change dates or plan">
        <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
        <View style={styles.summaryText}>
          <Text style={styles.summaryDates} numberOfLines={1}>
            {formatDayAndDate(period.startDate)} → {formatDayAndDate(period.endDate)}
          </Text>
          <Text style={styles.summaryPlan}>
            {plan === 'MONTHLY' ? 'Monthly' : 'Daily'} plan · {bookingService.formatPlan(plan, units)}
          </Text>
        </View>
        <Text style={styles.change}>Change</Text>
      </Pressable>

      <View style={styles.countRow}>
        <View style={styles.countText}>
          <Text style={styles.countTitle}>Number of seats</Text>
          <Text style={styles.countSub}>For you and your friends · up to {MAX_SEATS}</Text>
        </View>
        <View style={styles.stepper}>
          <Pressable
            onPress={() => changeCount(seatCount - 1)}
            disabled={seatCount <= 1}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Fewer seats"
            style={[styles.stepButton, seatCount <= 1 && styles.zoomDisabled]}>
            <Ionicons name="remove" size={18} color={Colors.text} />
          </Pressable>
          <Text style={styles.countValue} accessibilityLabel={`${seatCount} seats`} accessibilityLiveRegion="polite">
            {seatCount}
          </Text>
          <Pressable
            onPress={() => changeCount(seatCount + 1)}
            disabled={seatCount >= MAX_SEATS || (!isLoading && seatCount >= freeSeats)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="More seats"
            style={[styles.stepButton, (seatCount >= MAX_SEATS || (!isLoading && seatCount >= freeSeats)) && styles.zoomDisabled]}>
            <Ionicons name="add" size={18} color={Colors.text} />
          </Pressable>
        </View>
      </View>

      {isLoading && floors.length === 0 ? (
        <Loader />
      ) : error ? (
        <ErrorMessage message={error} onRetry={refresh} />
      ) : floors.length === 0 ? (
        <EmptyState icon="grid-outline" title="No seating layout yet" message="This study center hasn't published its seats." />
      ) : (
        <>
          {floors.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs}>
              {floors.map((item, index) => (
                <Pressable
                  key={item.id}
                  onPress={() => setFloorIndex(index)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: index === floorIndex }}
                  style={[styles.tab, index === floorIndex && styles.tabActive]}>
                  <Text style={[styles.tabLabel, index === floorIndex && styles.tabLabelActive]}>{item.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          <View style={styles.toolbar}>
            <Text style={[styles.freeSeats, notEnoughSeats && styles.freeSeatsWarning]}>
              {notEnoughSeats
                ? `Only ${freeSeats} seat${freeSeats === 1 ? '' : 's'} free for these dates`
                : `${freeSeats} seat${freeSeats === 1 ? '' : 's'} free for these dates`}
            </Text>
            <View style={styles.zoom}>
              <Pressable
                onPress={() => setZoom((value) => Math.max(0, value - 1))}
                disabled={zoom === 0}
                accessibilityRole="button"
                accessibilityLabel="Zoom out"
                style={[styles.zoomButton, zoom === 0 && styles.zoomDisabled]}>
                <Ionicons name="remove" size={18} color={Colors.text} />
              </Pressable>
              <Pressable
                onPress={() => setZoom((value) => Math.min(ZOOM_LEVELS.length - 1, value + 1))}
                disabled={zoom === ZOOM_LEVELS.length - 1}
                accessibilityRole="button"
                accessibilityLabel="Zoom in"
                style={[styles.zoomButton, zoom === ZOOM_LEVELS.length - 1 && styles.zoomDisabled]}>
                <Ionicons name="add" size={18} color={Colors.text} />
              </Pressable>
              <Pressable onPress={refresh} accessibilityRole="button" accessibilityLabel="Refresh availability" style={styles.zoomButton}>
                <Ionicons name="refresh" size={16} color={Colors.text} />
              </Pressable>
            </View>
          </View>

          <ScrollView style={styles.mapArea} contentContainerStyle={styles.mapContent} showsVerticalScrollIndicator={false}>
            <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.mapHorizontal}>
              <View style={styles.blocks}>
                {floor.blocks.map((block) => (
                  <View key={block.id} style={styles.block}>
                    <Text style={styles.blockName}>{block.name}</Text>
                    <SeatMap block={block} cellSize={cellSize} onSeatPress={handleSeatPress} />
                  </View>
                ))}
              </View>
            </ScrollView>
            <View style={styles.legend}>
              <SeatLegend showFacing={hasFacing} showAc={hasAc} />
            </View>
          </ScrollView>
        </>
      )}

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.sm) + Spacing.xs }]}>
        <View style={styles.footerText}>
          {hint ? (
            <Text style={styles.hint} accessibilityRole="alert">
              {hint}
            </Text>
          ) : null}
          {selectedSeats.length > 0 ? (
            <>
              <Text style={styles.selection} numberOfLines={1}>
                {selectedSeats.length === 1 ? 'Seat' : 'Seats'} {selectedSeats.map((seat) => seat.label).join(', ')}
              </Text>
              <Text style={styles.selectionSub} numberOfLines={2}>
                {selectedSeats.length === 1
                  ? [selectedSeats[0].floorName, selectedSeats[0].blockName, `${formatCurrency(selectedPrice)}/${priceUnit}`]
                      .filter(Boolean)
                      .join(' · ')
                  : `${selectedSeats.length} of ${seatCount} picked · ${formatCurrency(selectedPrice)}/${priceUnit} in total`}
                {remaining > 0 ? ` · pick ${remaining} more` : ''}
              </Text>
            </>
          ) : (
            <Text style={styles.selectionSub}>
              {notEnoughSeats
                ? 'Not enough free seats for these dates. Choose fewer seats or other dates.'
                : seatCount === 1
                  ? 'Tap an available seat to select it'
                  : `Tap ${seatCount} available seats, one for each person`}
            </Text>
          )}
        </View>
        <Button
          label="Review & pay"
          onPress={() => router.push('/study-centre/checkout')}
          disabled={!ready}
          icon={null}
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
  summary: {
    marginHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
  },
  summaryText: {
    flex: 1,
  },
  summaryDates: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  summaryPlan: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  change: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  tabsScroll: {
    flexGrow: 0,
    marginTop: Spacing.sm,
  },
  tabs: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.xs,
  },
  tab: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
  },
  tabActive: {
    backgroundColor: Colors.text,
  },
  tabLabel: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
  },
  tabLabelActive: {
    color: Colors.white,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    marginTop: Spacing.sm,
  },
  freeSeats: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  freeSeatsWarning: {
    color: Colors.error,
  },
  countRow: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  countText: {
    flex: 1,
  },
  countTitle: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  countSub: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stepButton: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countValue: {
    ...Typography.h3,
    color: Colors.text,
    minWidth: 24,
    textAlign: 'center',
  },
  hint: {
    ...Typography.small,
    color: Colors.warning,
    marginBottom: 2,
  },
  zoom: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  zoomButton: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomDisabled: {
    opacity: 0.35,
  },
  mapArea: {
    flex: 1,
  },
  mapContent: {
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  mapHorizontal: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  blocks: {
    gap: Spacing.lg,
    alignItems: 'center',
  },
  block: {
    gap: Spacing.xs,
    alignItems: 'center',
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  blockName: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  legend: {
    paddingHorizontal: Spacing.md,
  },
  footer: {
    flexShrink: 0,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  footerText: {
    flex: 1,
  },
  selection: {
    ...Typography.h3,
    color: Colors.text,
  },
  selectionSub: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
}));
