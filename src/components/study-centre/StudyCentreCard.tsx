import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles, Shadow } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { StudyCentre } from '@/types/studyCentre';
import { formatStudyCentrePrice } from '@/utils/formatting';
import { spaceTypeIcon } from '@/utils/spaceType';

interface StudyCentreCardProps {
  studyCentre: StudyCentre;
  onPress: () => void;
  /** grid: carousel card; row: full-width list item */
  variant?: 'grid' | 'row';
  width?: number;
}

export function formatDistance(km: number | null): string | null {
  if (km == null) return null;
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m away`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

export function StudyCentreCard({ studyCentre, onPress, variant = 'grid', width = 240 }: StudyCentreCardProps) {
  const distance = formatDistance(studyCentre.distanceKm);
  const exams = studyCentre.programs.slice(0, 2).map((program) => program.name);
  const row = variant === 'row';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${studyCentre.name}, ${studyCentre.location}${distance ? `, ${distance}` : ''}, ${formatStudyCentrePrice(studyCentre)}`}
      style={({ pressed }) => [styles.card, row ? styles.cardRow : { width }, pressed && styles.pressed]}>
      <View style={[styles.imageWrap, row && styles.imageWrapRow]}>
        <ImagePlaceholder uri={studyCentre.imageUrl} icon="business-outline" borderRadius={row ? Radius.md : 0} />
        {!row && distance ? (
          <View style={styles.distanceBadge}>
            <Ionicons name="navigate" size={10} color={Colors.white} />
            <Text style={styles.distanceBadgeText}>{distance}</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.info, row && styles.infoRow]}>
        {studyCentre.spaceType ? (
          <View style={styles.kind}>
            <Ionicons name={spaceTypeIcon(studyCentre.spaceType)} size={12} color={Colors.primary} />
            <Text style={styles.kindText} numberOfLines={1}>
              {studyCentre.spaceType}
            </Text>
          </View>
        ) : null}
        <Text style={styles.name} numberOfLines={row ? 1 : 2}>
          {studyCentre.name}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={12} color={Colors.textSecondary} />
          <Text style={styles.meta} numberOfLines={1}>
            {studyCentre.location || studyCentre.city || 'Location not set'}
          </Text>
        </View>
        {row && distance ? (
          <View style={styles.metaRow}>
            <Ionicons name="navigate-outline" size={12} color={Colors.primary} />
            <Text style={[styles.meta, styles.distanceText]}>{distance}</Text>
          </View>
        ) : null}
        {exams.length > 0 ? (
          <Text style={styles.exams} numberOfLines={1}>
            {exams.join(' · ')}
            {studyCentre.programs.length > 2 ? ` +${studyCentre.programs.length - 2}` : ''}
          </Text>
        ) : null}
        <View style={styles.footer}>
          <Text style={styles.price}>{formatStudyCentrePrice(studyCentre)}</Text>
          <Text style={styles.seats}>{studyCentre.totalSeats} seats</Text>
        </View>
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
  card: {
    backgroundColor: Colors.background,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...Shadow.card,
  },
  // List item: a fixed-size thumbnail beside the details, so the card is only as tall as its content.
  cardRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.88,
  },
  imageWrap: {
    width: '100%',
    height: 120,
  },
  imageWrapRow: {
    width: 96,
    height: 96,
    margin: Spacing.sm,
    marginRight: 0,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  distanceBadge: {
    position: 'absolute',
    bottom: Spacing.xs,
    left: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  distanceBadgeText: {
    ...Typography.small,
    color: Colors.white,
    fontWeight: '700',
  },
  info: {
    flex: 1,
    padding: Spacing.sm,
    gap: 3,
  },
  infoRow: {
    minWidth: 0,
    justifyContent: 'center',
  },
  name: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  meta: {
    ...Typography.small,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  distanceText: {
    color: Colors.primary,
    fontWeight: '600',
  },
  exams: {
    ...Typography.small,
    color: Colors.primaryDark,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  price: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  seats: {
    ...Typography.small,
    color: Colors.textMuted,
  },
}));
