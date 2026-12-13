import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/common/BackButton';
import { PrimaryCta } from '@/components/booking/FlowParts';
import { BannerCarousel } from '@/components/home/BannerCarousel';
import { OfferCard } from '@/components/home/OfferCard';
import { ScreenContainer } from '@/components/common/ScreenContainer';
import { ImageGallery } from '@/components/study-centre/ImageGallery';
import { ImagePlaceholder } from '@/components/ui/ImagePlaceholder';
import { Badge } from '@/components/ui/Badge';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { Skeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { errorMessage } from '@/services/api';
import * as bannerService from '@/services/banner.service';
import * as offerService from '@/services/offer.service';
import * as studyCentreService from '@/services/studyCentre.service';
import { recordView } from '@/services/recentlyViewed.service';
import { useBookingStore } from '@/store/bookingStore';
import { Banner } from '@/types/banner';
import { AsyncStatus } from '@/types/common';
import { Offer } from '@/types/offer';
import { StudyCentre } from '@/types/studyCentre';
import { dayOfWeek, groupOperatingHours, todayIso } from '@/utils/date';
import { formatCurrency } from '@/utils/formatting';
import { createStyles } from '@/constants/theme';
import { spaceTypeIcon } from '@/utils/spaceType';

/** Small icons for common amenity names; anything else gets a generic check mark. */
function amenityIcon(name: string): keyof typeof Ionicons.glyphMap {
  const n = name.toLowerCase();
  if (n.includes('cctv') || n.includes('camera')) return 'videocam-outline';
  if (n.includes('wifi') || n.includes('wi-fi') || n.includes('internet')) return 'wifi-outline';
  if (/\bac\b|air.?condition/.test(n)) return 'snow-outline';
  if (n.includes('power') || n.includes('charg') || n.includes('socket')) return 'flash-outline';
  if (n.includes('water')) return 'water-outline';
  if (n.includes('locker')) return 'lock-closed-outline';
  if (n.includes('park')) return 'car-outline';
  if (n.includes('wash') || n.includes('toilet') || n.includes('restroom')) return 'man-outline';
  if (n.includes('library') || n.includes('book')) return 'library-outline';
  if (n.includes('coffee') || n.includes('tea') || n.includes('cafe') || n.includes('pantry')) return 'cafe-outline';
  if (n.includes('light')) return 'bulb-outline';
  return 'checkmark-circle-outline';
}

function directionsUrl(centre: StudyCentre): string {
  const destination =
    centre.latitude != null && centre.longitude != null
      ? `${centre.latitude},${centre.longitude}`
      : encodeURIComponent(`${centre.name}, ${centre.fullAddress}`);
  if (Platform.OS === 'ios') return `http://maps.apple.com/?daddr=${destination}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}

export default function StudyCentreDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [studyCentre, setStudyCentre] = useState<StudyCentre | null>(null);
  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const setStudyCentreInStore = useBookingStore((state) => state.setStudyCentre);

  const load = useCallback(() => {
    if (!id) return;
    setStatus('loading');
    setError(null);
    studyCentreService
      .getStudyCentreById(id)
      .then((result) => {
        setStudyCentre(result);
        setStatus('success');
        recordView(result);
      })
      .catch((err) => {
        setError(errorMessage(err, 'Failed to load study centre'));
        setStatus('error');
      });
  }, [id]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  // Promotions for this hall: banners targeted at it, and offers that apply here (incl. hall/vendor-targeted ones).
  // Both are optional, so failures just hide them.
  useEffect(() => {
    const hallId = Number(id);
    if (!Number.isFinite(hallId)) return;
    let cancelled = false;
    bannerService
      .getBanners(hallId)
      .then((list) => !cancelled && setBanners(list.filter((banner) => banner.studyHallIds.includes(hallId))))
      .catch(() => undefined);
    offerService
      .getActiveOffers(hallId)
      .then((list) => !cancelled && setOffers(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id]);

  function handleBookNow() {
    if (!studyCentre) return;
    setStudyCentreInStore(studyCentre.id, studyCentre.name, studyCentre.pricePerMonth != null);
    router.push('/study-centre/select-date');
  }

  function open(url: string) {
    setLinkError(null);
    Linking.openURL(url).catch(() => setLinkError('Could not open this on your device.'));
  }

  if (status === 'loading' || status === 'idle') {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <Skeleton height={260} radius={0} />
        <View style={styles.content}>
          <Skeleton width="70%" height={24} />
          <Skeleton width="90%" />
          <Skeleton height={90} radius={Radius.lg} />
          <Skeleton height={140} radius={Radius.lg} />
        </View>
      </SafeAreaView>
    );
  }
  if (status === 'error' || !studyCentre) {
    return (
      <ScreenContainer title="Study center" showBackButton>
        <ErrorMessage message={error ?? 'Study centre not found'} onRetry={load} />
      </ScreenContainer>
    );
  }

  const today = dayOfWeek(todayIso());
  const hourGroups = groupOperatingHours(studyCentre.operatingHours);
  const links = [
    { key: 'instagram', icon: 'logo-instagram' as const, label: 'Instagram', url: studyCentre.vendorLinks?.instagramUrl },
    { key: 'linkedin', icon: 'logo-linkedin' as const, label: 'LinkedIn', url: studyCentre.vendorLinks?.linkedinUrl },
    { key: 'website', icon: 'globe-outline' as const, label: 'Website', url: studyCentre.vendorLinks?.websiteUrl },
  ].filter((link): link is typeof link & { url: string } => !!link.url);
  const soldOut = studyCentre.slotsLeft === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View>
          {studyCentre.images.length > 0 || !studyCentre.bannerUrl ? (
            <ImageGallery images={studyCentre.images} />
          ) : (
            <View style={styles.bannerOnly}>
              <ImagePlaceholder uri={studyCentre.bannerUrl} icon="business-outline" borderRadius={0} accessibilityLabel={`${studyCentre.name} banner`} />
            </View>
          )}
          <View style={styles.imageHeader}>
            <BackButton />
          </View>
          <View style={styles.badges} pointerEvents="none">
            {studyCentre.isOpen24x7 ? <Badge label="Open 24/7" tone="primary" /> : null}
            {studyCentre.slotsLeft != null ? (
              <Badge
                label={soldOut ? 'Full today' : `${studyCentre.slotsLeft} seats free today`}
                tone={soldOut ? 'error' : 'success'}
              />
            ) : null}
          </View>
        </View>

        <View style={styles.content}>
          {studyCentre.spaceType ? (
            <View style={styles.kindPill} accessibilityLabel={`Kind of space: ${studyCentre.spaceType}`}>
              <Ionicons name={spaceTypeIcon(studyCentre.spaceType)} size={14} color={Colors.primaryDark} />
              <Text style={styles.kindPillText}>{studyCentre.spaceType}</Text>
            </View>
          ) : null}
          <View style={styles.titleRow}>
            {studyCentre.logoUrl ? (
              <View style={styles.logo}>
                <ImagePlaceholder uri={studyCentre.logoUrl} icon="business-outline" borderRadius={Radius.md} fit="cover" accessibilityLabel={`${studyCentre.name} logo`} />
              </View>
            ) : null}
            <Text style={[styles.name, styles.flex]} accessibilityRole="header">
              {studyCentre.name}
            </Text>
          </View>
          {studyCentre.images.length > 0 && studyCentre.bannerUrl ? (
            <View style={styles.bannerStrip}>
              <ImagePlaceholder uri={studyCentre.bannerUrl} icon="image-outline" borderRadius={Radius.lg} accessibilityLabel={`${studyCentre.name} banner`} />
            </View>
          ) : null}
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={16} color={Colors.textSecondary} />
            <Text style={styles.address}>{studyCentre.fullAddress || 'Address not provided'}</Text>
          </View>

          <View style={styles.quickActions}>
            <QuickAction icon="navigate-outline" label="Directions" onPress={() => open(directionsUrl(studyCentre))} />
            {studyCentre.contactPhone ? (
              <QuickAction icon="call-outline" label="Call" onPress={() => open(`tel:${studyCentre.contactPhone}`)} />
            ) : null}
            {studyCentre.contactEmail ? (
              <QuickAction icon="mail-outline" label="Email" onPress={() => open(`mailto:${studyCentre.contactEmail}`)} />
            ) : null}
          </View>
          {links.length > 0 ? (
            <View style={styles.socialRow}>
              {links.map((link) => (
                <Pressable
                  key={link.key}
                  onPress={() => open(link.url)}
                  accessibilityRole="link"
                  accessibilityLabel={`Open ${link.label}`}
                  hitSlop={6}
                  style={({ pressed }) => [styles.social, pressed && styles.pressed]}>
                  <Ionicons name={link.icon} size={16} color={Colors.textSecondary} />
                  <Text style={styles.socialLabel}>{link.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {linkError ? <Text style={styles.linkError}>{linkError}</Text> : null}

          <View style={styles.priceCard}>
            <View style={styles.priceCol}>
              <Text style={styles.priceValue}>{formatCurrency(studyCentre.pricePerDay)}</Text>
              <Text style={styles.priceLabel}>per day</Text>
            </View>
            {studyCentre.pricePerMonth != null ? (
              <View style={styles.priceCol}>
                <Text style={styles.priceValue}>{formatCurrency(studyCentre.pricePerMonth)}</Text>
                <Text style={styles.priceLabel}>per month</Text>
              </View>
            ) : null}
            <View style={styles.priceCol}>
              <Text style={styles.priceValue}>{studyCentre.totalSeats}</Text>
              <Text style={styles.priceLabel}>seats</Text>
            </View>
          </View>

          {banners.length > 0 ? (
            <View style={styles.bleed}>
              <BannerCarousel banners={banners} />
            </View>
          ) : null}

          {offers.length > 0 ? (
            <Section title="Offers">
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.offerRow}>
                {offers.slice(0, 5).map((offer) => (
                  <View key={offer.id} style={styles.offer}>
                    <OfferCard offer={offer} />
                  </View>
                ))}
              </ScrollView>
              <Text style={styles.offerHint}>Eligible offers are applied automatically at checkout.</Text>
            </Section>
          ) : null}

          {studyCentre.programs.length > 0 ? (
            <Section title="Good for exams">
              <View style={styles.chips}>
                {studyCentre.programs.map((program) => (
                  <Badge key={program.id} label={program.name} tone="primary" />
                ))}
              </View>
            </Section>
          ) : null}

          {studyCentre.amenities.length > 0 ? (
            <Section title="Amenities">
              <View style={styles.chips}>
                {studyCentre.amenities.map((amenity) => (
                  <View key={amenity} style={styles.amenity}>
                    <Ionicons name={amenityIcon(amenity)} size={14} color={Colors.primary} />
                    <Text style={styles.amenityLabel} numberOfLines={1}>
                      {amenity}
                    </Text>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          <Section title="Opening hours">
            {studyCentre.operatingHours.length === 0 ? (
              <Text style={styles.body}>Opening hours have not been published. Please contact the study center.</Text>
            ) : studyCentre.isOpen24x7 ? (
              <Text style={styles.body}>Open 24 hours, every day.</Text>
            ) : (
              <View style={styles.hours}>
                {hourGroups.map((group) => {
                  const isToday = group.days.includes(today);
                  return (
                    <View key={group.label} style={[styles.hourRow, isToday && styles.hourRowToday]}>
                      <Text style={[styles.hourDay, isToday && styles.hourToday]}>
                        {group.label}
                        {isToday ? ' (today)' : ''}
                      </Text>
                      <Text style={[styles.hourTime, group.closed && styles.closed, isToday && styles.hourToday]}>{group.hours}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </Section>

          {studyCentre.description ? (
            <Section title="About">
              <Text style={styles.body}>{studyCentre.description}</Text>
            </Section>
          ) : null}
          {studyCentre.rules ? (
            <Section title="House rules">
              <Text style={styles.body}>{studyCentre.rules}</Text>
            </Section>
          ) : null}

        </View>
      </ScrollView>

      <View style={[styles.bookBar, { paddingBottom: Math.max(insets.bottom, Spacing.sm) + Spacing.xs }]}>
        <View style={styles.flex}>
          <Text style={styles.bookPrice}>
            {studyCentre.pricePerMonth != null
              ? `${formatCurrency(studyCentre.pricePerMonth)}/month`
              : `${formatCurrency(studyCentre.pricePerDay)}/day`}
          </Text>
          <Text style={styles.bookSub}>{soldOut ? 'Full today — try later dates' : 'Pick dates and a seat next'}</Text>
        </View>
        <View style={styles.bookCta}>
          <PrimaryCta label="Book a seat" onPress={handleBookNow} disabled={studyCentre.totalSeats === 0} />
        </View>
      </View>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function QuickAction({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.quick, pressed && styles.pressed]}>
      <Ionicons name={icon} size={18} color={Colors.primary} />
      <Text style={styles.quickLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    paddingBottom: Spacing.lg,
  },
  imageHeader: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.md,
  },
  badges: {
    position: 'absolute',
    bottom: Spacing.lg,
    left: Spacing.md,
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  content: {
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  bleed: {
    marginHorizontal: -Spacing.lg,
    marginVertical: Spacing.xs,
  },
  offerRow: {
    gap: Spacing.sm,
    paddingRight: Spacing.lg,
  },
  offer: {
    width: 280,
  },
  offerHint: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  name: {
    ...Typography.h2,
    color: Colors.text,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  kindPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: Colors.tile,
    marginBottom: 8,
  },
  kindPillText: {
    ...Typography.small,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  logo: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bannerOnly: {
    height: 220,
  },
  bannerStrip: {
    height: 110,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    marginTop: Spacing.xs,
  },
  socialRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  social: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  socialLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  amenity: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceAlt,
  },
  amenityLabel: {
    ...Typography.small,
    color: Colors.text,
    flexShrink: 1,
  },
  addressRow: {
    flexDirection: 'row',
    gap: Spacing.xxs,
  },
  address: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  quickActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  quick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.primaryLight,
  },
  pressed: {
    opacity: 0.75,
  },
  quickLabel: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  linkError: {
    ...Typography.caption,
    color: Colors.error,
  },
  priceCard: {
    flexDirection: 'row',
    marginTop: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  priceCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  priceValue: {
    ...Typography.h3,
    color: Colors.text,
  },
  priceLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  section: {
    marginTop: Spacing.md,
    gap: Spacing.xs,
  },
  sectionTitle: {
    ...Typography.h3,
    color: Colors.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  body: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  hours: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  hourRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  hourRowToday: {
    backgroundColor: Colors.primaryLight,
  },
  hourDay: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flexShrink: 1,
    marginRight: Spacing.sm,
  },
  hourTime: {
    ...Typography.caption,
    color: Colors.text,
  },
  hourToday: {
    ...Typography.captionBold,
    color: Colors.primaryDark,
  },
  closed: {
    color: Colors.error,
  },
  bookCta: {
    minWidth: 170,
  },
  bookBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: 12,
    backgroundColor: Colors.background,
    shadowColor: '#123B6D',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 12,
  },
  flex: {
    flex: 1,
  },
  bookPrice: {
    ...Typography.display,
    fontSize: 18,
    color: Colors.primaryDark,
  },
  bookSub: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
}));
