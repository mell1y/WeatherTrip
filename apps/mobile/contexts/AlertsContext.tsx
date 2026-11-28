import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

const STORAGE_KEY = '@weather-trip/alerts';
const CHANNEL_ID = 'default';

// Show notifications even while the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

interface AlertsContextValue {
  enabled: boolean;
  blocked: boolean; // user denied permission, must use system settings
  setEnabled: (on: boolean) => Promise<void>;
}

const AlertsContext = createContext<AlertsContextValue | undefined>(undefined);

async function scheduleDailyReminder() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Plan your Johor day',
      body: 'Check today’s forecast before you head out.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 7,
      minute: 30,
      channelId: CHANNEL_ID,
    },
  });
}

export function AlertsProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const { status } = await Notifications.getPermissionsAsync();
        // Only treat as on if the OS permission is still granted
        setEnabled(raw === 'true' && status === 'granted');
      } catch (e) {
        console.warn('Failed to load alerts setting', e);
      }
    })();
  }, []);

  const setEnabled = async (on: boolean) => {
    try {
      if (!on) {
        await Notifications.cancelAllScheduledNotificationsAsync();
        await AsyncStorage.setItem(STORAGE_KEY, 'false');
        setEnabledState(false);
        return;
      }

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Weather alerts',
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }

      let { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') {
        ({ status } = await Notifications.requestPermissionsAsync());
      }
      if (status !== 'granted') {
        setBlocked(true);
        setEnabledState(false);
        return;
      }

      setBlocked(false);
      await scheduleDailyReminder();
      await AsyncStorage.setItem(STORAGE_KEY, 'true');
      setEnabledState(true);
    } catch (e) {
      console.warn('Failed to change alerts', e);
      setEnabledState(false);
    }
  };

  return (
    <AlertsContext.Provider value={{ enabled, blocked, setEnabled }}>
      {children}
    </AlertsContext.Provider>
  );
}

export function useAlerts() {
  const ctx = useContext(AlertsContext);
  if (!ctx) throw new Error('useAlerts must be used within AlertsProvider');
  return ctx;
}