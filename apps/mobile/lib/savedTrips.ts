import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TripDay } from '../utils/tripBuilder';
import { supabase } from './supabase';

export interface SavedTrip {
  id: string;
  title: string;
  savedAt: string;
  days: TripDay[];
}

const KEY = '@weather-trip/trips';

export async function loadTrips(userId: string | null): Promise<SavedTrip[]> {
  if (supabase && userId) {
    const { data, error } = await supabase
      .from('itineraries')
      .select('id, title, created_at, plan')
      .eq('user_id', userId)
      .like('title', 'Trip:%')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((r: any) => ({
      id: r.id,
      title: r.title,
      savedAt: r.created_at,
      days: r.plan?.days ?? [],
    }));
  }
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function saveTrip(
  userId: string | null,
  title: string,
  days: TripDay[]
): Promise<void> {
  if (supabase && userId) {
    const { error } = await supabase.from('itineraries').insert({
      user_id: userId,
      title,
      start_date: days[0]?.weather.date ?? null,
      end_date: days[days.length - 1]?.weather.date ?? null,
      plan: { days },
    });
    if (error) throw error;
    return;
  }
  const list = await loadTrips(null);
  const next = [
    { id: `${Date.now()}`, title, savedAt: new Date().toISOString(), days },
    ...list,
  ].slice(0, 10);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

export async function deleteTrip(userId: string | null, id: string): Promise<void> {
  if (supabase && userId) {
    const { error } = await supabase.from('itineraries').delete().eq('id', id);
    if (error) throw error;
    return;
  }
  const list = await loadTrips(null);
  await AsyncStorage.setItem(KEY, JSON.stringify(list.filter((t) => t.id !== id)));
}