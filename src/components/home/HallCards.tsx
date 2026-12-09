import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { formatDistance } from '@/components/study-centre/StudyCentreCard';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { RecentlyViewed, viewedLabel } from '@/services/recentlyViewed.service';
import { StudyCentre } from '@/types/studyCentre';
import { formatCurrency } from '@/utils/formatting';
import { spaceTypeIcon } from '@/utils/spaceType';

/** "Rs.3,000" + "/month", or the daily price when the hall has no monthly plan. */
function price(centre: StudyCentre): { amount: string; unit: string } {
  return centre.pricePerMonth != null
    ? { amount: formatCurrency(centre.pricePerMonth), unit: '/month' }
    : { amount: formatCurrency(centre.pricePerDay), unit: '/day' };
}

function shortDistance(km: number | null): string | null {
  return formatDistance(km)?.replace(' away', '') ?? null;
}

function Price({ centre, size = 'md' }: { centre: StudyCentre; size?: 'md' | 'sm' }) {
  const p = price(centre);
  return (
    <Text style={size === 'md' ? styles.priceMd : styles.priceSm}>
      {p.amount}
      <Text style={styles.priceUnit}>{p.unit}</Text>
    </Text>
  );
}

/** "Top picks for you": photo, distance, name, area, first exam, price and seats. */
export function PickCard({ centre, onPress, preferredProgramIds = [] }: {
  centre: StudyCentre;
  onPress: () => void;
  /** The student's exams: a matching one is shown first. */
  preferredProgramIds?: number[];
}) {
  const distance = shortDistance(centre.distanceKm);
  const exam =
    centre.programs.find((program) => preferredProgramIds.includes(program.id)) ?? centre.programs[0] ?? null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${centre.name}, ${centre.location}${distance ? `, ${distance} away` : ''}, ${price(centre).amount}${price(centre).unit}`}
      style={({ pressed }) => [styles.pick, pressed && styles.pressed]}>
      <View style={styles.pickImage}>
        <ImagePlaceholder uri={centre.imageUrl} icon="business-outline" borderRadius={0} />
        {distance ? (
          <View style={styles.distance}>
            <Ionicons name="navigate" size={11} color={Colors.brandDeep} />
            <Text style={styles.distanceText}>{distance}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.pickBody}>
        {centre.spaceType ? (
          <View style={styles.kind}>
            <Ionicons name={spaceTypeIcon(centre.spaceType)} size={12} color={Colors.primary} />
            <Text style={styles.kindText} numberOfLines={1}>
              {centre.spaceType}
            </Text>
          </View>
        ) : null}
        <Text style={styles.pickName} numberOfLines={1}>
          {centre.name}
        </Text>
        <Text style={styles.area} numberOfLines={1}>
          {centre.location || centre.city || 'Location not set'}
        </Text>
        {exam ? (
          <View style={styles.tags}>
            <Text style={styles.tag} numberOfLines={1}>
              {exam.name}
            </Text>
            {centre.programs.length > 1 ? <Text style={styles.tagMore}>+{centre.programs.length - 1}</Text> : null}
          </View>
        ) : null}
        <View style={styles.pickFooter}>
          <Price centre={centre} />
          <Text style={styles.seats}>{centre.totalSeats} seats</Text>
        </View>
      </View>
    </Pressable>
  );
}

/** Smaller rail card ("Popular with GATE aspirants"). */
export function CompactHallCard({ centre, onPress }: { centre: StudyCentre; onPress: () => void }) {
  const distance = shortDistance(centre.distanceKm);
  const meta = [distance, `${centre.totalSeats} seats`].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${centre.name}, ${meta}, ${price(centre).amount}${price(centre).unit}`}
      style={({ pressed }) => [styles.compact, pressed && styles.pressed]}>
      <View style={styles.compactImage}>
        <ImagePlaceholder uri={centre.imageUrl} icon="business-outline" borderRadius={Radius.lg} />
      </View>
      <Text style={styles.compactName} numberOfLines={1}>
        {centre.name}
      </Text>
      <Text style={styles.compactMeta} numberOfLines={1}>
        {meta}
      </Text>
      <Price centre={centre} size="sm" />
    </Pressable>
  );
}

/** "Recently added" list row (the newest halls by when they joined). */
export function NewHallRow({ centre, onPress }: { centre: StudyCentre; onPress: () => void }) {
  const distance = shortDistance(centre.distanceKm);
  const meta = [centre.city ?? centre.location, distance].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${centre.name}, ${meta}, ${price(centre).amount}${price(centre).unit}`}
      style={({ pressed }) => [styles.newRow, pressed && styles.pressed]}>
      <View style={styles.newThumb}>
        <ImagePlaceholder uri={centre.imageUrl} icon="business-outline" borderRadius={Radius.lg} />
      </View>
      <View style={styles.newBody}>
        <Text style={styles.newName} numberOfLines={1}>
          {centre.name}
        </Text>
        <Text style={styles.compactMeta} numberOfLines={1}>
          {meta}
        </Text>
        <Price centre={centre} size="sm" />
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
    </Pressable>
  );
}

/** "Recently viewed" chip (stored on the device). */
export function RecentChip({ item, onPress }: { item: RecentlyViewed; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${viewedLabel(item.viewedAt)}`}
      style={({ pressed }) => [styles.recent, pressed && styles.pressed]}>
      <View style={styles.recentThumb}>
        <ImagePlaceholder uri={item.imageUrl} icon="business-outline" borderRadius={Radius.md} />
      </View>
      <View>
        <Text style={styles.recentName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.recentMeta}>{viewedLabel(item.viewedAt)}</Text>
      </View>
    </Pressable>
  );
}

const styles = createStyles(() => ({
  kind: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  kindText: {
    ...Typography.small,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
    color: Colors.primary,
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.88,
  },
  pick: {
    width: 264,
    borderRadius: 18,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
  },
  pickImage: {
    height: 148,
  },
  distance: {
    position: 'absolute',
    left: 10,
    top: 10,
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.94)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distanceText: {
    ...Typography.small,
    fontSize: 12,
    fontWeight: '700',
    color: '#123B6D',
  },
  pickBody: {
    paddingTop: Spacing.sm,
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  pickName: {
    ...Typography.bodyBold,
    fontWeight: '700',
    lineHeight: 20,
    color: Colors.text,
  },
  area: {
    ...Typography.caption,
    fontSize: 12.5,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  tags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  tag: {
    ...Typography.small,
    fontWeight: '700',
    color: Colors.primaryDark,
    backgroundColor: Colors.primaryLight,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
    maxWidth: 180,
  },
  tagMore: {
    ...Typography.small,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  pickFooter: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  priceMd: {
    ...Typography.bodyBold,
    fontSize: 17,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  priceSm: {
    ...Typography.captionBold,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  priceUnit: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  seats: {
    ...Typography.small,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  compact: {
    width: 200,
    gap: 4,
  },
  compactImage: {
    height: 112,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    marginBottom: 6,
  },
  compactName: {
    ...Typography.captionBold,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  compactMeta: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  newRow: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  newThumb: {
    width: 76,
    height: 76,
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  newBody: {
    flex: 1,
    gap: 3,
  },
  newName: {
    ...Typography.bodyBold,
    fontWeight: '700',
    lineHeight: 20,
    color: Colors.text,
    flexShrink: 1,
  },
  recent: {
    height: 56,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: Spacing.xs,
    paddingRight: 14,
    maxWidth: 260,
  },
  recentThumb: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  recentName: {
    ...Typography.captionBold,
    fontWeight: '700',
    color: Colors.text,
    maxWidth: 190,
  },
  recentMeta: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
}));
