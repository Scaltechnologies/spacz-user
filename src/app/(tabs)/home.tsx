import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SectionTitle } from '@/components/common/SectionTitle';
import { ActiveBookingCard } from '@/components/home/ActiveBookingCard';
import { BannerCarousel } from '@/components/home/BannerCarousel';
import { OfferCard } from '@/components/home/OfferCard';
import { FilterChips } from '@/components/study-centre/FilterChips';
import { StudyCentreCard } from '@/components/study-centre/StudyCentreCard';
import { StudyCentreSearchBar } from '@/components/study-centre/StudyCentreSearchBar';
import { Button } from '@/components/ui/Button';
import { CardRowSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Coordinates, useLocation } from '@/hooks/useLocation';
import { errorMessage } from '@/services/api';
import * as bannerService from '@/services/banner.service';
import * as bookingService from '@/services/booking.service';
import * as offerService from '@/services/offer.service';
import * as profileService from '@/services/profile.service';
import * as studyCentreService from '@/services/studyCentre.service';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import { Banner } from '@/types/banner';
import { Booking } from '@/types/booking';
import { AsyncStatus } from '@/types/common';
import { Offer } from '@/types/offer';
import { StudyCentre } from '@/types/studyCentre';
import { UserProgram } from '@/types/user';
import { todayIso } from '@/utils/date';
import { createStyles } from '@/constants/theme';

const NEAR_RADIUS_KM = 10;

interface Section<T> {
  status: AsyncStatus;
  data: T;
  error: string | null;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Awaiting payment first (soonest hold expiry), then the booking in use today, then the next one. */
function pickActiveBooking(bookings: Booking[]): Booking | null {
  const today = todayIso();
  const awaiting = bookings
    .filter((b) => bookingService.isAwaitingPayment(b))
    .sort((a, b) => (a.holdExpiresAt ?? '').localeCompare(b.holdExpiresAt ?? ''));
  if (awaiting.length) return awaiting[0];
  const confirmed = bookings
    .filter((b) => b.status === 'CONFIRMED' && b.validTo >= today)
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  return confirmed[0] ?? null;
}

export default function HomeScreen() {
  const user = useAuthStore((state) => state.user);
  const updateUser = useAuthStore((state) => state.updateUser);
  const unread = useNotificationStore((state) => state.unreadCount);
  const refreshUnread = useNotificationStore((state) => state.refreshUnread);
  const { getCurrentPosition, locationError, placeName } = useLocation();

  const [activeBooking, setActiveBooking] = useState<Section<Booking | null>>({ status: 'idle', data: null, error: null });
  const [nearby, setNearby] = useState<Section<StudyCentre[]>>({ status: 'idle', data: [], error: null });
  const [nearbyCity, setNearbyCity] = useState<string | null>(null);
  const [myPrograms, setMyPrograms] = useState<UserProgram[]>([]);
  const [examProgramId, setExamProgramId] = useState<number | null>(null);
  const [forExam, setForExam] = useState<Section<StudyCentre[]>>({ status: 'idle', data: [], error: null });
  const [offers, setOffers] = useState<Offer[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadBookings = useCallback(async () => {
    setActiveBooking((current) => ({ ...current, status: current.status === 'success' ? 'success' : 'loading' }));
    try {
      const bookings = await bookingService.getMyBookings();
      setActiveBooking({ status: 'success', data: pickActiveBooking(bookings), error: null });
    } catch (err) {
      setActiveBooking({ status: 'error', data: null, error: errorMessage(err, 'Could not load your bookings') });
    }
  }, []);

  const loadNearby = useCallback(async () => {
    setNearby((current) => ({ ...current, status: 'loading' }));
    const position = await getCurrentPosition();
    if (!position) {
      setNearby({ status: 'error', data: [], error: null });
      return;
    }
    setOrigin(position);
    try {
      const page = await studyCentreService.getStudyCentrePage({
        latitude: position.latitude,
        longitude: position.longitude,
        radiusKm: NEAR_RADIUS_KM,
        nearCity: position.city,
      });
      setNearbyCity(page.matchedCity ?? null);
      setNearby({ status: 'success', data: page.items.slice(0, 8), error: null });
    } catch (err) {
      setNearby({ status: 'error', data: [], error: errorMessage(err, 'Could not load nearby study centers') });
    }
  }, [getCurrentPosition]);

  const loadProfile = useCallback(async () => {
    profileService.getProfile().then(updateUser).catch(() => undefined);
    try {
      const programs = await profileService.getMyPrograms();
      setMyPrograms(programs);
      // Keep the chosen exam if the student still has it; otherwise fall back to their first one.
      setExamProgramId((current) =>
        current != null && programs.some((program) => program.programId === current)
          ? current
          : (programs[0]?.programId ?? null)
      );
    } catch {
      setMyPrograms([]);
    }
  }, [updateUser]);

  const loadOffers = useCallback(async () => {
    // Offers are optional: none (or an older server without them) simply hides the section.
    setOffers(await offerService.getActiveOffers().catch(() => []));
  }, []);

  const loadBanners = useCallback(async () => {
    // Banners are optional too: on failure the strip is simply hidden.
    setBanners(await bannerService.getBanners().catch(() => []));
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([loadBookings(), loadProfile(), loadOffers(), loadBanners(), refreshUnread()]);
  }, [loadBookings, loadProfile, loadOffers, loadBanners, refreshUnread]);

  // Re-read on focus: bookings and exams may have changed on another screen (e.g. Exam Preferences).
  useFocusEffect(
    useCallback(() => {
      loadBookings();
      loadProfile();
      refreshUnread();
    }, [loadBookings, loadProfile, refreshUnread])
  );

  useEffect(() => {
    // Deferred a tick so the first render isn't immediately re-rendered by the loading states.
    Promise.resolve().then(() => {
      loadOffers();
      loadBanners();
      loadNearby();
    });
  }, [loadOffers, loadBanners, loadNearby]);

  useEffect(() => {
    if (examProgramId == null) return;
    let cancelled = false;
    Promise.resolve().then(() => !cancelled && setForExam((current) => ({ ...current, status: 'loading' })));
    studyCentreService
      .getStudyCentrePage({ programId: examProgramId }, 0, origin ?? undefined, 8)
      .then((page) => !cancelled && setForExam({ status: 'success', data: page.items, error: null }))
      .catch(
        (err) =>
          !cancelled && setForExam({ status: 'error', data: [], error: errorMessage(err, 'Could not load study centers') })
      );
    return () => {
      cancelled = true;
    };
  }, [examProgramId, origin]);

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([loadAll(), loadNearby()]);
    setRefreshing(false);
  }

  const openCentre = (centre: StudyCentre) =>
    router.push({ pathname: '/study-centre/[id]', params: { id: centre.id } });
  const firstName = user?.fullName?.split(' ')[0] || 'Aspirant';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.logo}>SPACZ</Text>
            <Text style={styles.greeting}>
              {greeting()}, {firstName}
            </Text>
            {myPrograms.length > 0 ? (
              <Text style={styles.aspirations} numberOfLines={1}>
                Preparing for {myPrograms.map((program) => program.programName).join(' · ')}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.push('/profile/notifications')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
            style={({ pressed }) => [styles.bell, pressed && styles.pressed]}>
            <Ionicons name="notifications-outline" size={22} color={Colors.text} />
            {unread > 0 ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <StudyCentreSearchBar
          placeholder="Search study centers, areas or cities"
          onPress={() => router.push({ pathname: '/(tabs)/study-centre', params: { near: '0' } })}
        />

        {banners.length > 0 ? (
          <View style={styles.bleed}>
            <BannerCarousel banners={banners} />
          </View>
        ) : null}

        {activeBooking.status === 'loading' ? <Skeleton height={150} radius={Radius.lg} /> : null}
        {activeBooking.status === 'success' && activeBooking.data ? (
          <ActiveBookingCard
            booking={activeBooking.data}
            onPress={() =>
              bookingService.isAwaitingPayment(activeBooking.data!)
                ? router.push({ pathname: '/study-centre/checkout', params: { bookingId: activeBooking.data!.id } })
                : router.push({ pathname: '/bookings/[id]', params: { id: activeBooking.data!.id } })
            }
          />
        ) : null}
        {activeBooking.status === 'success' && !activeBooking.data ? (
          <Pressable
            onPress={() => router.push('/(tabs)/study-centre')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.promo, pressed && styles.pressed]}>
            <View style={styles.promoIcon}>
              <Ionicons name="school-outline" size={22} color={Colors.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.promoTitle}>Book your study seat</Text>
              <Text style={styles.promoText}>Pick a center, choose your dates and seat, and pay in a minute.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
          </Pressable>
        ) : null}
        {activeBooking.status === 'error' ? (
          <Pressable onPress={loadBookings} style={styles.inlineError} accessibilityRole="button">
            <Text style={styles.inlineErrorText}>{activeBooking.error} · Tap to retry</Text>
          </Pressable>
        ) : null}

        <View style={styles.section}>
          <SectionTitle
            title="Near you"
            action={nearby.status === 'success' && nearby.data.length > 0 ? 'See all' : undefined}
            onActionPress={() => router.push('/(tabs)/study-centre')}
          />
          {placeName && nearby.status === 'success' ? (
            <Text style={styles.subtle}>
              {nearbyCity ? `Study centers in ${nearbyCity}, your current city` : `Within ${NEAR_RADIUS_KM} km of ${placeName}`}
            </Text>
          ) : null}
          {nearby.status === 'loading' || nearby.status === 'idle' ? <CardRowSkeleton /> : null}
          {nearby.status === 'success' && nearby.data.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
              {nearby.data.map((centre) => (
                <StudyCentreCard key={centre.id} studyCentre={centre} onPress={() => openCentre(centre)} width={220} />
              ))}
            </ScrollView>
          ) : null}
          {nearby.status === 'success' && nearby.data.length === 0 ? (
            <Text style={styles.subtle}>No study centers within {NEAR_RADIUS_KM} km yet. Try searching another area.</Text>
          ) : null}
          {nearby.status === 'error' ? (
            <View style={styles.locationCard}>
              <Ionicons name="location-outline" size={20} color={Colors.textSecondary} />
              <Text style={styles.locationText}>
                {nearby.error ?? locationError ?? 'Turn on location to see study centers near you.'}
              </Text>
              <Button label="Retry" variant="outline" onPress={loadNearby} style={styles.smallButton} />
            </View>
          ) : null}
        </View>

        {myPrograms.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle
              title="For your exam"
              action={forExam.data.length > 0 ? 'See all' : undefined}
              onActionPress={() =>
                router.push({
                  pathname: '/(tabs)/study-centre',
                  params: { programId: String(examProgramId ?? ''), near: '0' },
                })
              }
            />
            {myPrograms.length > 1 ? (
              <FilterChips
                options={myPrograms.map((program) => program.programName)}
                selected={myPrograms.find((program) => program.programId === examProgramId)?.programName ?? null}
                onSelect={(name) => {
                  const program = myPrograms.find((item) => item.programName === name);
                  if (program) setExamProgramId(program.programId);
                }}
              />
            ) : null}
            {forExam.status === 'loading' || forExam.status === 'idle' ? <CardRowSkeleton /> : null}
            {forExam.status === 'success' && forExam.data.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
                {forExam.data.map((centre) => (
                  <StudyCentreCard key={centre.id} studyCentre={centre} onPress={() => openCentre(centre)} width={220} />
                ))}
              </ScrollView>
            ) : null}
            {forExam.status === 'success' && forExam.data.length === 0 ? (
              <Text style={styles.subtle}>No study centers list this exam yet.</Text>
            ) : null}
            {forExam.status === 'error' ? <Text style={styles.subtle}>{forExam.error}</Text> : null}
          </View>
        ) : (
          <Pressable
            onPress={() => router.push({ pathname: '/profile/personal', params: { section: 'exam' } })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.promo, pressed && styles.pressed]}>
            <View style={styles.promoIcon}>
              <Ionicons name="ribbon-outline" size={22} color={Colors.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.promoTitle}>Tell us your exam</Text>
              <Text style={styles.promoText}>Add the exam you are preparing for to see study centers that suit it.</Text>
            </View>
          </Pressable>
        )}

        {offers.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle title="Offers" action={offers.length > 1 ? 'See all' : undefined} onActionPress={() => router.push('/offers')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
              {offers.slice(0, 5).map((offer) => (
                <View key={offer.id} style={styles.offer}>
                  <OfferCard offer={offer} />
                </View>
              ))}
            </ScrollView>
            <Text style={styles.subtle}>Eligible offers are applied automatically at checkout.</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  flex: {
    flex: 1,
  },
  logo: {
    ...Typography.captionBold,
    color: Colors.primary,
    letterSpacing: 2,
    marginBottom: Spacing.xxs,
  },
  greeting: {
    ...Typography.h2,
    color: Colors.text,
  },
  aspirations: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  bell: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.surface,
  },
  bellBadgeText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    color: Colors.white,
  },
  pressed: {
    opacity: 0.8,
  },
  section: {
    gap: Spacing.xs,
  },
  subtle: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  bleed: {
    marginHorizontal: -Spacing.lg,
  },
  carousel: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
    paddingRight: Spacing.lg,
  },
  promo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.primaryLight,
  },
  promoIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoTitle: {
    ...Typography.bodyBold,
    color: Colors.text,
  },
  promoText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  inlineError: {
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.errorLight,
  },
  inlineErrorText: {
    ...Typography.caption,
    color: Colors.text,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  locationText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  smallButton: {
    minHeight: 36,
    paddingVertical: Spacing.xxs,
    paddingHorizontal: Spacing.sm,
  },
  offer: {
    width: 280,
  },
}));
