
import type { Forecast } from "@weathertrip/core";
import { supabase } from "./index";

export async function getCachedForecast(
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
