import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

const STORAGE_KEY = '@weather-trip/alerts';
const TIME_KEY = '@weather-trip/alerts-time';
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
  reminderHour: number;
  reminderMinute: number;
  setEnabled: (on: boolean) => Promise<void>;
  setReminderTime: (hour: number, minute: number) => Promise<void>;
}

const AlertsContext = createContext<AlertsContextValue | undefined>(undefined);

async function scheduleDailyReminder(hour: number, minute: number) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Plan your Johor day',
      body: 'Check today’s forecast before you head out.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: CHANNEL_ID,
    },
  });
}

// Best effort: returns null in Expo Go or without an EAS project id
async function getPushToken(): Promise<string | null> {
  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return null;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch {
    return null;
  }
}

export function AlertsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [enabled, setEnabledState] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [reminderHour, setReminderHour] = useState(7);
  const [reminderMinute, setReminderMinute] = useState(30);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const { status } = await Notifications.getPermissionsAsync();
        // Only treat as on if the OS permission is still granted
        setEnabledState(raw === 'true' && status === 'granted');

        const t = await AsyncStorage.getItem(TIME_KEY);
        if (t) {
          const [h, m] = t.split(':').map(Number);
          if (h >= 0 && h < 24 && m >= 0 && m < 60) {
            setReminderHour(h);
            setReminderMinute(m);
          }
        }
      } catch (e) {
        console.warn('Failed to load alerts setting', e);
      }
    })();
  }, []);

  // Mirror the setting to Supabase for signed-in users
  const syncRemote = async (on: boolean) => {
    if (!supabase || !userId) return;
    try {
      const row: Record<string, unknown> = {
        user_id: userId,
        enabled: on,
        updated_at: new Date().toISOString(),
      };
      if (on) {
        const token = await getPushToken();
        if (token) row.expo_push_token = token;
      }
      const { error } = await supabase
        .from('notification_settings')
        .upsert(row, { onConflict: 'user_id' });
      if (error) throw error;
    } catch (e) {
      console.warn('Alerts sync failed (kept locally)', e);
    }
  };

  const setEnabled = async (on: boolean) => {
    try {
      if (!on) {
        try {
          await Notifications.cancelAllScheduledNotificationsAsync();
        } catch (e) {
          console.warn('Cancel notifications failed (Expo Go?)', e);
        }
        await AsyncStorage.setItem(STORAGE_KEY, 'false');
        setEnabledState(false);
        void syncRemote(false);
        return;
      }

      // Notification channel: Android only, and it breaks in Expo Go
      if (Platform.OS === 'android') {
        try {
          await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
            name: 'Weather alerts',
            importance: Notifications.AndroidImportance.DEFAULT,
          });
        } catch (e) {
          console.warn('Notification channel failed (Expo Go?)', e);
        }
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
      try {
        await scheduleDailyReminder(reminderHour, reminderMinute);
      } catch (e) {
        console.warn('Scheduling failed (Expo Go?)', e);
      }
      await AsyncStorage.setItem(STORAGE_KEY, 'true');
      setEnabledState(true);
      void syncRemote(true);
    } catch (e: any) {
      console.warn('Failed to change alerts', e);
      setEnabledState(false);
    }
  };

  const setReminderTime = async (hour: number, minute: number) => {
    setReminderHour(hour);
    setReminderMinute(minute);
    await AsyncStorage.setItem(TIME_KEY, `${hour}:${minute}`).catch(() => {});
    if (enabled) {
      try {
        await scheduleDailyReminder(hour, minute);
      } catch (e) {
        console.warn('Rescheduling failed (Expo Go?)', e);
      }
    }
  };

  return (
    <AlertsContext.Provider
      value={{ enabled, blocked, reminderHour, reminderMinute, setEnabled, setReminderTime }}
    >
      {children}
    </AlertsContext.Provider>
  );
}

export function useAlerts() {
  const ctx = useContext(AlertsContext);
  if (!ctx) throw new Error('useAlerts must be used within AlertsProvider');
  return ctx;
}