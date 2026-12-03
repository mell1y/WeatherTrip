import type {
  Accommodation,
  AccommodationType,
} from "@weathertrip/core";

import type { SupabaseClient } from "@supabase/supabase-js";

export async function getAccommodations(
  supabase: SupabaseClient
): Promise<Accommodation[]> {
  const { data, error } = await supabase
    .from("accommodations")
    .select("*")
    .not("name", "is", null)
    .order("name");

  if (error) {
    throw new Error(
      `Failed to retrieve accommodations: ${error.message}`
    );
  }

  return (data ?? []).map((row): Accommodation => ({
    id: row.id,
    osmId: row.osm_id,
    name: row.name,
    nameEn: row.name_en,
    accommodationType: row.accommodation_type as AccommodationType,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    openingHours: row.opening_hours,
    rooms: row.rooms,
    beds: row.beds,
    addressStreet: row.address_street,
    addressCity: row.address_city,
    district: row.district,
    state: row.state,
    source: row.source,
  }));
}