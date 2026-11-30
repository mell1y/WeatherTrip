
import type { Forecast } from "@weathertrip/core";
import type { ApiClient } from "./client";
import sampleForecastData from "./sample-forecast.json";

/**
 * Retrieves a valid, unexpired forecast from Supabase.
 */
export async function getCachedForecast(
  supabase: ApiClient,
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

  return data.forecast_data as Forecast[];
}

/**
 * Returns 24 sample hourly forecasts using the current
 * Malaysia date and time.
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
 * Uses demo data when DEMO_MODE is enabled.
 * Otherwise, tries live weather, then valid cached
 * weather, and finally sample weather.
 */
export async function getForecastWithFallback(
  latitude: number,
  longitude: number,
  fetchLiveForecast: () => Promise<Forecast[]>,
  demoMode =
    typeof process !== "undefined" &&
    process.env?.DEMO_MODE === "true",
  cachedForecastFetcher: (
    latitude: number,
    longitude: number
  ) => Promise<Forecast[] | null> = async () => null
): Promise<Forecast[]> {
  // 1. Use sample data immediately in demo mode.
  if (demoMode) {
    return getSampleForecast();
  }

  // 2. Try live weather first.
  try {
    const liveForecast = await fetchLiveForecast();

    if (Array.isArray(liveForecast) && liveForecast.length > 0) {
      return liveForecast;
    }
  } catch {
    // Continue to cached forecast.
  }

  // 3. Try cached weather if live weather fails.
  try {
    const cachedForecast = await cachedForecastFetcher(
      latitude,
      longitude
    );

    if (cachedForecast && cachedForecast.length > 0) {
      return cachedForecast;
    }
  } catch {
    // Continue to sample forecast.
  }

  // 4. Use sample data if neither source is available.
  return getSampleForecast();
}
