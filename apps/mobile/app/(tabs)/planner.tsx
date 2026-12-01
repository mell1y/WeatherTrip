// app/(tabs)/planner.tsx
import { Ionicons } from '@expo/vector-icons';
import { FlatList, Pressable, Text, View } from 'react-native';
import { ExplainPlan } from '../../components/ExplainPlan';
import { usePlan } from '../../contexts/PlanContext';
import { useAttractions } from '../../utils/attractionsStore';
import { useForecastVersion } from '../../utils/forecastStore';
import { checkSlot, formatHour, rainAt, suggestHour } from '../../utils/plan';
import { PlanTools } from '../../components/PlanTools';
import { PlanEngine } from '../../components/PlanEngine';

export default function PlannerScreen() {
  useForecastVersion();
  const attractions = useAttractions();
  const { items, removeFromPlan, setHour } = usePlan();

  const rows = items
    .map((i) => ({ ...i, attraction: attractions.find((a) => a.id === i.attractionId) }))
    .filter((r): r is typeof r & { attraction: NonNullable<typeof r.attraction> } =>
      Boolean(r.attraction)
    )
    .sort((a, b) => a.hour - b.hour);

  return (
    <View className="flex-1 bg-screen p-4 dark:bg-screen-dark">
      <Text className="font-serif text-[24px] text-ink dark:text-ink-dark">Today's plan</Text>
      <Text className="mb-4 mt-1 text-sm text-muted dark:text-muted-dark">
        Times are Johor time. Use the arrows to move a stop by an hour.
      </Text>

      <FlatList
        data={rows}
        keyExtractor={(r) => r.attractionId}
        ListHeaderComponent={
          <>
            <ExplainPlan />
            <PlanEngine />
            <PlanTools />
          </>
        }
        renderItem={({ item: r }) => {
          const warning = checkSlot(r.attraction, r.hour);
          return (
            <View className="mb-3 flex-row">
              <View className="w-16 items-center pt-3">
                <Text className="font-mono text-base text-ink dark:text-ink-dark">
                  {formatHour(r.hour)}
                </Text>
                <Text className="font-mono text-[11px] text-muted dark:text-muted-dark">
                  {rainAt(r.hour)}% rain
                </Text>
              </View>

              <View
                className={`flex-1 rounded-lg border bg-surface p-3 dark:bg-surface-dark ${
                  warning ? 'border-amber-500' : 'border-line dark:border-line-dark'
                }`}
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2">
                    <Text
                      className="font-serif text-base text-ink dark:text-ink-dark"
                      numberOfLines={1}
                    >
                      {r.attraction.name}
                    </Text>
                    <Text className="mt-0.5 font-mono text-xs capitalize text-muted dark:text-muted-dark">
                      {r.attraction.interest} · {r.attraction.setting}
                    </Text>
                  </View>
                  <Pressable onPress={() => removeFromPlan(r.attractionId)} hitSlop={10}>
                    <Ionicons name="trash-outline" size={20} color="#ef4444" />
                  </Pressable>
                </View>

                {warning && (
                  <View className="mt-2 flex-row items-center gap-1.5">
                    <Ionicons name="warning-outline" size={14} color="#f59e0b" />
                    <Text className="flex-1 text-xs text-amber-600">{warning}</Text>
                  </View>
                )}

                <View className="mt-3 flex-row items-center gap-2">
                  <Pressable
                    onPress={() => setHour(r.attractionId, r.hour - 1)}
                    className="rounded-full bg-screen px-3 py-1 dark:bg-screen-dark"
                  >
                    <Ionicons name="chevron-up" size={16} color="#D97706" />
                  </Pressable>
                  <Pressable
                    onPress={() => setHour(r.attractionId, r.hour + 1)}
                    className="rounded-full bg-screen px-3 py-1 dark:bg-screen-dark"
                  >
                    <Ionicons name="chevron-down" size={16} color="#D97706" />
                  </Pressable>
                  <Pressable
                    onPress={() => setHour(r.attractionId, suggestHour(r.attraction))}
                    className="ml-auto"
                  >
                    <Text className="font-mono text-xs uppercase tracking-wider text-brand">
                      Best time
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <Text className="mt-6 px-6 text-center text-muted dark:text-muted-dark">
            Nothing planned yet. Save a place, then tap "Add to plan" in the Saved tab.
          </Text>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
}