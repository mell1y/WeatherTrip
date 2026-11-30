import * as Location from 'expo-location';
import { createContext, ReactNode, useContext, useState } from 'react';

export type Coords = { latitude: number; longitude: number };

type LocationCtx = {
  coords: Coords | null;
  denied: boolean;
  loading: boolean;
  requestLocation: () => Promise<void>;
};

const Ctx = createContext<LocationCtx | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(false);

  const requestLocation = async () => {
    setLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setDenied(true);
        return;
      }
      setDenied(false);
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
    } catch {
      setDenied(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Ctx.Provider value={{ coords, denied, loading, requestLocation }}>
      {children}
    </Ctx.Provider>
  );
}

export function useLocation() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLocation must be used inside LocationProvider');
  return c;
}