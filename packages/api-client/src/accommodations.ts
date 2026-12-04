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
    accommodationType: row.accommodation_type as AccommodationType,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    address: row.address,
    checkInTime: row.check_in_time,
    checkOutTime: row.check_out_time,
    district: row.district,
    state: row.state,
    source: row.source,
  }));
}
