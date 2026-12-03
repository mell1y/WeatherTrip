export { createWeatherTripClient } from "./client";

export { getAttractions } from "./attractions";
export { getAccommodations } from "./accommodations";

export {
  getCachedForecast,
  getSampleForecast,
  getForecastWithFallback,
} from "./forecastCache";

export { getLiveForecast } from './liveForecast';

export { saveForecastCache } from './forecastCache';

export { getWeatherForecast } from './weather';

export { signUp, signIn, signOut, getCurrentSession, getCurrentUser, onAuthStateChange } from './auth';

export { getNotificationSettings, saveNotificationSettings } from './notifications';

export { getMyItineraries, saveMyItinerary, updateMyItinerary, deleteMyItinerary } from './itineraries';
export { checkMyWeatherAlerts } from './weatherAlerts';

export { sendMyWeatherAlerts } from './weatherAlerts';
