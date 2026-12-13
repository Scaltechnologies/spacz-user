import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { StudyCentre } from '@/types/studyCentre';
import { formatCurrency } from '@/utils/formatting';
import { spaceTypeIcon } from '@/utils/spaceType';

function shortDistance(km: number | null): string | null {
  if (km == null || !Number.isFinite(km)) return null;
  return km < 1 ? `${Math.max(0.1, Math.round(km * 10) / 10)} km` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

/**
 * The listing card (reference image 1): 170 px photo with the distance pill, then name, area, exam tags and the
 * monthly / daily price. Only what the listing API returns is shown (it has no free-seat count, opening hours,
 * photo count or favourites), so nothing on the card is made up.
 */
export function HallListCard({ centre, onPress }: { centre: StudyCentre; onPress: () => void }) {
  const distance = shortDistance(centre.distanceKm);
  const monthly = centre.pricePerMonth != null;
  const lead = monthly ? formatCurrency(centre.pricePerMonth!) : formatCurrency(centre.pricePerDay);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        centre.name,
        centre.location,
        distance ? `${distance} away` : null,
        monthly ? `${lead} per month` : `${lead} per day`,
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.photo}>
        <ImagePlaceholder uri={centre.imageUrl} icon="business-outline" borderRadius={0} />
        {distance ? (
          <View style={styles.distance}>
            <Ionicons name="navigate" size={12} color={Colors.primaryDark} />
            <Text style={styles.distanceText}>{distance}</Text>
          </View>
        ) : null}
        {centre.spaceType ? (
          <View style={styles.kind}>
            <Ionicons name={spaceTypeIcon(centre.spaceType)} size={12} color={Colors.white} />
            <Text style={styles.kindText} numberOfLines={1}>
              {centre.spaceType}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {centre.name}
        </Text>
        <Text style={styles.area} numberOfLines={1}>
          {centre.location || centre.city || 'Location not set'}
        </Text>
        {centre.programs.length > 0 ? (
          <View style={styles.tags}>
            {centre.programs.slice(0, 3).map((program) => (
              <Text key={program.id} style={styles.tag} numberOfLines={1}>
                {program.name}
              </Text>
            ))}
            {centre.programs.length > 3 ? <Text style={styles.tagMore}>+{centre.programs.length - 3}</Text> : null}
          </View>
        ) : null}
        <View style={styles.footer}>
          <Text style={styles.priceLine} numberOfLines={1}>
            <Text style={styles.price}>{lead}</Text>
            <Text style={styles.unit}>
              {monthly ? `/month · ${formatCurrency(centre.pricePerDay)}/day` : '/day'}
            </Text>
          </Text>
          {centre.totalSeats > 0 ? (
            <View style={styles.seats}>
              <View style={styles.seatDot} />
              <Text style={styles.seatText}>{centre.totalSeats} seats</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = createStyles(() => ({
  card: {
    borderRadius: 20,
    backgroundColor: Colors.background,
    overflow: 'hidden',
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
  },
  pressed: {
    opacity: 0.92,
  },
  photo: {
    height: 170,
    backgroundColor: Colors.tile,
  },
  distance: {
    position: 'absolute',
    left: 12,
    top: 12,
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
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: '#123B6D',
  },
  kind: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    maxWidth: '70%',
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: '#123B6D',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  kindText: {
    ...Typography.small,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  body: {
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 4,
  },
  name: {
    ...Typography.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.text,
  },
  area: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  tag: {
    ...Typography.small,
    height: 22,
    lineHeight: 22,
    paddingHorizontal: 8,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: Colors.primaryLight,
    color: Colors.primaryDark,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    maxWidth: 160,
  },
  tagMore: {
    ...Typography.small,
    lineHeight: 22,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  footer: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceLine: {
    flexShrink: 1,
  },
  price: {
    ...Typography.display,
    fontSize: 18,
    color: Colors.primaryDark,
  },
  unit: {
    ...Typography.small,
    fontSize: 12,
    fontFamily: Typography.captionBold.fontFamily,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  seats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  seatDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.textMuted,
  },
  seatText: {
    ...Typography.small,
    fontSize: 12,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
}));
