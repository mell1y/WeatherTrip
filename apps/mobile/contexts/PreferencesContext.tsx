// contexts/PreferencesContext.tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { supabase } from '../lib/supabase';
import type { Interest, Setting } from '../types';

const STORAGE_KEY = '@weather-trip/preferences';
const INTERESTS: Interest[] = ['shopping', 'beach', 'culture', 'nature'];

interface Preferences {
  setting: Setting;
  interests: Interest[];
}

interface PreferencesContextValue extends Preferences {
  setSetting: (setting: Setting) => void;
  toggleInterest: (interest: Interest) => void;
  isLoading: boolean;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(
  undefined
);

const DEFAULT_PREFERENCES: Preferences = {
  setting: 'outdoor',
  interests: ['beach', 'nature'],
};

// Accepts only valid values from the cloud
function sanitize(raw: any): Partial<Preferences> {
  const out: Partial<Preferences> = {};
  if (raw?.setting === 'outdoor' || raw?.setting === 'indoor') out.setting = raw.setting;
  if (Array.isArray(raw?.interests)) {
    out.interests = raw.interests.filter((i: unknown) =>
      INTERESTS.includes(i as Interest)
    );
  }
  return out;
}

// NOTE: this provider sits above AuthProvider, so it reads the session
// straight from the Supabase client instead of useAuth().
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [setting, setSettingState] = useState<Setting>(DEFAULT_PREFERENCES.setting);
  const [interests, setInterestsState] = useState<Interest[]>(DEFAULT_PREFERENCES.interests);
  const [isLoading, setIsLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [remoteReady, setRemoteReady] = useState(false);
  const hydratedRemote = useRef(false);

  // Hydrate from AsyncStorage once, on mount
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const stored: Partial<Preferences> = JSON.parse(raw);
          if (stored.setting) setSettingState(stored.setting);
          if (Array.isArray(stored.interests)) setInterestsState(stored.interests);
        }
      } catch (e) {
        console.warn('Failed to load preferences', e);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // Track the signed-in user
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) =>
      setUserId(s?.user.id ?? null)
    );
    return () => data.subscription.unsubscribe();
  }, []);

  // On sign-in: cloud preferences win if the user has saved any
  useEffect(() => {
    if (isLoading || !supabase) return;
    if (!userId) {
      hydratedRemote.current = false;
      setRemoteReady(false);
      return;
    }
    if (hydratedRemote.current) return;
    hydratedRemote.current = true;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('preferences')
          .eq('id', userId)
          .maybeSingle();
        if (error) throw error;
        if (cancelled) return;
        const remote = sanitize(data?.preferences);
        if (remote.setting) setSettingState(remote.setting);
        if (remote.interests) setInterestsState(remote.interests);
        setRemoteReady(true);
      } catch (e) {
        console.warn('Preferences load failed, keeping local copy', e);
        hydratedRemote.current = false;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, isLoading]);

  // Write-through to the phone on every change
  useEffect(() => {
    if (isLoading) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ setting, interests })).catch((e) =>
      console.warn('Failed to save preferences', e)
    );
  }, [setting, interests, isLoading]);

  // Push to the cloud (debounced). Update first; insert only if no profile row yet.
  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !remoteReady) return;
    const t = setTimeout(async () => {
      try {
        const preferences = { setting, interests };
        const { data, error } = await client
          .from('profiles')
          .update({ preferences, updated_at: new Date().toISOString() })
          .eq('id', userId)
          .select('id');
        if (error) throw error;
        if (!data || data.length === 0) {
          const { error: insErr } = await client
            .from('profiles')
            .insert({ id: userId, preferences });
          if (insErr) throw insErr;
        }
      } catch (e) {
        console.warn('Preferences write failed (kept locally)', e);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [setting, interests, userId, remoteReady]);

  function setSetting(next: Setting) {
    setSettingState(next);
  }

  function toggleInterest(interest: Interest) {
    setInterestsState((prev) =>
      prev.includes(interest) ? prev.filter((i) => i !== interest) : [...prev, interest]
    );
  }

  return (
    <PreferencesContext.Provider
      value={{ setting, interests, setSetting, toggleInterest, isLoading }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
}