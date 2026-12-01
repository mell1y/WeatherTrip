// app/(tabs)/trips.tsx
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { usePlan } from '../../contexts/PlanContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import { fetchDailyForecast } from '../../lib/dailyForecast';
import { deleteTrip, loadTrips, saveTrip, type SavedTrip } from '../../lib/savedTrips';
import { useAttractions } from '../../utils/attractionsStore';
import { formatHour } from '../../utils/plan';
import { buildTrip, pickStop, type TripDay } from '../../utils/tripBuilder';

const LENGTHS = [1, 3, 5, 7];
const MONO_FIX = { paddingRight: 6, includeFontPadding: false } as const;
const card = 'mb-3 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark';
const label = 'font-mono text-[11px] uppercase tracking-widest text-muted dark:text-muted-dark';

export default function TripsScreen() {
  const attractions = useAttractions();
  const { interests } = usePreferences();
  const { session } = useAuth();
  const { addToPlan, inPlan, replaceStop } = usePlan();
  const userId = session?.user.id ?? null;

  const [length, setLength] = useState(3);
  const [days, setDays] = useState<TripDay[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedTrip[]>([]);

  const pool = (() => {
    const mine = attractions.filter((a) => interests.includes(a.interest));
    return mine.length >= 6 ? mine : attractions;
  })();

  const refreshSaved = useCallback(() => {
    loadTrips(userId).then(setSaved).catch((e) => console.warn('Load trips failed', e));
  }, [userId]);

  useEffect(refreshSaved, [refreshSaved]);

  const generate = async () => {
    setLoading(true);
    setError(null);
    setNote(null);
    try {
      const weather = await fetchDailyForecast(length);
      setDays(buildTrip(weather, pool));
    } catch (e: any) {
      setError(e?.message ?? 'Could not load the forecast.');
    }
    setLoading(false);
  };

  const swap = (dayIdx: number, stopIdx: number) => {
    if (!days) return;
    const day = days[dayIdx];
    const stop = day.stops[stopIdx];
    const used = new Set(days.flatMap((d) => d.stops.map((s) => s.attractionId)));
    const prev = stopIdx > 0 ? attractions.find((a) => a.id === day.stops[stopIdx - 1].attractionId) : null;
    const next = pickStop(day.weather, stop.hour, pool, used, prev);
    if (!next) return setNote('No other open place fits that slot.');
    if (inPlan(stop.attractionId)) replaceStop(stop.attractionId, next);
    setDays(
      days.map((d, i) =>
        i !== dayIdx
          ? d
          : { ...d, stops: d.stops.map((s, j) => (j === stopIdx ? { ...s, attractionId: next.id } : s)) }
      )
    );
  };

  const sendToPlanner = (dayIdx: number) => {
    if (!days) return;
    for (const s of days[dayIdx].stops) {
      const a = attractions.find((x) => x.id === s.attractionId);
      if (a) addToPlan(a);
    }
    setNote(`Day ${dayIdx + 1} added to your Planner.`);
  };

  const save = async () => {
    if (!days) return;
    try {
      await saveTrip(userId, `Trip: Johor ${days.length} ${days.length === 1 ? 'day' : 'days'} · ${days[0].weather.date}`, days);
      setNote(userId ? 'Trip saved to your account.' : 'Trip saved on this phone. Sign in to keep it across devices.');
      refreshSaved();
    } catch (e: any) {
      setNote(`Could not save: ${e?.message ?? 'unknown error'}`);
    }
  };

  const totalFees = days
    ? days.reduce(
        (sum, d) =>
          sum + d.stops.reduce((s, st) => s + (attractions.find((a) => a.id === st.attractionId)?.priceMYR ?? 0), 0),
        0
      )
    : 0;

  return (
    <ScrollView
      className="flex-1 bg-screen dark:bg-screen-dark"
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
    >
      <Text className="font-serif text-[24px] text-ink dark:text-ink-dark">Johor trips</Text>
      <Text className="mb-4 mt-1 text-sm text-muted dark:text-muted-dark">
        A weather-matched route made from real places that match your interests.
      </Text>

      <View className="mb-3 flex-row gap-2">
        {LENGTHS.map((n) => (
          <Pressable
            key={n}
            onPress={() => setLength(n)}
            className={`rounded-full px-4 py-1.5 ${length === n ? 'bg-brand' : 'bg-surface dark:bg-surface-dark'}`}
          >
            <Text
              style={MONO_FIX}
              className={`font-mono text-xs uppercase ${length === n ? 'text-white' : 'text-muted dark:text-muted-dark'}`}
            >
              {n} {n === 1 ? 'day' : 'days'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable disabled={loading} onPress={generate} className="mb-4 items-center rounded-lg bg-brand py-3">
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={MONO_FIX} className="font-mono text-sm uppercase tracking-wider text-white">
            {days ? 'Regenerate trip' : 'Generate trip'}
          </Text>
        )}
      </Pressable>

      {error && <Text className="mb-3 text-sm text-amber-600">{error}</Text>}
      {note && <Text className="mb-3 text-sm text-muted dark:text-muted-dark">{note}</Text>}

      {days && (
        <>
          <View className={card}>
            <View className="flex-row justify-between">
              <View>
                <Text style={MONO_FIX} className={label}>Entrance fees</Text>
                <Text className="font-serif text-[24px] text-ink dark:text-ink-dark">RM {totalFees}</Text>
              </View>
              <Pressable onPress={save} className="justify-center rounded-lg border border-brand px-4 py-2">
                <Text style={MONO_FIX} className="font-mono text-xs uppercase tracking-wider text-brand">
                  Save trip
                </Text>
              </Pressable>
            </View>
          </View>

          {days.map((d, dayIdx) => (
            <View key={d.weather.date} className={card}>
              <View className="flex-row items-start justify-between">
                <View>
                  <Text style={MONO_FIX} className={label}>Day {dayIdx + 1} · {d.weather.date}</Text>
                  <Text className="mt-0.5 font-serif text-base text-ink dark:text-ink-dark">
                    {d.weather.condition}, {d.weather.minTemp}–{d.weather.maxTemp}°C
                  </Text>
                </View>
                <Text style={MONO_FIX} className="font-mono text-xs text-brand">
                  {d.weather.rainChance}% rain
                </Text>
              </View>

              {d.stops.length === 0 && (
                <Text className="mt-2 text-sm text-muted dark:text-muted-dark">
                  No open place found for this day.
                </Text>
              )}

              {d.stops.map((s, stopIdx) => {
                const a = attractions.find((x) => x.id === s.attractionId);
                if (!a) return null;
                return (
                  <View key={s.attractionId} className="mt-3 flex-row items-center border-t border-line pt-3 dark:border-line-dark">
                    <Text style={MONO_FIX} className="w-14 font-mono text-xs text-ink dark:text-ink-dark">
                      {formatHour(s.hour)}
                    </Text>
                    <View className="flex-1 pr-2">
                      <Text className="font-serif text-base text-ink dark:text-ink-dark" numberOfLines={1}>
                        {a.name}
                      </Text>
                      <Text style={MONO_FIX} className="font-mono text-[11px] capitalize text-muted dark:text-muted-dark">
                        {a.interest} · {a.setting} · {a.priceMYR === 0 ? 'Free' : `RM ${a.priceMYR}`}
                      </Text>
                    </View>
                    <Pressable onPress={() => swap(dayIdx, stopIdx)} hitSlop={8}>
                      <Text style={MONO_FIX} className="font-mono text-xs uppercase text-brand">Swap</Text>
                    </Pressable>
                  </View>
                );
              })}

              {d.stops.length > 0 && (
                <Pressable onPress={() => sendToPlanner(dayIdx)} className="mt-3 items-center rounded-lg bg-screen py-2 dark:bg-screen-dark">
                  <Text style={MONO_FIX} className="font-mono text-xs uppercase tracking-wider text-brand">
                    Send day to planner
                  </Text>
                </Pressable>
              )}
            </View>
          ))}
        </>
      )}

      {saved.length > 0 && (
        <>
          <Text style={MONO_FIX} className={`${label} mb-2 mt-4`}>Saved trips</Text>
          {saved.map((t) => (
            <View key={t.id} className={`${card} flex-row items-center justify-between`}>
              <Pressable className="flex-1 pr-2" onPress={() => { setDays(t.days); setNote(null); }}>
                <Text className="font-serif text-base text-ink dark:text-ink-dark" numberOfLines={1}>
                  {t.title.replace('Trip: ', '')}
                </Text>
                <Text style={MONO_FIX} className="font-mono text-[11px] text-muted dark:text-muted-dark">
                  Tap to open
                </Text>
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={() => deleteTrip(userId, t.id).then(refreshSaved).catch(() => setNote('Could not delete.'))}
              >
                <Text style={MONO_FIX} className="font-mono text-xs uppercase text-red-500">Delete</Text>
              </Pressable>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}