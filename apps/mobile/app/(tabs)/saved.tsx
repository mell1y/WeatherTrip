// app/(tabs)/saved.tsx
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { AttractionCard } from '../../components/AttractionCard';
import { CategoryPicker } from '../../components/CategoryPicker';
import { StarRating } from '../../components/StarRating';
import { usePlan } from '../../contexts/PlanContext';
import {
  PlaceStatus,
  RATEABLE_STATUS,
  STATUS_LABEL,
  useSaved,
} from '../../contexts/SavedContext';
import type { Attraction } from '../../types';
import { useAttractions } from '../../utils/attractionsStore';

// Your Explore tab is app/(tabs)/index.tsx
const EXPLORE_PATH = '/';

// Stops Android from clipping the last character of wide mono text
const MONO_FIX = { paddingRight: 2, includeFontPadding: false } as const;

type Category = 'all' | PlaceStatus;
const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'will_go', label: STATUS_LABEL.will_go },
  { value: 'in_progress', label: STATUS_LABEL.in_progress },
  { value: 'visited', label: STATUS_LABEL.visited },
  { value: 'blacklisted', label: 'Blacklist' },
];

export default function SavedScreen() {
  const router = useRouter();
  const attractions = useAttractions();
  const { savedIds, getMark, setStatus, setRating, isBlacklisted, blacklistedIds } = useSaved();
  const { inPlan, addToPlan, removeFromPlan } = usePlan();
  const [category, setCategory] = useState<Category>('all');
  const [picking, setPicking] = useState<Attraction | null>(null);

  const savedAll = attractions.filter((a) => savedIds.includes(a.id) && !isBlacklisted(a.id));
  const blacklisted = attractions.filter((a) => blacklistedIds.includes(a.id));

  const counts: Record<Category, number> = {
    all: savedAll.length,
    will_go: savedAll.filter((a) => getMark(a.id).status === 'will_go').length,
    in_progress: savedAll.filter((a) => getMark(a.id).status === 'in_progress').length,
    visited: savedAll.filter((a) => getMark(a.id).status === 'visited').length,
    blacklisted: blacklisted.length,
  };

  const inBlacklist = category === 'blacklisted';
  const data = inBlacklist
    ? blacklisted
    : category === 'all'
      ? savedAll
      : savedAll.filter((a) => getMark(a.id).status === category);

  const goToExplore = (id: string) =>
    router.navigate({ pathname: EXPLORE_PATH, params: { focus: id } } as never);

  return (
    <View className="flex-1 bg-screen p-4 dark:bg-screen-dark">
      <Text className="font-serif text-[24px] text-ink dark:text-ink-dark">Saved</Text>
      <Text
        style={MONO_FIX}
        className="mb-3 mt-1 font-mono text-xs text-muted dark:text-muted-dark"
      >
        {inBlacklist
          ? 'hidden from Saved and Explore · restore anytime'
          : `${data.length} ${data.length === 1 ? 'place' : 'places'} · tap a card to see it on the map`}
      </Text>

      {/* Category container */}
      <Text className="mb-1 text-xs text-muted dark:text-muted-dark">Category</Text>
      <View className="mb-3 rounded-xl bg-surface p-1 dark:bg-surface-dark">
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-1">
            {CATEGORIES.map((c) => {
              const active = category === c.value;
              const danger = c.value === 'blacklisted';
              return (
                <Pressable
                  key={c.value}
                  onPress={() => setCategory(c.value)}
                  className={`flex-row items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                    active ? (danger ? 'bg-red-500' : 'bg-brand') : ''
                  }`}
                >
                  <Text
                    className={
                      active
                        ? 'text-white'
                        : danger
                          ? 'text-red-500'
                          : 'text-muted dark:text-muted-dark'
                    }
                  >
                    {c.label}
                  </Text>
                  <Text
                    style={MONO_FIX}
                    className={`font-mono text-xs ${
                      active ? 'text-white' : 'text-muted dark:text-muted-dark'
                    }`}
                  >
                    {counts[c.value]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>

      <FlatList
        data={data}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const mark = getMark(item.id);

          if (inBlacklist) {
            return (
              <View className="mb-2">
                <AttractionCard attraction={item} />
                <Pressable
                  onPress={() => setStatus(item.id, null)}
                  className="-mt-1 flex-row items-center justify-center gap-1.5 rounded-lg bg-brand py-2"
                >
                  <Ionicons name="arrow-undo-outline" size={18} color="#fff" />
                  <Text className="text-white">Restore</Text>
                </Pressable>
              </View>
            );
          }

          const added = inPlan(item.id);
          return (
            <View className="mb-2">
              <AttractionCard attraction={item} onPress={(a) => goToExplore(a.id)} />
              <View className="-mt-1 flex-row gap-2">
                <Pressable
                  onPress={() => (added ? removeFromPlan(item.id) : addToPlan(item))}
                  className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-lg py-2 ${
                    added ? 'bg-surface dark:bg-surface-dark' : 'bg-brand'
                  }`}
                >
                  <Ionicons
                    name={added ? 'checkmark-circle' : 'add-circle-outline'}
                    size={18}
                    color={added ? '#D97706' : '#fff'}
                  />
                  <Text className={added ? 'text-brand' : 'text-white'}>
                    {added ? 'In plan · tap to remove' : 'Add to plan'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setPicking(item)}
                  accessibilityLabel="Set category"
                  className="flex-row items-center gap-1.5 rounded-lg bg-surface px-3 dark:bg-surface-dark"
                >
                  <Ionicons name="pricetag-outline" size={16} color="#D97706" />
                  <Text className="text-ink dark:text-ink-dark">
                    {mark.status ? STATUS_LABEL[mark.status] : 'Category'}
                  </Text>
                </Pressable>
              </View>

              {mark.status === RATEABLE_STATUS ? (
                <View className="mt-1.5 flex-row items-center gap-2 rounded-lg bg-surface px-3 py-2 dark:bg-surface-dark">
                  <Text className="text-muted dark:text-muted-dark">Your rating</Text>
                  <StarRating
                    value={mark.rating ?? 0}
                    onChange={(n) => setRating(item.id, n)}
                    size={22}
                  />
                </View>
              ) : (
                <Pressable
                  onPress={() => setStatus(item.id, RATEABLE_STATUS)}
                  className="mt-1.5 flex-row items-center gap-2 rounded-lg bg-surface px-3 py-2 dark:bg-surface-dark"
                >
                  <Ionicons name="star-outline" size={16} color="#D97706" />
                  <Text className="text-muted dark:text-muted-dark">Been here? Tap to mark visited and rate</Text>
                </Pressable>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <Text className="mt-6 px-6 text-center text-muted dark:text-muted-dark">
            {inBlacklist
              ? 'Nothing blacklisted. Places you blacklist show up here.'
              : category === 'all'
                ? 'Nothing saved yet. Tap the bookmark on a place in Explore.'
                : 'No saved places in this category yet. Use the Category button on a card.'}
          </Text>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />

      <CategoryPicker attraction={picking} onClose={() => setPicking(null)} />
    </View>
  );
}