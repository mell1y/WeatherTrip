
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

function logBackendError(
  event: string,
  requestId: string,
  details: Record<string, string | number | null> = {}
) {
  console.error(JSON.stringify({
    level: "error",
    function: "forecast-cache",
    event,
    requestId,
    timestamp: new Date().toISOString(),
    ...details,
  }));
}

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    const requestId = crypto.randomUUID();
    if (req.method !== "POST") {
      return Response.json(
        { error: "Method not allowed." },
        { status: 405 }
      );
    }

    let body;

    try {
      body = await req.json();
    } catch {
      return Response.json(
        { error: "Invalid JSON request." },
        { status: 400 }
      );
    }

    const { latitude, longitude, forecastData } = body;

    if (
      typeof latitude !== "number" ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      typeof longitude !== "number" ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return Response.json(
        { error: "Invalid coordinates." },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(forecastData) ||
      forecastData.length === 0 ||
      forecastData.length > 168
    ) {
      return Response.json(
        { error: "Forecast must contain between 1 and 168 hourly records." },
        { status: 400 }
      );
    }

    const validForecast = forecastData.every((item) =>
      item &&
      typeof item.datetime === "string" &&
      !Number.isNaN(Date.parse(item.datetime)) &&
      typeof item.temperature === "number" &&
      Number.isFinite(item.temperature) &&
      typeof item.rainProbability === "number" &&
      Number.isFinite(item.rainProbability) &&
      item.rainProbability >= 0 &&
      item.rainProbability <= 100 &&
      typeof item.windSpeed === "number" &&
      Number.isFinite(item.windSpeed) &&
      item.windSpeed >= 0 &&
      typeof item.thunderstorm === "boolean" &&
      item.timezone === "Asia/Kuala_Lumpur"
    );

    if (!validForecast) {
      return Response.json(
        { error: "Invalid hourly forecast data." },
        { status: 400 }
      );
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + 60 * 60 * 1000
    );

    const { error } = await ctx.supabaseAdmin
      .from("forecast_cache")
      .upsert(
        {
          latitude,
          longitude,
          timezone: "Asia/Kuala_Lumpur",
          forecast_data: forecastData,
          fetched_at: now.toISOString(),
          expires_at: expiresAt.toISOString(),
        },
        {
          onConflict: "latitude,longitude,timezone",
        }
      );

    if (error) {
  logBackendError("forecast_cache_upsert_failed", requestId, {
    errorCode: error.code ?? "unknown",
  });

  return Response.json(
    { error: "Failed to save forecast cache." },
    { status: 500 }
  );
}

    return Response.json({
      success: true,
      expiresAt: expiresAt.toISOString(),
    });
  }),
};
