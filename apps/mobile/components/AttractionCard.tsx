// components/AttractionCard.tsx
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { useSaved } from '../contexts/SavedContext';
import type { Attraction } from '../types';
import { openStatus } from '../utils/picks';

interface AttractionCardProps {
  attraction: Attraction;
  note?: string;
}

// Stops Android from clipping the last character of wide mono text
const MONO_FIX = { paddingRight: 6, includeFontPadding: false } as const;

function formatPrice(priceMYR: number): string {
  return priceMYR === 0 ? 'Free' : `RM ${priceMYR}`;
}

function Tag({ label }: { label: string }) {
  return (
    <View className="rounded-full bg-screen px-2.5 py-0.5 dark:bg-screen-dark">
      <Text
        style={MONO_FIX}
        className="font-mono text-xs text-ink dark:text-ink-dark"
      >
        {label}
      </Text>
    </View>
  );
}

export function AttractionCard({ attraction, note }: AttractionCardProps) {
  const { isSaved, toggleSaved } = useSaved();
  const saved = isSaved(attraction.id);
  const status = openStatus(attraction);
  const closed = status.startsWith('Closed');

  return (
    <View className="mb-2 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-2">
          <Text
            className="font-serif text-base text-ink dark:text-ink-dark"
            numberOfLines={1}
          >
            {attraction.name}
          </Text>
          <View className="mt-1 flex-row gap-1.5">
            <Tag label={attraction.interest} />
            <Tag label={attraction.setting} />
          </View>
        </View>
        <Pressable
          onPress={() => toggleSaved(attraction.id)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={saved ? 'Remove from saved' : 'Save place'}
        >
          <Ionicons
            name={saved ? 'bookmark' : 'bookmark-outline'}
            size={22}
            color="#D97706"
          />
        </Pressable>
      </View>

      {note && (
        <View className="mt-2 flex-row items-center gap-1.5">
          <Ionicons name="partly-sunny-outline" size={14} color="#D97706" />
          <Text className="flex-1 text-xs text-ink dark:text-ink-dark">{note}</Text>
        </View>
      )}

      <View className="mt-2 flex-row items-center justify-between">
        <Text
          style={MONO_FIX}
          className={`mr-2 flex-1 font-mono text-xs ${
            closed ? 'text-red-500' : 'text-muted dark:text-muted-dark'
          }`}
        >
          {status}
        </Text>
        <Text style={MONO_FIX} className="font-mono text-xs text-ink dark:text-ink-dark">
          {formatPrice(attraction.priceMYR)}
        </Text>
      </View>
    </View>
  );
}