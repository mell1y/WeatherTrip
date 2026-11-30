// contexts/SavedContext.tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

const STORAGE_KEY = '@weather-trip/saved';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (id: string) => UUID.test(id);

// TEMPORARY: shows an alert for every Supabase write. Set to false once it works.
const DEBUG = false;
const debug = (title: string, msg: string) => {
  if (DEBUG) Alert.alert(title, msg);
};

interface SavedContextValue {
  savedIds: string[];
  isSaved: (id: string) => boolean;
  toggleSaved: (id: string) => void;
  isLoading: boolean;
}

const SavedContext = createContext<SavedContextValue | undefined>(undefined);

export function SavedProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const syncedFor = useRef<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setSavedIds(parsed);
        }
      } catch (e) {
        console.warn('Failed to load saved places', e);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (isLoading) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(savedIds)).catch((e) =>
      console.warn('Failed to save places', e)
    );
  }, [savedIds, isLoading]);

  // On sign-in: merge local + remote, upload local-only real ids
  useEffect(() => {
    if (isLoading || !supabase) return;
    if (!userId) {
      syncedFor.current = null;
      return;
    }
    if (syncedFor.current === userId) return;
    syncedFor.current = userId;

    (async () => {
      try {
        const { data, error } = await supabase
          .from('saved_places')
          .select('attraction_id')
          .eq('user_id', userId);
        if (error) throw error;

        const remote = (data ?? []).map((r: { attraction_id: string }) => r.attraction_id);
        const toUpload = savedIds.filter((id) => isUuid(id) && !remote.includes(id));

        if (toUpload.length > 0) {
          const { error: insErr } = await supabase
            .from('saved_places')
            .insert(toUpload.map((attraction_id) => ({ user_id: userId, attraction_id })));
          if (insErr) throw insErr;
        }

        setSavedIds((prev) => Array.from(new Set([...prev, ...remote])));
        debug('Sync OK', `remote: ${remote.length}, uploaded: ${toUpload.length}`);
      } catch (e: any) {
        console.warn('Saved places sync failed, keeping local copy', e);
        debug('Sync FAILED', e?.message ?? JSON.stringify(e));
        syncedFor.current = null;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, isLoading]);

    // Clear the list when the user signs out or deletes the account
  const prevUser = useRef<string | null>(null);
  useEffect(() => {
    if (prevUser.current && !userId) setSavedIds([]);
    prevUser.current = userId;
  }, [userId]);

  const isSaved = (id: string) => savedIds.includes(id);

  const toggleSaved = (id: string) => {
    const adding = !savedIds.includes(id);
    setSavedIds((prev) => (adding ? [...prev, id] : prev.filter((x) => x !== id)));

    if (!supabase) return debug('Not synced', 'Supabase is not configured.');
    if (!userId) return debug('Not synced', 'You are not signed in.');
    if (!isUuid(id)) return debug('Not synced', `Not a real place id: ${id}`);

    (async () => {
      try {
        if (adding) {
          const { error } = await supabase
            .from('saved_places')
            .insert({ user_id: userId, attraction_id: id });
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from('saved_places')
            .delete()
            .eq('user_id', userId)
            .eq('attraction_id', id);
          if (error) throw error;
        }
        debug('Supabase OK', adding ? 'Saved to Supabase' : 'Removed from Supabase');
      } catch (e: any) {
        console.warn('Saved places write failed (kept locally)', e);
        debug('Supabase FAILED', e?.message ?? JSON.stringify(e));
      }
    })();
  };

  return (
    <SavedContext.Provider value={{ savedIds, isSaved, toggleSaved, isLoading }}>
      {children}
    </SavedContext.Provider>
  );
}

export function useSaved() {
  const ctx = useContext(SavedContext);
  if (!ctx) throw new Error('useSaved must be used within SavedProvider');
  return ctx;
}