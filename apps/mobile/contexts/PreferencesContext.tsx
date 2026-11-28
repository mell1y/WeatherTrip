// contexts/PreferencesContext.tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    createContext,
    ReactNode,
    useContext,
    useEffect,
    useState,
} from 'react';
import type { Interest, Setting } from '../types';
const STORAGE_KEY = '@weather-trip/preferences';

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

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [setting, setSettingState] = useState<Setting>(
    DEFAULT_PREFERENCES.setting
  );
  const [interests, setInterestsState] = useState<Interest[]>(
    DEFAULT_PREFERENCES.interests
  );
  const [isLoading, setIsLoading] = useState(true);

  // Hydrate from AsyncStorage once, on mount
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const stored: Partial<Preferences> = JSON.parse(raw);
          if (stored.setting) setSettingState(stored.setting);
          if (Array.isArray(stored.interests))
            setInterestsState(stored.interests);
        }
      } catch (e) {
        console.warn('Failed to load preferences', e);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // Write-through on every change (skip the initial hydration write)
  useEffect(() => {
    if (isLoading) return;
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ setting, interests })
    ).catch((e) => console.warn('Failed to save preferences', e));
  }, [setting, interests, isLoading]);

  function setSetting(next: Setting) {
    setSettingState(next);
  }

  function toggleInterest(interest: Interest) {
    setInterestsState((prev) =>
      prev.includes(interest)
        ? prev.filter((i) => i !== interest)
        : [...prev, interest]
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