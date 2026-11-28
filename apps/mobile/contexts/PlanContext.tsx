import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import type { Attraction, PlanItem } from '../types';
import { suggestHour } from '../utils/plan';

const STORAGE_KEY = '@weather-trip/plan';

interface PlanContextValue {
  items: PlanItem[];
  inPlan: (id: string) => boolean;
  addToPlan: (a: Attraction) => void;
  removeFromPlan: (id: string) => void;
  setHour: (id: string, hour: number) => void;
}

const PlanContext = createContext<PlanContextValue | undefined>(undefined);

export function PlanProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<PlanItem[]>([]);
  const [loaded, setLoaded] = useState(false);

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

  return (
    <PlanContext.Provider value={{ items, inPlan, addToPlan, removeFromPlan, setHour }}>
      {children}
    </PlanContext.Provider>
  );
}

export function usePlan() {
  const ctx = useContext(PlanContext);
  if (!ctx) throw new Error('usePlan must be used within PlanProvider');
  return ctx;
}