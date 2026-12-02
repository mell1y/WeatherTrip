// app/(tabs)/settings.tsx
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, BackHandler, ScrollView, Text, View } from 'react-native';
import {
  AboutPage,
  AccountPage,
  AppearancePage,
  DataPage,
  LocationPage,
  NotificationsPage,
  PlannerPage,
} from '../../components/settings/pages';
import { Group, PageHeader, Row } from '../../components/settings/ui';
import { useAlerts } from '../../contexts/AlertsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLocation } from '../../contexts/LocationContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import { useSaved } from '../../contexts/SavedContext';
import { useSettings } from '../../contexts/SettingsContext';

type PageKey = 'account' | 'appearance' | 'notifications' | 'location' | 'planner' | 'data' | 'about';

const PAGES: Record<PageKey, { title: string; Component: () => React.JSX.Element }> = {
  account: { title: 'Account', Component: AccountPage },
  appearance: { title: 'Appearance', Component: AppearancePage },
  notifications: { title: 'Notifications', Component: NotificationsPage },
  location: { title: 'Location', Component: LocationPage },
  planner: { title: 'Planner preferences', Component: PlannerPage },
  data: { title: 'Data & storage', Component: DataPage },
  about: { title: 'About', Component: AboutPage },
};

const THEME_LABEL = { system: 'Follow system', light: 'Light', dark: 'Dark' } as const;
const pad = (n: number) => String(n).padStart(2, '0');

export default function SettingsScreen() {
  const [page, setPage] = useState<PageKey | null>(null);
  const { session } = useAuth();
  const prefs = usePreferences();
  const { theme, homeDistrict } = useSettings();
  const { enabled, reminderHour, reminderMinute } = useAlerts();
  const { coords, denied } = useLocation();
  const { blacklistedIds } = useSaved();

  // Phone back button goes to the Settings list, but only while this tab is focused
  useFocusEffect(
    useCallback(() => {
      if (!page) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setPage(null);
        return true;
      });
      return () => sub.remove();
    }, [page])
  );

  if (prefs.isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-screen dark:bg-screen-dark">
        <ActivityIndicator />
      </View>
    );
  }

  const current = page ? PAGES[page] : null;

  return (
    <ScrollView
      className="flex-1 bg-screen dark:bg-screen-dark"
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
    >
      {current ? (
        <>
          <PageHeader title={current.title} onBack={() => setPage(null)} />
          <current.Component />
        </>
      ) : (
        <>
          <View style={{ height: 52, justifyContent: 'center' }} className="mr-14">
            <Text className="font-serif text-[24px] text-ink dark:text-ink-dark">Settings</Text>
          </View>

          <Group>
            <Row
              icon="person-circle-outline"
              title="Account"
              subtitle={session?.user.email ?? 'Not signed in'}
              onPress={() => setPage('account')}
              chevron
            />
            <Row
              icon="color-palette-outline"
              title="Appearance"
              subtitle={THEME_LABEL[theme]}
              onPress={() => setPage('appearance')}
              chevron
            />
            <Row
              icon="notifications-outline"
              title="Notifications"
              subtitle={enabled ? `On · daily at ${pad(reminderHour)}:${pad(reminderMinute)}` : 'Off'}
              onPress={() => setPage('notifications')}
              chevron
            />
            <Row
              icon="location-outline"
              title="Location"
              subtitle={`${coords ? 'GPS on' : denied ? 'GPS blocked' : 'GPS off'} · ${homeDistrict ?? 'no home district'}`}
              onPress={() => setPage('location')}
              chevron
            />
          </Group>

          <View className="mt-4">
            <Group>
              <Row
                icon="map-outline"
                title="Planner preferences"
                subtitle={`${prefs.setting} · ${prefs.interests.length} ${prefs.interests.length === 1 ? 'interest' : 'interests'}`}
                onPress={() => setPage('planner')}
                chevron
              />
              <Row
                icon="server-outline"
                title="Data & storage"
                subtitle={`${blacklistedIds.length} blacklisted`}
                onPress={() => setPage('data')}
                chevron
              />
              <Row
                icon="information-circle-outline"
                title="About"
                onPress={() => setPage('about')}
                chevron
              />
            </Group>
          </View>
        </>
      )}
    </ScrollView>
  );
}