import type { Forecast } from "@weathertrip/core";

const TIMEZONE = "Asia/Kuala_Lumpur";

export async function fetchOpenMeteoForecast(
  latitude: number,
  longitude: number
): Promise<Forecast[]> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}` +
    `&longitude=${longitude}` +
    `&hourly=temperature_2m,precipitation_probability,wind_speed_10m,weather_code` +
    `&timezone=${encodeURIComponent(TIMEZONE)}&forecast_days=2`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Open-Meteo request failed: ${res.status}`);
  }

  const data = await res.json();
  const h = data.hourly;
  if (!h?.time) {
    throw new Error("Open-Meteo response is missing hourly data.");
  }

  const items: Forecast[] = h.time.map((t: string, i: number) => ({
    datetime: new Date(`${t}:00+08:00`).toISOString(),
    temperature: h.temperature_2m[i],
    rainProbability: h.precipitation_probability[i] ?? 0,
    windSpeed: h.wind_speed_10m[i],
    thunderstorm: h.weather_code[i] >= 95,
    timezone: TIMEZONE,
  }));

  const cutoff = Date.now() - 60 * 60 * 1000;
  return items
    .filter((f) => new Date(f.datetime).getTime() > cutoff)
    .slice(0, 24);
}