// app/(tabs)/explore.tsx
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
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
import { JohorMap } from '../../components/JohorMap';
import { useLocation } from '../../contexts/LocationContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import type { Setting } from '../../types';
import { useAttractions } from '../../utils/attractionsStore';
import { DISTRICTS, distanceKm, type Point } from '../../utils/geo';

type SettingFilter = 'all' | Setting;
const FILTERS: { value: SettingFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'indoor', label: 'Indoor' },
];

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

type Row = {
  attraction: ReturnType<typeof useAttractions>[number];
  km: number | null;
};

const keyExtractor = (item: Row) => item.attraction.id;

export default function ExploreScreen() {
  const attractions = useAttractions();
  const { interests } = usePreferences();
  const { coords, denied, loading, requestLocation } = useLocation();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SettingFilter>('all');
  const [district, setDistrict] = useState<string | null>(null);
  const debouncedQuery = useDebounced(query.trim().toLowerCase(), 250);

  // Chips use `filter` so they respond instantly; the list and map use the
  // deferred value so the tap paints before the heavy work runs.
  const deferredFilter = useDeferredValue(filter);

  // GPS wins; otherwise the chosen district; otherwise no sorting
  const center: Point | null =
    coords ?? DISTRICTS.find((d) => d.name === district)?.center ?? null;

  const visible: Row[] = useMemo(() => {
    const rows = attractions
      .filter(
        (a) =>
          interests.includes(a.interest) &&
          (deferredFilter === 'all' || a.setting === deferredFilter) &&
          a.name.toLowerCase().includes(debouncedQuery)
      )
      .map((a) => ({
        attraction: a,
        km: center ? distanceKm(center, a) : null,
      }));
    if (center) rows.sort((x, y) => (x.km ?? 0) - (y.km ?? 0));
    return rows;
  }, [attractions, interests, deferredFilter, debouncedQuery, center]);

  // Stable array so the map doesn't re-render on unrelated state changes
  const mapAttractions = useMemo(() => visible.map((v) => v.attraction), [visible]);

  const renderItem = useCallback(
    ({ item }: { item: Row }) => (
      <View>
        <AttractionCard attraction={item.attraction} />
        {item.km !== null && (
          <Text className="mb-2 px-1 text-muted dark:text-muted-dark">
            {item.km.toFixed(1)} km away
          </Text>
        )}
      </View>
    ),
    []
  );

  return (
    <View className="flex-1 bg-screen p-4 dark:bg-screen-dark">
      {/* mr-14 leaves room for the floating settings gear at top right */}
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search places"
        placeholderTextColor="#9ca3af"
        className="mb-3 mr-14 rounded-lg border border-line bg-surface px-3 py-2 text-ink dark:border-line-dark dark:bg-surface-dark dark:text-ink-dark"
      />

      <View className="mb-3 flex-row gap-2">
        {FILTERS.map((f) => {
          const active = filter === f.value;
          return (
            <Pressable
              key={f.value}
              onPress={() => setFilter(f.value)}
              className={`rounded-full px-4 py-1.5 ${
                active ? 'bg-brand' : 'bg-surface dark:bg-surface-dark'
              }`}
            >
              <Text className={active ? 'text-white' : 'text-muted dark:text-muted-dark'}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Location */}
      <View className="mb-3">
        <Pressable
          onPress={requestLocation}
          disabled={loading}
          className="flex-row items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2"
        >
          {loading && <ActivityIndicator color="#fff" />}
          <Text className="text-white">
            {coords ? 'Location on · tap to refresh' : 'Use my location'}
          </Text>
        </Pressable>

        {denied && !coords && (
          <Text className="mt-2 text-muted dark:text-muted-dark">
            Location is off. Pick a district to sort by distance:
          </Text>
        )}

        {!coords && (denied || district) && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2">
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
      </View>

      <JohorMap attractions={mapAttractions} />

      <FlatList
        data={visible}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews
        ListEmptyComponent={
          <Text className="mt-6 px-6 text-center text-muted dark:text-muted-dark">
            Nothing matches. Try a different search or filter, or enable more
            interests in Settings.
          </Text>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
}