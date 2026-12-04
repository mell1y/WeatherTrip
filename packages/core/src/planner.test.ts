
import { describe, it, expect } from "vitest";

import {
  findWeatherReplacement,
  rerouteItinerary,
  evaluateAttractionsForTrip,
  evaluateAttractionsForMultiDayTrip,
  estimateTravelTimeMinutes,
  estimateTravelBetweenAttractions,
} from "./planner";

import type {
  Attraction,
  Forecast,
  PlannerPreferences,
} from "./types";

// Sample attraction factory for testing.
function createAttraction(
  id: string,
  name: string,
  environment: Attraction["environment"],
  latitude: number,
  longitude: number,
  categories: Attraction["categories"] = ["Nature"]
): Attraction {
  return {
    id,
    poiCode: id,
    name,
    description: "Test attraction",
    stateOrTerritory: "Johor",
    district: null,
    address: "Johor, Malaysia",
    latitude,
    longitude,
    categories,
    environment,
    weatherConsiderations: [],
    entranceFee: 0,
    spendingMin: 0,
    spendingMax: 0,
    feeNotes: null,
    operatingHours: [],
    sources: [],
    classificationStatus: "reviewed",
  };
}

// Sample forecast for testing.
const rainyForecast: Forecast = {
  datetime: "2026-11-17T04:00:00Z",
  temperature: 30,
  rainProbability: 90,
  windSpeed: 10,
  thunderstorm: false,
  timezone: "Asia/Kuala_Lumpur",
};

// Sample user preferences.
const preferences: PlannerPreferences = {
  budget: 100,
  interests: ["Nature"],
  pace: "balanced",
};

describe("Weather-aware Replacement Selector", { timeout: 5000 }, () => {
  it("should select an indoor attraction during heavy rain", () => {
    const original = createAttraction(
      "A1",
      "Outdoor Park",
      "outdoor",
      1.0,
      103.0
    );

    const indoor = createAttraction(
      "A2",
      "Indoor Museum",
      "indoor",
      1.01,
      103.01,
      ["Culture & Heritage"]
    );

    indoor.operatingHours = [
  {
    id: "OH1",
    days: ["Tuesday"],
    openTime: "09:00",
    closeTime: "17:00",
    isClosed: false,
    notes: null,
  },
];

    const replacement = findWeatherReplacement(
      original,
      [original, indoor],
      rainyForecast,
      preferences
    );

    expect(replacement?.attraction.name).toBe("Indoor Museum");
  });

  it("should not use an attraction that is already scheduled as a replacement", () => {
  const unsuitable = createAttraction(
    "A1",
    "Outdoor Park",
    "outdoor",
    1.0,
    103.0
  );

  const alreadyScheduled = createAttraction(
    "A2",
    "Indoor Museum",
    "indoor",
    1.01,
    103.01
  );

  const scheduledActivities = [
    {
      attraction: unsuitable,
      status: "upcoming" as const,
    },
    {
      attraction: alreadyScheduled,
      status: "upcoming" as const,
    },
  ];

  const result = rerouteItinerary(
    scheduledActivities,
    [unsuitable, alreadyScheduled],
    {
      ...rainyForecast,
      thunderstorm: true,
    },
    preferences
  );

  expect(result.revisedActivities[0]).toBeNull();

  expect(
    result.revisedActivities[1]?.attraction.id
  ).toBe("A2");
});

  it("should leave an activity unfilled when no suitable replacement exists", () => {
  const original = createAttraction(
    "A1",
    "Outdoor Park",
    "outdoor",
    1.0,
    103.0
  );

  const onlyCandidate = createAttraction(
    "A2",
    "Another Outdoor Park",
    "outdoor",
    1.01,
    103.01
  );

  const scheduledActivities = [
    {
      attraction: original,
      status: "upcoming" as const,
    },
  ];

  const result = rerouteItinerary(
    scheduledActivities,
    [original, onlyCandidate],
    {
      ...rainyForecast,
      thunderstorm: true,
    },
    preferences
  );

  expect(result.revisedActivities[0]).toBeNull();
  expect(result.changes).toHaveLength(1);
  expect(result.changes[0].replacement).toBeNull();
});

  it("should only select indoor attractions during thunderstorms", () => {
    const original = createAttraction(
      "A1",
      "Outdoor Park",
      "outdoor",
      1.0,
      103.0
    );

    const mixed = createAttraction(
      "A2",
      "Mixed Attraction",
      "mixed",
      1.01,
      103.01
    );

    const indoor = createAttraction(
      "A3",
      "Indoor Museum",
      "indoor",
      1.02,
      103.02
    );

    const thunderstormForecast: Forecast = {
      ...rainyForecast,
      thunderstorm: true,
    };

    const replacement = findWeatherReplacement(
      original,
      [original, mixed, indoor],
      thunderstormForecast,
      preferences
    );

    expect(replacement?.attraction.name).toBe("Indoor Museum");
  });

  it("should return null when no suitable replacement exists", () => {
    const original = createAttraction(
      "A1",
      "Outdoor Park",
      "outdoor",
      1.0,
      103.0
    );

    const onlyCandidate = createAttraction(
      "A2",
      "Another Outdoor Park",
      "outdoor",
      1.01,
      103.01
    );

    const thunderstormForecast: Forecast = {
      ...rainyForecast,
      thunderstorm: true,
    };

    const replacement = findWeatherReplacement(
      original,
      [original, onlyCandidate],
      thunderstormForecast,
      preferences
    );

    expect(replacement).toBeNull();
  });

  it("should prioritise user interests when weather scores are equal", () => {
    const original = createAttraction(
      "A1",
      "Outdoor Park",
      "outdoor",
      1.0,
      103.0
    );

    const museum = createAttraction(
      "A2",
      "Indoor Museum",
      "indoor",
      1.01,
      103.01,
      ["Culture & Heritage"]
    );

    const natureCentre = createAttraction(
      "A3",
      "Indoor Nature Centre",
      "indoor",
      1.02,
      103.02,
      ["Nature"]
    );

    const replacement = findWeatherReplacement(
      original,
      [original, museum, natureCentre],
      rainyForecast,
      preferences
    );

    expect(replacement?.attraction.name).toBe(
      "Indoor Nature Centre"
    );
  });

  it("should prioritise the nearer attraction when scores and interests are equal", () => {
    const original = createAttraction(
      "A1",
      "Outdoor Park",
      "outdoor",
      1.0,
      103.0
    );

    const nearer = createAttraction(
      "A2",
      "Near Indoor Attraction",
      "indoor",
      1.001,
      103.001
    );

    const farther = createAttraction(
      "A3",
      "Far Indoor Attraction",
      "indoor",
      1.1,
      103.1
    );

    const replacement = findWeatherReplacement(
      original,
      [original, farther, nearer],
      rainyForecast,
      preferences
    );

    expect(replacement?.attraction.name).toBe(
      "Near Indoor Attraction"
    );
  });

  it("should reject replacement attractions scoring below 36", () => {
  const original = createAttraction(
    "A1",
    "Outdoor Park",
    "outdoor",
    1.0,
    103.0
  );

  const outdoorCandidate = createAttraction(
    "A2",
    "Another Outdoor Park",
    "outdoor",
    1.01,
    103.01
  );

  const thunderstormForecast: Forecast = {
    ...rainyForecast,
    thunderstorm: true,
  };

  const replacement = findWeatherReplacement(
    original,
    [original, outdoorCandidate],
    thunderstormForecast,
    preferences
  );

  expect(replacement).toBeNull();
});

it("should accept a replacement attraction with a suitability score of at least 36", () => {
  const original = createAttraction(
    "A1",
    "Outdoor Park",
    "outdoor",
    1.0,
    103.0
  );

  const indoor = createAttraction(
    "A2",
    "Indoor Museum",
    "indoor",
    1.01,
    103.01
  );

  const replacement = findWeatherReplacement(
    original,
    [original, indoor],
    rainyForecast,
    preferences
  );

  expect(replacement?.attraction.name).toBe("Indoor Museum");
    });

it("should preserve completed activities during rerouting", () => {
  const completedAttraction = createAttraction(
    "A1",
    "Outdoor Park",
    "outdoor",
    1.0,
    103.0
  );

  const upcomingAttraction = createAttraction(
    "A2",
    "Another Outdoor Park",
    "outdoor",
    1.01,
    103.01
  );

  const indoorReplacement = createAttraction(
    "A3",
    "Indoor Museum",
    "indoor",
    1.02,
    103.02
  );

  const scheduledActivities = [
    {
      attraction: completedAttraction,
      status: "completed" as const,
    },
    {
      attraction: upcomingAttraction,
      status: "upcoming" as const,
    },
  ];

  const result = rerouteItinerary(
  scheduledActivities,
  [
    completedAttraction,
    upcomingAttraction,
    indoorReplacement,
  ],
  {
    ...rainyForecast,
    thunderstorm: true,
  },
  preferences
);

  expect(result.revisedActivities[0]).toEqual(
    scheduledActivities[0]
  );

  expect(
    result.revisedActivities[1]?.attraction.name
  ).toBe("Indoor Museum");
  });


it("should accept an attraction within budget", () => {
  const attraction = createAttraction(
    "A1", "Indoor Museum", "indoor", 1.0, 103.0
  );
  attraction.spendingMax = 80;

  const result = evaluateAttractionsForTrip(
    [attraction],
    rainyForecast,
    { latitude: 1.0, longitude: 103.0 },
    preferences
  );

  expect(result.recommendedAttractions).toHaveLength(1);
});

it("should reject an attraction exceeding budget", () => {
  const attraction = createAttraction(
    "A1", "Indoor Museum", "indoor", 1.0, 103.0
  );
  attraction.spendingMax = 150;

  const result = evaluateAttractionsForTrip(
    [attraction],
    rainyForecast,
    { latitude: 1.0, longitude: 103.0 },
    preferences
  );

  expect(result.recommendedAttractions).toHaveLength(0);
});

it("should reject attractions with unknown costs", () => {
  const attraction = createAttraction(
    "A1", "Indoor Museum", "indoor", 1.0, 103.0
  );
  attraction.spendingMax = null;

  const result = evaluateAttractionsForTrip(
    [attraction],
    rainyForecast,
    { latitude: 1.0, longitude: 103.0 },
    preferences
  );

  expect(result.recommendedAttractions).toHaveLength(0);
});


it("should limit relaxed pace to 2 attractions", () => {
  const attractions = Array.from({ length: 5 }, (_, i) =>
    createAttraction(
      `R${i}`,
      `Nature Attraction ${i}`,
      "indoor",
      1.0 + i * 0.001,
      103.0,
      ["Nature"]
    )
  );

  const result = evaluateAttractionsForTrip(
    attractions,
    { ...rainyForecast, rainProbability: 0 },
    { latitude: 1.0, longitude: 103.0 },
    { ...preferences, pace: "relaxed" }
  );

  expect(result.recommendedAttractions).toHaveLength(2);
});

it("should limit balanced pace to 3 attractions", () => {
  const attractions = Array.from({ length: 5 }, (_, i) =>
    createAttraction(
      `B${i}`,
      `Nature Attraction ${i}`,
      "indoor",
      1.0 + i * 0.001,
      103.0,
      ["Nature"]
    )
  );

  const result = evaluateAttractionsForTrip(
    attractions,
    { ...rainyForecast, rainProbability: 0 },
    { latitude: 1.0, longitude: 103.0 },
    { ...preferences, pace: "balanced" }
  );

  expect(result.recommendedAttractions).toHaveLength(3);
});

it("should limit intense pace to 4 attractions", () => {
  const attractions = Array.from({ length: 5 }, (_, i) =>
    createAttraction(
      `I${i}`,
      `Nature Attraction ${i}`,
      "indoor",
      1.0 + i * 0.001,
      103.0,
      ["Nature"]
    )
  );

  const result = evaluateAttractionsForTrip(
    attractions,
    { ...rainyForecast, rainProbability: 0 },
    { latitude: 1.0, longitude: 103.0 },
    { ...preferences, pace: "intense" }
  );

  expect(result.recommendedAttractions).toHaveLength(4);
});



it("should cover multiple required categories within the attraction limit", () => {
  const nature = createAttraction(
    "N1", "Nature Park", "indoor", 1.0, 103.0, ["Nature"]
  );

  const culture = createAttraction(
    "C1", "Heritage Museum", "indoor", 1.001, 103.001,
    ["Culture & Heritage"]
  );

  nature.spendingMax = 40;
  culture.spendingMax = 40;
  culture.operatingHours = [
  {
    id: "OH1",
    days: ["Tuesday"],
    openTime: "09:00",
    closeTime: "17:00",
    isClosed: false,
    notes: null,
  },
];

  const result = evaluateAttractionsForTrip(
    [nature, culture],
    { ...rainyForecast, rainProbability: 0 },
    { latitude: 1.0, longitude: 103.0 },
    {
      ...preferences,
      budget: 100,
      interests: ["Nature", "Culture & Heritage"],
      pace: "relaxed",
    }
  );

  expect(result.recommendedAttractions).toHaveLength(2);
  expect(result.unmetCategories).toEqual([]);
});

it("should not exceed the total trip budget", () => {
  const first = createAttraction(
    "A1", "Attraction One", "indoor", 1.0, 103.0
  );
  const second = createAttraction(
    "A2", "Attraction Two", "indoor", 1.001, 103.001
  );

  first.spendingMax = 60;
  second.spendingMax = 60;

  const result = evaluateAttractionsForTrip(
    [first, second],
    { ...rainyForecast, rainProbability: 0 },
    { latitude: 1.0, longitude: 103.0 },
    { ...preferences, budget: 100, interests: [], pace: "balanced" }
  );

  const totalCost = result.recommendedAttractions.reduce(
    (total, item) => total + item.attraction.spendingMax!,
    0
  );

  expect(totalCost).toBeLessThanOrEqual(100);
});

it("should report required categories that cannot fit the attraction limit", () => {
  const attractions = [
    createAttraction("N1", "Nature Park", "indoor", 1.0, 103.0, ["Nature"]),
    createAttraction("C1", "Heritage Museum", "indoor", 1.001, 103.001, ["Culture & Heritage"]),
    createAttraction("W1", "Water Park", "indoor", 1.002, 103.002, ["Water & Beaches"]),
  ];

  attractions.forEach((item) => {
    item.spendingMax = 20;
  });

  attractions
  .filter((item) => !item.categories.includes("Nature"))
  .forEach((item, index) => {
    item.operatingHours = [
      {
        id: `OH${index + 1}`,
        days: ["Tuesday"],
        openTime: "09:00",
        closeTime: "17:00",
        isClosed: false,
        notes: null,
      },
    ];
  });

  const result = evaluateAttractionsForTrip(
    attractions,
    { ...rainyForecast, rainProbability: 0 },
    { latitude: 1.0, longitude: 103.0 },
    {
      ...preferences,
      budget: 100,
      interests: ["Nature", "Culture & Heritage", "Water & Beaches"],
      pace: "relaxed",
    }
  );
    expect(result.recommendedAttractions).toHaveLength(2);
expect(result.unmetCategories).toHaveLength(1);
});

it("should not treat unknown attraction costs as free", () => {
  const attraction = createAttraction(
    "U1", "Unknown Cost Attraction", "indoor", 1.0, 103.0, ["Nature"]
  );
  attraction.spendingMax = null;

  const result = evaluateAttractionsForTrip(
    [attraction],
    { ...rainyForecast, rainProbability: 0 },
    { latitude: 1.0, longitude: 103.0 },
    { ...preferences, interests: ["Nature"] }
  );

  expect(result.recommendedAttractions).toHaveLength(0);
});



it("should consider other scheduled activities when checking replacement budget", () => {
  const original = createAttraction(
    "A1",
    "Outdoor Park",
    "outdoor",
    1.0,
    103.0
  );
  original.spendingMax = 20;

  const otherActivity = createAttraction(
    "A2",
    "Indoor Museum",
    "indoor",
    1.01,
    103.01
  );
  otherActivity.spendingMax = 40;

  const replacement = createAttraction(
    "A3",
    "Indoor Gallery",
    "indoor",
    1.02,
    103.02
  );
  replacement.spendingMax = 70;

  const result = rerouteItinerary(
    [
      { attraction: original, status: "upcoming" },
      { attraction: otherActivity, status: "upcoming" },
    ],
    [original, otherActivity, replacement],
    {
      ...rainyForecast,
      thunderstorm: true,
    },
    preferences
  );

  expect(result.revisedActivities[0]).toBeNull();
  expect(result.revisedActivities[1]?.attraction.id).toBe("A2");
});
it("should estimate driving time based on distance", () => {
  expect(estimateTravelTimeMinutes(10)).toBe(20);
  expect(estimateTravelTimeMinutes(0)).toBe(0);
});
it("should reject an attraction if estimated arrival is after closing time", () => {
  const attraction = createAttraction(
    "A1",
    "Indoor Museum",
    "indoor",
    1.1,
    103.0
  );

  attraction.operatingHours = [
    {
      id: "OH1",
      days: ["Tuesday"],
      openTime: "09:00",
      closeTime: "12:00",
      isClosed: false,
      notes: null,
    },
  ];

  const result = evaluateAttractionsForTrip(
    [attraction],
    {
      ...rainyForecast,
      datetime: "2026-11-17T03:45:00Z",
    },
    { latitude: 1.0, longitude: 103.0 },
    preferences
  );

  expect(result.recommendedAttractions).toHaveLength(0);
});
it("should reject a replacement if estimated arrival is after closing time", () => {
  const original = createAttraction(
    "A1",
    "Outdoor Park",
    "outdoor",
    1.0,
    103.0
  );

  const replacement = createAttraction(
    "A2",
    "Indoor Museum",
    "indoor",
    1.1,
    103.0
  );

  replacement.operatingHours = [
    {
      id: "OH1",
      days: ["Tuesday"],
      openTime: "09:00",
      closeTime: "12:00",
      isClosed: false,
      notes: null,
    },
  ];

  const result = findWeatherReplacement(
    original,
    [original, replacement],
    {
      ...rainyForecast,
      datetime: "2026-11-17T03:45:00Z",
    },
    preferences
  );

  expect(result).toBeNull();
});

it("should estimate travel time between two attractions", () => {
  const travelTime = estimateTravelBetweenAttractions(
    { latitude: 1.0, longitude: 103.0 },
    { latitude: 1.1, longitude: 103.0 }
  );

  expect(travelTime).toBeGreaterThan(0);
  expect(travelTime).toBe(
    estimateTravelTimeMinutes(11.1195)
  );
});
});

describe("Multi-day Attraction Planner", () => {
  it("should not recommend the same attraction on different days", () => {
    const attractions = [
      createAttraction("A1", "Park One", "outdoor", 1.0, 103.0),
      createAttraction("A2", "Park Two", "outdoor", 1.01, 103.01),
      createAttraction("A3", "Park Three", "outdoor", 1.02, 103.02),
      createAttraction("A4", "Park Four", "outdoor", 1.03, 103.03),
    ];

    const sunnyForecast: Forecast = {
      ...rainyForecast,
      rainProbability: 0,
    };

    const result = evaluateAttractionsForMultiDayTrip(
      attractions,
      [sunnyForecast, sunnyForecast],
      { latitude: 1.0, longitude: 103.0 },
      { ...preferences, pace: "relaxed" }
    );

    const selectedIds = result.days.flatMap((day) =>
      day.recommendedAttractions.map((item) => item.attraction.id)
    );

    expect(new Set(selectedIds).size).toBe(selectedIds.length);
  });

  it("should carry the remaining budget across different days", () => {
  const attractions = [
    createAttraction("A1", "Park One", "outdoor", 1.0, 103.0),
    createAttraction("A2", "Park Two", "outdoor", 1.01, 103.01),
    createAttraction("A3", "Park Three", "outdoor", 1.02, 103.02),
  ];

  attractions.forEach((attraction) => {
    attraction.spendingMax = 40;
  });

  const sunnyForecast: Forecast = {
    ...rainyForecast,
    rainProbability: 0,
  };

  const result = evaluateAttractionsForMultiDayTrip(
    attractions,
    [sunnyForecast, sunnyForecast],
    { latitude: 1.0, longitude: 103.0 },
    { ...preferences, budget: 100, pace: "relaxed" }
  );

  expect(result.totalCost).toBeLessThanOrEqual(100);
  expect(result.remainingBudget).toBeGreaterThanOrEqual(0);
  expect(result.totalCost + result.remainingBudget).toBe(100);
  });

  it("should respect the daily attraction limit for relaxed pace", () => {
  const attractions = [
    createAttraction("A1", "Park One", "outdoor", 1.0, 103.0),
    createAttraction("A2", "Park Two", "outdoor", 1.01, 103.01),
    createAttraction("A3", "Park Three", "outdoor", 1.02, 103.02),
    createAttraction("A4", "Park Four", "outdoor", 1.03, 103.03),
    createAttraction("A5", "Park Five", "outdoor", 1.04, 103.04),
  ];

  const sunnyForecast: Forecast = {
    ...rainyForecast,
    rainProbability: 0,
  };

  const result = evaluateAttractionsForMultiDayTrip(
    attractions,
    [sunnyForecast, sunnyForecast],
    { latitude: 1.0, longitude: 103.0 },
    { ...preferences, budget: 500, pace: "relaxed" }
  );

  for (const day of result.days) {
    expect(day.recommendedAttractions.length).toBeLessThanOrEqual(2);
  }
  });

  it("should evaluate attractions using each day's weather forecast", () => {
  const indoor1 = createAttraction(
    "A1", "Indoor Museum", "indoor", 1.0, 103.0
  );

  const indoor2 = createAttraction(
    "A2", "Indoor Gallery", "indoor", 1.01, 103.01
  );

  const outdoor = createAttraction(
    "A3", "Outdoor Park", "outdoor", 1.02, 103.02
  );

  const rainyDay: Forecast = {
    ...rainyForecast,
    rainProbability: 90,
  };

  const sunnyDay: Forecast = {
    ...rainyForecast,
    rainProbability: 0,
  };

  const result = evaluateAttractionsForMultiDayTrip(
    [indoor1, indoor2, outdoor],
    [rainyDay, sunnyDay],
    { latitude: 1.0, longitude: 103.0 },
    { ...preferences, pace: "relaxed" }
  );

  expect(
    result.days[0].recommendedAttractions.some(
      (item) => item.attraction.id === "A1"
    )
  ).toBe(true);

  expect(
    result.days[1].recommendedAttractions.some(
      (item) => item.attraction.id === "A3"
    )
  ).toBe(true);
});

  it("should cover required categories across multiple days", () => {
  const nature = createAttraction(
    "N1", "Nature Park", "indoor", 1.0, 103.0, ["Nature"]
  );

  const culture = createAttraction(
    "C1", "Heritage Museum", "indoor", 1.01, 103.01,
    ["Culture & Heritage"]
  );

    culture.operatingHours = [
  {
    id: "C1-hours",
    days: ["Tuesday"],
    openTime: "08:00",
    closeTime: "18:00",
    isClosed: false,
    notes: null,
  },
];

  const sunnyForecast: Forecast = {
    ...rainyForecast,
    rainProbability: 0,
  };

  const result = evaluateAttractionsForMultiDayTrip(
    [nature, culture],
    [sunnyForecast, sunnyForecast],
    { latitude: 1.0, longitude: 103.0 },
    {
      ...preferences,
      budget: 100,
      interests: ["Nature", "Culture & Heritage"],
      pace: "relaxed",
    }
  );

  const selectedCategories = result.days.flatMap((day) =>
    day.recommendedAttractions.flatMap(
      (item) => item.attraction.categories
    )
  );

  expect(selectedCategories).toContain("Nature");
  expect(selectedCategories).toContain("Culture & Heritage");
});

});