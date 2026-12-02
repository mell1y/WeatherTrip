import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'nativewind';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';

const KEY = '@weather-trip/settings';

export type ThemeMode = 'system' | 'light' | 'dark';

interface Stored {
  theme: ThemeMode;
  homeDistrict: string | null;
}

interface SettingsValue extends Stored {
  isLoading: boolean;
  setTheme: (t: ThemeMode) => void;
  setHomeDistrict: (d: string | null) => void;
}

const SettingsContext = createContext<SettingsValue | undefined>(undefined);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { setColorScheme } = useColorScheme();
  const [theme, setTheme] = useState<ThemeMode>('system');
  const [homeDistrict, setHomeDistrict] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const s = JSON.parse(raw) as Partial<Stored>;
          if (s.theme === 'light' || s.theme === 'dark' || s.theme === 'system') setTheme(s.theme);
          if (typeof s.homeDistrict === 'string') setHomeDistrict(s.homeDistrict);
        }
      } catch (e) {
        console.warn('Failed to load settings', e);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // Apply the theme once loaded and whenever it changes
  useEffect(() => {
    if (!isLoading) setColorScheme(theme);
  }, [theme, isLoading, setColorScheme]);

  useEffect(() => {
    if (isLoading) return;
    AsyncStorage.setItem(KEY, JSON.stringify({ theme, homeDistrict })).catch((e) =>
      console.warn('Failed to save settings', e)
    );
  }, [theme, homeDistrict, isLoading]);

  return (
    <SettingsContext.Provider
      value={{ theme, homeDistrict, isLoading, setTheme, setHomeDistrict }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}