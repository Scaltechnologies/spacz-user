import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { createStyles } from '@/constants/theme';

interface LegendItem {
  label: string;
  color: string;
  border: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
}

/** Built at render time so the swatches follow the active theme. */
const legendItems = (): LegendItem[] => [
  { label: 'Available', color: Colors.seatAvailable, border: Colors.seatAvailableBorder },
  { label: 'Selected', color: Colors.seatSelected, border: Colors.seatSelected },
  { label: 'Booked / on hold', color: Colors.seatOccupied, border: Colors.seatOccupied },
  { label: 'Blocked', color: Colors.seatBlocked, border: Colors.seatBlocked, icon: 'lock-closed', iconColor: Colors.white },
  { label: 'Unavailable', color: Colors.seatUnavailable, border: Colors.seatUnavailable, icon: 'close', iconColor: Colors.textMuted },
];

/** Seat states, plus the symbols the hall's layout uses. */
export function SeatLegend({ showFacing = false, showAc = false }: { showFacing?: boolean; showAc?: boolean }) {
  return (
    <View style={styles.row}>
      {legendItems().map((item) => (
        <View key={item.label} style={styles.item}>
          <View style={[styles.swatch, { backgroundColor: item.color, borderColor: item.border }]}>
            {item.icon ? <Ionicons name={item.icon} size={8} color={item.iconColor} /> : null}
          </View>
          <Text style={styles.label}>{item.label}</Text>
        </View>
      ))}
      {showFacing ? (
        <View style={styles.item}>
          <Ionicons name="caret-up" size={12} color={Colors.primary} />
          <Text style={styles.label}>Seat faces</Text>
        </View>
      ) : null}
      {showAc ? (
        <View style={styles.item}>
          <Ionicons name="snow-outline" size={12} color={Colors.primary} />
          <Text style={styles.label}>AC</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = createStyles(() => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Spacing.md,
    rowGap: Spacing.xxs,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
}));
