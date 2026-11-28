import type { Forecast } from "@weathertrip/core";

const TIMEZONE = "Asia/Kuala_Lumpur";

interface OpenMeteoResponse {
  hourly: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability: number[];
    wind_speed_10m: number[];
    weather_code: number[];
  };
}

/**
 * Retrieves hourly live weather forecasts from Open-Meteo.
 */
export async function getLiveForecast(
  latitude: number,
  longitude: number
): Promise<Forecast[]> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    hourly:
      "temperature_2m,precipitation_probability,wind_speed_10m,weather_code",
    timezone: TIMEZONE,
    forecast_days: "7",
  });

  const response = await fetch(
    `https://api.open-meteo.com/v1/forecast?${params}`
  );

  if (!response.ok) {
    throw new Error(
      `Failed to retrieve live forecast: ${response.status}`
    );
  }

  const data = (await response.json()) as OpenMeteoResponse;
  const hourly = data.hourly;

  const count = hourly.time.length;

  if (
    !count ||
    hourly.temperature_2m.length !== count ||
    hourly.precipitation_probability.length !== count ||
    hourly.wind_speed_10m.length !== count ||
    hourly.weather_code.length !== count
  ) {
    throw new Error("Invalid hourly forecast data.");
  }

  return hourly.time.map((time, index) => ({
    datetime: new Date(`${time}+08:00`).toISOString(),
    temperature: hourly.temperature_2m[index],
    rainProbability: hourly.precipitation_probability[index],
    windSpeed: hourly.wind_speed_10m[index],
    thunderstorm: [95, 96, 99].includes(
      hourly.weather_code[index]
    ),
    timezone: TIMEZONE,
  }));
}
