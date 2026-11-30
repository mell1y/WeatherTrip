// app/(tabs)/index.tsx
import { useRouter } from 'expo-router';
import { useState } from 'react';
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

export default function HomeScreen() {
  useForecastVersion();
  const attractions = useAttractions();
  const router = useRouter();
  const { setting, interests } = usePreferences();
  // null = follow the saved preference until the user taps a chip
  const [override, setOverride] = useState<SettingFilter | null>(null);
  const filter: SettingFilter = override ?? setting;

  const visible = attractions
    .filter(
      (a) =>
        interests.includes(a.interest) && (filter === 'all' || a.setting === filter)
    )
    .sort((a, b) => score(b) - score(a));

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
        {visible.length} {visible.length === 1 ? 'place matches' : 'places match'} right now
      </Text>

      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <AttractionCard attraction={item} note={whyLine(item)} />
        )}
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