import type { SupabaseClient } from "@supabase/supabase-js";
import { getLiveForecast } from "./liveForecast";
import {
  getCachedForecast,
  getForecastWithFallback,
  saveForecastCache,
} from "./forecastCache";

/**
 * Retrieves live weather, saves it to Supabase,
 * and falls back to cached or sample forecasts.
 */
export async function getWeatherForecast(
  supabase: SupabaseClient,
  latitude: number,
  longitude: number,
  demoMode = false
) {
  return getForecastWithFallback(
    latitude,
    longitude,
    async () => {
      const liveForecast = await getLiveForecast(
        latitude,
        longitude
      );

      try {
        await saveForecastCache(
          supabase,
          latitude,
          longitude,
          liveForecast
        );
      } catch {
        // Keep using live weather if cache saving fails.
      }

      return liveForecast;
    },
    demoMode,
    (lat, lon) => getCachedForecast(supabase, lat, lon)
  );
}
