import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

const TIMEZONE = "Asia/Kuala_Lumpur";
const FORECAST_DAYS = 16; // Open-Meteo's maximum
const CACHE_HOURS = 4; // the cron job refreshes every 3 hours

// Approximate centres of Johor's 10 districts
const DISTRICTS = [
  { name: "Johor Bahru", lat: 1.4927, lon: 103.7414 },
  { name: "Kulai", lat: 1.6561, lon: 103.6032 },
  { name: "Pontian", lat: 1.4872, lon: 103.3893 },
  { name: "Batu Pahat", lat: 1.8548, lon: 102.9325 },
  { name: "Muar", lat: 2.0442, lon: 102.5689 },
  { name: "Tangkak", lat: 2.2675, lon: 102.5456 },
  { name: "Segamat", lat: 2.5148, lon: 102.8158 },
  { name: "Kluang", lat: 2.03, lon: 103.318 },
  { name: "Mersing", lat: 2.4312, lon: 103.8405 },
  { name: "Kota Tinggi", lat: 1.7381, lon: 103.8999 },
];

interface OpenMeteoHourly {
  time?: string[];
  temperature_2m?: (number | null)[];
  precipitation_probability?: (number | null)[];
  precipitation?: (number | null)[];
  weather_code?: (number | null)[];
  wind_speed_10m?: (number | null)[];
}

function logBackendError(
  event: string,
  requestId: string,
  details: Record<string, string | number | null> = {}
) {
  console.error(JSON.stringify({
    level: "error",
    function: "forecast-cache",
    event,
    requestId,
    timestamp: new Date().toISOString(),
    ...details,
  }));
}

function numOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export default {
  fetch: withSupabase({ auth: "secret" }, async (req, ctx) => {
    const requestId = crypto.randomUUID();

    if (req.method !== "POST") {
      return Response.json({ error: "Method not allowed." }, { status: 405 });
    }

    const params = new URLSearchParams({
      latitude: DISTRICTS.map((d) => d.lat).join(","),
      longitude: DISTRICTS.map((d) => d.lon).join(","),
      hourly:
        "temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m",
      timezone: TIMEZONE,
      forecast_days: String(FORECAST_DAYS),
      wind_speed_unit: "kmh",
    });

    let results: { hourly?: OpenMeteoHourly }[];
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?${params.toString()}`
      );
      if (!res.ok) {
        logBackendError("open_meteo_http_error", requestId, { status: res.status });
        return Response.json({ error: "Forecast provider error." }, { status: 502 });
      }
      const json = await res.json();
      results = Array.isArray(json) ? json : [json];
    } catch {
      logBackendError("open_meteo_fetch_failed", requestId);
      return Response.json(
        { error: "Could not reach the forecast provider." },
        { status: 502 }
      );
    }

    if (results.length !== DISTRICTS.length) {
      logBackendError("open_meteo_unexpected_shape", requestId, {
        received: results.length,
      });
      return Response.json({ error: "Unexpected forecast response." }, { status: 502 });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + CACHE_HOURS * 60 * 60 * 1000);

    const rows = DISTRICTS.map((district, i) => {
      const h = results[i]?.hourly;
      const times = Array.isArray(h?.time) ? (h?.time as string[]) : [];
      const records = times.map((t, k) => {
        const code = numOrNull(h?.weather_code?.[k]);
        return {
          datetime: t, // local time, e.g. "2026-12-06T14:00"
          temperature: numOrNull(h?.temperature_2m?.[k]),
          rainProbability: numOrNull(h?.precipitation_probability?.[k]),
          precipitation: numOrNull(h?.precipitation?.[k]),
          windSpeed: numOrNull(h?.wind_speed_10m?.[k]),
          thunderstorm: code !== null && code >= 95,
          timezone: TIMEZONE,
        };
      });
      return {
        latitude: district.lat,
        longitude: district.lon,
        timezone: TIMEZONE,
        forecast_data: records,
        fetched_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
      };
    }).filter((row) => row.forecast_data.length > 0);

    if (rows.length === 0) {
      logBackendError("no_forecast_rows", requestId);
      return Response.json({ error: "Forecast was empty." }, { status: 502 });
    }

    const { error } = await ctx.supabaseAdmin
      .from("forecast_cache")
      .upsert(rows, { onConflict: "latitude,longitude,timezone" });

    if (error) {
      logBackendError("forecast_cache_upsert_failed", requestId, {
        errorCode: error.code ?? "unknown",
      });
      return Response.json({ error: "Failed to save forecast cache." }, { status: 500 });
    }

    return Response.json({
      success: true,
      locations: rows.length,
      hoursPerLocation: rows[0].forecast_data.length,
      expiresAt: expiresAt.toISOString(),
    });
  }),
};