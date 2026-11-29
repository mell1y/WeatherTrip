import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type AuthCtx = {
  session: Session | null;
  guest: boolean; // chose "continue without an account"
  loading: boolean;
  available: boolean; // false when Supabase isn't configured
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
  continueAsGuest: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

const GUEST_KEY = '@weather-trip/guest';
// Local data tied to the account; cleared after deletion
const LOCAL_KEYS = ['@weather-trip/saved', '@weather-trip/plan'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(!!supabase);
  const [guest, setGuest] = useState(false);
  const [guestLoaded, setGuestLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(GUEST_KEY)
      .then((v) => setGuest(v === 'true'))
      .catch(() => {})
      .finally(() => setGuestLoaded(true));
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const forgetGuest = async () => {
    setGuest(false);
    await AsyncStorage.removeItem(GUEST_KEY).catch(() => {});
  };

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
    await forgetGuest();
    await supabase?.auth.signOut();
  };

  const deleteAccount = async () => {
    if (!supabase) return 'Supabase is not configured.';
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) return error.message;
    await AsyncStorage.multiRemove(LOCAL_KEYS).catch(() => {});
    await forgetGuest();
    await supabase.auth.signOut({ scope: 'local' });
    return null;
  };

  const continueAsGuest = async () => {
    setGuest(true);
    await AsyncStorage.setItem(GUEST_KEY, 'true').catch(() => {});
  };

  return (
    <Ctx.Provider
      value={{
        session,
        guest,
        loading: sessionLoading || !guestLoaded,
        available: !!supabase,
        signIn,
        signUp,
        signOut,
        deleteAccount,
        continueAsGuest,
      }}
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