import type { Session } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type AuthCtx = {
  session: Session | null;
  loading: boolean;
  available: boolean; // false when Supabase isn't configured
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
};

const Ctx = createContext<AuthCtx | null>(null);

// Local data tied to the account; cleared after deletion
const LOCAL_KEYS = ['@weather-trip/saved', '@weather-trip/plan'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!supabase);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Each returns an error message, or null on success
  const signIn = async (email: string, password: string) => {
    if (!supabase) return 'Supabase is not configured.';
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : null;
  };

  const signUp = async (email: string, password: string) => {
    if (!supabase) return 'Supabase is not configured.';
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return error.message;
    if (!data.session) return 'Check your email to confirm your account, then sign in.';
    return null;
  };

  const signOut = async () => {
    await supabase?.auth.signOut();
  };

  const deleteAccount = async () => {
    if (!supabase) return 'Supabase is not configured.';
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) return error.message;
    await AsyncStorage.multiRemove(LOCAL_KEYS).catch(() => {});
    await supabase.auth.signOut({ scope: 'local' });
    return null;
  };

  return (
    <Ctx.Provider
      value={{ session, loading, available: !!supabase, signIn, signUp, signOut, deleteAccount }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}