// app/(tabs)/_layout.tsx
import { Tabs } from 'expo-router';
import { PreferencesProvider } from '../../contexts/PreferencesContext';

export default function TabLayout() {
  return (
    <PreferencesProvider>
      <Tabs>
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
        <Tabs.Screen name="planner" options={{ title: 'Planner' }} />
        <Tabs.Screen name="saved" options={{ title: 'Saved' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </PreferencesProvider>
  );
}