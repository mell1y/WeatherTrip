export interface DayPlan {
  date: string;
  maxTemp: number;
  minTemp: number;
  rainChance: number;
  condition: string;
  suitabilityScore: number;
  activities: { time: string; title: string; type: "Outdoor" | "Indoor"; tip: string }[];
  packingTips: string[];
}

export interface TripPlan {
  city: string;
  country: string;
  days: DayPlan[];
}

function describeWeatherCode(code: number): string {
  if (code === 0) return "Clear & Sunny";
  if (code <= 3) return "Partly Cloudy";
  if (code <= 48) return "Foggy / Misty";
  if (code <= 67) return "Rainy";
  if (code <= 77) return "Snowy";
  if (code <= 82) return "Rain Showers";
  return "Thunderstorms";
}

export async function generateWeatherTrip(cityQuery: string, tripDays = 3): Promise<TripPlan> {
  // 1. Convert city name into latitude & longitude
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`
  );
  const geoData = await geoRes.json();

  if (!geoData.results || geoData.results.length === 0) {
    throw new Error(`Could not find "${cityQuery}". Try another city name.`);
  }

  const location = geoData.results[0];

  // 2. Fetch real forecast for the location
  const weatherRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=${tripDays}`
  );
  const weatherData = await weatherRes.json();
  const daily = weatherData.daily;

  // 3. Analyze weather suitability & build smart itinerary per day
  const days: DayPlan[] = daily.time.map((date: string, index: number) => {
    const maxTemp = Math.round(daily.temperature_2m_max[index]);
    const minTemp = Math.round(daily.temperature_2m_min[index]);
    const rainChance = daily.precipitation_probability_max[index] ?? 0;
    const condition = describeWeatherCode(daily.weather_code[index]);

    const isRainy = rainChance >= 45;
    const isHot = maxTemp >= 32;

    const suitabilityScore = isRainy
      ? Math.max(55, 100 - rainChance)
      : Math.min(98, 95 - Math.max(0, maxTemp - 30) * 2);

    const activities = isRainy
      ? [
          {
            time: "09:30 AM",
            title: `${location.name} National Museum & Cultural Gallery`,
            type: "Indoor" as const,
            tip: `High rain chance (${rainChance}%)—stay dry indoors while exploring local history.`,
          },
          {
            time: "01:00 PM",
            title: "Artisanal Cafe & Local Food Hall",
            type: "Indoor" as const,
            tip: "Great sheltered lunch stop during afternoon showers.",
          },
          {
            time: "04:30 PM",
            title: "Indoor Craft Workshop or Shopping District",
            type: "Indoor" as const,
            tip: "Keep evening plans covered and walkable.",
          },
        ]
      : [
          {
            time: "08:30 AM",
            title: `${location.name} Heritage Walking Tour & Scenic Park`,
            type: "Outdoor" as const,
            tip: isHot
              ? `Expect highs of ${maxTemp}°C—start early before peak midday sun.`
              : `Pleasant ${maxTemp}°C weather—ideal for outdoor sightseeing.`,
          },
          {
            time: "01:00 PM",
            title: "Shaded Waterfront Lunch & Local Market",
            type: "Indoor" as const,
            tip: "Cool down indoors during the warmest part of the afternoon.",
          },
          {
            time: "05:30 PM",
            title: "Sunset Viewpoint & Night Street Food Market",
            type: "Outdoor" as const,
            tip: `Low rain risk (${rainChance}%) makes evening outdoor dining ideal.`,
          },
        ];

    const packingTips = [
      ...(isRainy ? ["Compact umbrella or waterproof rain jacket", "Water-resistant footwear"] : ["Sunglasses & SPF 50+ sunscreen"]),
      ...(isHot ? ["Breathable cotton/linen clothes", "Refillable water bottle"] : ["Light jacket for cooler evenings"]),
    ];

    return {
      date,
      maxTemp,
      minTemp,
      rainChance,
      condition,
      suitabilityScore,
      activities,
      packingTips,
    };
  });

  return {
    city: location.name,
    country: location.country || "",
    days,
  };
}