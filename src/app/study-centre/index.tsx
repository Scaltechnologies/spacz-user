import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SectionTitle } from '@/components/common/SectionTitle';
import { FilterChips } from '@/components/study-centre/FilterChips';
import { StudyCentreCard } from '@/components/study-centre/StudyCentreCard';
import { StudyCentreSearchBar } from '@/components/study-centre/StudyCentreSearchBar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { CardRowSkeleton, ListSkeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Coordinates, DevicePosition, useLocation } from '@/hooks/useLocation';
import { usePrograms, useStudyCentreLocations, useStudyCentres } from '@/hooks/useStudyCentres';
import * as categoryService from '@/services/category.service';
import * as profileService from '@/services/profile.service';
import { FEATURED_LIMIT } from '@/services/studyCentre.service';
import { Category } from '@/types/category';
import { StudyCentre, StudyCentreSort } from '@/types/studyCentre';
import { createStyles } from '@/constants/theme';

const NEAR_ME = 'Near Me';
const NEAR_ME_RADIUS_KM = 10;

/** Nearby-search filters for a device position (the city is only a fallback, never a filter of its own). */
const nearFilters = (position: DevicePosition) => ({
  latitude: position.latitude,
  longitude: position.longitude,
  radiusKm: NEAR_ME_RADIUS_KM,
  nearCity: position.city,
});

const SORT_KEYS: StudyCentreSort[] = ['recommended', 'newest', 'nearest', 'priceLowToHigh', 'priceHighToLow'];
const asSort = (value?: string): StudyCentreSort | undefined =>
  SORT_KEYS.includes(value as StudyCentreSort) ? (value as StudyCentreSort) : undefined;
const asId = (value?: string): number | undefined => (value && Number.isFinite(Number(value)) ? Number(value) : undefined);

const SORTS: { key: StudyCentreSort; label: string }[] = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'newest', label: 'Recently added' },
  { key: 'nearest', label: 'Nearest' },
  { key: 'priceLowToHigh', label: 'Price: low to high' },
  { key: 'priceHighToLow', label: 'Price: high to low' },
];

export default function StudyCentreScreen() {
  const params = useLocalSearchParams<{
    query?: string;
    near?: string;
    programId?: string;
    categoryId?: string;
    sort?: string;
    focus?: string;
  }>();
  const { getCurrentPosition, isLocating, locationError, placeName } = useLocation();
  const locations = useStudyCentreLocations();
  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [locationChecked, setLocationChecked] = useState(false);
  const { studyCentres, status, error, filters, setFilters, refresh, loadMore, loadingMore, hasMore, total, matchedCity } =
    useStudyCentres(
      {
        query: params.query,
        programId: asId(params.programId),
        categoryId: asId(params.categoryId),
        sortBy: asSort(params.sort),
      },
      locationChecked,
      origin
    );
  const { programs } = usePrograms();
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => {
    categoryService
      .getCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);
  const selectedCategory = categories.find((category) => category.id === filters.categoryId);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const [myProgramIds, setMyProgramIds] = useState<number[]>([]);
  const selectedProgram = programs.find((program) => program.id === filters.programId);
  const sortBy = filters.sortBy ?? 'recommended';

  // First visit: find the student, then open on nearby halls (or everything if location is unavailable).
  useEffect(() => {
    let cancelled = false;
    getCurrentPosition().then((position) => {
      if (cancelled) return;
      if (position) {
        setOrigin(position);
        if (!params.query && params.near !== '0') {
          setSelectedLocation(NEAR_ME);
          setFilters((current) => ({ ...current, ...nearFilters(position) }));
        }
      }
      setLocationChecked(true);
    });
    // An unanswered location prompt must not hold the list back: show everything, refine once it answers.
    const fallback = setTimeout(() => !cancelled && setLocationChecked(true), 5000);
    return () => {
      cancelled = true;
      clearTimeout(fallback);
    };
    // run once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arriving from Home with a search, exam, category or order: apply it.
  useEffect(() => {
    if (params.query == null && params.programId == null && params.categoryId == null && params.sort == null) return;
    setFilters((current) => ({
      ...current,
      query: params.query ?? current.query,
      programId: asId(params.programId) ?? current.programId,
      categoryId: params.categoryId != null ? asId(params.categoryId) : current.categoryId,
      sortBy: asSort(params.sort) ?? current.sortBy,
    }));
  }, [params.query, params.programId, params.categoryId, params.sort, setFilters]);

  useFocusEffect(
    useCallback(() => {
      profileService
        .getMyPrograms()
        .then((items) => setMyProgramIds(items.map((item) => item.programId)))
        .catch(() => undefined);
    }, [])
  );

  /** Up to five halls: ones matching the student's exams first, then those with photos. */
  const featured = useMemo(() => {
    const score = (centre: StudyCentre) =>
      Number(centre.programs.some((program) => myProgramIds.includes(program.id))) * 2 + Number(!!centre.imageUrl);
    return [...studyCentres].sort((a, b) => score(b) - score(a)).slice(0, FEATURED_LIMIT);
  }, [studyCentres, myProgramIds]);

  async function handleLocation(value: string | null) {
    const { latitude, longitude, radiusKm, city, nearCity, ...rest } = filters;
    if (value === NEAR_ME) {
      setSelectedLocation(NEAR_ME);
      const position = await getCurrentPosition();
      if (!position) {
        setSelectedLocation(null);
        setFilters(rest);
        return;
      }
      setOrigin(position);
      setFilters({ ...rest, ...nearFilters(position) });
      return;
    }
    setSelectedLocation(value);
    setFilters(value ? { ...rest, city: value } : rest);
  }

  async function handleSort(key: StudyCentreSort) {
    if (key === 'nearest' && !origin) {
      const position = await getCurrentPosition();
      if (!position) return;
      setOrigin(position);
    }
    setFilters((current) => ({ ...current, sortBy: key }));
  }

  const isFiltered = Boolean(
    filters.query?.trim() || filters.programId || filters.categoryId || filters.city || selectedLocation
  );
  const emptyTitle =
    selectedLocation === NEAR_ME
      ? `No study centers within ${NEAR_ME_RADIUS_KM} km`
      : filters.query?.trim()
        ? 'No study centers match your search'
        : selectedCategory
          ? `No ${selectedCategory.name.toLowerCase()} listed yet`
        : 'No study centers found';
  const showFeatured = !filters.query?.trim() && featured.length > 1;

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.back}>
          <Ionicons name="arrow-back" size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.screenTitle}>Find a study space</Text>
      </View>
      <StudyCentreSearchBar
        value={filters.query ?? ''}
        onChangeText={(text) => setFilters({ ...filters, query: text })}
        autoFocus={params.focus === '1'}
      />

      {categories.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.filterLabel}>Space</Text>
          <FilterChips
            options={categories.map((category) => category.name)}
            selected={selectedCategory?.name ?? null}
            onSelect={(value) =>
              setFilters({ ...filters, categoryId: categories.find((category) => category.name === value)?.id })
            }
          />
        </View>
      ) : null}

      <FilterChips
        options={[NEAR_ME, ...locations.map((location) => location.city)]}
        selected={selectedLocation}
        onSelect={handleLocation}
        leadingIcon="navigate-outline"
      />
      {selectedLocation === NEAR_ME && !isLocating ? (
        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={16} color={Colors.primary} />
          <Text style={styles.locationText}>
            {matchedCity
              ? `Study centers in ${matchedCity}, your current city (exact distances aren't available for these centers yet)`
              : `Within ${NEAR_ME_RADIUS_KM} km of ${placeName ?? 'your current location'}`}
          </Text>
        </View>
      ) : null}
      {isLocating ? <Text style={styles.note}>Finding study centers near you…</Text> : null}
      {locationError ? <Text style={styles.note}>{locationError}</Text> : null}

      {programs.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.filterLabel}>Exam</Text>
          <FilterChips
            options={programs.map((program) => program.name)}
            selected={selectedProgram?.name ?? null}
            onSelect={(value) =>
              setFilters({ ...filters, programId: programs.find((program) => program.name === value)?.id })
            }
          />
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.filterLabel}>Sort by</Text>
        <FilterChips
          options={SORTS.map((sort) => sort.label)}
          selected={SORTS.find((sort) => sort.key === sortBy)?.label ?? null}
          onSelect={(label) => handleSort(SORTS.find((sort) => sort.label === label)?.key ?? 'recommended')}
        />
      </View>

      {status === 'success' && showFeatured ? (
        <View style={styles.section}>
          <SectionTitle title="Top picks for you" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
            {featured.map((centre) => (
              <StudyCentreCard
                key={centre.id}
                studyCentre={centre}
                onPress={() => router.push({ pathname: '/study-centre/[id]', params: { id: centre.id } })}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {status === 'success' && studyCentres.length > 0 ? (
        <SectionTitle title={`All centers${total ? ` (${total})` : ''}`} />
      ) : null}
      {status === 'loading' || status === 'idle' ? (
        <>
          <CardRowSkeleton />
          <ListSkeleton count={3} />
        </>
      ) : null}
      {status === 'error' ? (
        <ErrorMessage message={error ?? 'Unable to load study centers. Please try again.'} onRetry={refresh} />
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={status === 'success' ? studyCentres : []}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => (
          <StudyCentreCard
            variant="row"
            studyCentre={item}
            onPress={() => router.push({ pathname: '/study-centre/[id]', params: { id: item.id } })}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          status === 'success' ? (
            <View>
              <EmptyState
                icon="business-outline"
                title={emptyTitle}
                message={isFiltered ? 'Try another area, space, exam or search term.' : 'New study centers are added regularly. Check back soon.'}
              />
              {isFiltered ? (
                <Button
                  label="Show all study centers"
                  variant="outline"
                  onPress={() => {
                    setSelectedLocation(null);
                    setFilters({ sortBy: filters.sortBy });
                  }}
                />
              ) : null}
            </View>
          ) : undefined
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator color={Colors.primary} style={styles.footerLoader} />
          ) : status === 'success' && studyCentres.length > 0 && !hasMore ? (
            <Text style={styles.end}>You have seen all {studyCentres.length} centers</Text>
          ) : undefined
        }
      />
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
  },
  header: {
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  back: {
    width: 40,
    height: 40,
    marginLeft: -Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenTitle: {
    ...Typography.h2,
    color: Colors.text,
  },
  section: {
    gap: Spacing.xs,
  },
  filterLabel: {
    ...Typography.small,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  carousel: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
    paddingRight: Spacing.lg,
  },
  separator: {
    height: Spacing.sm,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  locationText: {
    ...Typography.captionBold,
    color: Colors.text,
    flexShrink: 1,
  },
  note: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  footerLoader: {
    marginVertical: Spacing.md,
  },
  end: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: Spacing.md,
  },
}));
