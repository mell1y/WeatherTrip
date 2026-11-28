import { createClient } from "@supabase/supabase-js";

export function createWeatherTripClient(
  url: string,
  anonKey: string
) {
  if (!url || !anonKey) {
    throw new Error("Supabase URL and anon key are required.");
  }

  return createClient(url, anonKey);
}
