
import type {
  ActivityStatus,
  Attraction,
  Forecast,
  SuitabilityResult,
  PlannerPreferences,
  DayOfWeek,
} from "./types";

import { calculateWeatherSuitability } from "./engine";

export const REPLACEMENT_THRESHOLD = 35;
export const MIN_REPLACEMENT_SCORE = 36;
// Estimated driving-time settings.
export const ROAD_DISTANCE_FACTOR = 1.3;
export const AVERAGE_DRIVING_SPEED_KMH = 40;
const ACTIVITY_TIME_SLOTS = [
  "08:30",
  "11:30",
  "14:30",
  "17:00",
];

/**
 * Estimates driving time from straight-line distance.
 * This is an estimate, not live navigation data.
 */
export function estimateTravelTimeMinutes(
  distanceKm: number
): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new Error("Distance must be a non-negative number.");
  }

  const estimatedRoadDistance =
    distanceKm * ROAD_DISTANCE_FACTOR;

  return Math.ceil(
    (estimatedRoadDistance / AVERAGE_DRIVING_SPEED_KMH) * 60
  );
}

export interface TripLocation {
  latitude: number;
  longitude: number;
}

export interface EvaluatedAttraction {
  attraction: Attraction;
  suitability: SuitabilityResult;
  distanceKm: number;
  estimatedTravelTimeMinutes: number;
  scheduledTime?: string;
  evaluatedForecast?: Forecast;
}

export interface ScheduledActivity {
  attraction: Attraction;
  status: ActivityStatus;
}

export interface ReroutingChange {
  originalActivity: Attraction;
  replacement: Attraction | null;
  reason: string;
}

export interface ItineraryReroutingResult {
  revisedActivities: (ScheduledActivity | null)[];
  changes: ReroutingChange[];
}

export interface AttractionPlanningResult {
  recommendedAttractions: EvaluatedAttraction[];
  alternativeSuggestion:EvaluatedAttraction | null;
  unmetCategories: PlannerPreferences["interests"];
}

function calculateDistance(
  location1: TripLocation,
  location2: TripLocation
): number {
  const earthRadiusKm = 6371;

  const toRadians = (degrees: number) =>
    (degrees * Math.PI) / 180;

  const latitudeDifference = toRadians(
    location2.latitude - location1.latitude
  );

  const longitudeDifference = toRadians(
    location2.longitude - location1.longitude
  );

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(location1.latitude)) *
      Math.cos(toRadians(location2.latitude)) *
      Math.sin(longitudeDifference / 2) ** 2;

  const c = 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(1 - a)
  );

  return earthRadiusKm * c;
}
/**
 * Estimates driving time between two attractions.
 */
export function estimateTravelBetweenAttractions(
  from: TripLocation,
  to: TripLocation
): number {
  const distanceKm = calculateDistance(from, to);

  return estimateTravelTimeMinutes(distanceKm);
}

/**
 * Uses spendingMax as the estimated total cost.
 * Unknown costs are not treated as free.
 */
function isWithinBudget(
  attraction: Attraction,
  remainingBudget: number
): boolean {
  return (
    attraction.spendingMax !== null &&
    attraction.spendingMax <= remainingBudget
  );
}

/**
 * Checks whether an attraction operates on the forecast date.
 */
function isAttractionOpenOnDate(
  attraction: Attraction,
  forecast: Forecast,
  travelTimeMinutes = 0
): boolean {
  if (attraction.operatingHours.length === 0) {
    return attraction.categories.includes("Nature");
  }

  const arrivalTime = new Date(
    new Date(forecast.datetime).getTime() +
    travelTimeMinutes * 60 * 1000
  );

  const day = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: forecast.timezone,
  }).format(arrivalTime) as DayOfWeek;

  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: forecast.timezone,
  }).format(arrivalTime);

  const operatingHours = attraction.operatingHours.find(
    (hours) => hours.days.includes(day)
  );

  if (
    !operatingHours ||
    operatingHours.isClosed ||
    !operatingHours.openTime ||
    !operatingHours.closeTime
  ) {
    return false;
  }

  return (
    time >= operatingHours.openTime &&
    time < operatingHours.closeTime
  );
}

function getForecastForTimeSlot(
  dailyForecast: Forecast,
  hourlyForecasts: Forecast[],
  timeSlot: string
): Forecast {
  const localDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: dailyForecast.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(dailyForecast.datetime));

  // Johor uses Malaysia Standard Time (UTC+8).
  const targetTime = new Date(
    `${localDate}T${timeSlot}:00+08:00`
  );

  if (hourlyForecasts.length === 0) {
    return {
      ...dailyForecast,
      datetime: targetTime.toISOString(),
    };
  }

  const nearestForecast = hourlyForecasts.reduce((nearest, current) => {
    const currentDifference = Math.abs(
      new Date(current.datetime).getTime() - targetTime.getTime()
    );

    const nearestDifference = Math.abs(
      new Date(nearest.datetime).getTime() - targetTime.getTime()
    );

    return currentDifference < nearestDifference ? current : nearest;
  });

  return {
    ...nearestForecast,
    datetime: targetTime.toISOString(),
  };
}

/**
 * Evaluates attractions based on weather suitability,
 * user budget and geographical proximity.
 */
export function evaluateAttractionsForTrip(
  attractions: Attraction[],
  forecast: Forecast,
  tripLocation: TripLocation,
  preferences: PlannerPreferences,
  hourlyForecasts: Forecast[] = []
): AttractionPlanningResult {
  const evaluatedAttractions: EvaluatedAttraction[] =
    attractions.flatMap((attraction) => {
      const distanceKm = calculateDistance(
        tripLocation,
        {
          latitude: attraction.latitude,
          longitude: attraction.longitude,
        }
      );

      const timeSlots =
        hourlyForecasts.length > 0
          ? ACTIVITY_TIME_SLOTS
          : [null];

      return timeSlots.map((timeSlot) => {
        const slotForecast = timeSlot
          ? getForecastForTimeSlot(
              forecast,
              hourlyForecasts,
              timeSlot
            )
          : forecast;

        let scheduledTime: string | undefined;

        if (timeSlot) {
          const [hour, minute] = timeSlot
            .split(":")
            .map(Number);

          const period = hour >= 12 ? "PM" : "AM";
          const displayHour = hour % 12 || 12;

          scheduledTime =
            `${String(displayHour).padStart(2, "0")}:` +
            `${String(minute).padStart(2, "0")} ${period}`;
        }

        return {
  attraction,
  suitability: calculateWeatherSuitability(
    attraction,
    slotForecast
  ),
  distanceKm,
  estimatedTravelTimeMinutes:
    estimateTravelTimeMinutes(distanceKm),
  scheduledTime,
  evaluatedForecast: slotForecast,
};
      });
    });

    const attractionLimit = {
    relaxed: 2,
    balanced: 3,
    intense: 4,
  }[preferences.pace];

  const eligibleAttractions = evaluatedAttractions
    .filter((item) => item.suitability.score > 0)
    .filter((item) =>
      isAttractionOpenOnDate(
        item.attraction,
        item.evaluatedForecast ?? forecast,
        item.estimatedTravelTimeMinutes
      )
    )
    .filter((item) =>
      isWithinBudget(item.attraction, preferences.budget)
    )
    .sort((a, b) => {
      if (b.suitability.score !== a.suitability.score) {
        return b.suitability.score - a.suitability.score;
      }

      return a.distanceKm - b.distanceKm;
    });

  const selected: EvaluatedAttraction[] = [];
  const selectedIds = new Set<string>();
  const coveredCategories = new Set<string>();
  const usedTimeSlots = new Set<string>();

  let remainingBudget = preferences.budget;

  // First, prioritise coverage of required categories.
  while (
    selected.length < attractionLimit &&
    preferences.interests.some(
      (category) => !coveredCategories.has(category)
    )
  ) {
    const bestCandidate = eligibleAttractions
  .filter((item) => !selectedIds.has(item.attraction.id))
  .filter(
    (item) =>
      !item.scheduledTime ||
      !usedTimeSlots.has(item.scheduledTime)
  )
  .filter(
        (item) =>
          (item.attraction.spendingMax ?? Infinity) <=
          remainingBudget
      )
      .map((item) => ({
        item,
        newCategories: item.attraction.categories.filter(
          (category) =>
            preferences.interests.includes(category) &&
            !coveredCategories.has(category)
        ),
      }))
      .filter((candidate) => candidate.newCategories.length > 0)
      .sort((a, b) => {
        if (b.newCategories.length !== a.newCategories.length) {
          return b.newCategories.length - a.newCategories.length;
        }

        if (
          b.item.suitability.score !==
          a.item.suitability.score
        ) {
          return (
            b.item.suitability.score -
            a.item.suitability.score
          );
        }

        return a.item.distanceKm - b.item.distanceKm;
      })[0];

    if (!bestCandidate) break;

    selected.push(bestCandidate.item);
    selectedIds.add(bestCandidate.item.attraction.id);

    if (bestCandidate.item.scheduledTime) {
  usedTimeSlots.add(bestCandidate.item.scheduledTime);
}

    remainingBudget -=
      bestCandidate.item.attraction.spendingMax!;

    bestCandidate.newCategories.forEach((category) =>
      coveredCategories.add(category)
    );
  }

    // Fill remaining slots with the best eligible attractions.
  for (const item of eligibleAttractions) {
    if (selected.length >= attractionLimit) break;
    if (selectedIds.has(item.attraction.id)) continue;

    if (
      item.scheduledTime &&
      usedTimeSlots.has(item.scheduledTime)
    ) continue;

    const cost = item.attraction.spendingMax;

    if (cost === null || cost > remainingBudget) continue;

    selected.push(item);
    selectedIds.add(item.attraction.id);
    remainingBudget -= cost;

    if (item.scheduledTime) {
      usedTimeSlots.add(item.scheduledTime);
    }
  }

  const unmetCategories = preferences.interests.filter(
    (category) => !coveredCategories.has(category)
  );

  return {
    recommendedAttractions: selected,
    alternativeSuggestion: null,
    unmetCategories,
  };
}
export interface MultiDayAttractionPlanningResult {
  days: AttractionPlanningResult[];
  totalCost: number;
  remainingBudget: number;
  unmetCategories: PlannerPreferences["interests"];
}

export function evaluateAttractionsForMultiDayTrip(
  attractions: Attraction[],
  dailyForecasts: Forecast[],
  tripLocation: TripLocation,
  preferences: PlannerPreferences,
  hourlyForecastsByDay: Forecast[][] = []
): MultiDayAttractionPlanningResult {
  const selectedIds = new Set<string>();
  const days: AttractionPlanningResult[] = [];
  let remainingBudget = preferences.budget;

  for (const [index, forecast] of dailyForecasts.entries()) {
    const availableAttractions = attractions.filter(
      (attraction) => !selectedIds.has(attraction.id)
    );

    const dayPlan = evaluateAttractionsForTrip(
      availableAttractions,
      forecast,
      tripLocation,
      { ...preferences, budget: remainingBudget },
      hourlyForecastsByDay[index] ?? []
    );

    for (const item of dayPlan.recommendedAttractions) {
      selectedIds.add(item.attraction.id);
      remainingBudget -= item.attraction.spendingMax ?? 0;
    }

    days.push(dayPlan);
  }

    const coveredCategories = new Set(
    days.flatMap((day) =>
      day.recommendedAttractions.flatMap(
        (item) => item.attraction.categories
      )
    )
  );

  const unmetCategories = preferences.interests.filter(
    (category) => !coveredCategories.has(category)
  );

  return {
    days,
    totalCost: preferences.budget - remainingBudget,
    remainingBudget,
    unmetCategories,
  };
}

/**
 * Finds the best weather-compatible and budget-compatible
 * replacement attraction.
 */
export function findWeatherReplacement(
  originalAttraction: Attraction,
  allAttractions: Attraction[],
  forecast: Forecast,
  preferences: PlannerPreferences,
  excludedAttractionIds: string[] = [],
  remainingBudget: number = preferences.budget
): EvaluatedAttraction | null {
  const candidates = allAttractions
    .filter(
      (attraction) =>
        attraction.id !== originalAttraction.id &&
        !excludedAttractionIds.includes(attraction.id)
    )
    .map((attraction) => ({
      attraction,
      suitability: calculateWeatherSuitability(
        attraction,
        forecast
      ),
      distanceKm: calculateDistance(
        {
          latitude: originalAttraction.latitude,
          longitude: originalAttraction.longitude,
        },
        {
          latitude: attraction.latitude,
          longitude: attraction.longitude,
        }
      ),

      estimatedTravelTimeMinutes: estimateTravelTimeMinutes(
  calculateDistance(
    {
      latitude: originalAttraction.latitude,
      longitude: originalAttraction.longitude,
    },
    {
      latitude: attraction.latitude,
      longitude: attraction.longitude,
    }
  )
),
    }))
    .filter(
      (item) =>
        item.suitability.score >= MIN_REPLACEMENT_SCORE
    )
    .filter((item) =>
      isAttractionOpenOnDate(
  item.attraction,
  forecast,
  item.estimatedTravelTimeMinutes
)
    )
    .filter((item) =>
      isWithinBudget(item.attraction, remainingBudget)
    )
    .filter(
      (item) =>
        !forecast.thunderstorm ||
        item.attraction.environment === "indoor"
    );

  candidates.sort((a, b) => {
    if (b.suitability.score !== a.suitability.score) {
      return b.suitability.score - a.suitability.score;
    }

    const aMatchesInterest = a.attraction.categories.some(
      (category) => preferences.interests.includes(category)
    );

    const bMatchesInterest = b.attraction.categories.some(
      (category) => preferences.interests.includes(category)
    );

    if (aMatchesInterest !== bMatchesInterest) {
      return Number(bMatchesInterest) - Number(aMatchesInterest);
    }

    return a.distanceKm - b.distanceKm;
  });

  return candidates[0] ?? null;
}

/**
 * Adapts an itinerary to updated weather conditions
 * while respecting the user's total trip budget.
 */
export function rerouteItinerary(
  scheduledActivities: ScheduledActivity[],
  allAttractions: Attraction[],
  forecast: Forecast,
  preferences: PlannerPreferences
): ItineraryReroutingResult {
  const revisedActivities: (ScheduledActivity | null)[] = [];
  const changes: ReroutingChange[] = [];

  const usedAttractionIds = new Set(
    scheduledActivities.map(
      (item) => item.attraction.id
    )
  );

  for (const activity of scheduledActivities) {
    if (activity.status === "completed") {
      revisedActivities.push(activity);
      continue;
    }

    const suitability = calculateWeatherSuitability(
      activity.attraction,
      forecast
    );

    if (
      suitability.score > REPLACEMENT_THRESHOLD &&
      isAttractionOpenOnDate(activity.attraction, forecast)
    ) {
      revisedActivities.push(activity);
      continue;
    }

    // Calculate spending committed to all other activities.
    const otherActivities = revisedActivities
      .filter(
        (item): item is ScheduledActivity => item !== null
      );

    const otherActivitiesCost = otherActivities.reduce(
      (total, item) => total + (item.attraction.spendingMax ?? 0),
      0
    );

    const futureActivities = scheduledActivities
      .slice(scheduledActivities.indexOf(activity) + 1)
      .filter((item) => item.status === "upcoming");

    const futureActivitiesCost = futureActivities.reduce(
      (total, item) => total + (item.attraction.spendingMax ?? 0),
      0
    );

    const remainingBudget =
      preferences.budget -
      otherActivitiesCost -
      futureActivitiesCost;

    const replacement = findWeatherReplacement(
      activity.attraction,
      allAttractions,
      forecast,
      preferences,
      Array.from(usedAttractionIds),
      remainingBudget
    );

    if (replacement) {
      usedAttractionIds.add(replacement.attraction.id);

      revisedActivities.push({
        attraction: replacement.attraction,
        status: "upcoming",
      });

      changes.push({
        originalActivity: activity.attraction,
        replacement: replacement.attraction,
        reason:
          `Original activity scored ${suitability.score}/100 ` +
          "under the updated weather forecast.",
      });
    } else {
      revisedActivities.push(null);

      changes.push({
        originalActivity: activity.attraction,
        replacement: null,
        reason:
          `Original activity scored ${suitability.score}/100. ` +
          "No suitable weather-compatible replacement within budget was found.",
      });
    }
  }

  return {
    revisedActivities,
    changes,
  };
}
