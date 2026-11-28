import dotenv from "dotenv";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: resolve(process.cwd(), ".env") });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variable."
  );
}

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
);

export { getAttractions } from "./attractions";
export {
  getCachedForecast,
  getSampleForecast,
  getForecastWithFallback,
} from "./forecastCache";