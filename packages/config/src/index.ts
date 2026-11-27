// Johor attraction categories
export const ATTRACTION_CATEGORIES = [
  "Nature",
  "Adventure & Outdoor",
  "Wildlife & Animals",
  "Water & Beaches",
  "Culture & Heritage",
  "Religious Sites",
  "Entertainment",
  "Shopping",
  "Food & Dining",
  "Relaxation & Wellness",
] as const;

// Activity pace: number of activities per day
export const PACE_ACTIVITY_COUNTS = {
  relaxed: 2,
  balanced: 3,
  intense: 4,
} as const;

// Weather thresholds
export const WEATHER_THRESHOLDS = {
  rain: 60,
  heavyRain: 80,
  heat: 33,
  extremeHeat: 36,
  wind: 30,
} as const;

// Weather penalties
export const WEATHER_PENALTIES = {
  thunderstorm: {
    outdoor: 50,
    mixed: 25,
  },
  outdoor: {
    rain: 30,
    heavyRain: 45,
    heat: 10,
    extremeHeat: 20,
    wind: 15,
  },
  mixed: {
    rain: 10,
    heavyRain: 20,
    heat: 5,
    extremeHeat: 10,
    wind: 5,
  },
} as const;

// Planner replacement thresholds
export const PLANNER_THRESHOLDS = {
  replacement: 35,
  minimumReplacementScore: 36,
} as const;