import type { Forecast } from "@weathertrip/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import sampleForecastData from "./sample-forecast.json";

function isValidForecast(value: unknown): value is Forecast[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 168 &&
    value.every(
      (item) =>
        item &&
        typeof item.datetime === "string" &&
        !Number.isNaN(Date.parse(item.datetime)) &&
        typeof item.temperature === "number" &&
        Number.isFinite(item.temperature) &&
        typeof item.rainProbability === "number" &&
        Number.isFinite(item.rainProbability) &&
        item.rainProbability >= 0 &&
        item.rainProbability <= 100 &&
        typeof item.windSpeed === "number" &&
        Number.isFinite(item.windSpeed) &&
        item.windSpeed >= 0 &&
        typeof item.thunderstorm === "boolean" &&
        item.timezone === "Asia/Kuala_Lumpur"
    )
  );
}


/**
 * Retrieves a valid, unexpired forecast from Supabase.
 */
export async function getCachedForecast(
  supabase: SupabaseClient,
  latitude: number,
  longitude: number
): Promise<Forecast[] | null> {
  const { data, error } = await supabase
    .from("forecast_cache")
    .select("forecast_data")
    .eq("latitude", latitude)
    .eq("longitude", longitude)
    .eq("timezone", "Asia/Kuala_Lumpur")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (error) {
    throw new Error(
      `Failed to retrieve cached forecast: ${error.message}`
    );
  }

  if (!data) {
    return null;
  }

  return isValidForecast(data.forecast_data)
  ? data.forecast_data
  : null;
}

/**
 * Returns 24 sample hourly forecasts using Malaysia time.
 */
export function getSampleForecast(
  referenceDate = new Date()
): Forecast[] {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referenceDate);

  const getPart = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  const localDate =
    `${getPart("year")}-${getPart("month")}-${getPart("day")}`;

  const localHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kuala_Lumpur",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(referenceDate)
  );

  const startTime = new Date(
    `${localDate}T${String(localHour).padStart(2, "0")}:00:00+08:00`
  );

  return (sampleForecastData as Forecast[]).map(
    (item, index) => ({
      ...item,
      datetime: new Date(
        startTime.getTime() + index * 60 * 60 * 1000
      ).toISOString(),
    })
  );
}

/**
 * Uses demo data when enabled.
 * Otherwise, tries live weather, cached weather, then sample weather.
 */
export async function getForecastWithFallback(
  latitude: number,
  longitude: number,
  fetchLiveForecast: () => Promise<Forecast[]>,
  demoMode = false,
  cachedForecastFetcher: (
    latitude: number,
    longitude: number
  ) => Promise<Forecast[] | null> = async () => null
): Promise<Forecast[]> {
  if (demoMode) {
    return getSampleForecast();
  }

  try {
    const liveForecast = await fetchLiveForecast();

    if (isValidForecast(liveForecast)) {
  return liveForecast;
}
  } catch {
    // Continue to cached forecast.
  }

  try {
    const cachedForecast = await cachedForecastFetcher(
      latitude,
      longitude
    );

    if (isValidForecast(cachedForecast)) {
  return cachedForecast;
}
  } catch {
    // Continue to sample forecast.
  }

  return getSampleForecast();
}

/**
 * Saves live forecast data through the authenticated forecast-cache Edge Function.
 */
export async function saveForecastCache(
  supabase: SupabaseClient,
  latitude: number,
  longitude: number,
  forecastData: Forecast[]
): Promise<void> {
  const { error } = await supabase.functions.invoke(
    "forecast-cache",
    {
      body: {
        latitude,
        longitude,
        forecastData,
      },
    }
  );

  if (error) {
    throw new Error(
      `Failed to save forecast cache: ${error.message}`
    );
  }
}
