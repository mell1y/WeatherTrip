import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAttractions } from '@weathertrip/api-client';
import type { Attraction as CoreAttraction } from '@weathertrip/core';
import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { markAttractionsReady, setAttractionsList } from '../utils/attractionsStore';
import { toMobileAttraction } from '../utils/toMobileAttraction';

const CACHE_KEY = '@weather-trip/attractions-cache';
const GIVE_UP_MS = 8000;

export default function AttractionsLoader() {
  useEffect(() => {
    if (!supabase) {
      markAttractionsReady(); // not configured: mock data
      return;
    }
    const client = supabase;
    let cancelled = false;
    // Never block the app forever on a slow network
    const timer = setTimeout(markAttractionsReady, GIVE_UP_MS);

    (async () => {
      // 1. Instant: last known list from the phone.
      // The raw rows are cached and mapped now, so "today's hours" are never stale.
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        if (raw && !cancelled) {
          const cached = JSON.parse(raw) as CoreAttraction[];
          if (Array.isArray(cached) && cached.length > 0) {
            setAttractionsList(cached.map(toMobileAttraction));
          }
        }
      } catch (e) {
        console.warn('Attractions cache read failed', e);
      }

      // 2. Fresh: fetch in the background and update the list and the cache
      try {
        const rows = await getAttractions(client);
        if (cancelled) return;
        if (rows.length > 0) {
          setAttractionsList(rows.map(toMobileAttraction));
          AsyncStorage.setItem(CACHE_KEY, JSON.stringify(rows)).catch((e) =>
            console.warn('Attractions cache write failed', e)
          );
        } else {
          markAttractionsReady();
        }
      } catch (e) {
        console.warn('Attractions load failed, keeping what we have', e);
        markAttractionsReady();
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return null;
}