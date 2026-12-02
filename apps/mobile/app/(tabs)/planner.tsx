import { Ionicons } from '@expo/vector-icons';
import { FlatList, Pressable, Text, View } from 'react-native';
import { AssistantFab, type AssistantTool } from '../../components/AssistantFab';
import { ExplainPlan } from '../../components/ExplainPlan';
import { PlanEngine } from '../../components/PlanEngine';
import { PlanTools } from '../../components/PlanTools';
import { TripGenerator } from '../../components/TripGenerator';
import { usePlan } from '../../contexts/PlanContext';
import { useAttractions } from '../../utils/attractionsStore';
import { confirmTwice } from '../../utils/confirm';
import { useForecastVersion } from '../../utils/forecastStore';
import { checkSlot, formatHour, rainAt, suggestHour } from '../../utils/plan';

const NeedStops = () => (
  <Text className="text-sm text-muted dark:text-muted-dark">
    Your plan is empty. Use "Generate itinerary" or add places from the Saved tab first.
  </Text>
);

export default function PlannerScreen() {
  useForecastVersion();
  const attractions = useAttractions();
  const { items, removeFromPlan, setHour, applyItems } = usePlan();
  const empty = items.length === 0;

  const rows = items
    .map((i) => ({ ...i, attraction: attractions.find((a) => a.id === i.attractionId) }))
    .filter((r): r is typeof r & { attraction: NonNullable<typeof r.attraction> } =>
      Boolean(r.attraction)
    )
    .sort((a, b) => a.hour - b.hour);

  const clearItinerary = () =>
    confirmTwice('Clear itinerary?', 'Every stop will be removed from today\'s plan.', () =>
      applyItems([])
    );

  const tools: AssistantTool[] = [
    {
      key: 'explain',
      label: 'Explain plan',
      hint: 'Is my plan a good fit for the weather?',
      icon: 'chatbubble-ellipses-outline',
      render: () => (empty ? <NeedStops /> : <ExplainPlan />),
    },
    {
      key: 'check',
      label: 'Check plan',
      hint: 'Find problems and ask the AI to review them',
      icon: 'shield-checkmark-outline',
      render: () => (empty ? <NeedStops /> : <PlanEngine mode="check" />),
    },
    {
      key: 'generate',
      label: 'Generate itinerary',
      hint: 'Build a 1, 3, 5 or 7 day trip',
      icon: 'map-outline',
      render: () => <TripGenerator />,
    },
    {
      key: 'fix',
      label: 'Fix itinerary',
      hint: 'Fix problems or swap stops',
      icon: 'construct-outline',
      render: () => (empty ? <NeedStops /> : <PlanEngine mode="fix" />),
    },
  ];

  return (
    <View className="flex-1 bg-screen p-4 dark:bg-screen-dark">
      {/* mr-14 keeps the title clear of the floating settings gear */}
      <View style={{ height: 52, justifyContent: 'center' }} className="mr-14">
        <Text className="font-serif text-2xl text-ink dark:text-ink-dark">Today's plan</Text>
      </View>
      <Text className="mb-4 text-sm text-muted dark:text-muted-dark">
        Times are Johor time. Use the arrows to move a stop by an hour.
      </Text>

      <FlatList
        data={rows}
        keyExtractor={(r) => r.attractionId}
        ListHeaderComponent={
          <>
            <PlanTools />
            {rows.length > 0 && (
              <View className="mb-3 flex-row items-center justify-between">
                <Text className="font-mono text-[11px] uppercase tracking-widest text-muted dark:text-muted-dark">
                  Itinerary · {rows.length} {rows.length === 1 ? 'stop' : 'stops'}
                </Text>
                <Pressable onPress={clearItinerary} hitSlop={8}>
                  <Text className="font-mono text-xs uppercase text-red-500">Clear all</Text>
                </Pressable>
              </View>
            )}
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
            Nothing planned yet. Tap the ✨ button to generate a trip, or add places from the Saved tab.
          </Text>
        }
        contentContainerStyle={{ paddingBottom: 96 }}
      />

      <AssistantFab tools={tools} />
    </View>
  );
}