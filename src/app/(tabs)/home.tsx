import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/common/BrandMark';
import { ActiveBookingCard, NoBookingCard } from '@/components/home/ActiveBookingCard';
import { BannerCarousel } from '@/components/home/BannerCarousel';
import { CategoryRow } from '@/components/home/CategoryRow';
import { CompactHallCard, NewHallRow, PickCard, RecentChip } from '@/components/home/HallCards';
import { formatOfferDiscount } from '@/components/home/OfferCard';
import { CardRowSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Radius, Spacing } from '@/constants/spacing';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';
import { Coordinates, DevicePosition, useLocation } from '@/hooks/useLocation';
import { errorMessage } from '@/services/api';
import * as bannerService from '@/services/banner.service';
import * as bookingService from '@/services/booking.service';
import * as categoryService from '@/services/category.service';
import * as offerService from '@/services/offer.service';
import * as profileService from '@/services/profile.service';
import { getRecentlyViewed, RecentlyViewed } from '@/services/recentlyViewed.service';
import * as studyCentreService from '@/services/studyCentre.service';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import { Banner } from '@/types/banner';
import { Booking } from '@/types/booking';
import { Category } from '@/types/category';
import { DEFAULT_SPACE_KINDS, openSpaceKind } from '@/utils/spaceType';
import { AsyncStatus } from '@/types/common';
import { Offer } from '@/types/offer';
import { StudyCentre, StudyCentreFilters, StudyCentreSort } from '@/types/studyCentre';
import { UserProgram } from '@/types/user';
import { todayIso } from '@/utils/date';

const NEAR_RADIUS_KM = 10;
const PICKS_LIMIT = 10;
const LOCATION_WAIT_MS = 5000;

interface Section<T> {
  status: AsyncStatus;
  data: T;
  error: string | null;
}

type QuickSort = Extract<StudyCentreSort, 'priceLowToHigh' | 'nearest' | 'recommended'>;

const QUICK_SORTS: { key: QuickSort; label: string; icon: keyof typeof Ionicons.glyphMap; summary: string }[] = [
  { key: 'priceLowToHigh', label: 'Price', icon: 'pricetag-outline', summary: 'lowest price first' },
  { key: 'nearest', label: 'Nearest', icon: 'swap-vertical', summary: 'nearest first' },
  { key: 'recommended', label: 'Recommended', icon: 'sparkles-outline', summary: 'recommended first' },
];

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning,';
  if (hour < 17) return 'Good afternoon,';
  return 'Good evening,';
}

interface ActivePass {
  booking: Booking;
  groupSeats?: string[];
  groupAmount?: number;
  more: number;
}

/**
 * The pass shows one booking: seats on hold first (soonest hold expiry), then the one in use today, then the
 * next one. Seats booked together (one group) are shown together.
 */
function pickActiveBooking(bookings: Booking[]): ActivePass | null {
  const today = todayIso();
  const awaiting = bookings
    .filter((b) => bookingService.isAwaitingPayment(b))
    .sort((a, b) => (a.holdExpiresAt ?? '').localeCompare(b.holdExpiresAt ?? ''));
  const confirmed = bookings
    .filter((b) => b.status === 'CONFIRMED' && b.validTo >= today)
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  const chosen = awaiting[0] ?? confirmed[0];
  if (!chosen) return null;
  const sameGroup = (b: Booking) => !!chosen.groupReference && b.groupReference === chosen.groupReference;
  const group = chosen.groupReference ? [...awaiting, ...confirmed].filter(sameGroup) : [chosen];
  const others = new Set(
    [...awaiting, ...confirmed].filter((b) => !group.includes(b)).map((b) => b.groupReference ?? b.id)
  );
  return {
    booking: chosen,
    groupSeats: group.length > 1 ? group.flatMap((b) => b.seatNumbers) : undefined,
    groupAmount: group.length > 1 ? group.reduce((sum, b) => sum + b.amount, 0) : undefined,
    more: others.size,
  };
}

export default function HomeScreen() {
  const user = useAuthStore((state) => state.user);
  const updateUser = useAuthStore((state) => state.updateUser);
  const unread = useNotificationStore((state) => state.unreadCount);
  const refreshUnread = useNotificationStore((state) => state.refreshUnread);
  const { getCurrentPosition, isLocating, locationError, placeName } = useLocation();

  const [position, setPosition] = useState<DevicePosition | null>(null);
  const [locationChecked, setLocationChecked] = useState(false);
  const [pass, setPass] = useState<Section<ActivePass | null>>({ status: 'idle', data: null, error: null });
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [nearMe, setNearMe] = useState(true);
  const [sortBy, setSortBy] = useState<QuickSort | null>(null);
  const [picks, setPicks] = useState<Section<StudyCentre[]>>({ status: 'idle', data: [], error: null });
  const [matchedCity, setMatchedCity] = useState<string | null>(null);
  const [myPrograms, setMyPrograms] = useState<UserProgram[]>([]);
  const [forExam, setForExam] = useState<Section<StudyCentre[]>>({ status: 'idle', data: [], error: null });
  const [added, setAdded] = useState<StudyCentre[]>([]);
  const [recent, setRecent] = useState<RecentlyViewed[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const origin: Coordinates | null = position ? { latitude: position.latitude, longitude: position.longitude } : null;
  const nearActive = nearMe && !!position;
  const category = categories.find((item) => item.id === categoryId) ?? null;
  const spaceKinds = categories.length > 0 ? categories : DEFAULT_SPACE_KINDS;

  const locate = useCallback(async () => {
    const found = await getCurrentPosition();
    if (found) setPosition(found);
    setLocationChecked(true);
    return found;
  }, [getCurrentPosition]);

  const loadBookings = useCallback(async () => {
    setPass((current) => ({ ...current, status: current.status === 'success' ? 'success' : 'loading' }));
    try {
      const bookings = await bookingService.getMyBookings();
      setPass({ status: 'success', data: pickActiveBooking(bookings), error: null });
    } catch (err) {
      setPass({ status: 'error', data: null, error: errorMessage(err, 'Could not load your bookings') });
    }
  }, []);

  const loadProfile = useCallback(async () => {
    profileService.getProfile().then(updateUser).catch(() => undefined);
    setMyPrograms(await profileService.getMyPrograms().catch(() => []));
  }, [updateUser]);

  // Optional sections: a failure (or an older server) simply hides them.
  const loadExtras = useCallback(async () => {
    const [nextBanners, nextOffers, nextCategories] = await Promise.all([
      bannerService.getBanners().catch(() => [] as Banner[]),
      offerService.getActiveOffers().catch(() => [] as Offer[]),
      categoryService.getCategories().catch(() => [] as Category[]),
    ]);
    setBanners(nextBanners);
    setOffers(nextOffers);
    setCategories(nextCategories);
    setCategoryId((current) => (current != null && nextCategories.some((item) => item.id === current) ? current : null));
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadBookings();
      loadProfile();
      refreshUnread();
      getRecentlyViewed().then(setRecent);
    }, [loadBookings, loadProfile, refreshUnread])
  );

  useEffect(() => {
    // Deferred a tick so the first render isn't immediately re-rendered by the loading states.
    Promise.resolve().then(() => {
      loadExtras();
      locate();
    });
    // An unanswered location prompt must not hold Home back: load without it, and refresh once it arrives.
    const fallback = setTimeout(() => setLocationChecked(true), LOCATION_WAIT_MS);
    return () => clearTimeout(fallback);
  }, [loadExtras, locate]);

  const pickFilters = useMemo<StudyCentreFilters>(() => {
    const filters: StudyCentreFilters = { categoryId: categoryId ?? undefined, sortBy: sortBy ?? 'recommended' };
    if (nearActive && position) {
      Object.assign(filters, {
        latitude: position.latitude,
        longitude: position.longitude,
        radiusKm: NEAR_RADIUS_KM,
        nearCity: position.city,
      });
    }
    return filters;
  }, [categoryId, sortBy, nearActive, position]);

  // Top picks follow the category and quick filters.
  useEffect(() => {
    if (!locationChecked) return;
    let cancelled = false;
    Promise.resolve().then(() => !cancelled && setPicks((current) => ({ ...current, status: 'loading' })));
    studyCentreService
      .getStudyCentrePage(pickFilters, 0, origin ?? undefined, PICKS_LIMIT)
      .then((page) => {
        if (cancelled) return;
        setMatchedCity(page.matchedCity ?? null);
        setPicks({ status: 'success', data: page.items.slice(0, PICKS_LIMIT), error: null });
      })
      .catch(
        (err) =>
          !cancelled &&
          setPicks({ status: 'error', data: [], error: errorMessage(err, 'Could not load study spaces') })
      );
    return () => {
      cancelled = true;
    };
    // origin is derived from position, which pickFilters already tracks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickFilters, locationChecked, reloadToken]);

  const examProgram = myPrograms[0] ?? null;
  useEffect(() => {
    if (!locationChecked || !examProgram) return;
    let cancelled = false;
    Promise.resolve().then(() => !cancelled && setForExam((current) => ({ ...current, status: 'loading' })));
    studyCentreService
      .getStudyCentrePage({ programId: examProgram.programId, categoryId: categoryId ?? undefined }, 0, origin ?? undefined, 8)
      .then((page) => !cancelled && setForExam({ status: 'success', data: page.items, error: null }))
      .catch(
        (err) => !cancelled && setForExam({ status: 'error', data: [], error: errorMessage(err, 'Could not load study spaces') })
      );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examProgram?.programId, categoryId, locationChecked, position, reloadToken]);

  useEffect(() => {
    if (!locationChecked) return;
    let cancelled = false;
    studyCentreService
      .getStudyCentrePage({ sortBy: 'newest', categoryId: categoryId ?? undefined }, 0, origin ?? undefined, 3)
      .then((page) => !cancelled && setAdded(page.items.slice(0, 3)))
      .catch(() => !cancelled && setAdded([]));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId, locationChecked, position, reloadToken]);

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([loadBookings(), loadProfile(), loadExtras(), refreshUnread(), locate()]);
    setReloadToken((token) => token + 1);
    setRefreshing(false);
  }

  async function toggleNearMe() {
    if (nearMe && position) {
      setNearMe(false);
      return;
    }
    setNearMe(true);
    if (!position) await locate();
  }

  async function toggleSort(key: QuickSort) {
    if (sortBy === key) {
      setSortBy(null);
      return;
    }
    if (key === 'nearest' && !position && !(await locate())) return;
    setSortBy(key);
  }

  /** The listing with the same category, Near Me and order applied. */
  function openListing(extra: Record<string, string> = {}) {
    router.push({
      pathname: '/study-centre',
      params: {
        near: nearActive ? '1' : '0',
        ...(categoryId != null ? { categoryId: String(categoryId) } : {}),
        ...(sortBy ? { sort: sortBy } : {}),
        ...extra,
      },
    });
  }

  const openCentre = (id: string) => router.push({ pathname: '/study-centre/[id]', params: { id } });
  const firstName = user?.fullName?.split(' ')[0] || 'Aspirant';
  const activeCount = Number(nearActive) + Number(!!sortBy) + Number(categoryId != null);

  const what = category ? category.name.toLowerCase() : 'all study spaces';
  const summaryParts = [
    nearActive
      ? matchedCity
        ? `in ${matchedCity}`
        : `within ${NEAR_RADIUS_KM} km${placeName ? ` of ${placeName.split(',')[0]}` : ''}`
      : null,
    sortBy ? QUICK_SORTS.find((item) => item.key === sortBy)?.summary : null,
  ].filter(Boolean);
  const summary = `Showing ${what}${summaryParts.length ? ` · ${summaryParts.join(' · ')}` : ''}`;
  const picksSubtitle = [examProgram ? `Matched to ${examProgram.programName}` : null, nearActive ? 'near you' : null]
    .filter(Boolean)
    .join(' and ');

  const offer = offers[0] ?? null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brand}>
              <BrandMark />
              <Text style={styles.brandText}>SPACZ</Text>
            </View>
            <Pressable
              onPress={() => router.push('/profile/notifications')}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
              style={({ pressed }) => [styles.bell, pressed && styles.pressed]}>
              <Ionicons name="notifications-outline" size={22} color={Colors.primaryDark} />
              {unread > 0 ? (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>{unread > 9 ? '9+' : unread}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>

          <View>
            <Text style={styles.greeting}>{greeting()}</Text>
            <Text style={styles.name} numberOfLines={1}>
              {firstName}
            </Text>
            <Pressable
              onPress={locate}
              disabled={isLocating}
              accessibilityRole="button"
              accessibilityLabel={placeName ? `Your location: ${placeName}. Tap to refresh` : 'Use my location'}
              style={styles.locationRow}>
              <Ionicons name="location-outline" size={16} color={Colors.primary} />
              <Text style={styles.locationText} numberOfLines={1}>
                {isLocating ? 'Finding you…' : (placeName ?? (locationError ? 'Location off · Tap to use it' : 'Use my location'))}
              </Text>
              <Ionicons name="refresh" size={13} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <Pressable
            onPress={() => router.push({ pathname: '/study-centre', params: { near: '0', focus: '1' } })}
            accessibilityRole="search"
            accessibilityLabel="Search study spaces"
            style={({ pressed }) => [styles.search, pressed && styles.pressed]}>
            <Ionicons name="search" size={20} color={Colors.primaryDark} />
            <Text style={styles.searchText}>Find your perfect study space...</Text>
          </Pressable>
        </View>

        {/* Banners */}
        {banners.length > 0 ? (
          <View style={styles.block}>
            <BannerCarousel banners={banners} inset={Spacing.lg - 4} />
          </View>
        ) : null}

        {/* Categories: each kind of space opens its own page (study halls: the listing; the rest: Coming soon).
            With no categories on the server yet, the standard kinds are shown as navigation only. */}
        <View style={styles.sectionWide}>
          <SectionHeader title="Explore by space" action="See all" onAction={() => openListing()} />
          <CategoryRow
            categories={spaceKinds}
            selectedId={null}
            onSelect={(id) => {
              const picked = spaceKinds.find((item) => item.id === id);
              if (picked) openSpaceKind(picked);
            }}
          />
        </View>

        {/* Quick filters */}
        <View style={styles.block}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => openListing()}
              accessibilityRole="button"
              accessibilityLabel={`All filters${activeCount ? `, ${activeCount} on` : ''}`}
              style={({ pressed }) => [styles.filtersButton, pressed && styles.pressed]}>
              <Ionicons name="options-outline" size={16} color={Colors.primaryDark} />
              <Text style={styles.filtersText}>Filters</Text>
              {activeCount ? (
                <View style={styles.countPill}>
                  <Text style={styles.countText}>{activeCount}</Text>
                </View>
              ) : null}
            </Pressable>
            <Chip label="Near Me" icon="navigate-outline" selected={nearActive} onPress={toggleNearMe} />
            {QUICK_SORTS.map((item) => (
              <Chip
                key={item.key}
                label={item.label}
                icon={item.icon}
                selected={sortBy === item.key}
                onPress={() => toggleSort(item.key)}
              />
            ))}
          </ScrollView>
          <Text style={styles.summary}>{summary}</Text>
        </View>

        {/* Booking pass */}
        <View style={styles.padded}>
          {pass.status === 'loading' || pass.status === 'idle' ? <Skeleton height={156} radius={22} /> : null}
          {pass.status === 'success' && pass.data ? (
            <ActiveBookingCard
              booking={pass.data.booking}
              groupSeats={pass.data.groupSeats}
              groupAmount={pass.data.groupAmount}
              moreCount={pass.data.more}
              onMorePress={() => router.push('/bookings')}
              onPress={() =>
                bookingService.isAwaitingPayment(pass.data!.booking)
                  ? router.push({ pathname: '/study-centre/checkout', params: { bookingId: pass.data!.booking.id } })
                  : router.push({ pathname: '/bookings/[id]', params: { id: pass.data!.booking.id } })
              }
            />
          ) : null}
          {pass.status === 'success' && !pass.data ? <NoBookingCard onPress={() => openListing()} /> : null}
          {pass.status === 'error' ? (
            <Pressable onPress={loadBookings} style={styles.inlineError} accessibilityRole="button">
              <Text style={styles.inlineErrorText}>{pass.error} · Tap to retry</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Top picks */}
        <View style={styles.sectionWide}>
          <SectionHeader
            title="Top picks for you"
            subtitle={picksSubtitle || undefined}
            action={picks.status === 'success' && picks.data.length > 0 ? 'See all' : undefined}
            onAction={() => openListing()}
          />
          {picks.status === 'loading' || picks.status === 'idle' ? (
            <View style={styles.padded}>
              <CardRowSkeleton />
            </View>
          ) : null}
          {picks.status === 'success' && picks.data.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
              {picks.data.map((centre) => (
                <PickCard
                  key={centre.id}
                  centre={centre}
                  preferredProgramIds={myPrograms.map((program) => program.programId)}
                  onPress={() => openCentre(centre.id)}
                />
              ))}
            </ScrollView>
          ) : null}
          {picks.status === 'success' && picks.data.length === 0 ? (
            <View style={[styles.padded, styles.emptyCard]}>
              <Ionicons name="search-outline" size={22} color={Colors.textSecondary} />
              <Text style={styles.emptyText}>
                {category
                  ? `No ${category.name.toLowerCase()} ${nearActive ? `within ${NEAR_RADIUS_KM} km yet` : 'listed yet'}.`
                  : nearActive
                    ? `No study spaces within ${NEAR_RADIUS_KM} km yet.`
                    : 'No study spaces listed yet.'}
              </Text>
              {nearActive || category ? (
                <Pressable
                  onPress={() => {
                    setNearMe(false);
                    setCategoryId(null);
                  }}
                  accessibilityRole="button"
                  hitSlop={8}>
                  <Text style={styles.link}>Show all</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {picks.status === 'error' ? (
            <Pressable onPress={() => setReloadToken((t) => t + 1)} style={[styles.padded, styles.inlineError]} accessibilityRole="button">
              <Text style={styles.inlineErrorText}>{picks.error} · Tap to retry</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Offer */}
        {offer ? (
          <View style={styles.padded}>
            <SectionHeader
              title="Offers for you"
              inset={false}
              action={offers.length > 1 ? 'See all' : undefined}
              onAction={() => router.push('/offers')}
            />
            <Pressable
              onPress={() => router.push('/offers')}
              accessibilityRole="button"
              accessibilityLabel={`${offer.title}. ${formatOfferDiscount(offer)}. Applied automatically at checkout`}
              style={({ pressed }) => [styles.offer, pressed && styles.pressed]}>
              <View style={styles.offerBadge}>
                <Text style={styles.offerBadgeText} numberOfLines={1} adjustsFontSizeToFit>
                  {offer.discountType === 'PERCENTAGE' ? `${offer.discountValue}%` : 'OFF'}
                </Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.offerTitle} numberOfLines={2}>
                  {offer.title}
                </Text>
                <Text style={styles.offerSub} numberOfLines={1}>
                  {formatOfferDiscount(offer)} · Applied automatically at checkout
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={Colors.warningText} />
            </Pressable>
          </View>
        ) : null}

        {/* For your exam */}
        {examProgram ? (
          <View style={styles.sectionWide}>
            <SectionHeader
              title={`Popular with ${examProgram.programName} aspirants`}
              action="Change"
              onAction={() => router.push({ pathname: '/profile/personal', params: { section: 'exam' } })}
            />
            {forExam.status === 'loading' || forExam.status === 'idle' ? (
              <View style={styles.padded}>
                <CardRowSkeleton />
              </View>
            ) : null}
            {forExam.status === 'success' && forExam.data.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
                {forExam.data.map((centre) => (
                  <CompactHallCard key={centre.id} centre={centre} onPress={() => openCentre(centre.id)} />
                ))}
              </ScrollView>
            ) : null}
            {forExam.status === 'success' && forExam.data.length === 0 ? (
              <Text style={[styles.padded, styles.muted]}>No study spaces list {examProgram.programName} yet.</Text>
            ) : null}
            {forExam.status === 'error' ? <Text style={[styles.padded, styles.muted]}>{forExam.error}</Text> : null}
          </View>
        ) : (
          <View style={styles.padded}>
            <Pressable
              onPress={() => router.push({ pathname: '/profile/personal', params: { section: 'exam' } })}
              accessibilityRole="button"
              style={({ pressed }) => [styles.promo, pressed && styles.pressed]}>
              <View style={styles.promoIcon}>
                <Ionicons name="ribbon-outline" size={22} color={Colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.promoTitle}>Tell us your exam</Text>
                <Text style={styles.promoText}>See study spaces popular with students preparing for it.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
            </Pressable>
          </View>
        )}

        {/* Recently added */}
        {added.length > 0 ? (
          <View style={styles.padded}>
            <SectionHeader title="Recently added" inset={false} action="See all" onAction={() => openListing({ sort: 'newest' })} />
            <View style={styles.addedList}>
              {added.map((centre) => (
                <NewHallRow key={centre.id} centre={centre} onPress={() => openCentre(centre.id)} />
              ))}
            </View>
          </View>
        ) : null}

        {/* Recently viewed (on this device) */}
        {recent.length > 0 ? (
          <View style={styles.sectionWide}>
            <SectionHeader title="Recently viewed" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.rail, styles.recentRail]}>
              {recent.map((item) => (
                <RecentChip key={item.id} item={item} onPress={() => openCentre(item.id)} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.padded}>
          <Pressable
            onPress={() => router.push({ pathname: '/study-centre', params: { near: '0' } })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}>
            <Text style={styles.seeAllText}>See all study spaces</Text>
            <Ionicons name="arrow-forward" size={18} color={Colors.primaryDark} />
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionHeader({
  title,
  subtitle,
  action,
  onAction,
  inset = true,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  onAction?: () => void;
  inset?: boolean;
}) {
  return (
    <View style={[styles.sectionHeader, inset && styles.padded]}>
      <View style={styles.sectionTitleRow}>
        <Text style={styles.sectionTitle} accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {action && onAction ? (
          <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${action}: ${title}`}>
            <Text style={styles.link}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

function Chip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}>
      <Ionicons name={icon} size={16} color={selected ? Colors.white : Colors.text} />
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const PAD = Spacing.lg - 4;

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: 28,
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.85,
  },
  padded: {
    paddingHorizontal: PAD,
  },
  block: {
    gap: 0,
  },
  sectionWide: {
    gap: 14,
  },
  header: {
    paddingHorizontal: PAD,
    gap: Spacing.md,
  },
  brandRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandText: {
    ...Typography.bodyBold,
    fontWeight: '700',
    letterSpacing: 2,
    color: Colors.primaryDark,
  },
  bell: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.field,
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
    backgroundColor: '#D92D20',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.field,
  },
  bellBadgeText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    color: Colors.white,
  },
  greeting: {
    ...Typography.body,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  name: {
    ...Typography.h1,
    color: Colors.text,
  },
  locationRow: {
    marginTop: Spacing.xs,
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  locationText: {
    ...Typography.captionBold,
    color: Colors.primaryDark,
    flexShrink: 1,
  },
  search: {
    height: 52,
    borderRadius: Radius.lg,
    backgroundColor: Colors.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  searchText: {
    ...Typography.body,
    fontSize: 14,
    color: Colors.textSecondary,
    flex: 1,
  },
  sectionHeader: {
    gap: 4,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.h3,
    fontWeight: '700',
    color: Colors.text,
    flexShrink: 1,
  },
  sectionSubtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  link: {
    ...Typography.captionBold,
    color: Colors.primary,
  },
  chipRow: {
    gap: Spacing.xs,
    paddingHorizontal: PAD,
  },
  filtersButton: {
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.primaryDark,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filtersText: {
    ...Typography.captionBold,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  countPill: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: Colors.brandDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: Colors.white,
  },
  chip: {
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.field,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipSelected: {
    backgroundColor: Colors.brandDeep,
  },
  chipText: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  chipTextSelected: {
    color: Colors.white,
  },
  summary: {
    ...Typography.small,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 10,
    paddingHorizontal: PAD,
  },
  rail: {
    gap: Spacing.sm,
    paddingHorizontal: PAD,
    paddingBottom: Spacing.xs,
  },
  recentRail: {
    gap: 10,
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
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    marginHorizontal: PAD,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  emptyText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  muted: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  offer: {
    marginTop: Spacing.sm,
    minHeight: 96,
    borderRadius: 18,
    backgroundColor: Colors.warningLight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  offerBadge: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  offerBadgeText: {
    ...Typography.h3,
    fontWeight: '700',
    color: '#123B6D',
  },
  offerTitle: {
    ...Typography.bodyBold,
    fontWeight: '700',
    lineHeight: 20,
    color: Colors.text,
  },
  offerSub: {
    ...Typography.caption,
    fontSize: 12.5,
    color: Colors.warningText,
    marginTop: 2,
  },
  promo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 18,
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
  addedList: {
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  seeAll: {
    height: 52,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  seeAllText: {
    ...Typography.bodyBold,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
}));
