
import dotenv from "dotenv";
import { resolve } from "node:path";
import { createWeatherTripClient } from "./client";

dotenv.config({ path: resolve(process.cwd(), ".env") });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variable."
  );
}

export const supabase = createWeatherTripClient(
  supabaseUrl,
  supabaseAnonKey
);

export { createWeatherTripClient } from "./client";
export { getAttractions } from "./attractions";
export { getAccommodations } from "./accommodations";

export {
  getCachedForecast,
  getSampleForecast,
  getForecastWithFallback,
  saveForecastCache,
} from "./forecastCache";

export { getLiveForecast } from "./liveForecast";
export { getWeatherForecast } from "./weather";

export {
  signUp,
  signIn,
  signOut,
  getCurrentSession,
  getCurrentUser,
  onAuthStateChange,
} from "./auth";

export {
  getNotificationSettings,
  saveNotificationSettings,
} from "./notifications";

export {
  getMyItineraries,
  saveMyItinerary,
  updateMyItinerary,
  deleteMyItinerary,
} from "./itineraries";

export {
  checkMyWeatherAlerts,
  sendMyWeatherAlerts,
} from "./weatherAlerts";
