import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FlowHeader } from '@/components/booking/FlowParts';
import { FilterSheet } from '@/components/study-centre/FilterSheet';
import { HallListCard } from '@/components/study-centre/HallListCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { ListSkeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/colors';
import { Typography } from '@/constants/typography';
import { Coordinates, DevicePosition, useLocation } from '@/hooks/useLocation';
import { usePrograms, useStudyCentreLocations, useStudyCentres } from '@/hooks/useStudyCentres';
import * as categoryService from '@/services/category.service';
import { Category } from '@/types/category';
import { StudyCentreSort } from '@/types/studyCentre';
import { DEFAULT_SPACE_KINDS, isBookableKind, openSpaceKind, spaceTypeIcon } from '@/utils/spaceType';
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
  const [sheetOpen, setSheetOpen] = useState(false);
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

  const isFiltered = Boolean(filters.query?.trim() || filters.programId || filters.categoryId || filters.city || selectedLocation);
  const emptyTitle =
    selectedLocation === NEAR_ME
      ? `No study halls within ${NEAR_ME_RADIUS_KM} km`
      : filters.query?.trim()
        ? 'No study halls match your search'
        : selectedCategory
          ? `No ${selectedCategory.name.toLowerCase()} listed yet`
          : 'No study halls found';

  const kinds = categories.length > 0 ? categories : DEFAULT_SPACE_KINDS;
  const activeFilters = Number(!!selectedLocation) + Number(!!filters.programId) + Number(sortBy !== 'recommended');
  const where =
    selectedLocation === NEAR_ME
      ? matchedCity
        ? `in ${matchedCity}`
        : `within ${NEAR_ME_RADIUS_KM} km`
      : selectedLocation
        ? `in ${selectedLocation}`
        : null;
  const subtitle =
    selectedLocation === NEAR_ME ? (placeName ?? (isLocating ? 'Finding you…' : 'Near you')) : (selectedLocation ?? 'All locations');
  const count = total ?? studyCentres.length;
  const resultLabel =
    status === 'success' ? `Show ${count} study hall${count === 1 ? '' : 's'}` : 'Show study halls';

  function clearAll() {
    setSelectedLocation(null);
    setFilters({ query: filters.query, sortBy: 'recommended' });
  }

  const header = (
    <View style={styles.header}>
      <FlowHeader title="Study halls" subtitle={subtitle} />

      <View style={styles.search}>
        <Ionicons name="search" size={20} color={Colors.primaryDark} />
        <TextInput
          value={filters.query ?? ''}
          onChangeText={(text) => setFilters({ ...filters, query: text })}
          placeholder="Search by name, area or city"
          placeholderTextColor={Colors.textMuted}
          autoFocus={params.focus === '1'}
          returnKeyType="search"
          accessibilityLabel="Search study halls"
          style={styles.searchInput}
        />
        {filters.query ? (
          <Pressable onPress={() => setFilters({ ...filters, query: '' })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* Kinds of space: study halls is this page; the others open their Coming soon page. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowScroll} contentContainerStyle={styles.row}>
        {kinds.map((kind) => {
          const here = isBookableKind(kind.name);
          return (
            <Pressable
              key={kind.id}
              onPress={() => !here && openSpaceKind(kind)}
              accessibilityRole="button"
              accessibilityState={{ selected: here }}
              accessibilityHint={here ? undefined : 'Opens a coming soon page'}
              style={[styles.kind, here && styles.kindOn]}>
              {here ? (
                <View style={styles.kindIcon}>
                  <Ionicons name={spaceTypeIcon(kind.name)} size={15} color={Colors.white} />
                </View>
              ) : null}
              <Text style={[styles.kindText, here && styles.kindTextOn]}>{kind.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Filters button, then the active filters (tap to remove), then quick toggles. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowScroll} contentContainerStyle={styles.row}>
        <Pressable
          onPress={() => setSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Filters${activeFilters ? `, ${activeFilters} active` : ''}`}
          style={styles.filtersButton}>
          <Ionicons name="options-outline" size={16} color={Colors.primaryDark} />
          <Text style={styles.filtersText}>Filters</Text>
          {activeFilters > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{activeFilters}</Text>
            </View>
          ) : null}
        </Pressable>
        {selectedLocation ? (
          <ActiveChip label={selectedLocation} onRemove={() => handleLocation(null)} />
        ) : (
          <QuickChip label={NEAR_ME} icon="navigate-outline" onPress={() => handleLocation(NEAR_ME)} />
        )}
        {selectedProgram ? (
          <ActiveChip label={selectedProgram.name} onRemove={() => setFilters({ ...filters, programId: undefined })} />
        ) : null}
        {sortBy !== 'recommended' ? (
          <ActiveChip label={SORTS.find((sort) => sort.key === sortBy)?.label ?? 'Sorted'} onRemove={() => handleSort('recommended')} />
        ) : (
          <QuickChip label="Price" icon="pricetag-outline" onPress={() => handleSort('priceLowToHigh')} />
        )}
      </ScrollView>

      {isLocating ? <Text style={styles.note}>Finding study halls near you…</Text> : null}
      {locationError ? <Text style={styles.note}>{locationError}</Text> : null}
      {selectedLocation === NEAR_ME && matchedCity && !isLocating ? (
        <Text style={styles.note}>Exact distances aren&apos;t available for these halls yet, so all halls in {matchedCity} are shown.</Text>
      ) : null}

      {status === 'success' ? (
        <View style={styles.countRow}>
          <Text style={styles.count} accessibilityLiveRegion="polite">
            <Text style={styles.countStrong}>
              {count} study hall{count === 1 ? '' : 's'}
            </Text>
            {where ? ` ${where}` : ''}
          </Text>
          <Pressable onPress={() => setSheetOpen(true)} accessibilityRole="button" accessibilityLabel="Change sort order" style={styles.sortButton}>
            <Ionicons name="swap-vertical" size={16} color={Colors.primaryDark} />
            <Text style={styles.sortText}>{SORTS.find((sort) => sort.key === sortBy)?.label}</Text>
          </Pressable>
        </View>
      ) : null}
      {status === 'loading' || status === 'idle' ? <ListSkeleton count={3} /> : null}
      {status === 'error' ? <ErrorMessage message={error ?? 'Unable to load study halls. Please try again.'} onRetry={refresh} /> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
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
          <View style={styles.item}>
            <HallListCard centre={item} onPress={() => router.push({ pathname: '/study-centre/[id]', params: { id: item.id } })} />
          </View>
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          status === 'success' ? (
            <View style={styles.item}>
              <EmptyState
                icon="business-outline"
                title={emptyTitle}
                message={isFiltered ? 'Try another area, exam or search term.' : 'New study halls are added regularly. Check back soon.'}
              />
              {isFiltered ? <Button label="Show all study halls" variant="outline" onPress={clearAll} /> : null}
            </View>
          ) : undefined
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={[styles.item, styles.footerLoader]}>
              <ActivityIndicator color={Colors.primary} />
            </View>
          ) : status === 'success' && studyCentres.length > 0 && !hasMore ? (
            <Text style={styles.end}>You have seen all {studyCentres.length} study halls</Text>
          ) : undefined
        }
      />

      <FilterSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onClearAll={activeFilters > 0 ? clearAll : undefined}
        resultLabel={resultLabel}
        sections={[
          {
            title: 'Location',
            options: [
              { key: NEAR_ME, label: NEAR_ME, icon: 'navigate-outline' },
              ...locations.map((location) => ({ key: location.city, label: location.city })),
            ],
            selected: selectedLocation,
            onSelect: (key) => handleLocation(key),
          },
          ...(programs.length > 0
            ? [
                {
                  title: 'Exam',
                  options: programs.map((program) => ({ key: String(program.id), label: program.name })),
                  selected: filters.programId != null ? String(filters.programId) : null,
                  onSelect: (key: string | null) => setFilters({ ...filters, programId: key ? Number(key) : undefined }),
                },
              ]
            : []),
          {
            title: 'Sort by',
            options: SORTS.map((sort) => ({ key: sort.key, label: sort.label })),
            selected: sortBy,
            clearable: false,
            onSelect: (key) => key && handleSort(key as StudyCentreSort),
          },
        ]}
      />
    </SafeAreaView>
  );
}

function ActiveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove filter ${label}`} style={[styles.chip, styles.chipOn]}>
      <Text style={[styles.chipText, styles.chipTextOn]}>{label}</Text>
      <Ionicons name="close" size={14} color={Colors.white} />
    </Pressable>
  );
}

function QuickChip({ label, icon, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.chip}>
      <Ionicons name={icon} size={15} color={Colors.text} />
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = createStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingBottom: 32,
  },
  header: {
    marginBottom: 12,
  },
  search: {
    marginTop: 12,
    marginHorizontal: 20,
    height: 52,
    borderRadius: 16,
    backgroundColor: Colors.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  searchInput: {
    ...Typography.caption,
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontFamily: Typography.captionBold.fontFamily,
    color: Colors.text,
    paddingVertical: 0,
    outlineStyle: 'none',
  } as object,
  rowScroll: {
    flexGrow: 0,
    marginTop: 12,
  },
  row: {
    gap: 8,
    paddingHorizontal: 20,
  },
  kind: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: Colors.tile,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kindOn: {
    backgroundColor: Colors.brandDeep,
    paddingLeft: 6,
  },
  kindIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindText: {
    ...Typography.captionBold,
    color: Colors.primaryDark,
  },
  kindTextOn: {
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.white,
  },
  filtersButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filtersText: {
    ...Typography.captionBold,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: Colors.brandDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...Typography.small,
    lineHeight: 14,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.white,
  },
  chip: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: Colors.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: {
    backgroundColor: Colors.brandDeep,
  },
  chipText: {
    ...Typography.captionBold,
    color: Colors.text,
  },
  chipTextOn: {
    color: Colors.white,
  },
  note: {
    ...Typography.small,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 10,
    marginHorizontal: 20,
  },
  countRow: {
    marginTop: 16,
    marginHorizontal: 20,
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  count: {
    ...Typography.captionBold,
    color: '#4B5563',
    flexShrink: 1,
  },
  countStrong: {
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.text,
  },
  sortButton: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sortText: {
    ...Typography.captionBold,
    fontFamily: Typography.h1.fontFamily,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  item: {
    paddingHorizontal: 20,
  },
  separator: {
    height: 16,
  },
  footerLoader: {
    paddingVertical: 16,
  },
  end: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 16,
  },
}));
