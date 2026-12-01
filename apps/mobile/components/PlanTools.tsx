import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { usePlan } from '../contexts/PlanContext';
import { useAttractions } from '../utils/attractionsStore';
import { useForecastVersion } from '../utils/forecastStore';
import { RAIN_LIKELY } from '../utils/picks';
import { isOpenAt, rainAt, suggestHour } from '../utils/plan';

const STORAGE_KEY = '@weather-trip/packing';
const USD_RATE = 0.22;
const MONO_FIX = { paddingRight: 6, includeFontPadding: false } as const;

type PackingState = { checked: Record<string, boolean>; custom: string[] };

export function PlanTools() {
  const rainVersion = useForecastVersion(); // re-render when live rain data arrives
  const { items, setHour } = usePlan();
  const attractions = useAttractions();

  const [currency, setCurrency] = useState<'MYR' | 'USD'>('MYR');
  const [note, setNote] = useState<string | null>(null);
  const [packing, setPacking] = useState<PackingState>({ checked: {}, custom: [] });
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setPacking(JSON.parse(raw));
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(packing)).catch(() => {});
  }, [packing, loaded]);

  const stops = items
    .map((i) => ({ ...i, a: attractions.find((x) => x.id === i.attractionId) }))
    .filter((s): s is typeof s & { a: NonNullable<typeof s.a> } => Boolean(s.a));

  // Comfort score
  const comfort =
    stops.length === 0
      ? 0
      : Math.round(
          stops.reduce((sum, s) => {
            if (!isOpenAt(s.a, s.hour)) return sum + 20;
            return sum + (s.a.setting === 'outdoor' ? 100 - rainAt(s.hour) : 90);
          }, 0) / stops.length
        );

  // Budget (entrance fees)
  const totalMYR = stops.reduce((sum, s) => sum + s.a.priceMYR, 0);
  const budget = currency === 'MYR' ? `RM ${totalMYR}` : `$${(totalMYR * USD_RATE).toFixed(2)}`;

  // Weather Shield
  const shield = () => {
    let moved = 0;
    let stuck = 0;
    for (const s of stops) {
      if (s.a.setting !== 'outdoor' || rainAt(s.hour) < RAIN_LIKELY) continue;
      const best = suggestHour(s.a);
      if (rainAt(best) < rainAt(s.hour)) {
        setHour(s.attractionId, best);
        moved++;
      } else {
        stuck++;
      }
    }
    if (moved === 0 && stuck === 0) setNote('Nothing to protect. No outdoor stop has a rain warning.');
    else
      setNote(
        `Moved ${moved} outdoor ${moved === 1 ? 'stop' : 'stops'} to a drier hour.` +
          (stuck > 0 ? ` ${stuck} had no drier slot.` : '')
      );
  };

  // Auto packing list
  const auto = useMemo(() => {
    const list = ['Refillable water bottle'];
    if (stops.some((s) => s.a.setting === 'outdoor')) {
      list.push('Sunscreen & sunglasses', 'Hat or cap');
    }
    let dayMaxRain = 0;
    for (let h = 8; h <= 20; h++) dayMaxRain = Math.max(dayMaxRain, rainAt(h));
    if (dayMaxRain >= RAIN_LIKELY || stops.some((s) => rainAt(s.hour) >= RAIN_LIKELY)) {
      list.push('Compact umbrella or rain jacket');
    }
    const kinds = new Set(stops.map((s) => s.a.interest));
    if (kinds.has('beach')) list.push('Swimwear & towel', 'Water-resistant bag');
    if (kinds.has('nature')) list.push('Insect repellent', 'Comfortable walking shoes');
    if (kinds.has('culture')) list.push('Modest clothing for temples & museums');
    if (kinds.has('shopping')) list.push('Reusable shopping bag');
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, attractions, rainVersion]);

  const all = Array.from(new Set([...auto, ...packing.custom]));
  const packed = all.filter((i) => packing.checked[i]).length;

  const toggle = (item: string) =>
    setPacking((p) => ({ ...p, checked: { ...p.checked, [item]: !p.checked[item] } }));

  const addCustom = () => {
    const t = draft.trim();
    if (!t || all.includes(t)) return;
    setPacking((p) => ({ ...p, custom: [...p.custom, t] }));
    setDraft('');
  };

  if (stops.length === 0) return null;

  const card =
    'mb-4 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark';
  const label = 'font-mono text-[11px] uppercase tracking-widest text-muted dark:text-muted-dark';

  return (
    <View>
      {/* Score, budget, shield */}
      <View className={card}>
        <View className="flex-row justify-between">
          <View>
            <Text style={MONO_FIX} className={label}>Comfort</Text>
            <Text className="font-serif text-[28px] text-ink dark:text-ink-dark">{comfort}%</Text>
          </View>
          <Pressable onPress={() => setCurrency((c) => (c === 'MYR' ? 'USD' : 'MYR'))} className="items-end">
            <Text style={MONO_FIX} className={label}>Entrance fees · {currency}</Text>
            <Text className="font-serif text-[28px] text-ink dark:text-ink-dark">{budget}</Text>
          </Pressable>
        </View>

        <Pressable onPress={shield} className="mt-3 rounded-lg border border-brand py-2">
          <Text style={MONO_FIX} className="text-center font-mono text-xs uppercase tracking-wider text-brand">
            Weather shield · move wet stops
          </Text>
        </Pressable>
        {note && <Text className="mt-2 text-xs text-muted dark:text-muted-dark">{note}</Text>}
      </View>

      {/* Packing */}
      <View className={card}>
        <View className="flex-row items-center justify-between">
          <Text className="font-serif text-base text-ink dark:text-ink-dark">Packing</Text>
          <Text style={MONO_FIX} className={label}>{packed}/{all.length}</Text>
        </View>

        <View className="mt-2 h-1.5 overflow-hidden rounded-full bg-screen dark:bg-screen-dark">
          <View
            className="h-full bg-brand"
            style={{ width: `${all.length ? (packed / all.length) * 100 : 0}%` }}
          />
        </View>

        {all.map((item) => {
          const done = !!packing.checked[item];
          return (
            <Pressable key={item} onPress={() => toggle(item)} className="mt-2 flex-row items-center gap-2">
              <View
                className={`h-4 w-4 items-center justify-center rounded border ${
                  done ? 'border-brand bg-brand' : 'border-line dark:border-line-dark'
                }`}
              >
                {done && <Text className="text-[10px] text-white">✓</Text>}
              </View>
              <Text
                className={`flex-1 text-sm ${
                  done ? 'text-muted line-through dark:text-muted-dark' : 'text-ink dark:text-ink-dark'
                }`}
              >
                {item}
              </Text>
            </Pressable>
          );
        })}

        <View className="mt-3 flex-row gap-2">
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={addCustom}
            placeholder="Add item (e.g. power bank)"
            placeholderTextColor="#9ca3af"
            className="flex-1 rounded-lg border border-line px-3 py-2 text-ink dark:border-line-dark dark:text-ink-dark"
          />
          <Pressable onPress={addCustom} className="justify-center rounded-lg bg-brand px-4">
            <Text className="font-semibold text-white">+</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}