import type { DayWeather } from '../utils/tripBuilder';

const JB = { latitude: 1.4927, longitude: 103.7414 };

function describe(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Misty';
  if (code <= 67) return 'Rainy';
  if (code <= 82) return 'Showers';
  return 'Thunderstorms';
}

export async function fetchDailyForecast(
  days: number,
  lat = JB.latitude,
  lon = JB.longitude
): Promise<DayWeather[]> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=Asia%2FKuala_Lumpur&forecast_days=${days}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Forecast request failed (${res.status}).`);
  const d = (await res.json())?.daily;
  if (!d?.time) throw new Error('Forecast response was empty.');

  return d.time.map((date: string, i: number) => ({
    date,
    maxTemp: Math.round(d.temperature_2m_max[i]),
    minTemp: Math.round(d.temperature_2m_min[i]),
    rainChance: d.precipitation_probability_max[i] ?? 0,
    condition: describe(d.weather_code[i]),
  }));
}