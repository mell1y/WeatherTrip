import { mockForecast } from '../mock/forecast';
import type { Attraction } from '../types';

export const RAIN_LIKELY = 50;

// Current time in Kuala Lumpur, never the device's
export function nowKL() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return { hour: d.getUTCHours(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export function openStatus(a: Attraction): string {
  if (a.opensAt === '00:00' && a.closesAt === '23:59') return 'Open 24 hours';
  const { minutes } = nowKL();
  if (minutes >= toMinutes(a.opensAt) && minutes < toMinutes(a.closesAt)) {
    return `Open until ${a.closesAt}`;
  }
  return `Closed · opens ${a.opensAt}`;
}

const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;

// Worst rain chance in the next 3 hours
function rainWindow() {
  const { hour } = nowKL();
  let peak = { hour, rain: mockForecast[hour]?.rainProbability ?? 0 };
  for (let h = hour; h <= Math.min(hour + 2, 23); h++) {
    const r = mockForecast[h]?.rainProbability ?? 0;
    if (r > peak.rain) peak = { hour: h, rain: r };
  }
  return peak;
}

export function whyLine(a: Attraction): string {
  const { hour, rain } = rainWindow();
  const when = hourLabel(hour);
  if (a.setting === 'outdoor') {
    return rain >= RAIN_LIKELY
      ? `Rain likely around ${when} (${rain}%) · maybe go later`
      : `Only ${rain}% rain around ${when}`;
  }
  return rain >= RAIN_LIKELY
    ? `Rain likely around ${when} · good indoor pick`
    : 'Great any time, rain or shine';
}

// Higher = better right now
export function score(a: Attraction): number {
  const { rain } = rainWindow();
  return a.setting === 'outdoor' ? 100 - rain : rain + 20;
}