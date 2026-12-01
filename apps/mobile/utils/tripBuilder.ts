import type { Attraction } from '../types';
import { distanceKm } from './geo';
import { RAIN_LIKELY } from './picks';
import { isOpenAt } from './plan';

export interface DayWeather {
  date: string;
  maxTemp: number;
  minTemp: number;
  rainChance: number;
  condition: string;
}
export interface TripStop {
  hour: number;
  attractionId: string;
}
export interface TripDay {
  weather: DayWeather;
  stops: TripStop[];
}

export const SLOTS = [
  { label: 'Morning', hour: 9 },
  { label: 'Afternoon', hour: 13 },
  { label: 'Evening', hour: 17 },
];

const random = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

// Picks one open place for a slot. Rainy days go indoor; dry days go outdoor
// except around midday. Prefers places near the previous stop.
export function pickStop(
  day: DayWeather,
  hour: number,
  pool: Attraction[],
  used: Set<string>,
  from?: Attraction | null
): Attraction | null {
  const open = pool.filter((a) => !used.has(a.id) && isOpenAt(a, hour));
  if (open.length === 0) return null;

  const rainy = day.rainChance >= RAIN_LIKELY;
  const want = rainy || (hour >= 11 && hour < 15) ? 'indoor' : 'outdoor';

  let cands = open.filter((a) => a.setting === want);
  if (cands.length === 0) cands = open;

  if (from) {
    cands = [...cands]
      .sort((x, y) => distanceKm(from, x) - distanceKm(from, y))
      .slice(0, 6);
  }
  return random(cands);
}

export function buildTrip(days: DayWeather[], pool: Attraction[]): TripDay[] {
  const used = new Set<string>();
  return days.map((weather) => {
    const stops: TripStop[] = [];
    let prev: Attraction | null = null;
    for (const slot of SLOTS) {
      const a = pickStop(weather, slot.hour, pool, used, prev);
      if (!a) continue;
      used.add(a.id);
      stops.push({ hour: slot.hour, attractionId: a.id });
      prev = a;
    }
    return { weather, stops };
  });
}