
import { describe, it, expect } from "vitest";
import { calculateWeatherSuitability } from "./engine";
import type { Attraction, Forecast } from "./types";

const sampleForecast: Forecast = {
  datetime: "2026-11-17T14:00:00",
  temperature: 30,
  rainProbability: 90,
  windSpeed: 10,
  thunderstorm: false,
  timezone: "Asia/Kuala_Lumpur",
};

function createAttraction(
  environment: Attraction["environment"]
): Attraction {
  return {
    id: "test-001",
    poiCode: "TEST001",
    name: "Test Attraction",
    description: "Sample attraction for testing",
    stateOrTerritory: "Johor",
    district: null,
    address: "Johor, Malaysia",
    latitude: 1.5,
    longitude: 103.7,
    categories: ["Nature"],
    environment,
    weatherConsiderations: [],
    entranceFee: 0,
    spendingMin: 0,
    spendingMax: 20,
    feeNotes: null,
    operatingHours: [],
    sources: [],
    classificationStatus: "reviewed",
  };
}

describe("Weather Suitability Engine", () => {

  it("should give indoor attractions a high score during heavy rain", () => {
    const attraction = createAttraction("indoor");

    const result = calculateWeatherSuitability(
      attraction,
      sampleForecast
    );

    expect(result.score).toBe(100);
  });


it("should exclude outdoor attractions when rain probability is 80% or higher", () => {
  const attraction = createAttraction("outdoor");

  const result = calculateWeatherSuitability(
    attraction,
    sampleForecast
  );

  expect(result.score).toBe(0);
  expect(result.reasons).toContain(
    "Outdoor activities are not recommended when rain probability is 80% or higher."
  );
});



it("should exclude outdoor attractions during thunderstorms", () => {
  const attraction = createAttraction("outdoor");

  const thunderstormForecast: Forecast = {
    ...sampleForecast,
    rainProbability: 0,
    thunderstorm: true,
  };

  const result = calculateWeatherSuitability(
    attraction,
    thunderstormForecast
  );

  expect(result.score).toBe(0);
  expect(result.reasons).toContain(
    "Outdoor activities are not recommended during thunderstorms."
  );
});


  it("should apply a moderate heat penalty to mixed attractions", () => {
    const attraction = createAttraction("mixed");

    const hotForecast: Forecast = {
      ...sampleForecast,
      temperature: 34,
      rainProbability: 0,
      windSpeed: 10,
      thunderstorm: false,
    };

    const result = calculateWeatherSuitability(
      attraction,
      hotForecast
    );

    expect(result.score).toBe(95);
  });

  it("should apply a smaller wind penalty to mixed attractions", () => {
    const attraction = createAttraction("mixed");

    const windyForecast: Forecast = {
      ...sampleForecast,
      temperature: 30,
      rainProbability: 0,
      windSpeed: 35,
      thunderstorm: false,
    };

    const result = calculateWeatherSuitability(
      attraction,
      windyForecast
    );

    expect(result.score).toBe(95);
  });

  it("should apply a smaller thunderstorm penalty to mixed attractions", () => {
    const attraction = createAttraction("mixed");

    const thunderstormForecast: Forecast = {
      ...sampleForecast,
      rainProbability: 0,
      thunderstorm: true,
    };

    const result = calculateWeatherSuitability(
      attraction,
      thunderstormForecast
    );

    expect(result.score).toBe(75);
  });

  it("should not apply a thunderstorm penalty to indoor attractions", () => {
    const attraction = createAttraction("indoor");

    const thunderstormForecast: Forecast = {
      ...sampleForecast,
      rainProbability: 0,
      thunderstorm: true,
    };

    const result = calculateWeatherSuitability(
      attraction,
      thunderstormForecast
    );

    expect(result.score).toBe(100);
  });

  it("should reduce mixed attraction scores during heavy rain", () => {
    const attraction = createAttraction("mixed");

    const result = calculateWeatherSuitability(
      attraction,
      sampleForecast
    );

    expect(result.score).toBeLessThan(100);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });


it("should exclude outdoor attractions during heavy rain and thunderstorms", () => {
  const attraction = createAttraction("outdoor");

  const severeWeatherForecast: Forecast = {
    ...sampleForecast,
    temperature: 30,
    rainProbability: 90,
    windSpeed: 10,
    thunderstorm: true,
  };

  const result = calculateWeatherSuitability(
    attraction,
    severeWeatherForecast
  );

  expect(result.score).toBe(0);
  expect(result.reasons).toContain(
    "Outdoor activities are not recommended during thunderstorms."
  );
});


  it("should never allow the weather suitability score to fall below zero", () => {
  const attraction = createAttraction("outdoor");

  const extremeForecast: Forecast = {
    ...sampleForecast,
    temperature: 40,
    rainProbability: 100,
    windSpeed: 50,
    thunderstorm: true,
  };

  const result = calculateWeatherSuitability(
    attraction,
    extremeForecast
  );

  expect(result.score).toBe(0);
  expect(result.score).toBeGreaterThanOrEqual(0);
  });

});
