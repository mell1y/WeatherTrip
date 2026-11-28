import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return Response.json(
        { error: "Method not allowed." },
        { status: 405 }
      );
    }

    const userId = ctx.userClaims?.id;

    if (!userId) {
      return Response.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { data: settings, error: settingsError } =
      await ctx.supabaseAdmin
        .from("notification_settings")
        .select("enabled, expo_push_token")
        .eq("user_id", userId)
        .maybeSingle();

    if (settingsError) {
      return Response.json({ error: "Unable to read notification settings." }, { status: 500 });
    }

    if (!settings?.enabled || !settings.expo_push_token) {
      return Response.json({
        sent: 0,
        message: "Notifications are disabled or no push token is registered."
      });
    }

    let body: { alerts?: unknown };

    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    if (!Array.isArray(body.alerts) || body.alerts.length === 0) {
      return Response.json({ sent: 0, message: "No alerts supplied." });
    }

    if (body.alerts.length > 50) {
      return Response.json({ error: "Maximum 50 alerts per request." }, { status: 400 });
    }

    const alerts = body.alerts.filter((item): item is {
      itineraryId: string;
      attractionId: string;
      attractionName: string;
      activityDate: string;
      forecastTime: string;
      suitabilityScore: number;
      reasons: string[];
    } => {
      if (!item || typeof item !== "object") return false;

      const alert = item as Record<string, unknown>;

      return (
        typeof alert.itineraryId === "string" &&
        typeof alert.attractionId === "string" &&
        typeof alert.attractionName === "string" &&
        typeof alert.activityDate === "string" &&
        typeof alert.forecastTime === "string" &&
        typeof alert.suitabilityScore === "number" &&
        Array.isArray(alert.reasons) &&
        alert.reasons.every((reason) => typeof reason === "string")
      );
    });

    if (alerts.length !== body.alerts.length) {
      return Response.json({ error: "Invalid alert data." }, { status: 400 });
    }

    const itineraryIds = [...new Set(alerts.map((alert) => alert.itineraryId))];

    const { data: itineraries, error: itineraryError } =
      await ctx.supabaseAdmin
        .from("itineraries")
        .select("id")
        .eq("user_id", userId)
        .in("id", itineraryIds);

    if (itineraryError) {
      return Response.json({ error: "Unable to verify itineraries." }, { status: 500 });
    }

    const ownedIds = new Set((itineraries ?? []).map((item) => item.id));

    if (alerts.some((alert) => !ownedIds.has(alert.itineraryId))) {
      return Response.json({ error: "An itinerary does not belong to this user." }, { status: 403 });
    }

    const messages = alerts.map((alert) => ({
      to: settings.expo_push_token,
      sound: "default",
      title: "Weather alert for your trip",
      body: `${alert.attractionName}: weather suitability score ${alert.suitabilityScore}/100. ${alert.reasons.join(", ")}`,
      data: {
        itineraryId: alert.itineraryId,
        attractionId: alert.attractionId,
        activityDate: alert.activityDate
      }
    }));

    const expoResponse = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(messages)
    });

    if (!expoResponse.ok) {
      return Response.json(
        { error: "Expo push service failed." },
        { status: 502 }
      );
    }

    const expoResult = await expoResponse.json();
    const tickets = Array.isArray(expoResult.data)
      ? expoResult.data
      : [expoResult.data];

    const successfulAlerts = alerts.filter((_, index) =>
      tickets[index]?.status === "ok"
    );

    if (successfulAlerts.length > 0) {
      const records = successfulAlerts.map((alert) => ({
        user_id: userId,
        itinerary_id: alert.itineraryId,
        attraction_id: alert.attractionId,
        activity_date: alert.activityDate,
        forecast_time: alert.forecastTime,
        suitability_score: alert.suitabilityScore,
        reasons: alert.reasons
      }));

      const { error: insertError } = await ctx.supabaseAdmin
        .from("notification_deliveries")
        .upsert(records, {
          onConflict: "user_id,itinerary_id,attraction_id,activity_date,forecast_time",
          ignoreDuplicates: true
        });

      if (insertError) {
        console.error("Unable to record notification deliveries:", insertError.message);
      }
    }

    return Response.json({
      sent: successfulAlerts.length,
      failed: alerts.length - successfulAlerts.length
    });
  })
};
