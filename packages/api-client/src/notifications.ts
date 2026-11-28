import type { SupabaseClient } from "@supabase/supabase-js";

export interface NotificationSettings {
  user_id: string;
  enabled: boolean;
  expo_push_token: string | null;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string;
}

export async function getNotificationSettings(
  supabase: SupabaseClient
) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error("User must be signed in.");

  return supabase
    .from("notification_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
}

export async function saveNotificationSettings(
  supabase: SupabaseClient,
  settings: Partial<Omit<NotificationSettings, "user_id">>
) {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error("User must be signed in.");

  return supabase
    .from("notification_settings")
    .upsert({
      user_id: user.id,
      ...settings,
      updated_at: new Date().toISOString(),
    });
}
