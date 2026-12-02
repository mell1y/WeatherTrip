import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AttractionCard } from '../../components/AttractionCard';
import { AttractionDetailModal } from '../../components/AttractionDetailModal';
import {
  DEFAULT_FILTERS,
  FilterSheet,
  countActive,
  type Filters,
} from '../../components/FilterSheet';
import { useLocation } from '../../contexts/LocationContext';
import { useSaved } from '../../contexts/SavedContext';
import { useSettings } from '../../contexts/SettingsContext';
import type { Attraction } from '../../types';
import { useAttractions } from '../../utils/attractionsStore';
import { DISTRICTS, distanceKm, type Point } from '../../utils/geo';
import { whyLine } from '../../utils/picks';

const HINT_KEY = 'hint_tap_for_details_dismissed';

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

function matches(a: Attraction, f: Filters, q: string) {
  return (
    (f.setting === 'all' || a.setting === f.setting) &&
    (f.price === 'all' || (f.price === 'free' ? a.priceMYR === 0 : a.priceMYR > 0)) &&
    (f.category === 'all' || a.interest === f.category) &&
    a.name.toLowerCase().includes(q)
  );
}

function summary(f: Filters) {
  return [
    f.setting !== 'all' && (f.setting === 'indoor' ? 'Indoor' : 'Outdoor'),
    f.price !== 'all' && (f.price === 'free' ? 'Free' : 'Paid'),
    f.category !== 'all' && f.category[0].toUpperCase() + f.category.slice(1),
  ]
    .filter(Boolean)
    .join(' · ');
}

type Row = { attraction: Attraction; km: number | null };
const keyExtractor = (item: Row) => item.attraction.id;

export default function ExploreScreen() {
  const router = useRouter();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const attractions = useAttractions();
  const { blacklistedIds } = useSaved();
  const { homeDistrict } = useSettings();
  const { coords, denied, loading, requestLocation, clearLocation } = useLocation();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [district, setDistrict] = useState<string | null>(null);
  const [selected, setSelected] = useState<Row | null>(null);
  const [showHint, setShowHint] = useState(false);
  const listRef = useRef<FlatList<Row>>(null);

  const debouncedQuery = useDebounced(query.trim().toLowerCase(), 250);
  const dFilters = useDeferredValue(filters);
  const activeCount = countActive(filters);

  // Stable set so the list only recomputes when the blacklist really changes
  const blacklistKey = blacklistedIds.join('|');
  const blacklist = useMemo(() => new Set(blacklistedIds), [blacklistKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Beginner tip: shown until dismissed once
  useEffect(() => {
    AsyncStorage.getItem(HINT_KEY)
      .then((v) => setShowHint(v !== '1'))
      .catch(() => setShowHint(true));
  }, []);

  const dismissHint = useCallback(() => {
    setShowHint(false);
    AsyncStorage.setItem(HINT_KEY, '1').catch(() => {});
  }, []);

    // GPS wins; then the district picked here; then the home district from Settings
  const activeDistrict = district ?? homeDistrict;
  const center: Point | null =
    coords ?? DISTRICTS.find((d) => d.name === activeDistrict)?.center ?? null;

  const visible: Row[] = useMemo(() => {
    const rows = attractions
      .filter((a) => !blacklist.has(a.id) && matches(a, dFilters, debouncedQuery))
      .map((a) => ({ attraction: a, km: center ? distanceKm(center, a) : null }));
    if (center) rows.sort((x, y) => (x.km ?? 0) - (y.km ?? 0));
    return rows;
  }, [attractions, blacklist, dFilters, debouncedQuery, center]);

  const countFor = useCallback(
    (f: Filters) =>
      attractions.filter((a) => !blacklist.has(a.id) && matches(a, f, debouncedQuery)).length,
    [attractions, blacklist, debouncedQuery]
  );

  const kmById = useMemo(() => new Map(visible.map((r) => [r.attraction.id, r.km])), [visible]);

  const openDetail = useCallback(
    (a: Attraction) => setSelected({ attraction: a, km: kmById.get(a.id) ?? null }),
    [kmById]
  );

  // Opened from the Saved tab: scroll to the place and open its popup
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const centerRef = useRef(center);
  centerRef.current = center;

  useEffect(() => {
    if (!focus) return;
    const target = attractions.find((a) => a.id === focus);
    router.setParams({ focus: undefined }); // so tapping the same card again re-triggers
    if (!target) return;

    // Let the tab switch finish first. No cleanup on purpose: clearing the
    // param re-runs this effect and a cleanup would cancel the timer.
    setTimeout(() => {
      const index = visibleRef.current.findIndex((r) => r.attraction.id === target.id);
      if (index >= 0) listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
      const c = centerRef.current;
      setSelected({ attraction: target, km: c ? distanceKm(c, target) : null });
    }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, attractions]);

  const renderItem = useCallback(
    ({ item }: { item: Row }) => (
      <View>
        <AttractionCard
          attraction={item.attraction}
          note={whyLine(item.attraction)}
          onPress={openDetail}
        />
        {item.km !== null && (
          <Text className="mb-2 px-1 text-muted dark:text-muted-dark">
            {item.km.toFixed(1)} km away
          </Text>
        )}
      </View>
    ),
    [openDetail]
  );

  return (
    <View className="flex-1 bg-screen p-4 dark:bg-screen-dark">
      {/* Title row: shares the strip with the floating gear (mr-14 keeps clear of it) */}
      <View style={{ height: 52, justifyContent: 'center' }} className="mr-14">
        <Text className="font-serif text-2xl text-ink dark:text-ink-dark">Explore Johor</Text>
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search places"
        placeholderTextColor="#9ca3af"
        className="mb-3 rounded-lg border border-line bg-surface px-3 py-2 text-ink dark:border-line-dark dark:bg-surface-dark dark:text-ink-dark"
      />

      {/* Filter + location controls */}
      <View className="mb-2 flex-row items-center gap-2">
        <Pressable
          onPress={() => setSheetOpen(true)}
          className={`flex-row items-center gap-1.5 rounded-lg border px-3 py-2 ${
            activeCount > 0
              ? 'border-brand bg-brand/10'
              : 'border-line bg-surface dark:border-line-dark dark:bg-surface-dark'
          }`}
        >
          <Ionicons name="options-outline" size={18} color="#D97706" />
          <Text className="text-ink dark:text-ink-dark">Filter</Text>
          {activeCount > 0 && (
            <View className="h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1">
              <Text className="text-xs text-white">{activeCount}</Text>
            </View>
          )}
        </Pressable>

        <Pressable
          onPress={() => {
            setDistrict(null);
            requestLocation();
          }}
          disabled={loading}
          className="flex-1 flex-row items-center justify-center gap-2 rounded-lg bg-brand px-3 py-2"
        >
          {loading && <ActivityIndicator color="#fff" />}
          <Text className="text-white" numberOfLines={1}>
            {coords ? 'Location on · refresh' : 'Use my location'}
          </Text>
        </Pressable>

        {coords && (
          <Pressable
            onPress={clearLocation}
            accessibilityLabel="Turn off location"
            className="flex-row items-center gap-1 rounded-lg border border-line bg-surface px-3 py-2 dark:border-line-dark dark:bg-surface-dark"
          >
            <Ionicons name="location-outline" size={16} color="#9ca3af" />
            <Text className="text-muted dark:text-muted-dark">Off</Text>
          </Pressable>
        )}
      </View>

      {denied && !coords && (
        <Text className="mb-2 text-muted dark:text-muted-dark">
          Location is off. Pick a district to sort by distance:
        </Text>
      )}

      {!coords && (denied || district) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">
          <View className="flex-row gap-2">
            {DISTRICTS.map((d) => {
              const active = district === d.name;
              return (
                <Pressable
                  key={d.name}
                  onPress={() => setDistrict(active ? null : d.name)}
                  className={`rounded-full px-3 py-1.5 ${
                    active ? 'bg-brand' : 'bg-surface dark:bg-surface-dark'
                  }`}
                >
                  <Text className={active ? 'text-white' : 'text-muted dark:text-muted-dark'}>
                    {d.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}

      {/* First-time tip */}
      {showHint && (
        <View className="mb-2 flex-row items-center gap-2 rounded-lg border border-brand/40 bg-brand/10 px-3 py-2">
          <Ionicons name="hand-left-outline" size={18} color="#D97706" />
          <Text className="flex-1 text-xs text-ink dark:text-ink-dark">
            Tip: tap any place to see its full details and where it is on the map.
          </Text>
          <Pressable onPress={dismissHint} hitSlop={10} accessibilityLabel="Dismiss tip">
            <Ionicons name="close" size={18} color="#9ca3af" />
          </Pressable>
        </View>
      )}

      <Text className="mb-2 text-xs text-muted dark:text-muted-dark">
        {visible.length} place{visible.length === 1 ? '' : 's'}
        {activeCount > 0 ? ` · ${summary(filters)}` : ''}
        {center ? ' · nearest first' : ''}
      </Text>

      <FlatList
        ref={listRef}
        data={visible}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews
        onScrollToIndexFailed={(info) =>
          listRef.current?.scrollToOffset({
            offset: info.averageItemLength * info.index,
            animated: true,
          })
        }
        ListEmptyComponent={
          <Text className="mt-6 px-6 text-center text-muted dark:text-muted-dark">
            Nothing matches. Try a different search or reset the filters.
          </Text>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />

      <FilterSheet
        visible={sheetOpen}
        applied={filters}
        countFor={countFor}
        onApply={setFilters}
        onClose={() => setSheetOpen(false)}
      />

      <AttractionDetailModal
        attraction={selected?.attraction ?? null}
        km={selected?.km ?? null}
        user={coords}
        onClose={() => setSelected(null)}
      />
    </View>
  );
}