
import type { SupabaseClient } from "@supabase/supabase-js";

export interface SavedItineraryPlan {
  activities: {
    attractionId: string;
    date: string;
    startTime?: string;
    endTime?: string;
  }[];
}

export interface SavedItinerary {
  id: string;
  user_id: string;
  title: string;
  start_date: string | null;
  end_date: string | null;
  plan: SavedItineraryPlan;
  created_at: string;
  updated_at: string;
}

export async function getMyItineraries(supabase: SupabaseClient) {
  return supabase
    .from("itineraries")
    .select("*")
    .order("start_date", { ascending: true });
}

export async function saveMyItinerary(
  supabase: SupabaseClient,
  itinerary: {
    title?: string;
    start_date?: string | null;
    end_date?: string | null;
    plan: SavedItineraryPlan;
  }
) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error("User must be signed in.");

  return supabase
    .from("itineraries")
    .insert({
      user_id: user.id,
      ...itinerary,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();
}

export async function deleteMyItinerary(
  supabase: SupabaseClient,
  itineraryId: string
) {
  return supabase
    .from("itineraries")
    .delete()
    .eq("id", itineraryId);
}

export async function updateMyItinerary(
  supabase: SupabaseClient,
  itineraryId: string,
  updates: {
    title?: string;
    start_date?: string | null;
    end_date?: string | null;
    plan?: SavedItineraryPlan;
  }
) {
  return supabase
    .from("itineraries")
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq("id", itineraryId)
    .select()
    .single();
}
