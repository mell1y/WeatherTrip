// app/(tabs)/_layout.tsx
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import AttractionsLoader from '../../components/AttractionsLoader';
import ForecastLoader from '../../components/ForecastLoader';
import { AlertsProvider } from '../../contexts/AlertsContext';
import { AuthProvider } from '../../contexts/AuthContext';
import { LocationProvider } from '../../contexts/LocationContext';
import { PlanProvider } from '../../contexts/PlanContext';
import { PreferencesProvider } from '../../contexts/PreferencesContext';

export default function TabLayout() {
  return (
    <PreferencesProvider>
      <AuthProvider>
        <LocationProvider>
          <ForecastLoader />
          <AttractionsLoader />
          <PlanProvider>
            <AlertsProvider>
              <Tabs screenOptions={{ tabBarActiveTintColor: '#0ea5e9' }}>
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
      </AuthProvider>
    </PreferencesProvider>
  );
}