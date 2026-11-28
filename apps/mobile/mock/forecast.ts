import type { HourlyForecast } from '../types';

// Typical Johor day: dry morning, afternoon showers.
const RAIN_BY_HOUR = [
  10, 10, 10, 10, 10, 10, 10, 15, 15, 20, 20, 25,
  30, 40, 60, 70, 65, 50, 35, 25, 20, 15, 10, 10,
];

const pad = (n: number) => String(n).padStart(2, '0');

// Today's date in Kuala Lumpur (UTC+8), not the device's timezone
const todayKL = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

export const mockForecast: HourlyForecast[] = RAIN_BY_HOUR.map((p, h) => ({
  time: `${todayKL}T${pad(h)}:00+08:00`,
  rainProbability: p,
  temperatureC: Math.round(28 + 4 * Math.sin(((h - 9) * Math.PI) / 12)),
  windKph: 8 + (h % 5),
}));