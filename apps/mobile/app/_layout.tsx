// app/_layout.tsx
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import '../global.css';
import AttractionsLoader from '../components/AttractionsLoader';
import { LoadingScreen } from '../components/LoadingScreen';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { PreferencesProvider, usePreferences } from '../contexts/PreferencesContext';
import { SavedProvider, useSaved } from '../contexts/SavedContext';
import { useAttractionsReady } from '../utils/attractionsStore';

function RootNavigator() {
  const prefs = usePreferences();
  const saved = useSaved();
  const { session, guest, loading, available } = useAuth();
  const attractionsReady = useAttractionsReady();
  const segments = useSegments();
  const router = useRouter();

  const needsLogin = available && !session && !guest;
  const onLogin = segments[0] === 'login';

  useEffect(() => {
    if (loading) return;
    if (needsLogin && !onLogin) router.replace('/login');
    else if (!needsLogin && onLogin) router.replace('/');
  }, [loading, needsLogin, onLogin, router]);

  if (prefs.isLoading || saved.isLoading || loading || !attractionsReady) {
    return <LoadingScreen />;
  }

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <PreferencesProvider>
      <AuthProvider>
        <SavedProvider>
          <AttractionsLoader />
          <RootNavigator />
        </SavedProvider>
      </AuthProvider>
    </PreferencesProvider>
  );
}