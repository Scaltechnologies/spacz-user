import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

import { Seat } from '@/components/booking/Seat';
import { Colors } from '@/constants/colors';
import { Radius } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Direction, LayoutBlock, LayoutCell, LayoutCellType, LayoutFixture, Seat as SeatType } from '@/types/booking';
import { createStyles } from '@/constants/theme';

interface SeatMapProps {
  block: LayoutBlock;
  /** Side of one grid cell in px (zoom). */
  cellSize: number;
  onSeatPress: (seat: SeatType) => void;
}

const FIXTURE_BAND = 24;

/** How the vendor's non-seat features are drawn. EMPTY cells are gaps. */
const FEATURES: Partial<Record<LayoutCellType, { icon: keyof typeof Ionicons.glyphMap; label: string }>> = {
  ENTRANCE: { icon: 'enter-outline', label: 'Entrance' },
  EXIT: { icon: 'exit-outline', label: 'Exit' },
  TABLE: { icon: 'square-outline', label: 'Table' },
  WALL: { icon: 'remove-outline', label: 'Wall' },
  PILLAR: { icon: 'ellipse', label: 'Pillar' },
  RECEPTION: { icon: 'person-outline', label: 'Reception' },
  STAIRS: { icon: 'trending-up-outline', label: 'Stairs' },
  LIFT: { icon: 'swap-vertical-outline', label: 'Lift' },
  RESTROOM: { icon: 'water-outline', label: 'Restroom' },
  AC: { icon: 'snow-outline', label: 'AC' },
  OTHER: { icon: 'cube-outline', label: 'Feature' },
};

const DIRECTION_ICON: Record<Exclude<Direction, 'CENTER'>, keyof typeof Ionicons.glyphMap> = {
  NORTH: 'arrow-up',
  SOUTH: 'arrow-down',
  EAST: 'arrow-forward',
  WEST: 'arrow-back',
};

/**
 * Renders a block exactly as the vendor configured it: a rows × columns grid with seats, walkways and
 * features at their positions. Same orientation as the vendor app: row A at the bottom. Fixtures (AC) sit on
 * the block edges or its centre, outside the grid, so they never take a seat's place.
 */
export function SeatMap({ block, cellSize, onSeatPress }: SeatMapProps) {
  const gap = Math.max(3, Math.round(cellSize / 8));
  const byPosition = new Map(block.cells.map((cell) => [`${cell.row}:${cell.column}`, cell]));
  const rowsTopToBottom = Array.from({ length: block.rows }, (_, index) => block.rows - index);
  const columns = Array.from({ length: block.columns }, (_, index) => index + 1);

  const gridWidth = block.columns * cellSize + (block.columns - 1) * gap;
  const gridHeight = block.rows * cellSize + (block.rows - 1) * gap;
  const chip = { width: Math.max(36, cellSize + 4), height: 20 };
  const fixtures = block.fixtures ?? [];
  const onEdge = (position: LayoutFixture['position']) => fixtures.filter((fixture) => fixture.position === position);
  const north = onEdge('NORTH');
  const south = onEdge('SOUTH');
  const east = onEdge('EAST');
  const west = onEdge('WEST');
  const centre = onEdge('CENTER');

  /** Column-aligned fixtures sit along a horizontal band; no offset = centred. */
  const horizontalLeft = (fixture: LayoutFixture) =>
    fixture.offset
      ? (fixture.offset - 1) * (cellSize + gap) + (cellSize - chip.width) / 2
      : (gridWidth - chip.width) / 2;
  /** Row-aligned fixtures sit along a side band; row r is drawn at index rows - r. */
  const verticalTop = (fixture: LayoutFixture) =>
    fixture.offset
      ? (block.rows - fixture.offset) * (cellSize + gap) + (cellSize - chip.height) / 2
      : (gridHeight - chip.height) / 2;

  return (
    <View style={[styles.container, { gap }]}>
      {/* Centre-mounted fixtures (e.g. a ceiling AC) are listed above the grid so they never cover a seat. */}
      {centre.length > 0 && (
        <View style={styles.centre}>
          {centre.map((fixture, index) => (
            <FixtureChip key={`c${index}`} fixture={fixture} size={chip} style={null} />
          ))}
          <Text style={styles.centreLabel}>in the centre of this block</Text>
        </View>
      )}
      {north.length > 0 && (
        <View style={[styles.band, { width: gridWidth }]}>
          {north.map((fixture, index) => (
            <FixtureChip key={`n${index}`} fixture={fixture} size={chip} style={{ left: horizontalLeft(fixture), top: 2 }} />
          ))}
        </View>
      )}

      <View style={styles.body}>
        {west.length > 0 && (
          <View style={[styles.side, { height: gridHeight }]}>
            {west.map((fixture, index) => (
              <FixtureChip key={`w${index}`} fixture={fixture} size={chip} style={{ top: verticalTop(fixture), left: (FIXTURE_BAND - chip.width) / 2 }} />
            ))}
          </View>
        )}

        <View style={{ gap }}>
          {rowsTopToBottom.map((row) => (
            <View key={row} style={[styles.row, { gap }]}>
              {columns.map((column) => (
                <Cell key={column} cell={byPosition.get(`${row}:${column}`)} size={cellSize} onSeatPress={onSeatPress} />
              ))}
            </View>
          ))}
        </View>

        {east.length > 0 && (
          <View style={[styles.side, { height: gridHeight }]}>
            {east.map((fixture, index) => (
              <FixtureChip key={`e${index}`} fixture={fixture} size={chip} style={{ top: verticalTop(fixture), left: (FIXTURE_BAND - chip.width) / 2 }} />
            ))}
          </View>
        )}
      </View>

      {south.length > 0 && (
        <View style={[styles.band, { width: gridWidth }]}>
          {south.map((fixture, index) => (
            <FixtureChip key={`s${index}`} fixture={fixture} size={chip} style={{ left: horizontalLeft(fixture), top: 2 }} />
          ))}
        </View>
      )}
    </View>
  );
}

function FixtureChip({
  fixture,
  size,
  style,
}: {
  fixture: LayoutFixture;
  size: { width: number; height: number };
  style: object | null;
}) {
  const where = fixture.position === 'CENTER' ? 'in the centre' : `on the ${fixture.position.toLowerCase()} side`;
  return (
    <View
      accessible
      accessibilityLabel={`${fixture.label || 'AC'} ${where}`}
      style={[styles.chip, size, style ? { position: 'absolute' } : null, style ?? null]}>
      <Ionicons name="snow-outline" size={12} color={Colors.primary} />
      <Text style={styles.chipLabel}>AC</Text>
    </View>
  );
}

function Cell({ cell, size, onSeatPress }: { cell?: LayoutCell; size: number; onSeatPress: (seat: SeatType) => void }) {
  const box = { width: size, height: size };
  if (!cell || cell.type === 'EMPTY') return <View style={box} />;
  if (cell.type === 'SEAT' && cell.seat) return <Seat seat={cell.seat} size={size} onPress={onSeatPress} />;
  if (cell.type === 'WALKWAY') {
    return <View style={[box, styles.walkway]} accessibilityLabel="Walkway" accessible />;
  }
  const feature = FEATURES[cell.type] ?? FEATURES.OTHER!;
  const arrow = cell.direction && cell.direction !== 'CENTER' ? DIRECTION_ICON[cell.direction] : null;
  const isDoor = cell.type === 'ENTRANCE' || cell.type === 'EXIT';
  const label = cell.label || feature.label;
  return (
    <View
      accessible
      accessibilityLabel={`${label}${arrow ? `, facing ${cell.direction!.toLowerCase()}` : ''}`}
      style={[box, styles.feature, isDoor && styles.door, cell.type === 'WALL' && styles.wall]}>
      <Ionicons name={feature.icon} size={Math.max(12, size * 0.4)} color={isDoor ? Colors.success : Colors.textSecondary} />
      {arrow ? (
        <Ionicons name={arrow} size={10} color={isDoor ? Colors.success : Colors.textSecondary} style={styles.featureArrow} />
      ) : null}
    </View>
  );
}

const styles = createStyles(() => ({
  container: {
    alignItems: 'center',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  row: {
    flexDirection: 'row',
  },
  band: {
    height: FIXTURE_BAND,
    position: 'relative',
  },
  side: {
    width: FIXTURE_BAND,
    position: 'relative',
  },
  centre: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  centreLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  chipLabel: {
    ...Typography.small,
    fontWeight: '700',
    color: Colors.primary,
  },
  walkway: {
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.border,
  },
  feature: {
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  door: {
    backgroundColor: Colors.successLight,
  },
  wall: {
    backgroundColor: Colors.textMuted,
  },
  featureArrow: {
    position: 'absolute',
    bottom: 1,
    right: 2,
  },
}));
