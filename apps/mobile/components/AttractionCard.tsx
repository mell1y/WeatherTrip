import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { STATUS_LABEL, useSaved } from '../contexts/SavedContext';
import type { Attraction } from '../types';
import { openStatus } from '../utils/picks';

interface AttractionCardProps {
  attraction: Attraction;
  note?: string;
  onPress?: (a: Attraction) => void;
}

// Android can measure wide mono text with a fallback font before the real
// font loads, clipping the last characters. Mono width is predictable, so
// reserve it explicitly (text-xs = 12px, ~0.65em per char incl. spacing).
const MONO_CHAR_W = 12 * 0.65;
const monoWidth = (s: string) => Math.ceil(s.length * MONO_CHAR_W);
const MONO_FIX = { paddingRight: 4, includeFontPadding: false } as const;

function formatPrice(priceMYR: number): string {
  return priceMYR === 0 ? 'Free' : `RM ${priceMYR}`;
}

const Tag = memo(function Tag({ label }: { label: string }) {
  return (
    <View
      style={{ flexShrink: 0 }}
      className="rounded-full bg-screen px-2.5 py-0.5 dark:bg-screen-dark"
    >
      <Text
        style={[MONO_FIX, { minWidth: monoWidth(label) }]}
        className="font-mono text-xs text-ink dark:text-ink-dark"
      >
        {label}
      </Text>
    </View>
  );
});

export const AttractionCard = memo(function AttractionCard({
  attraction,
  note,
  onPress,
}: AttractionCardProps) {
  const { isSaved, toggleSaved, getMark } = useSaved();
  const mark = getMark(attraction.id);
  const saved = isSaved(attraction.id);
  const status = openStatus(attraction);
  const closed = status.startsWith('Closed');
  const price = formatPrice(attraction.priceMYR);

  return (
    <Pressable
      onPress={() => onPress?.(attraction)}
      className="mb-2 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark"
    >
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-2">
          <Text
            className="font-serif text-base text-ink dark:text-ink-dark"
            numberOfLines={1}
          >
            {attraction.name}
          </Text>
          <View className="mt-1 flex-row flex-wrap gap-1.5">
            <Tag label={attraction.interest} />
            <Tag label={attraction.setting} />
            {mark.status && mark.status !== 'blacklisted' && (
              <Tag
                label={
                  mark.rating
                    ? `${STATUS_LABEL[mark.status]} · ${mark.rating}★`
                    : STATUS_LABEL[mark.status]
                }
              />
            )}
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
        <Text
          style={[
            MONO_FIX,
            { minWidth: monoWidth(price), flexShrink: 0, textAlign: 'right' },
          ]}
          className="font-mono text-xs text-ink dark:text-ink-dark"
        >
          {price}
        </Text>
      </View>
    </Pressable>
  );
});