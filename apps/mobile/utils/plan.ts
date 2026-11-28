import { mockForecast } from '../mock/forecast';
import type { Attraction } from '../types';
import { RAIN_LIKELY } from './picks';

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const formatHour = (h: number) =>
  `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;

export const rainAt = (hour: number) => mockForecast[hour]?.rainProbability ?? 0;

// A one-hour slot starting at `hour` must fit inside opening hours
export function isOpenAt(a: Attraction, hour: number): boolean {
  const open = toMinutes(a.opensAt);
  const close = a.closesAt === '23:59' ? 1440 : toMinutes(a.closesAt);
  return hour * 60 >= open && hour * 60 + 60 <= close;
}

// Returns a warning, or null if the slot is fine
export function checkSlot(a: Attraction, hour: number): string | null {
  if (!isOpenAt(a, hour)) return `Closed then (open ${a.opensAt}–${a.closesAt})`;
  const rain = rainAt(hour);
  if (a.setting === 'outdoor' && rain >= RAIN_LIKELY) {
    return `Rain likely (${rain}%) · try another time`;
  }
  return null;
}

// Outdoor: driest daytime hour. Indoor: wettest open hour (shelter when it rains).
export function suggestHour(a: Attraction): number {
  let best: number | null = null;
  for (let h = 8; h <= 20; h++) {
    if (!isOpenAt(a, h)) continue;
    if (best === null) {
      best = h;
      continue;
    }
    const better =
      a.setting === 'outdoor' ? rainAt(h) < rainAt(best) : rainAt(h) > rainAt(best);
    if (better) best = h;
  }
  return best ?? Math.floor(toMinutes(a.opensAt) / 60);
}