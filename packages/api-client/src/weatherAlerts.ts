
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  calculateWeatherSuitability,
  type Attraction,
  type Forecast,
} from "@weathertrip/core";
import { getMyItineraries, type SavedItinerary } from "./itineraries";
import { getAttractions } from "./attractions";
import { getLiveForecast } from "./liveForecast";

function getMalaysiaDateTime(datetime: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(datetime));

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

export interface WeatherAlert {
  itineraryId: string;
  attractionId: string;
  attractionName: string;
  activityDate: string;
  forecastTime: string;
  suitabilityScore: number;
  reasons: string[];
}

export async function checkMyWeatherAlerts(
  supabase: SupabaseClient
): Promise<WeatherAlert[]> {
  const { data: itineraries, error } = await getMyItineraries(supabase);

  if (error) throw error;

 const itineraryRows = (itineraries ?? []) as SavedItinerary[];

const activities = itineraryRows.flatMap((itinerary) =>
  (itinerary.plan?.activities ?? []).map((activity) => ({
    itineraryId: itinerary.id,
    ...activity,
  }))
);

  if (activities.length === 0) return [];


    const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error("User must be signed in.");

  const { data: previousDeliveries, error: deliveryError } =
    await supabase
      .from("notification_deliveries")
      .select("itinerary_id, attraction_id, activity_date, forecast_time")
      .eq("user_id", user.id);

  if (deliveryError) throw deliveryError;

  const deliveredKeys = new Set(
    (previousDeliveries ?? []).map((delivery) =>
      [
        delivery.itinerary_id,
        delivery.attraction_id,
        delivery.activity_date,
        new Date(delivery.forecast_time).toISOString(),
      ].join("|")
    )
  );

  const attractions = await getAttractions(supabase);
  const attractionMap = new Map<string, Attraction>(
    attractions.map((attraction) => [attraction.id, attraction])
  );

  const forecastCache = new Map<string, Promise<Forecast[]>>();
  const alerts: WeatherAlert[] = [];

  for (const activity of activities) {
    const attraction = attractionMap.get(activity.attractionId);

    if (!attraction) continue;

    const key = `${attraction.latitude},${attraction.longitude}`;

    if (!forecastCache.has(key)) {
      forecastCache.set(
        key,
        getLiveForecast(attraction.latitude, attraction.longitude)
      );
    }

    const forecasts = await forecastCache.get(key)!;

    const matchingForecasts = forecasts.filter((forecast) => {
  const forecastDateTime = getMalaysiaDateTime(forecast.datetime);

  if (forecastDateTime.date !== activity.date) return false;

  if (!activity.startTime) return true;

  const forecastMinutes =
    Number(forecastDateTime.time.slice(0, 2)) * 60 +
    Number(forecastDateTime.time.slice(3, 5));

  const startMinutes =
    Number(activity.startTime.slice(0, 2)) * 60 +
    Number(activity.startTime.slice(3, 5));

  if (forecastMinutes < startMinutes) return false;

  if (activity.endTime) {
    const endMinutes =
      Number(activity.endTime.slice(0, 2)) * 60 +
      Number(activity.endTime.slice(3, 5));

    return forecastMinutes <= endMinutes;
  }

  return forecastMinutes === startMinutes;
});

    for (const forecast of matchingForecasts) {
      const result = calculateWeatherSuitability(attraction, forecast);

      if (result.score < 70) {
  const deliveryKey = [
    activity.itineraryId,
    attraction.id,
    activity.date,
    new Date(forecast.datetime).toISOString(),
  ].join("|");

  if (deliveredKeys.has(deliveryKey)) continue;

  deliveredKeys.add(deliveryKey);
        alerts.push({
          itineraryId: activity.itineraryId,
          attractionId: attraction.id,
          attractionName: attraction.name,
          activityDate: activity.date,
          forecastTime: forecast.datetime,
          suitabilityScore: result.score,
          reasons: result.reasons,
        });
      }
    }
  }

  return alerts;
}
export async function sendMyWeatherAlerts(
  supabase: SupabaseClient,
  alerts: WeatherAlert[]
) {
  if (alerts.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const { data, error } = await supabase.functions.invoke(
    "send-weather-alerts",
    {
      body: { alerts },
    }
  );

  if (error) throw error;

  return data as { sent: number; failed: number };
}