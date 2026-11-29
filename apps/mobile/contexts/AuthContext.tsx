import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type AuthCtx = {
  session: Session | null;
  gateCleared: boolean; // passed the login screen this launch (memory only)
  loading: boolean;
  available: boolean; // false when Supabase isn't configured
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
  continueAsGuest: () => void;
  continueAsSession: () => void;
};

const Ctx = createContext<AuthCtx | null>(null);

// Local data tied to the account; cleared after deletion
const LOCAL_KEYS = ['@weather-trip/saved', '@weather-trip/plan'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(!!supabase);
  const [gateCleared, setGateCleared] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_OUT') setGateCleared(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    if (!supabase) return 'Supabase is not configured.';
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return error.message;
    setGateCleared(true);
    return null;
  };

  const signUp = async (email: string, password: string) => {
    if (!supabase) return 'Supabase is not configured.';
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return error.message;
    if (!data.session) return 'Check your email to confirm your account, then sign in.';
    setGateCleared(true);
    return null;
  };

  const signOut = async () => {
    setGateCleared(false);
    await supabase?.auth.signOut();
  };

  const deleteAccount = async () => {
    if (!supabase) return 'Supabase is not configured.';
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) return error.message;
    await AsyncStorage.multiRemove(LOCAL_KEYS).catch(() => {});
    setGateCleared(false);
    await supabase.auth.signOut({ scope: 'local' });
    return null;
  };

  const continueAsGuest = () => setGateCleared(true);
  const continueAsSession = () => setGateCleared(true);

  return (
    <Ctx.Provider
      value={{
        session,
        gateCleared,
        loading: sessionLoading,
        available: !!supabase,
        signIn,
        signUp,
        signOut,
        deleteAccount,
        continueAsGuest,
        continueAsSession,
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