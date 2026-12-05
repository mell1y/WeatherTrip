import {
  evaluateAttractionsForMultiDayTrip,
  type Accommodation,
  type Forecast,
  type PlannerPreferences,
} from "@weathertrip/core";

import {
  getAttractions,
  getAccommodations,
  getLiveForecast,
  getCachedForecast,
  getForecastWithFallback,
  saveForecastCache,
} from "@weathertrip/api-client/browser";

import { supabase } from "./supabase";

export interface DayPlan {
  date: string;
  maxTemp: number;
  minTemp: number;
  rainChance: number;
  condition: string;
  suitabilityScore: number;
  activities: { time: string; title: string; type: "Outdoor" | "Indoor" | "Mixed"; tip: string }[];
  packingTips: string[];
}

export interface StayRecommendation {
  startDate: string;
  endDate: string;
  accommodation: Accommodation;
}

export interface TripPlan {
  city: string;
  country: string;
  days: DayPlan[];
  stays: StayRecommendation[];
  unmetCategories: PlannerPreferences["interests"];
}

export function getTripDates(startDate: string, endDate: string): string[] {
  const parseDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

    const date = new Date(`${value}T00:00:00Z`);

    return !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
      ? date
      : null;
  };

  const start = parseDate(startDate);
  const end = parseDate(endDate);

  if (!start || !end) {
    throw new Error("Please provide valid trip dates.");
  }

  if (end < start) {
    throw new Error("End date cannot be before start date.");
  }

  const duration =
    Math.round((end.getTime() - start.getTime()) / 86400000) + 1;

  if (duration > 7) {
    throw new Error("Trips cannot exceed 7 days.");
  }

  return Array.from({ length: duration }, (_, index) => {
    const date = new Date(start.getTime() + index * 86400000);
    return date.toISOString().slice(0, 10);
  });
}

function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const earthRadius = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const latitudeDifference = toRadians(lat2 - lat1);
  const longitudeDifference = toRadians(lon2 - lon1);

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(longitudeDifference / 2) ** 2;

  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestAccommodation(
  accommodations: Accommodation[],
  latitude: number,
  longitude: number
): Accommodation | null {
  if (accommodations.length === 0) return null;

  return accommodations.reduce((nearest, current) => {
    const currentDistance = calculateDistanceKm(
      latitude,
      longitude,
      current.latitude,
      current.longitude
    );

    const nearestDistance = calculateDistanceKm(
      latitude,
      longitude,
      nearest.latitude,
      nearest.longitude
    );

    return currentDistance < nearestDistance ? current : nearest;
  });
}


export function recommendAccommodationsForDays(
  dailyLocations: {
    date: string;
    latitude: number;
    longitude: number;
  }[],
  accommodations: Accommodation[]
): StayRecommendation[] {
  const stays: StayRecommendation[] = [];

  if (dailyLocations.length <= 1 || accommodations.length === 0) {
    return stays;
  }

  let currentAccommodation: Accommodation | null = null;
  let currentStay: StayRecommendation | null = null;

  for (let index = 0; index < dailyLocations.length; index++) {
    const day = dailyLocations[index];

    if (!currentAccommodation) {
      currentAccommodation = findNearestAccommodation(
        accommodations,
        day.latitude,
        day.longitude
      );

      if (currentAccommodation) {
        currentStay = {
          startDate: day.date,
          endDate: dailyLocations[dailyLocations.length - 1].date,
          accommodation: currentAccommodation,
        };

        stays.push(currentStay);
      }

      continue;
    }

    const distance = calculateDistanceKm(
      currentAccommodation.latitude,
      currentAccommodation.longitude,
      day.latitude,
      day.longitude
    );

    if (distance >= 40) {
      const nextAccommodation = findNearestAccommodation(
        accommodations,
        day.latitude,
        day.longitude
      );

      if (
        nextAccommodation &&
        nextAccommodation.id !== currentAccommodation.id
      ) {
        if (currentStay) {
          currentStay.endDate = dailyLocations[index - 1].date;
        }

        currentAccommodation = nextAccommodation;

        currentStay = {
          startDate: day.date,
          endDate: dailyLocations[dailyLocations.length - 1].date,
          accommodation: currentAccommodation,
        };

        stays.push(currentStay);
      }
    }
  }

  return stays;
}

export async function generateWeatherTrip(
  cityQuery: string,
  startDate: string,
  endDate: string,
  preferences: PlannerPreferences
): Promise<TripPlan> {
  const requestedDates = getTripDates(startDate, endDate);
  // 1. Find the requested destination in Johor, Malaysia.
const geoRes = await fetch(
  `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=10&language=en&format=json&countryCode=MY`
);

  if (!geoRes.ok) {
    throw new Error("Could not search for this destination. Please try again.");
  }

  const geoData = await geoRes.json();

  const location = geoData.results?.find(
    (result: {
      admin1?: string;
      admin2?: string;
      country_code?: string;
    }) =>
      result.admin1?.toLowerCase() === "johor" &&
      result.country_code?.toUpperCase() === "MY"
  );

  if (!location) {
    throw new Error(
      `"${cityQuery}" was not found in Johor, Malaysia. Please enter a Johor destination.`
    );
  }

  // 2. Retrieve real attractions from Supabase.
  const allAttractions = await getAttractions(supabase);
  const allAccommodations = await getAccommodations(supabase);

  const destinationDistrict = location.admin2
    ?.replace(/^daerah\s+/i, "")
    .trim()
    .toLowerCase();

  if (!destinationDistrict) {
    throw new Error(
      "Could not identify the destination district. Please try another destination."
    );
  }

  const districtAccommodations = allAccommodations.filter(
    (accommodation) =>
      accommodation.state?.toLowerCase() === "johor" &&
      accommodation.district?.trim().toLowerCase() === destinationDistrict
  );

  const districtAttractions = allAttractions.filter(
    (attraction) =>
      attraction.stateOrTerritory.toLowerCase() === "johor" &&
      attraction.district?.trim().toLowerCase() === destinationDistrict
  );

  if (districtAttractions.length === 0) {
    throw new Error(
      `No attractions were found for ${location.name}'s district (${destinationDistrict}).`
    );
  }

  // 3. Retrieve weather using live, cached, and sample fallback.
const hourlyForecasts = await getForecastWithFallback(
  location.latitude,
  location.longitude,
  async () => {
    const liveForecast = await getLiveForecast(
      location.latitude,
      location.longitude
    );

    try {
      await saveForecastCache(
        supabase,
        location.latitude,
        location.longitude,
        liveForecast
      );
    } catch (error) {
      console.warn("Could not save forecast cache:", error);
    }

    return liveForecast;
  },
  false,
  (latitude, longitude) =>
    getCachedForecast(supabase, latitude, longitude)
);

  // 4. Group daytime forecasts by Malaysian local date.
  const timezone = "Asia/Kuala_Lumpur";

  const getLocalDate = (datetime: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(datetime));

  const getLocalHour = (datetime: string) =>
    Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "2-digit",
        hourCycle: "h23",
      }).format(new Date(datetime))
    );

  const groupedForecasts = new Map<string, Forecast[]>();

  for (const forecast of hourlyForecasts) {
    const hour = getLocalHour(forecast.datetime);

    if (hour < 8 || hour > 18) continue;

    const date = getLocalDate(forecast.datetime);

    if (!groupedForecasts.has(date)) {
      groupedForecasts.set(date, []);
    }

    groupedForecasts.get(date)!.push(forecast);
  }

  const selectedDates = requestedDates;
  const hourlyForecastsByDay = selectedDates.map(
  (date) => groupedForecasts.get(date) ?? []
);

const missingDate = selectedDates.find(
  (date) => !groupedForecasts.has(date)
);

if (missingDate) {
  throw new Error(
    `Weather forecast is unavailable for ${missingDate}. Please choose dates within the available forecast period.`
  );
}

  // 5. Create one representative forecast for each day.
  const dailyForecasts: Forecast[] = selectedDates.map((date) => {
    const forecasts = groupedForecasts.get(date)!;

    return {
      datetime: `${date}T12:00:00+08:00`,
      temperature: Math.max(
        ...forecasts.map((forecast) => forecast.temperature)
      ),
      rainProbability: Math.max(
        ...forecasts.map((forecast) => forecast.rainProbability)
      ),
      windSpeed: Math.max(
        ...forecasts.map((forecast) => forecast.windSpeed)
      ),
      thunderstorm: forecasts.some(
        (forecast) => forecast.thunderstorm
      ),
      timezone,
    };
  });

  // 6. Generate the multi-day itinerary using the core planner.
  const plan = evaluateAttractionsForMultiDayTrip(
  districtAttractions,
  dailyForecasts,
  {
    latitude: location.latitude,
    longitude: location.longitude,
  },
  preferences,
  hourlyForecastsByDay
);

  // 7. Convert planner recommendations into the app's display format.
  const days: DayPlan[] = plan.days.map((day, index) => {
    const forecasts = groupedForecasts.get(selectedDates[index])!;

    const maxTemp = Math.round(
      Math.max(...forecasts.map((forecast) => forecast.temperature))
    );

    const minTemp = Math.round(
      Math.min(...forecasts.map((forecast) => forecast.temperature))
    );

    const rainChance = dailyForecasts[index].rainProbability;
    const windSpeed = dailyForecasts[index].windSpeed;
    const thunderstorm = dailyForecasts[index].thunderstorm;

    const condition = thunderstorm
      ? "Thunderstorms"
      : rainChance >= 60
        ? "Rainy"
        : windSpeed >= 30
          ? "Windy"
          : maxTemp >= 33
            ? "Hot"
            : "Weather-Matched Conditions";

    const recommended = day.recommendedAttractions;

    const activities = recommended.map((item, activityIndex) => ({
      time: item.scheduledTime ?? [
  "08:30 AM",
  "11:30 AM",
  "02:30 PM",
  "05:00 PM",
][activityIndex % 4],
      title: item.attraction.name,
      type:
        item.attraction.environment === "outdoor"
          ? "Outdoor" as const
          : item.attraction.environment === "indoor"
            ? "Indoor" as const
            : "Mixed" as const,
      tip:
        item.suitability.reasons.join(" ") ||
        item.attraction.description ||
        "Recommended based on your trip preferences and the weather.",
    }));

    const suitabilityScore = recommended.length > 0
      ? Math.round(
          recommended.reduce(
            (total, item) => total + item.suitability.score,
            0
          ) / recommended.length
        )
      : 0;

    const packingTips = [
      ...(rainChance >= 60
        ? ["Compact umbrella or waterproof rain jacket", "Water-resistant footwear"]
        : ["Sunglasses and sunscreen"]),
      ...(maxTemp >= 33
        ? ["Breathable clothing", "Refillable water bottle"]
        : ["Light clothing for comfortable sightseeing"]),
      ...(windSpeed >= 30
        ? ["Prepare for strong winds"]
        : []),
    ];

    return {
      date: selectedDates[index],
      maxTemp,
      minTemp,
      rainChance,
      condition,
      suitabilityScore,
      activities,
      packingTips,
    };
  });

  // 8. Recommend accommodation for multi-day trips.
  const dailyLocations = plan.days.map((day, index) => {
    const recommended = day.recommendedAttractions;

    return {
      date: selectedDates[index],
      latitude:
        recommended.length > 0
          ? recommended.reduce(
              (total, item) => total + item.attraction.latitude,
              0
            ) / recommended.length
          : location.latitude,
      longitude:
        recommended.length > 0
          ? recommended.reduce(
              (total, item) => total + item.attraction.longitude,
              0
            ) / recommended.length
          : location.longitude,
    };
  });

  const stays = recommendAccommodationsForDays(
    dailyLocations,
    districtAccommodations
  );
    return {
    city: location.name,
    country: "Malaysia",
    days,
    stays,
    unmetCategories: plan.unmetCategories,
  };
}
