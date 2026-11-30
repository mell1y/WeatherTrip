import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from "@supabase/supabase-js";

export type ApiClient = SupabaseClient;

export function createApiClient(
  url: string,
  anonKey: string,
  options?: SupabaseClientOptions<"public">
): ApiClient {
  if (!url || !anonKey) {
    throw new Error("Missing Supabase URL or anon key.");
  }
  return createClient(url, anonKey, options);
}