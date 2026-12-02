import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { usePlan } from '../contexts/PlanContext';
import { useAttractions } from '../utils/attractionsStore';
import { confirmTwice } from '../utils/confirm';
import { useForecastVersion } from '../utils/forecastStore';
import { RAIN_LIKELY } from '../utils/picks';
import { isOpenAt, rainAt } from '../utils/plan';

const STORAGE_KEY = '@weather-trip/packing';
const MONO_FIX = { paddingRight: 6, includeFontPadding: false } as const;

// Approximate fixed rates per 1 MYR. Update these when you want fresher numbers.
const CURRENCIES = [
  { code: 'MYR', symbol: 'RM ', rate: 1 },
  { code: 'SGD', symbol: 'S$', rate: 0.3 },
  { code: 'USD', symbol: '$', rate: 0.22 },
  { code: 'EUR', symbol: '€', rate: 0.19 },
  { code: 'GBP', symbol: '£', rate: 0.165 },
  { code: 'CNY', symbol: '¥', rate: 1.58 },
] as const;

type PackingState = { checked: Record<string, boolean>; custom: string[]; hidden: string[] };

export function PlanTools() {
  const rainVersion = useForecastVersion(); // re-render when live rain data arrives
  const { items } = usePlan();
  const attractions = useAttractions();

  const [currencyIdx, setCurrencyIdx] = useState(0);
  const [packing, setPacking] = useState<PackingState>({ checked: {}, custom: [], hidden: [] });
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState('');
  const cur = CURRENCIES[currencyIdx];

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setPacking({ checked: {}, custom: [], hidden: [], ...JSON.parse(raw) });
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
  const budget =
    cur.code === 'MYR' ? `RM ${totalMYR}` : `${cur.symbol}${(totalMYR * cur.rate).toFixed(2)}`;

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

  const all = Array.from(new Set([...auto, ...packing.custom])).filter(
    (i) => !packing.hidden.includes(i)
  );
  const packed = all.filter((i) => packing.checked[i]).length;

  const toggle = (item: string) =>
    setPacking((p) => ({ ...p, checked: { ...p.checked, [item]: !p.checked[item] } }));

  const addCustom = () => {
    const t = draft.trim();
    if (!t || all.includes(t)) return;
    setPacking((p) => ({
      ...p,
      custom: p.custom.includes(t) ? p.custom : [...p.custom, t],
      hidden: p.hidden.filter((h) => h !== t),
    }));
    setDraft('');
  };

  // Suggested items are regenerated from the plan, so deleting one hides it
  const removeItem = (item: string) =>
    setPacking((p) => {
      const { [item]: _gone, ...checked } = p.checked;
      return {
        checked,
        custom: p.custom.filter((c) => c !== item),
        hidden: auto.includes(item) && !p.hidden.includes(item) ? [...p.hidden, item] : p.hidden,
      };
    });

  const clearPacking = () =>
    confirmTwice('Clear packing list?', 'Every item will be removed from the list.', () =>
      setPacking({ checked: {}, custom: [], hidden: [...auto] })
    );

  if (stops.length === 0) return null;

  const card =
    'mb-4 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark';
  const label = 'font-mono text-[11px] uppercase tracking-widest text-muted dark:text-muted-dark';

  return (
    <View>
      {/* Score & budget */}
      <View className={card}>
        <View className="flex-row justify-between">
          <View>
            <Text style={MONO_FIX} className={label}>Comfort</Text>
            <Text className="font-serif text-[28px] text-ink dark:text-ink-dark">{comfort}%</Text>
          </View>
          <Pressable
            onPress={() => setCurrencyIdx((i) => (i + 1) % CURRENCIES.length)}
            accessibilityLabel="Change currency"
            className="items-end"
          >
            <View className="flex-row items-center gap-1">
              <Text style={MONO_FIX} className={label}>Entrance fees · {cur.code}</Text>
              <Ionicons name="swap-horizontal" size={14} color="#D97706" />
            </View>
            <Text className="font-serif text-[28px] text-ink dark:text-ink-dark">{budget}</Text>
          </Pressable>
        </View>

        <View className="mt-3 border-t border-line pt-2 dark:border-line-dark">
          <Text className="text-[11px] text-muted dark:text-muted-dark">
            Comfort is the average of your stops: outdoor = 100 − rain chance, indoor = 90, closed
            at that hour = 20.
          </Text>
          <Text className="mt-0.5 text-[11px] text-muted dark:text-muted-dark">
            Tap the fees to switch currency (MYR, SGD, USD, EUR, GBP, CNY). Rates are approximate.
          </Text>
        </View>
      </View>

      {/* Packing */}
      <View className={card}>
        <View className="flex-row items-center justify-between">
          <Text className="font-serif text-base text-ink dark:text-ink-dark">Packing</Text>
          <View className="flex-row items-center gap-3">
            <Text style={MONO_FIX} className={label}>{packed}/{all.length}</Text>
            {all.length > 0 && (
              <Pressable onPress={clearPacking} hitSlop={8}>
                <Text style={MONO_FIX} className="font-mono text-xs uppercase text-red-500">
                  Clear all
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <View className="mt-2 h-1.5 overflow-hidden rounded-full bg-screen dark:bg-screen-dark">
          <View
            className="h-full bg-brand"
            style={{ width: `${all.length ? (packed / all.length) * 100 : 0}%` }}
          />
        </View>

        {all.length === 0 && (
          <Text className="mt-3 text-sm text-muted dark:text-muted-dark">
            Your list is empty. Add your own items or restore the suggested ones.
          </Text>
        )}

        {all.map((item) => {
          const done = !!packing.checked[item];
          return (
            <View key={item} className="mt-2 flex-row items-center gap-2">
              <Pressable onPress={() => toggle(item)} className="flex-1 flex-row items-center gap-2">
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
              <Pressable
                onPress={() => removeItem(item)}
                hitSlop={10}
                accessibilityLabel={`Delete ${item}`}
              >
                <Ionicons name="close-circle-outline" size={20} color="#9ca3af" />
              </Pressable>
            </View>
          );
        })}

        {packing.hidden.length > 0 && (
          <Pressable
            onPress={() => setPacking((p) => ({ ...p, hidden: [] }))}
            className="mt-3 self-start"
          >
            <Text style={MONO_FIX} className="font-mono text-xs uppercase text-brand">
              Restore suggested items
            </Text>
          </Pressable>
        )}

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