// contexts/SavedContext.tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

const STORAGE_KEY = '@weather-trip/saved';
const MARKS_KEY = '@weather-trip/marks';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (id: string) => UUID.test(id);

// TEMPORARY: shows an alert for every Supabase write. Set to false once it works.
const DEBUG = false;
const debug = (title: string, msg: string) => {
  if (DEBUG) Alert.alert(title, msg);
};

export type PlaceStatus = 'will_go' | 'in_progress' | 'visited' | 'blacklisted';
export interface PlaceMark {
  status?: PlaceStatus;
  rating?: number; // 1-5, only meaningful for the rateable status
}

export const STATUS_LABEL: Record<PlaceStatus, string> = {
  will_go: 'Will go',
  in_progress: 'In progress',
  visited: 'Visited',
  blacklisted: 'Blacklisted',
};

// Only places in this category can be rated
export const RATEABLE_STATUS: PlaceStatus = 'visited';

interface SavedContextValue {
  savedIds: string[];
  isSaved: (id: string) => boolean;
  toggleSaved: (id: string) => void;
  isLoading: boolean;
  // marks
  getMark: (id: string) => PlaceMark;
  setStatus: (id: string, status: PlaceStatus | null) => void;
  setRating: (id: string, rating: number) => void;
  isBlacklisted: (id: string) => boolean;
  blacklistedIds: string[];
  clearBlacklist: () => void;
  clearRatings: () => void;
}

const SavedContext = createContext<SavedContextValue | undefined>(undefined);

export function SavedProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [marks, setMarks] = useState<Record<string, PlaceMark>>({});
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
        const rawMarks = await AsyncStorage.getItem(MARKS_KEY);
        if (rawMarks) {
          const parsed = JSON.parse(rawMarks);
          if (parsed && typeof parsed === 'object') setMarks(parsed);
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

  useEffect(() => {
    if (isLoading) return;
    AsyncStorage.setItem(MARKS_KEY, JSON.stringify(marks)).catch((e) =>
      console.warn('Failed to save place marks', e)
    );
  }, [marks, isLoading]);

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
    if (prevUser.current && !userId) {
      setSavedIds([]);
      setMarks({});
    }
    prevUser.current = userId;
  }, [userId]);

  const isSaved = (id: string) => savedIds.includes(id);

  const toggleSaved = (id: string) => {
    const adding = !savedIds.includes(id);
    setSavedIds((prev) => (adding ? [...prev, id] : prev.filter((x) => x !== id)));

    // Saving a blacklisted place again means the user changed their mind
    if (adding && marks[id]?.status === 'blacklisted') setStatus(id, null);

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

  // ---- marks (status + rating) ----
  const getMark = (id: string): PlaceMark => marks[id] ?? {};
  const isBlacklisted = (id: string) => marks[id]?.status === 'blacklisted';
  const blacklistedIds = Object.keys(marks).filter((id) => marks[id].status === 'blacklisted');

  const setStatus = (id: string, status: PlaceStatus | null) => {
    setMarks((prev) => {
      const next = { ...prev };
      // the rating only survives while the place stays in the rateable category
      const rating = status === RATEABLE_STATUS ? prev[id]?.rating : undefined;
      if (!status) delete next[id];
      else next[id] = { status, rating };
      return next;
    });
    // Blacklisted places disappear from Saved
    if (status === 'blacklisted' && savedIds.includes(id)) toggleSaved(id);
  };

  const setRating = (id: string, rating: number) => {
    setMarks((prev) => {
      const cur = prev[id];
      if (cur?.status !== RATEABLE_STATUS) return prev;
      const value = Math.min(5, Math.max(1, Math.round(rating)));
      // tapping the same star again clears the rating
      return { ...prev, [id]: { ...cur, rating: cur.rating === value ? undefined : value } };
    });
  };

  const clearBlacklist = () =>
    setMarks((prev) => {
      const next = { ...prev };
      for (const id of Object.keys(next)) if (next[id].status === 'blacklisted') delete next[id];
      return next;
    });

  const clearRatings = () =>
    setMarks((prev) => {
      const next: Record<string, PlaceMark> = {};
      for (const [id, m] of Object.entries(prev)) next[id] = { ...m, rating: undefined };
      return next;
    });

  return (
    <SavedContext.Provider
      value={{
        savedIds,
        isSaved,
        toggleSaved,
        isLoading,
        getMark,
        setStatus,
        setRating,
        isBlacklisted,
        blacklistedIds,
        clearBlacklist,
        clearRatings,
      }}
    >
      {children}
    </SavedContext.Provider>
  );
}

export function useSaved() {
  const ctx = useContext(SavedContext);
  if (!ctx) throw new Error('useSaved must be used within SavedProvider');
  return ctx;
}