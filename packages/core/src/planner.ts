
import type {
  ActivityStatus,
  Attraction,
  Forecast,
  SuitabilityResult,
  PlannerPreferences,
  DayOfWeek,
} from "./types";

import { calculateWeatherSuitability } from "./engine";
import {
  PACE_ACTIVITY_COUNTS,
  PLANNER_THRESHOLDS,
} from "@weathertrip/config";

export const REPLACEMENT_THRESHOLD =
  PLANNER_THRESHOLDS.replacement;

export const MIN_REPLACEMENT_SCORE =
  PLANNER_THRESHOLDS.minimumReplacementScore;

export interface TripLocation {
  latitude: number;
  longitude: number;
}

export interface EvaluatedAttraction {
  attraction: Attraction;
  suitability: SuitabilityResult;
  distanceKm: number;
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
  selectedAttractions: EvaluatedAttraction[];
  alternativeSuggestion: EvaluatedAttraction | null;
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
  forecast: Forecast
): boolean {
  // Allow Nature attractions when operating hours are unavailable.
  if (attraction.operatingHours.length === 0) {
    return attraction.categories.includes("Nature");
  }

  const day = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: forecast.timezone,
  }).format(new Date(forecast.datetime)) as DayOfWeek;

  const operatingHours = attraction.operatingHours.find(
    (hours) => hours.days.includes(day)
  );

  return operatingHours !== undefined && !operatingHours.isClosed;
}

/**
 * Evaluates attractions based on weather suitability,
 * user budget and geographical proximity.
 */
export function evaluateAttractionsForTrip(
  attractions: Attraction[],
  forecast: Forecast,
  tripLocation: TripLocation,
  preferences: PlannerPreferences
): AttractionPlanningResult {
  const evaluatedAttractions: EvaluatedAttraction[] =
    attractions.map((attraction) => ({
      attraction,
      suitability: calculateWeatherSuitability(
        attraction,
        forecast
      ),
      distanceKm: calculateDistance(
        tripLocation,
        {
          latitude: attraction.latitude,
          longitude: attraction.longitude,
        }
      ),
    }));

  const recommendedAttractions = evaluatedAttractions
    .filter((item) => item.suitability.score > 0)
    .filter((item) =>
      isAttractionOpenOnDate(item.attraction, forecast)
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

  return {
  recommendedAttractions,
  selectedAttractions: recommendedAttractions.slice(
    0,
    PACE_ACTIVITY_COUNTS[preferences.pace]
  ),
  alternativeSuggestion: null,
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
    }))
    .filter(
      (item) =>
        item.suitability.score >= MIN_REPLACEMENT_SCORE
    )
    .filter((item) =>
      isAttractionOpenOnDate(item.attraction, forecast)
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
