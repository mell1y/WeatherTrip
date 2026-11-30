import { useSyncExternalStore } from 'react';
import { mockForecast } from '../mock/forecast';

// Starts as the mock, replaced by live data when it arrives
let rain: number[] = mockForecast.map((f) => f.rainProbability);
const listeners = new Set<() => void>();

export const getRain = (hour: number) => rain[hour] ?? 0;

export function setRainByHour(next: number[]) {
  rain = next;
  listeners.forEach((l) => l());
}

// Call in a component so it re-renders when the forecast changes
export function useForecastVersion() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => rain
  );
}