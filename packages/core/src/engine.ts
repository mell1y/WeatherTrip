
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

  const isRainy = forecast.rainProbability >= 60;
  const isVeryRainy = forecast.rainProbability >= 80;
  const isHot = forecast.temperature >= 33;
  const isVeryHot = forecast.temperature >= 36;
  const isWindy = forecast.windSpeed >= 30;
  const isThunderstorm = forecast.thunderstorm;


  // Do not recommend outdoor attractions during very heavy rain or thunderstorms.
  if (
    attraction.environment === "outdoor" &&
    (isVeryRainy || isThunderstorm)
  ) {
    return {
      score: 0,
      reasons: [
        isThunderstorm
          ? "Outdoor activities are not recommended during thunderstorms."
          : "Outdoor activities are not recommended when rain probability is 80% or higher.",
      ],
    };
  }


  // Thunderstorms have a separate impact on suitability.
  if (isThunderstorm) {
    if (attraction.environment === "outdoor") {
      score -= 50;
      reasons.push(
        "Thunderstorms may significantly affect outdoor activities."
      );
    }

    if (attraction.environment === "mixed") {
      score -= 25;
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
      score -= isVeryRainy ? 45 : 30;
      reasons.push("Rain may affect outdoor activities.");
    }

    if (isHot) {
      score -= isVeryHot ? 20 : 10;
      reasons.push("Hot weather may reduce outdoor comfort.");
    }

    if (isWindy) {
      score -= 15;
      reasons.push("Strong winds may affect outdoor activities.");
    }
  }

  // Mixed attractions may have both indoor and outdoor activities.
  if (attraction.environment === "mixed") {
    if (isVeryRainy) {
      score -= 20;
      reasons.push("Heavy rain may affect outdoor sections.");
    } else if (isRainy) {
      score -= 10;
      reasons.push("Rain may affect some outdoor sections.");
    }

    if (isHot) {
      score -= isVeryHot ? 10 : 5;
      reasons.push(
        "High temperatures may affect outdoor comfort."
      );
    }

    if (isWindy) {
      score -= 5;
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
