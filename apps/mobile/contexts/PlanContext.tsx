import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Attraction, PlanItem } from '../types';
import { suggestHour } from '../utils/plan';
import { useAuth } from './AuthContext';

const STORAGE_KEY = '@weather-trip/plan';
const TITLE = 'My Daily Plan';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (id: string) => UUID.test(id);

interface PlanContextValue {
  items: PlanItem[];
  inPlan: (id: string) => boolean;
  addToPlan: (a: Attraction) => void;
  removeFromPlan: (id: string) => void;
  setHour: (id: string, hour: number) => void;
  replaceStop: (oldId: string, next: Attraction) => void;
  applyItems: (next: PlanItem[]) => void;
}

const PlanContext = createContext<PlanContextValue | undefined>(undefined);

export function PlanProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [items, setItems] = useState<PlanItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [remoteReady, setRemoteReady] = useState(false);
  const rowId = useRef<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setItems(parsed);
        }
      } catch (e) {
        console.warn('Failed to load plan', e);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items)).catch((e) =>
      console.warn('Failed to save plan', e)
    );
  }, [items, loaded]);

  useEffect(() => {
    if (!loaded || !supabase) return;
    if (!userId) {
      rowId.current = null;
      setRemoteReady(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('itineraries')
          .select('id, plan')
          .eq('user_id', userId)
          .eq('title', TITLE)
          .order('updated_at', { ascending: false })
          .limit(1);
        if (error) throw error;
        if (cancelled) return;

        const row = data?.[0];
        if (row) {
          rowId.current = row.id;
          const remote = (row.plan?.items ?? []) as PlanItem[];
          if (remote.length > 0) setItems(remote);
        }
        setRemoteReady(true);
      } catch (e) {
        console.warn('Plan load failed, keeping local copy', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, loaded]);

  const prevUser = useRef<string | null>(null);
  useEffect(() => {
    if (prevUser.current && !userId) setItems([]);
    prevUser.current = userId;
  }, [userId]);

  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !remoteReady) return;
    const t = setTimeout(async () => {
      try {
        const plan = { items: items.filter((i) => isUuid(i.attractionId)) };
        const now = new Date().toISOString();
        if (rowId.current) {
          const { error } = await client
            .from('itineraries')
            .update({ plan, updated_at: now })
            .eq('id', rowId.current);
          if (error) throw error;
        } else {
          if (plan.items.length === 0) return;
          const { data, error } = await client
            .from('itineraries')
            .insert({ user_id: userId, title: TITLE, plan })
            .select('id')
            .single();
          if (error) throw error;
          rowId.current = data.id;
        }
      } catch (e) {
        console.warn('Plan write failed (kept locally)', e);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [items, userId, remoteReady]);

  const inPlan = (id: string) => items.some((i) => i.attractionId === id);

  const addToPlan = (a: Attraction) =>
    setItems((prev) =>
      prev.some((i) => i.attractionId === a.id)
        ? prev
        : [...prev, { attractionId: a.id, hour: suggestHour(a) }]
    );

  const removeFromPlan = (id: string) =>
    setItems((prev) => prev.filter((i) => i.attractionId !== id));

  const setHour = (id: string, hour: number) =>
    setItems((prev) =>
      prev.map((i) =>
        i.attractionId === id ? { ...i, hour: Math.min(23, Math.max(0, hour)) } : i
      )
    );

  // Swap one place for another, keeping the hour
  const replaceStop = (oldId: string, next: Attraction) =>
    setItems((prev) => {
      if (!prev.some((i) => i.attractionId === oldId)) return prev;
      if (prev.some((i) => i.attractionId === next.id)) {
        return prev.filter((i) => i.attractionId !== oldId);
      }
      return prev.map((i) => (i.attractionId === oldId ? { ...i, attractionId: next.id } : i));
    });

  const applyItems = (next: PlanItem[]) => setItems(next);

  return (
    <PlanContext.Provider
      value={{ items, inPlan, addToPlan, removeFromPlan, setHour, replaceStop, applyItems }}
    >
      {children}
    </PlanContext.Provider>
  );
}

export function usePlan() {
  const ctx = useContext(PlanContext);
  if (!ctx) throw new Error('usePlan must be used within PlanProvider');
  return ctx;
}