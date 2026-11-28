// app/_layout.tsx
import { Stack } from 'expo-router';
import '../global.css';
import { LoadingScreen } from '../components/LoadingScreen';
import { PreferencesProvider, usePreferences } from '../contexts/PreferencesContext';
import { SavedProvider, useSaved } from '../contexts/SavedContext';

function RootNavigator() {
  const prefs = usePreferences();
  const saved = useSaved();

  if (prefs.isLoading || saved.isLoading) return <LoadingScreen />;

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <PreferencesProvider>
      <SavedProvider>
        <RootNavigator />
      </SavedProvider>
    </PreferencesProvider>
  );
}