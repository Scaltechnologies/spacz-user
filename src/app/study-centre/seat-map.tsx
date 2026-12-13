import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingSteps, FlowHeader, PrimaryCta, Stepper, StickyFooter } from '@/components/booking/FlowParts';
import { SeatLegend } from '@/components/booking/SeatLegend';
import { SeatMap } from '@/components/booking/SeatMap';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Loader } from '@/components/ui/Loader';
import { Colors } from '@/constants/colors';
import { Typography } from '@/constants/typography';
import { useSeatMap } from '@/hooks/useBooking';
import * as bookingService from '@/services/booking.service';
import { MAX_SEATS, useBookingStore } from '@/store/bookingStore';
import { LayoutBlock as SeatBlock, Seat } from '@/types/booking';
import { formatDayAndDate } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';

const ZOOM_LEVELS = [28, 40, 48, 58];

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
  const [blockId, setBlockId] = useState<string | null>(null);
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
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <FlowHeader title="Choose seats" />
        <ErrorMessage message="Choose your dates first." onRetry={() => router.back()} />
      </SafeAreaView>
    );
  }

  const floor = floors[Math.min(floorIndex, Math.max(0, floors.length - 1))];
  const cellSize = ZOOM_LEVELS[zoom];
  const hasFacing = floors.some((f) => f.blocks.some((b) => b.cells.some((c) => c.seat?.facing && c.seat.facing !== 'CENTER')));
  const hasAc = floors.some((f) => f.blocks.some((b) => b.fixtures.length > 0));
  const freeIn = (block: SeatBlock) =>
    block.cells.filter((c) => c.seat && (c.seat.status === 'AVAILABLE' || c.seat.status === 'SELECTED')).length;
  const freeSeats = floors.reduce((sum, f) => sum + f.blocks.reduce((s, b) => s + freeIn(b), 0), 0);
  const visibleBlocks = floor ? (blockId && floor.blocks.some((b) => b.id === blockId) ? floor.blocks.filter((b) => b.id === blockId) : floor.blocks) : [];
  const priceOf = (seat: { pricePerDay: number; pricePerMonth: number | null }) =>
    plan === 'MONTHLY' && seat.pricePerMonth != null ? seat.pricePerMonth : seat.pricePerDay;
  const priceUnit = plan === 'MONTHLY' ? 'month' : 'day';
  // Indicative only (list prices); the server computes the real total, with offers, fees and taxes, at checkout.
  const selectedPrice = selectedSeats.reduce((sum, seat) => sum + priceOf(seat), 0);
  const notEnoughSeats = !isLoading && floors.length > 0 && freeSeats < seatCount;
  const remaining = seatCount - selectedSeats.length;
  const ready = selectedSeats.length === seatCount && !notEnoughSeats;
  const maxCount = Math.max(1, Math.min(MAX_SEATS, isLoading ? MAX_SEATS : freeSeats));
  const status = hint
    ? hint
    : notEnoughSeats
      ? 'Not enough free seats for these dates. Choose fewer seats or other dates.'
      : ready
        ? `${seatCount === 1 ? 'Seat' : `All ${seatCount} seats`} picked. Review and pay when ready.`
        : selectedSeats.length === 0
          ? seatCount === 1
            ? 'Tap an available seat to pick it.'
            : `Tap ${seatCount} available seats, one for each person.`
          : `Pick ${remaining} more seat${remaining === 1 ? '' : 's'}.`;
  const statusTone = hint || notEnoughSeats ? styles.statusBad : ready ? styles.statusGood : null;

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
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FlowHeader
        title="Choose seats"
        subtitle={`${plan === 'MONTHLY' ? 'Monthly' : 'Daily'} · ${formatDayAndDate(period.startDate)} → ${formatDayAndDate(period.endDate)}`}
        right={
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Change dates or plan" hitSlop={8} style={styles.change}>
            <Text style={styles.changeText}>Change</Text>
          </Pressable>
        }
      />
      <BookingSteps step={2} />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {studyCentreName ? (
          <Text style={styles.hallName} numberOfLines={1}>
            {studyCentreName}
          </Text>
        ) : null}
        <View style={styles.countRow}>
          <View style={styles.countText}>
            <Text style={styles.countTitle}>Number of seats</Text>
            <Text style={styles.countSub}>For you and friends · up to {MAX_SEATS}</Text>
          </View>
          <Stepper value={seatCount} onChange={changeCount} min={1} max={maxCount} lessLabel="Fewer seats" moreLabel="More seats" showValue />
        </View>

        {isLoading && floors.length === 0 ? (
          <Loader />
        ) : error ? (
          <ErrorMessage message={error} onRetry={refresh} />
        ) : floors.length === 0 || !floor ? (
          <EmptyState icon="grid-outline" title="No seating layout yet" message="This study center hasn't published its seats." />
        ) : (
          <>
            {floors.length > 1 ? (
              <View style={styles.floorTabs} accessibilityRole="tablist">
                {floors.map((item, index) => {
                  const on = index === floorIndex;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setFloorIndex(index);
                        setBlockId(null);
                      }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      style={[styles.floorTab, on && styles.floorTabOn]}>
                      <Text style={[styles.floorTabLabel, on && styles.floorTabLabelOn]} numberOfLines={1}>
                        {item.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {floor.blocks.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
                <BlockChip label="All blocks" selected={!blockId} onPress={() => setBlockId(null)} />
                {floor.blocks.map((block) => {
                  const free = freeIn(block);
                  return (
                    <BlockChip
                      key={block.id}
                      label={`${block.name} · ${free > 0 ? `${free} free` : 'Full'}`}
                      selected={blockId === block.id}
                      full={free === 0}
                      onPress={() => setBlockId(block.id)}
                    />
                  );
                })}
              </ScrollView>
            ) : null}

            <View style={styles.legend}>
              <SeatLegend showFacing={hasFacing} showAc={hasAc} />
            </View>

            <View style={styles.mapCard}>
              <View style={styles.mapTools}>
                <Text style={[styles.freeSeats, notEnoughSeats && styles.statusBad]} numberOfLines={1}>
                  {freeSeats} seat{freeSeats === 1 ? '' : 's'} free for these dates
                </Text>
                <MapButton icon="remove" label="Zoom out" disabled={zoom === 0} onPress={() => setZoom((v) => Math.max(0, v - 1))} />
                <MapButton icon="add" label="Zoom in" disabled={zoom === ZOOM_LEVELS.length - 1} onPress={() => setZoom((v) => Math.min(ZOOM_LEVELS.length - 1, v + 1))} />
                <MapButton icon="refresh" label="Refresh availability" onPress={refresh} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.mapHorizontal}>
                <View style={styles.blocks}>
                  {visibleBlocks.map((block) => (
                    <View key={block.id} style={styles.block}>
                      <Text style={styles.blockName}>{block.name}</Text>
                      <SeatMap block={block} cellSize={cellSize} onSeatPress={handleSeatPress} />
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </>
        )}

        <Text style={[styles.status, statusTone]} accessibilityRole={hint ? 'alert' : undefined} accessibilityLiveRegion="polite">
          {status}
        </Text>
      </ScrollView>

      <StickyFooter>
        <View style={styles.footerRow}>
          <View style={styles.footerText}>
            <Text style={styles.selection} numberOfLines={1}>
              {selectedSeats.length} of {seatCount}
              {selectedSeats.length > 0 ? ` · ${selectedSeats.map((seat) => seat.label).join(', ')}` : ' picked'}
            </Text>
            <Text style={styles.selectionSub} numberOfLines={1}>
              {selectedSeats.length > 0 ? `${formatCurrency(selectedPrice)}/${priceUnit} · final total at checkout` : 'Price shown at checkout'}
            </Text>
          </View>
        </View>
        <PrimaryCta label="Review and pay" onPress={() => router.push('/study-centre/checkout')} disabled={!ready} />
      </StickyFooter>
    </SafeAreaView>
  );
}

function BlockChip({ label, selected, full, onPress }: { label: string; selected: boolean; full?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipLabel, full && styles.chipFull, selected && styles.chipLabelOn]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function MapButton({ icon, label, disabled, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={[styles.mapButton, disabled && styles.mapButtonOff]}>
      <Ionicons name={icon} size={16} color={Colors.primaryDark} />
    </Pressable>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  change: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  changeText: {
    ...Typography.captionBold,
    color: '#1565D8',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
    gap: 14,
  },
  hallName: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
  },
  countRow: {
    minHeight: 72,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  countText: {
    flex: 1,
    minWidth: 0,
  },
  countTitle: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },
  countSub: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  floorTabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  floorTab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    marginBottom: -1,
    paddingHorizontal: 6,
  },
  floorTabOn: {
    borderBottomColor: Colors.brandDeep,
  },
  floorTabLabel: {
    ...Typography.captionBold,
    color: Colors.textSecondary,
  },
  floorTabLabelOn: {
    color: Colors.primaryDark,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
  },
  chipsScroll: {
    flexGrow: 0,
    marginHorizontal: -20,
  },
  chips: {
    paddingHorizontal: 20,
    gap: 8,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  chipOn: {
    backgroundColor: Colors.brandDeep,
    borderColor: Colors.brandDeep,
  },
  chipLabel: {
    ...Typography.captionBold,
    fontSize: 12,
    color: Colors.primaryDark,
  },
  chipFull: {
    color: Colors.textMuted,
  },
  chipLabelOn: {
    color: Colors.white,
  },
  legend: {
    paddingVertical: 2,
  },
  mapCard: {
    borderRadius: 22,
    backgroundColor: Colors.surface,
    paddingVertical: 12,
    gap: 8,
  },
  mapTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  freeSeats: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
    flex: 1,
  },
  mapButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapButtonOff: {
    opacity: 0.4,
  },
  mapHorizontal: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  blocks: {
    gap: 16,
    alignItems: 'center',
  },
  block: {
    gap: 6,
    alignItems: 'center',
    padding: 10,
    borderRadius: 16,
    backgroundColor: Colors.background,
  },
  blockName: {
    ...Typography.captionBold,
    color: Colors.primaryDark,
  },
  status: {
    ...Typography.small,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  statusGood: {
    color: Colors.successText,
  },
  statusBad: {
    color: Colors.error,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  footerText: {
    flex: 1,
    minWidth: 0,
  },
  selection: {
    ...Typography.bodyBold,
    color: Colors.primaryDark,
  },
  selectionSub: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
}));
