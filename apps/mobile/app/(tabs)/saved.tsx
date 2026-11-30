// app/(tabs)/saved.tsx
import { Ionicons } from '@expo/vector-icons';
import { FlatList, Pressable, Text, View } from 'react-native';
import { AttractionCard } from '../../components/AttractionCard';
import { usePlan } from '../../contexts/PlanContext';
import { useSaved } from '../../contexts/SavedContext';
import { useAttractions } from '../../utils/attractionsStore';

// Stops Android from clipping the last character of wide mono text
const MONO_FIX = { paddingRight: 2, includeFontPadding: false } as const;

export default function SavedScreen() {
  const attractions = useAttractions();
  const { savedIds } = useSaved();
  const { inPlan, addToPlan, removeFromPlan } = usePlan();
  const saved = attractions.filter((a) => savedIds.includes(a.id));

  return (
    <View className="flex-1 bg-screen p-4 dark:bg-screen-dark">
      <Text className="font-serif text-[24px] text-ink dark:text-ink-dark">Saved</Text>
      <Text
        style={MONO_FIX}
        className="mb-4 mt-1 font-mono text-xs text-muted dark:text-muted-dark"
      >
        {saved.length} {saved.length === 1 ? 'place' : 'places'} · add them to your plan
      </Text>
      <FlatList
        data={saved}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const added = inPlan(item.id);
          return (
            <View className="mb-2">
              <AttractionCard attraction={item} />
              <Pressable
                onPress={() => (added ? removeFromPlan(item.id) : addToPlan(item))}
                className={`-mt-1 flex-row items-center justify-center gap-1.5 rounded-lg py-2 ${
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
            </View>
          );
        }}
        ListEmptyComponent={
          <Text className="mt-6 px-6 text-center text-muted dark:text-muted-dark">
            Nothing saved yet. Tap the bookmark on a place in Home or Explore.
          </Text>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
}