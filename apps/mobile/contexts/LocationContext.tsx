import * as Location from 'expo-location';
import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';

export type Coords = { latitude: number; longitude: number };

type LocationCtx = {
  coords: Coords | null;
  denied: boolean;
  loading: boolean;
  requestLocation: () => Promise<void>;
  clearLocation: () => void;
};

const Ctx = createContext<LocationCtx | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(false);

  // Fetches a fresh position on every call, so tapping again refreshes it
  const requestLocation = useCallback(async () => {
    setLoading(true);
    try {
      if (!(await Location.hasServicesEnabledAsync())) {
        setDenied(true);
        return;
      }
      let { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        status = (await Location.requestForegroundPermissionsAsync()).status;
      }
      if (status !== 'granted') {
        setDenied(true);
        return;
      }
      setDenied(false);
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
    } catch {
      setDenied(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // Switch location off: forget the position so the app goes back to free browsing
  const clearLocation = useCallback(() => {
    setCoords(null);
    setDenied(false);
  }, []);

  const value = useMemo(
    () => ({ coords, denied, loading, requestLocation, clearLocation }),
    [coords, denied, loading, requestLocation, clearLocation]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocation() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLocation must be used inside LocationProvider');
  return c;
}