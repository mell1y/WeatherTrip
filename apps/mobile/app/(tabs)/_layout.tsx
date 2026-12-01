// app/(tabs)/_layout.tsx
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useColorScheme } from 'react-native';
import ForecastLoader from '../../components/ForecastLoader';
import { AlertsProvider } from '../../contexts/AlertsContext';
import { LocationProvider } from '../../contexts/LocationContext';
import { PlanProvider } from '../../contexts/PlanContext';

const PALETTE = {
  light: { bg: '#F5F5F4', bar: '#FBFAF7', ink: '#1C1917', muted: '#78716C', line: '#D6D3D1' },
  dark: { bg: '#1C1917', bar: '#1C1917', ink: '#F5F5F4', muted: '#A8A29E', line: '#44403C' },
};

export default function TabLayout() {
  const c = PALETTE[useColorScheme() === 'dark' ? 'dark' : 'light'];

  return (
    <LocationProvider>
      <ForecastLoader />
      <PlanProvider>
        <AlertsProvider>
          <Tabs
            screenOptions={{
              tabBarActiveTintColor: '#D97706',
              tabBarInactiveTintColor: c.muted,
              tabBarStyle: { backgroundColor: c.bar, borderTopColor: c.line },
              headerStyle: { backgroundColor: c.bg },
              headerTitleStyle: { color: c.ink },
              headerShadowVisible: false,
              headerShown: false,
            }}
          >
            <Tabs.Screen
              name="index"
              options={{
                title: 'Home',
                tabBarIcon: ({ color, size, focused }) => (
                  <Ionicons
                    name={focused ? 'home' : 'home-outline'}
                    size={size}
                    color={color as string}
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="explore"
              options={{
                title: 'Explore',
                tabBarIcon: ({ color, size, focused }) => (
                  <Ionicons
                    name={focused ? 'compass' : 'compass-outline'}
                    size={size}
                    color={color as string}
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="planner"
              options={{
                title: 'Planner',
                tabBarIcon: ({ color, size, focused }) => (
                  <Ionicons
                    name={focused ? 'calendar' : 'calendar-outline'}
                    size={size}
                    color={color as string}
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="trips"
              options={{
                title: 'Trips',
                tabBarIcon: ({ color, size, focused }) => (
                  <Ionicons
                    name={focused ? 'map' : 'map-outline'}
                    size={size}
                    color={color as string}
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="saved"
              options={{
                title: 'Saved',
                tabBarIcon: ({ color, size, focused }) => (
                  <Ionicons
                    name={focused ? 'bookmark' : 'bookmark-outline'}
                    size={size}
                    color={color as string}
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="settings"
              options={{
                title: 'Settings',
                tabBarIcon: ({ color, size, focused }) => (
                  <Ionicons
                    name={focused ? 'settings' : 'settings-outline'}
                    size={size}
                    color={color as string}
                  />
                ),
              }}
            />
          </Tabs>
        </AlertsProvider>
      </PlanProvider>
    </LocationProvider>
  );
}