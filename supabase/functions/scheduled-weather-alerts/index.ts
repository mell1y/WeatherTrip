
import { createClient } from "npm:@supabase/supabase-js@2";

const TIMEZONE = "Asia/Kuala_Lumpur";
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

// Keep these synchronized with packages/config/src/index.ts.
const THRESHOLDS = {
  rain: 60,
  heavyRain: 80,
  heat: 33,
  extremeHeat: 36,
  wind: 30,
};

const PENALTIES = {
  thunderstorm: { outdoor: 50, mixed: 25 },
  outdoor: { rain: 30, heavyRain: 45, heat: 10, extremeHeat: 20, wind: 15 },
  mixed: { rain: 10, heavyRain: 20, heat: 5, extremeHeat: 10, wind: 5 },
};

type Forecast = {
  datetime: string;
  temperature: number;
  rainProbability: number;
  windSpeed: number;
  thunderstorm: boolean;
};

function getLocalDateTime(datetime: string, timezone = TIMEZONE) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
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

function isQuietHours(settings: {
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string;
}) {
  const start = settings.quiet_hours_start?.slice(0, 5);
  const end = settings.quiet_hours_end?.slice(0, 5);

  if (!start || !end || start === end) return false;

  const now = getLocalDateTime(
    new Date().toISOString(),
    settings.timezone || TIMEZONE
  ).time;

  if (start < end) return now >= start && now < end;

  return now >= start || now < end;
}

function calculateSuitability(
  environment: string,
  forecast: Forecast
) {
  let score = 100;
  const reasons: string[] = [];

  const rainy = forecast.rainProbability >= THRESHOLDS.rain;
  const veryRainy = forecast.rainProbability >= THRESHOLDS.heavyRain;
  const hot = forecast.temperature >= THRESHOLDS.heat;
  const veryHot = forecast.temperature >= THRESHOLDS.extremeHeat;
  const windy = forecast.windSpeed >= THRESHOLDS.wind;

  if (forecast.thunderstorm) {
    if (environment === "outdoor") {
      score -= PENALTIES.thunderstorm.outdoor;
      reasons.push("Thunderstorms may significantly affect outdoor activities.");
    }

    if (environment === "mixed") {
      score -= PENALTIES.thunderstorm.mixed;
      reasons.push("Thunderstorms may affect outdoor sections.");
    }
  }

  if (environment === "indoor" && rainy) {
    reasons.push("Indoor attraction is suitable during rainy weather.");
  }

  if (environment === "outdoor") {
    if (rainy) {
      score -= veryRainy
        ? PENALTIES.outdoor.heavyRain
        : PENALTIES.outdoor.rain;
      reasons.push("Rain may affect outdoor activities.");
    }

    if (hot) {
      score -= veryHot
        ? PENALTIES.outdoor.extremeHeat
        : PENALTIES.outdoor.heat;
      reasons.push("Hot weather may reduce outdoor comfort.");
    }

    if (windy) {
      score -= PENALTIES.outdoor.wind;
      reasons.push("Strong winds may affect outdoor activities.");
    }
  }

  if (environment === "mixed") {
    if (veryRainy) {
      score -= PENALTIES.mixed.heavyRain;
      reasons.push("Heavy rain may affect outdoor sections.");
    } else if (rainy) {
      score -= PENALTIES.mixed.rain;
      reasons.push("Rain may affect some outdoor sections.");
    }

    if (hot) {
      score -= veryHot
        ? PENALTIES.mixed.extremeHeat
        : PENALTIES.mixed.heat;
      reasons.push("High temperatures may affect outdoor comfort.");
    }

    if (windy) {
      score -= PENALTIES.mixed.wind;
      reasons.push("Strong winds may affect outdoor sections.");
    }
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    reasons: reasons.length
      ? reasons
      : ["Weather conditions are generally suitable."],
  };
}

async function getForecast(
  latitude: number,
  longitude: number
): Promise<Forecast[]> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    hourly: "temperature_2m,precipitation_probability,wind_speed_10m,weather_code",
    timezone: TIMEZONE,
    forecast_days: "7",
  });

  const response = await fetch(
    `https://api.open-meteo.com/v1/forecast?${params}`
  );

  if (!response.ok) {
    throw new Error(`Open-Meteo error: ${response.status}`);
  }

  const data = await response.json();
  const hourly = data.hourly;

  if (!hourly?.time?.length) {
    throw new Error("Invalid forecast response.");
  }

  return hourly.time.map((time: string, index: number) => ({
    datetime: new Date(`${time}+08:00`).toISOString(),
    temperature: hourly.temperature_2m[index],
    rainProbability: hourly.precipitation_probability[index],
    windSpeed: hourly.wind_speed_10m[index],
    thunderstorm: [95, 96, 99].includes(hourly.weather_code[index]),
  }));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405 });
  }

  const cronSecret = Deno.env.get("CRON_SECRET");

  if (!cronSecret || req.headers.get("Authorization") !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing Supabase server configuration.");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: settings, error: settingsError } = await supabase
      .from("notification_settings")
      .select("user_id, expo_push_token, timezone, quiet_hours_start, quiet_hours_end")
      .eq("enabled", true)
      .not("expo_push_token", "is", null);

    if (settingsError) throw settingsError;

    if (!settings?.length) {
      return Response.json({ sent: 0, failed: 0, message: "No enabled notification recipients." });
    }

    const userIds = settings.map((item) => item.user_id);

    const { data: itineraries, error: itineraryError } = await supabase
      .from("itineraries")
      .select("id, user_id, plan")
      .in("user_id", userIds);

    if (itineraryError) throw itineraryError;

    const { data: attractions, error: attractionError } = await supabase
      .from("attractions")
      .select("id, name, latitude, longitude, environment");

    if (attractionError) throw attractionError;

    const attractionMap = new Map(
      (attractions ?? []).map((item) => [item.id, item])
    );

    const { data: deliveries, error: deliveryError } = await supabase
      .from("notification_deliveries")
      .select("user_id, itinerary_id, attraction_id, activity_date, forecast_time")
      .in("user_id", userIds);

    if (deliveryError) throw deliveryError;

    const deliveredKeys = new Set(
      (deliveries ?? []).map((item) =>
        [
          item.user_id,
          item.itinerary_id,
          item.attraction_id,
          item.activity_date,
          new Date(item.forecast_time).toISOString(),
        ].join("|")
      )
    );

    const forecastCache = new Map<string, Promise<Forecast[]>>();
    let totalSent = 0;
    let totalFailed = 0;

    for (const userSettings of settings) {
      if (isQuietHours(userSettings)) continue;

      const userItineraries = (itineraries ?? []).filter(
        (item) => item.user_id === userSettings.user_id
      );

      const alerts: {
        itineraryId: string;
        attractionId: string;
        attractionName: string;
        activityDate: string;
        forecastTime: string;
        suitabilityScore: number;
        reasons: string[];
      }[] = [];

      for (const itinerary of userItineraries) {
        const activities = Array.isArray(itinerary.plan?.activities)
          ? itinerary.plan.activities
          : [];

        for (const activity of activities) {
          const attraction = attractionMap.get(activity.attractionId);

          if (!attraction) continue;

          const latitude = Number(attraction.latitude);
          const longitude = Number(attraction.longitude);

          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            continue;
          }

          const coordinateKey = `${latitude},${longitude}`;

          if (!forecastCache.has(coordinateKey)) {
            forecastCache.set(
              coordinateKey,
              getForecast(latitude, longitude)
            );
          }

          const forecasts = await forecastCache.get(coordinateKey)!;

          for (const forecast of forecasts) {
            if (Date.parse(forecast.datetime) <= Date.now()) continue;

            const local = getLocalDateTime(forecast.datetime);

            if (local.date !== activity.date) continue;

            if (activity.startTime) {
              const forecastMinutes =
                Number(local.time.slice(0, 2)) * 60 +
                Number(local.time.slice(3, 5));

              const startMinutes =
                Number(activity.startTime.slice(0, 2)) * 60 +
                Number(activity.startTime.slice(3, 5));

              if (forecastMinutes < startMinutes) continue;

              if (activity.endTime) {
                const endMinutes =
                  Number(activity.endTime.slice(0, 2)) * 60 +
                  Number(activity.endTime.slice(3, 5));

                if (forecastMinutes > endMinutes) continue;
              } else if (forecastMinutes !== startMinutes) {
                continue;
              }
            }

            const result = calculateSuitability(
              attraction.environment,
              forecast
            );

            if (result.score >= 70) continue;

            const deliveryKey = [
              userSettings.user_id,
              itinerary.id,
              attraction.id,
              activity.date,
              forecast.datetime,
            ].join("|");

            if (deliveredKeys.has(deliveryKey)) continue;

            deliveredKeys.add(deliveryKey);

            alerts.push({
              itineraryId: itinerary.id,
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

      for (let offset = 0; offset < alerts.length; offset += 100) {
        const batch = alerts.slice(offset, offset + 100);

        const messages = batch.map((alert) => ({
          to: userSettings.expo_push_token,
          sound: "default",
          title: "Weather alert for your trip",
          body: `${alert.attractionName}: weather suitability score ${alert.suitabilityScore}/100. ${alert.reasons.join(", ")}`,
          data: {
            itineraryId: alert.itineraryId,
            attractionId: alert.attractionId,
            activityDate: alert.activityDate,
          },
        }));

        const expoResponse = await fetch(EXPO_PUSH_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(messages),
        });

        if (!expoResponse.ok) {
          totalFailed += batch.length;
          continue;
        }

        const expoResult = await expoResponse.json();
        const tickets = Array.isArray(expoResult.data)
          ? expoResult.data
          : [];

        const successfulAlerts = batch.filter(
          (_, index) => tickets[index]?.status === "ok"
        );

        totalSent += successfulAlerts.length;
        totalFailed += batch.length - successfulAlerts.length;

        if (successfulAlerts.length) {
          const records = successfulAlerts.map((alert) => ({
            user_id: userSettings.user_id,
            itinerary_id: alert.itineraryId,
            attraction_id: alert.attractionId,
            activity_date: alert.activityDate,
            forecast_time: alert.forecastTime,
            suitability_score: alert.suitabilityScore,
            reasons: alert.reasons,
          }));

          const { error: insertError } = await supabase
            .from("notification_deliveries")
            .upsert(records, {
              onConflict: "user_id,itinerary_id,attraction_id,activity_date,forecast_time",
              ignoreDuplicates: true,
            });

          if (insertError) {
            console.error("Failed to record notification deliveries:", insertError.message);
          }
        }
      }
    }

    return Response.json({
      sent: totalSent,
      failed: totalFailed,
    });
  } catch (error) {
    console.error("Scheduled weather alerts failed:", error);
    return Response.json(
      { error: "Scheduled weather alert processing failed." },
      { status: 500 }
    );
  }
});
