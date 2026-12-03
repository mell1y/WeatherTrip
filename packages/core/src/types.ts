
/**
 * WeatherTrip Core
 * Shared data types used throughout the application.
 */

// Attraction categories based on the Johor attractions database
export type Category =
  | "Nature"
  | "Adventure & Outdoor"
  | "Wildlife & Animals"
  | "Water & Beaches"
  | "Culture & Heritage"
  | "Religious Sites"
  | "Entertainment"
  | "Shopping"
  | "Food & Dining"
  | "Relaxation & Wellness";

// Attraction environment
export type ActivityEnvironment =
  | "indoor"
  | "outdoor"
  | "mixed";

export type ActivityStatus = "completed" | "upcoming";

// AI classification review status
export type ClassificationStatus =
  | "pending"
  | "ai_suggested"
  | "reviewed";

// Days of the week
export type DayOfWeek =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

// Attraction operating hours
export interface OperatingHours {
  id: string;
  days: DayOfWeek[];
  openTime: string | null;
  closeTime: string | null;
  isClosed: boolean;
  notes: string | null;
}

// Attraction source and verification information
export interface AttractionSource {
  id: string;
  sourceName: string;
  sourceUrl: string;
  lastVerifiedAt: string | null;
}

// Attraction information
export interface Attraction {
  id: string;
  poiCode: string;
  name: string;
  description: string;

  stateOrTerritory: string;
  address: string;
  latitude: number;
  longitude: number;

  categories: Category[];
  environment: ActivityEnvironment;
  weatherConsiderations: string[];

  entranceFee: number | null;
  spendingMin: number | null;
  spendingMax: number | null;
  feeNotes: string | null;

  operatingHours: OperatingHours[];
  sources: AttractionSource[];

  // AI classification information
  classificationStatus: ClassificationStatus;
  aiSuggestedCategories?: Category[];
}

// Weather forecast information
export interface Forecast {
  datetime: string;
  temperature: number;
  rainProbability: number;
  windSpeed: number;
  thunderstorm: boolean;
  timezone: string;
}

// User preferences
export interface PlannerPreferences {
  budget: number;
  interests: Category[];
  pace: "relaxed" | "balanced" | "intense";
}

// Weather suitability result
export interface SuitabilityResult {
  score: number;
  reasons: string[];
}

// Planned trip itinerary
export interface Itinerary {
  id: string;
  destination: string;
  date: string;
  activities: Attraction[];
  totalCost: number;
}




// Accommodation types from HOTOSM / OpenStreetMap
export type AccommodationType =
  | "hotel"
  | "guest_house"
  | "chalet"
  | "apartment"
  | "motel";

export interface Accommodation {
  id: string;
  osmId: string;
  name: string;
  nameEn: string | null;
  accommodationType: AccommodationType;
  latitude: number;
  longitude: number;
  openingHours: string | null;
  rooms: string | null;
  beds: string | null;
  addressStreet: string | null;
  addressCity: string | null;
  district: string | null;
  state: string | null;
  source: string | null;
}
