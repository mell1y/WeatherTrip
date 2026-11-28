
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
function logBackendError(
  event: string,
  requestId: string,
  details: Record<string, string | number | null> = {}
) {
  console.error(JSON.stringify({
    level: "error",
    function: "explain",
    event,
    requestId,
    timestamp: new Date().toISOString(),
    ...details,
  }));
}

const PRIVATE_FIELD_PATTERN =
  /^(user|userid|username|useremail|userphone|userprofile|account|accountid|accountdetails|email|phone|phonenumber|latitude|longitude|lat|lon|lng|coordinates?|address|street|postalcode|postcode|location|origin|exactlocation|profile|profiles|notificationsettings|expopushtoken|accesstoken|refreshtoken|authorization|password|fullname|displayname)$/i;

function removePrivateFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(removePrivateFields);
  }

  if (value !== null && typeof value === "object") {
    const safeEntries = Object.entries(
      value as Record<string, unknown>
    )
      .filter(([key]) =>
        !PRIVATE_FIELD_PATTERN.test(
          key.replace(/[_\-\s]/g, "")
        )
      )
      .map(([key, nestedValue]) => [
        key,
        removePrivateFields(nestedValue),
      ]);

    return Object.fromEntries(safeEntries);
  }

  return value;
}

function getFallbackAnswer(
  question: string,
  scoreReasons: string[]
): string {
  if (scoreReasons.length > 0) {
    return `I couldn't connect to the AI service right now. However, based on your itinerary, ${scoreReasons.join(", ").toLowerCase()}. Please try asking again later for a more detailed explanation.`;
  }

  return "I couldn't connect to the AI service right now. Please try again later for an explanation of your itinerary.";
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

      const apiKey = Deno.env.get("GEMINI_API_KEY");

      if (!apiKey) {
        return Response.json(
          { error: "AI service is not configured." },
          { status: 500 }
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

      const { question, itinerary, forecast, scoreReasons } = body;

      if (
  typeof question !== "string" ||
  !question.trim() ||
  question.length > 1000 ||
  !itinerary ||
  typeof itinerary !== "object" ||
  Array.isArray(itinerary) ||
  !forecast ||
  typeof forecast !== "object" ||
  Array.isArray(forecast)
) {
  return Response.json(
    { error: "Invalid request. Please check your question, itinerary and forecast." },
    { status: 400 }
  );
}
       
      if (
  scoreReasons !== undefined &&
  (!Array.isArray(scoreReasons) ||
    !scoreReasons.every((reason: unknown) => typeof reason === "string"))
) {
        return Response.json(
    { error: "Score reasons must be a list of text." },
    { status: 400 }
  );
}
       

      const context = JSON.stringify(
  removePrivateFields({
    itinerary,
    forecast,
    scoreReasons: scoreReasons ?? [],
  })
);

      if (context.length > 20000) {
        return Response.json(
          { error: "The itinerary context is too large." },
          { status: 413 }
        );
      }

            const userId = ctx.userClaims?.id;

      if (!userId) {
        return Response.json(
          { error: "Authentication required." },
          { status: 401 }
        );
      }

      const { data: rateLimit, error: rateLimitError } =
        await ctx.supabaseAdmin.rpc("try_consume_ai_request", {
          p_user_id: userId
        });

      if (rateLimitError) {
        logBackendError("rate_limit_check_failed", requestId, {
  errorCode: rateLimitError.code ?? "unknown",
});

const PRIVATE_FIELD_PATTERN =
  /^(user|userid|username|useremail|userphone|userprofile|account|accountid|accountdetails|email|phone|phonenumber|latitude|longitude|lat|lon|lng|coordinates?|address|street|postalcode|postcode|location|origin|exactlocation|profile|profiles|notificationsettings|expopushtoken|accesstoken|refreshtoken|authorization|password|fullname|displayname)$/i;

function removePrivateFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(removePrivateFields);
  }

  if (value !== null && typeof value === "object") {
    const safeEntries = Object.entries(
      value as Record<string, unknown>
    )
      .filter(([key]) =>
        !PRIVATE_FIELD_PATTERN.test(
          key.replace(/[_\-\s]/g, "")
        )
      )
      .map(([key, nestedValue]) => [
        key,
        removePrivateFields(nestedValue),
      ]);

    return Object.fromEntries(safeEntries);
  }

  return value;
}

        return Response.json(
          { error: "Unable to verify AI request limit." },
          { status: 500 }
        );
      }

      if (!rateLimit.allowed) {
        return Response.json(
          {
            error: "You have reached the limit of 5 AI requests per hour.",
            retryAfterSeconds: rateLimit.retry_after_seconds
          },
          { status: 429 }
        );
      }

      const prompt = `
You are WeatherTrip's AI itinerary assistant.

Answer the user's question using ONLY the itinerary,
weather forecast and suitability reasons provided below.

Rules:
- Do not invent places, activities, costs or weather conditions.
- Do not change or create itinerary recommendations.
- If the information is unavailable, say:
  "I don't have that information."
- Keep the answer friendly, specific and under 120 words.

ITINERARY AND WEATHER DATA:
${context}

USER QUESTION:
${question.trim()}
`;

      try {
        const geminiResponse = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [{ text: prompt }]
                }
              ],
              generationConfig: {
                maxOutputTokens: 300,
                temperature: 0.4
              }
            })
          }
        );

        if (!geminiResponse.ok) {
  logBackendError("gemini_api_failed", requestId, {
  httpStatus: geminiResponse.status,
});

  return Response.json({
    answer: getFallbackAnswer(question, scoreReasons ?? [])
  });
}

        

        const result = await geminiResponse.json();

        const answer = result.candidates?.[0]?.content?.parts
          ?.map((part: { text?: string }) => part.text ?? "")
          .join("")
          .trim();

        if (!answer) {
  return Response.json({
    answer: getFallbackAnswer(question, scoreReasons ?? [])
  });
}

const limitedAnswer = answer.split(/\s+/).slice(0, 120).join(" ");
      
        return Response.json({ answer: limitedAnswer });
      } catch (error) {
        logBackendError("ai_request_failed", requestId, {
  errorName: error instanceof Error ? error.name : "UnknownError",
});

        return Response.json(
          { error: "Unable to contact the AI service." },
          { status: 500 }
        );
      }
    }
  )
};
