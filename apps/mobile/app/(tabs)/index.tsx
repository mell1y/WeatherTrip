// app/(tabs)/index.tsx
import { useRouter } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { AttractionCard } from '../../components/AttractionCard';
import { usePreferences } from '../../contexts/PreferencesContext';
import type { Setting } from '../../types';
import { useAttractions } from '../../utils/attractionsStore';
import { useForecastVersion } from '../../utils/forecastStore';
import { score, whyLine } from '../../utils/picks';

type SettingFilter = 'all' | Setting;
const CHIPS: { value: SettingFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'indoor', label: 'Indoor' },
];

// Stops Android from clipping the last character of wide mono text
const MONO_FIX = { paddingRight: 2, includeFontPadding: false } as const;

type Pick = {
  attraction: ReturnType<typeof useAttractions>[number];
  note: ReturnType<typeof whyLine>;
};

const keyExtractor = (item: Pick) => item.attraction.id;

export default function HomeScreen() {
  // Re-renders when a new forecast arrives; the version also busts the memo below
  const forecastVersion = useForecastVersion();
  const attractions = useAttractions();
  const router = useRouter();
  const { setting, interests } = usePreferences();
  // null = follow the saved preference until the user taps a chip
  const [override, setOverride] = useState<SettingFilter | null>(null);
  const filter: SettingFilter = override ?? setting;

  // The chips use `filter` so they respond instantly; the heavy list work uses
  // the deferred value so React can paint the tap first and build the list after.
  const deferredFilter = useDeferredValue(filter);

  // Filter, score and build the "why" line once per change, not once per
  // comparison or per render. Sorting by a precomputed score avoids calling
  // score() O(n log n) times.
  const picks: Pick[] = useMemo(
    () =>
      attractions
        .filter(
          (a) =>
            interests.includes(a.interest) &&
            (deferredFilter === 'all' || a.setting === deferredFilter)
        )
        .map((a) => ({ attraction: a, s: score(a), note: whyLine(a) }))
        .sort((x, y) => y.s - x.s)
        .map(({ attraction, note }) => ({ attraction, note })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attractions, interests, deferredFilter, forecastVersion]
  );

  const renderItem = useCallback(
    ({ item }: { item: Pick }) => (
      <AttractionCard attraction={item.attraction} note={item.note} />
    ),
    []
  );

  return (
    <View className="flex-1 bg-screen p-4 dark:bg-screen-dark">
      <Text className="font-serif text-[24px] text-ink dark:text-ink-dark">
        Your Johor picks
      </Text>

      <Pressable onPress={() => router.push('/settings')} className="mb-3 mt-1">
        <Text className="text-sm text-muted dark:text-muted-dark">
          Based on your preferences ·{' '}
          <Text className="text-brand">Change</Text>
        </Text>
      </Pressable>

      <View className="mb-3 flex-row gap-2">
        {CHIPS.map((c) => {
          const active = filter === c.value;
          return (
            <Pressable
              key={c.value}
              onPress={() => setOverride(c.value)}
              className={`rounded-full px-4 py-1.5 ${
                active ? 'bg-brand' : 'bg-surface dark:bg-surface-dark'
              }`}
            >
              <Text
                style={MONO_FIX}
                className={`font-mono text-xs uppercase tracking-wider ${
                  active ? 'text-white' : 'text-muted dark:text-muted-dark'
                }`}
              >
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={MONO_FIX} className="mb-3 font-mono text-xs text-muted dark:text-muted-dark">
        {picks.length} {picks.length === 1 ? 'place matches' : 'places match'} right now
      </Text>

      <FlatList
        data={picks}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews
        ListEmptyComponent={
          <Text className="mt-6 px-6 text-center text-muted dark:text-muted-dark">
            No matches yet. Try another chip, or change your interests in Settings.
          </Text>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
}