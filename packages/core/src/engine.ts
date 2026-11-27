
import {
  WEATHER_PENALTIES,
  WEATHER_THRESHOLDS,
} from "@weathertrip/config";

import type {
  Attraction,
  Forecast,
  SuitabilityResult,
} from "./types";

/**
 * Evaluates how suitable an attraction is
 * under the given weather conditions.
 *
 * Returns a score between 0 and 100.
 */
export function calculateWeatherSuitability(
  attraction: Attraction,
  forecast: Forecast
): SuitabilityResult {
  let score = 100;
  const reasons: string[] = [];

  const isRainy =
    forecast.rainProbability >= WEATHER_THRESHOLDS.rain;
  const isVeryRainy =
    forecast.rainProbability >= WEATHER_THRESHOLDS.heavyRain;
  const isHot =
    forecast.temperature >= WEATHER_THRESHOLDS.heat;
  const isVeryHot =
    forecast.temperature >= WEATHER_THRESHOLDS.extremeHeat;
  const isWindy =
    forecast.windSpeed >= WEATHER_THRESHOLDS.wind;
  const isThunderstorm = forecast.thunderstorm;

  // Thunderstorms have a separate impact on suitability.
  if (isThunderstorm) {
    if (attraction.environment === "outdoor") {
      score -= WEATHER_PENALTIES.thunderstorm.outdoor;
      reasons.push(
        "Thunderstorms may significantly affect outdoor activities."
      );
    }

    if (attraction.environment === "mixed") {
      score -= WEATHER_PENALTIES.thunderstorm.mixed;
      reasons.push(
        "Thunderstorms may affect outdoor sections."
      );
    }
  }

  // Indoor attractions are generally less affected by weather.
  if (attraction.environment === "indoor") {
    if (isRainy) {
      reasons.push(
        "Indoor attraction is suitable during rainy weather."
      );
    }
  }

  // Outdoor attractions are more weather-dependent.
  if (attraction.environment === "outdoor") {
    if (isRainy) {
      score -= isVeryRainy
        ? WEATHER_PENALTIES.outdoor.heavyRain
        : WEATHER_PENALTIES.outdoor.rain;
      reasons.push("Rain may affect outdoor activities.");
    }

    if (isHot) {
      score -= isVeryHot
        ? WEATHER_PENALTIES.outdoor.extremeHeat
        : WEATHER_PENALTIES.outdoor.heat;
      reasons.push("Hot weather may reduce outdoor comfort.");
    }

    if (isWindy) {
      score -= WEATHER_PENALTIES.outdoor.wind;
      reasons.push("Strong winds may affect outdoor activities.");
    }
  }

  // Mixed attractions may have both indoor and outdoor activities.
  if (attraction.environment === "mixed") {
    if (isVeryRainy) {
      score -= WEATHER_PENALTIES.mixed.heavyRain;
      reasons.push("Heavy rain may affect outdoor sections.");
    } else if (isRainy) {
      score -= WEATHER_PENALTIES.mixed.rain;
      reasons.push("Rain may affect some outdoor sections.");
    }

    if (isHot) {
      score -= isVeryHot
        ? WEATHER_PENALTIES.mixed.extremeHeat
        : WEATHER_PENALTIES.mixed.heat;
      reasons.push(
        "High temperatures may affect outdoor comfort."
      );
    }

    if (isWindy) {
      score -= WEATHER_PENALTIES.mixed.wind;
      reasons.push("Strong winds may affect outdoor sections.");
    }
  }

  // Keep the score within 0–100.
  score = Math.max(0, Math.min(100, score));

  if (reasons.length === 0) {
    reasons.push("Weather conditions are generally suitable.");
  }

  return {
    score,
    reasons,
  };
}
