import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { usePlan } from '../contexts/PlanContext';
import { explainPlan } from '../lib/explain';
import { useAttractions } from '../utils/attractionsStore';
import { checkSlot, formatHour, rainAt } from '../utils/plan';

const DEFAULT_QUESTION = "Is this plan a good fit for today's weather? What should I watch out for?";
const DEMO = process.env.EXPO_PUBLIC_DEMO_MODE === 'true';

export function ExplainPlan() {
  const { session } = useAuth();
  const { items } = usePlan();
  const attractions = useAttractions();
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stops = items
    .map((i) => ({ ...i, a: attractions.find((x) => x.id === i.attractionId) }))
    .filter((s): s is typeof s & { a: NonNullable<typeof s.a> } => Boolean(s.a))
    .sort((x, y) => x.hour - y.hour);

  const ask = async () => {
    setBusy(true);
    setAnswer(null);
    setError(null);

    const warnings: string[] = [];
    const itinerary = {
      stops: stops.map((s) => {
        const warning = checkSlot(s.a, s.hour);
        if (warning) warnings.push(`${s.a.name}: ${warning}`);
        return {
          time: formatHour(s.hour),
          name: s.a.name,
          type: s.a.setting,
          category: s.a.interest,
          rainChancePercent: rainAt(s.hour),
        };
      }),
    };
    const hourly = [];
    for (let h = 7; h <= 21; h++) hourly.push({ hour: formatHour(h), rainChancePercent: rainAt(h) });

    const res = await explainPlan({
      question: question.trim() || DEFAULT_QUESTION,
      itinerary,
      forecast: { timezone: 'Asia/Kuala_Lumpur', hourly },
      scoreReasons: warnings,
      demoMode: DEMO,
    });

    if (res.ok) setAnswer(res.answer);
    else setError(res.error);
    setBusy(false);
  };

  if (stops.length === 0) return null;

  return (
    <View className="mb-4 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark">
      <Text className="mb-2 font-semibold text-ink dark:text-ink-dark">Ask AI about your plan</Text>
      {session ? (
        <>
          <TextInput
            value={question}
            onChangeText={setQuestion}
            placeholder={DEFAULT_QUESTION}
            placeholderTextColor="#9ca3af"
            maxLength={500}
            multiline
            className="mb-2 rounded-lg border border-line px-3 py-2 text-ink dark:border-line-dark dark:text-ink-dark"
          />
          <Pressable disabled={busy} onPress={ask} className="rounded-lg bg-brand py-2">
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="text-center text-white">Explain</Text>
            )}
          </Pressable>
        </>
      ) : (
        <Text className="text-sm text-muted dark:text-muted-dark">
          Sign in (Settings) to ask AI about your plan.
        </Text>
      )}
      {answer && <Text className="mt-3 text-ink dark:text-ink-dark">{answer}</Text>}
      {error && <Text className="mt-3 text-sm text-amber-600">{error}</Text>}
    </View>
  );
}