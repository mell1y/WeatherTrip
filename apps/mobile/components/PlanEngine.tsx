import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { usePlan } from '../contexts/PlanContext';
import { explainPlan } from '../lib/explain';
import { useAttractions } from '../utils/attractionsStore';
import { useForecastVersion } from '../utils/forecastStore';
import { formatHour, rainAt } from '../utils/plan';
import {
  analyze,
  describePreference,
  findReplacement,
  parsePreference,
  repair,
  type Preference,
} from '../utils/planEngine';

const MONO_FIX = { paddingRight: 6, includeFontPadding: false } as const;
const DEMO = process.env.EXPO_PUBLIC_DEMO_MODE === 'true';
const label = 'font-mono text-[11px] uppercase tracking-widest text-muted dark:text-muted-dark';
const CHIPS: { text: string; pref: Preference }[] = [
  { text: 'Indoor', pref: { setting: 'indoor' } },
  { text: 'Outdoor', pref: { setting: 'outdoor' } },
  { text: 'Free', pref: { free: true } },
  { text: 'Cheaper', pref: { cheaper: true } },
  { text: 'Nearby', pref: { near: true } },
];

export function PlanEngine() {
  useForecastVersion();
  const { session } = useAuth();
  const { items, applyItems, replaceStop } = usePlan();
  const attractions = useAttractions();

  const [pref, setPref] = useState<Preference>({});
  const [draft, setDraft] = useState('');
  const [changes, setChanges] = useState<string[]>([]);
  const [verdict, setVerdict] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const issues = analyze(items, attractions);
  const stops = [...items]
    .sort((a, b) => a.hour - b.hour)
    .map((i) => ({ ...i, a: attractions.find((x) => x.id === i.attractionId) }))
    .filter((s): s is typeof s & { a: NonNullable<typeof s.a> } => Boolean(s.a));

  if (stops.length === 0) return null;

  const fix = () => {
    const res = repair(items, attractions);
    applyItems(res.items);
    setChanges(res.changes.length ? res.changes : ['Nothing needed fixing.']);
    setVerdict(null);
  };

  const applyText = () => {
    setPref((p) => ({ ...p, ...parsePreference(draft) }));
    setDraft('');
  };

  const swapStop = (id: string, hour: number) => {
    const from = attractions.find((a) => a.id === id);
    if (!from) return;
    const used = new Set(items.map((i) => i.attractionId));
    const rep = findReplacement(from, hour, attractions, used, pref, rainAt(hour) >= 50);
    if (!rep) return setChanges([`No open place fits ${formatHour(hour)} with that preference.`]);
    replaceStop(id, rep);
    setChanges([`Swapped ${from.name} for ${rep.name} (${describePreference(pref)}).`]);
    setVerdict(null);
  };

  // The AI reviews what the engine found and did. It cannot change the plan.
  const askAI = async () => {
    setBusy(true);
    setVerdict(null);
    const hourly = [];
    for (let h = 7; h <= 21; h++) hourly.push({ hour: formatHour(h), rainChancePercent: rainAt(h) });
    const res = await explainPlan({
      question:
        'The planning engine listed these issues and made these changes. Check them: are they sensible, and is anything still risky? Answer only from the data.',
      itinerary: {
        stops: stops.map((s) => ({
          time: formatHour(s.hour),
          name: s.a.name,
          type: s.a.setting,
          rainChancePercent: rainAt(s.hour),
        })),
      },
      forecast: { timezone: 'Asia/Kuala_Lumpur', hourly },
      scoreReasons: [
        ...issues.map((i) => `Issue: ${i.message}`),
        ...changes.map((c) => `Engine change: ${c}`),
      ],
      demoMode: DEMO,
    });
    setVerdict(res.ok ? res.answer : res.error);
    setBusy(false);
  };

  return (
    <View className="mb-4 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark">
      <Text className="font-serif text-base text-ink dark:text-ink-dark">Plan engine</Text>

      {issues.length === 0 ? (
        <Text className="mt-1 text-sm text-muted dark:text-muted-dark">
          No timing, opening-hours, rain or distance problems.
        </Text>
      ) : (
        issues.map((i, n) => (
          <Text key={n} className="mt-1 text-sm text-amber-600">• {i.message}</Text>
        ))
      )}

      <Pressable onPress={fix} className="mt-3 rounded-lg border border-brand py-2">
        <Text style={MONO_FIX} className="text-center font-mono text-xs uppercase tracking-wider text-brand">
          Fix plan · move or swap
        </Text>
      </Pressable>

      <Text style={MONO_FIX} className={`${label} mb-1 mt-4`}>Swap preference · {describePreference(pref)}</Text>
      <View className="flex-row flex-wrap gap-2">
        {CHIPS.map((c) => {
          const key = Object.keys(c.pref)[0] as keyof Preference;
          const on = pref[key] === c.pref[key];
          return (
            <Pressable
              key={c.text}
              onPress={() =>
                setPref((p) => {
                  const next = { ...p };
                  if (on) delete next[key];
                  else Object.assign(next, c.pref);
                  return next;
                })
              }
              className={`rounded-full px-3 py-1 ${on ? 'bg-brand' : 'bg-screen dark:bg-screen-dark'}`}
            >
              <Text style={MONO_FIX} className={`font-mono text-xs ${on ? 'text-white' : 'text-muted dark:text-muted-dark'}`}>
                {c.text}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View className="mt-2 flex-row gap-2">
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={applyText}
          placeholder="e.g. free beach, more indoor"
          placeholderTextColor="#9ca3af"
          className="flex-1 rounded-lg border border-line px-3 py-2 text-ink dark:border-line-dark dark:text-ink-dark"
        />
        <Pressable onPress={applyText} className="justify-center rounded-lg bg-brand px-4">
          <Text className="font-semibold text-white">Set</Text>
        </Pressable>
      </View>

      {stops.map((s) => (
        <View key={s.attractionId} className="mt-2 flex-row items-center">
          <Text style={MONO_FIX} className="w-14 font-mono text-xs text-ink dark:text-ink-dark">{formatHour(s.hour)}</Text>
          <Text className="flex-1 pr-2 text-sm text-ink dark:text-ink-dark" numberOfLines={1}>{s.a.name}</Text>
          <Pressable onPress={() => swapStop(s.attractionId, s.hour)} hitSlop={8}>
            <Text style={MONO_FIX} className="font-mono text-xs uppercase text-brand">Swap</Text>
          </Pressable>
        </View>
      ))}

      {changes.map((c, n) => (
        <Text key={n} className="mt-2 text-xs text-muted dark:text-muted-dark">{c}</Text>
      ))}

      <Pressable
        disabled={busy || !session}
        onPress={askAI}
        className={`mt-3 items-center rounded-lg bg-screen py-2 dark:bg-screen-dark ${!session ? 'opacity-50' : ''}`}
      >
        {busy ? (
          <ActivityIndicator />
        ) : (
          <Text style={MONO_FIX} className="font-mono text-xs uppercase tracking-wider text-brand">
            {session ? 'Ask AI to check the engine' : 'Sign in for AI check'}
          </Text>
        )}
      </Pressable>
      {verdict && <Text className="mt-2 text-sm text-ink dark:text-ink-dark">{verdict}</Text>}
    </View>
  );
}