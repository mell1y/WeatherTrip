import type {
  SupabaseClient,
  AuthChangeEvent,
  Session,
} from "@supabase/supabase-js";

export async function signUp(
  supabase: SupabaseClient,
  email: string,
  password: string
) {
  return supabase.auth.signUp({ email, password });
}

export async function signIn(
  supabase: SupabaseClient,
  email: string,
  password: string
) {
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signOut(supabase: SupabaseClient) {
  return supabase.auth.signOut();
}

export async function getCurrentSession(supabase: SupabaseClient) {
  return supabase.auth.getSession();
}

export async function getCurrentUser(supabase: SupabaseClient) {
  return supabase.auth.getUser();
}

export function onAuthStateChange(
  supabase: SupabaseClient,
  callback: (event: AuthChangeEvent, session: Session | null) => void
) {
  const { data } = supabase.auth.onAuthStateChange(callback);

  return () => data.subscription.unsubscribe();
}

export async function deleteAccount(
  supabase: SupabaseClient
): Promise<{ data: unknown; error: Error | null }> {
  return supabase.functions.invoke("delete-account", {
    method: "POST",
  });
}