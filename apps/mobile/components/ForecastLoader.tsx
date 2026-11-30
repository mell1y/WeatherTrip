import {
  fetchOpenMeteoForecast,
  getForecastWithFallback,
} from '@weathertrip/api-client';
import { useEffect } from 'react';
import { useLocation } from '../contexts/LocationContext';
import { mockForecast } from '../mock/forecast';
import { setRainByHour } from '../utils/forecastStore';

const JOHOR_BAHRU = { latitude: 1.4927, longitude: 103.7414 };
const DEMO = process.env.EXPO_PUBLIC_DEMO_MODE === 'true';
const KL_OFFSET = 8 * 3600 * 1000;

export default function ForecastLoader() {
  const { coords } = useLocation();
  const lat = coords?.latitude ?? JOHOR_BAHRU.latitude;
  const lon = coords?.longitude ?? JOHOR_BAHRU.longitude;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getForecastWithFallback(
          lat,
          lon,
          () => fetchOpenMeteoForecast(lat, lon),
          DEMO
        );
        if (cancelled) return;

        // Keep the mock for any hour the forecast doesn't cover (e.g. past hours)
        const next = mockForecast.map((f) => f.rainProbability);
        const todayKL = new Date(Date.now() + KL_OFFSET).toISOString().slice(0, 10);
        for (const f of data) {
          const kl = new Date(new Date(f.datetime).getTime() + KL_OFFSET);
          if (kl.toISOString().slice(0, 10) === todayKL) {
            next[kl.getUTCHours()] = f.rainProbability;
          }
        }
        setRainByHour(next);
      } catch (e) {
        console.warn('Forecast load failed, keeping mock data', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lat, lon]);

  return null;
}