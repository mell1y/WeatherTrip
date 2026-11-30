import { getAttractions } from '@weathertrip/api-client';
import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { setAttractionsList } from '../utils/attractionsStore';
import { toMobileAttraction } from '../utils/toMobileAttraction';

export default function AttractionsLoader() {
  useEffect(() => {
    if (!supabase) return; // not configured: keep mock data
    let cancelled = false;
    (async () => {
      try {
        const rows = await getAttractions(supabase);
        if (!cancelled && rows.length > 0) {
          setAttractionsList(rows.map(toMobileAttraction));
        }
      } catch (e) {
        console.warn('Attractions load failed, keeping mock data', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}