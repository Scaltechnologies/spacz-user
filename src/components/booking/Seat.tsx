import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Radius } from '@/constants/spacing';
import { Direction, Seat as SeatType, SeatStatus } from '@/types/booking';
import { createStyles } from '@/constants/theme';

interface SeatProps {
  seat: SeatType;
  size: number;
  onPress: (seat: SeatType) => void;
}

const STATUS_LABEL: Record<SeatStatus, string> = {
  AVAILABLE: 'available',
  SELECTED: 'selected',
  OCCUPIED: 'booked or on hold',
  BLOCKED: 'blocked by the hall',
  UNAVAILABLE: 'not in service',
};

/** The seat's facing as a small arrow on its edge (rows are drawn far side first, so NORTH is up). */
const ARROW: Record<Exclude<Direction, 'CENTER'>, keyof typeof Ionicons.glyphMap> = {
  NORTH: 'caret-up',
  SOUTH: 'caret-down',
  EAST: 'caret-forward',
  WEST: 'caret-back',
};

export function Seat({ seat, size, onPress }: SeatProps) {
  const status = seat.status;
  const selectable = status === 'AVAILABLE' || status === 'SELECTED';
  const facing = seat.facing && seat.facing !== 'CENTER' ? seat.facing : null;
  const arrowColor =
    status === 'SELECTED' ? Colors.white : status === 'AVAILABLE' ? Colors.primary : Colors.textMuted;

  return (
    <Pressable
      disabled={!selectable}
      onPress={() => onPress(seat)}
      accessibilityRole="button"
      accessibilityLabel={`Seat ${seat.label}, ${STATUS_LABEL[status]}${facing ? `, faces ${facing.toLowerCase()}` : ''}`}
      accessibilityState={{ disabled: !selectable, selected: status === 'SELECTED' }}
      style={({ pressed }) => [
        styles.seat,
        { width: size, height: size },
        statusStyles[status],
        pressed && selectable && styles.pressed,
      ]}>
      {status === 'BLOCKED' ? (
        <Ionicons name="lock-closed" size={Math.max(10, size * 0.3)} color={Colors.white} />
      ) : status === 'UNAVAILABLE' ? (
        <Ionicons name="close" size={Math.max(10, size * 0.35)} color={Colors.textMuted} />
      ) : (
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            { fontSize: Math.max(8, Math.min(12, size * 0.28)) },
            status === 'SELECTED' && styles.labelLight,
            status === 'OCCUPIED' && styles.labelOccupied,
          ]}>
          {seat.label}
        </Text>
      )}
      {facing ? (
        <View pointerEvents="none" style={[styles.arrow, arrowPosition[facing]]}>
          <Ionicons name={ARROW[facing]} size={9} color={arrowColor} />
        </View>
      ) : null}
    </Pressable>
  );
}

const arrowPosition = createStyles(() => ({
  NORTH: { top: -2, left: 0, right: 0, alignItems: 'center' },
  SOUTH: { bottom: -2, left: 0, right: 0, alignItems: 'center' },
  EAST: { right: -1, top: 0, bottom: 0, justifyContent: 'center' },
  WEST: { left: -1, top: 0, bottom: 0, justifyContent: 'center' },
}));

const statusStyles = createStyles(() => ({
  AVAILABLE: { backgroundColor: Colors.seatAvailable, borderColor: Colors.seatAvailableBorder },
  SELECTED: { backgroundColor: Colors.seatSelected, borderColor: Colors.seatSelected },
  OCCUPIED: { backgroundColor: Colors.seatOccupied, borderColor: Colors.seatOccupied },
  BLOCKED: { backgroundColor: Colors.seatBlocked, borderColor: Colors.seatBlocked },
  UNAVAILABLE: { backgroundColor: Colors.seatUnavailable, borderColor: Colors.seatUnavailable },
}));

const styles = createStyles(() => ({
  seat: {
    borderRadius: Radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
  label: {
    fontWeight: '700',
    color: Colors.text,
  },
  labelLight: {
    color: Colors.white,
  },
  labelOccupied: {
    color: Colors.seatOccupiedText,
  },
  arrow: {
    position: 'absolute',
  },
}));
