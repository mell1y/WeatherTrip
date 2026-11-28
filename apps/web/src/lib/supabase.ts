import { createWeatherTripClient } from "@weathertrip/api-client/browser";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createWeatherTripClient(
  supabaseUrl,
  supabaseAnonKey
);
