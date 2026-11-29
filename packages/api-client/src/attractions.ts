import type {
  Attraction,
  AttractionSource,
  OperatingHours,
  Category,
  DayOfWeek,
} from "@weathertrip/core";

import type { ApiClient } from "./client";

export async function getAttractions(
  supabase: ApiClient
): Promise<Attraction[]> {
  // Run the three queries at the same time
  const [attractionsRes, hoursRes, sourcesRes] = await Promise.all([
    supabase.from("attractions").select("*"),
    supabase.from("attraction_operating_hours").select("*"),
    supabase.from("attraction_sources").select("*"),
  ]);

  const { data: attractionRows, error: attractionError } = attractionsRes;
  const { data: hoursRows, error: hoursError } = hoursRes;
  const { data: sourceRows, error: sourceError } = sourcesRes;

  if (attractionError) {
    throw new Error(
      `Failed to retrieve attractions: ${attractionError.message}`
    );
  }

  if (hoursError) {
    throw new Error(
      `Failed to retrieve operating hours: ${hoursError.message}`
    );
  }

  if (sourceError) {
    throw new Error(
      `Failed to retrieve attraction sources: ${sourceError.message}`
    );
  }

  // Map database records into shared Attraction types
  return attractionRows.map((row): Attraction => {
    const operatingHours: OperatingHours[] = hoursRows
      .filter((hour) => hour.attraction_id === row.id)
      .map((hour) => ({
        id: hour.id,
        days: hour.days as DayOfWeek[],
        openTime: hour.open_time,
        closeTime: hour.close_time,
        isClosed: hour.is_closed,
        notes: hour.notes,
      }));

    const sources: AttractionSource[] = sourceRows
      .filter((source) => source.attraction_id === row.id)
      .map((source) => ({
        id: source.id,
        sourceName: source.source_name,
        sourceUrl: source.source_url,
        lastVerifiedAt: source.last_verified_at,
      }));

    return {
      id: row.id,
      poiCode: row.poi_code,
      name: row.name,
      description: row.description,
      stateOrTerritory: row.state_or_territory,
      address: row.address,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      categories: row.categories as Category[],
      environment: row.environment,
      weatherConsiderations: row.weather_considerations,
      entranceFee: row.entrance_fee,
      spendingMin: row.spending_min,
      spendingMax: row.spending_max,
      feeNotes: row.fee_notes,
      operatingHours,
      sources,
      classificationStatus: "pending",
    };
  });
}