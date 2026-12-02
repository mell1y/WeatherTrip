// app/_layout.tsx
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import { Lora_700Bold } from '@expo-google-fonts/lora';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import '../global.css';
import AttractionsLoader from '../components/AttractionsLoader';
import { GrainOverlay } from '../components/GrainOverlay';
import { LoadingScreen } from '../components/LoadingScreen';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { PreferencesProvider, usePreferences } from '../contexts/PreferencesContext';
import { SavedProvider, useSaved } from '../contexts/SavedContext';
import { useAttractionsReady } from '../utils/attractionsStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SettingsProvider } from '../contexts/SettingsContext';

function RootNavigator() {
  const insets = useSafeAreaInsets();
  const prefs = usePreferences();
  const saved = useSaved();
  const { gateCleared, loading, available } = useAuth();
  const attractionsReady = useAttractionsReady();
  const [fontsLoaded] = useFonts({ Lora_700Bold, JetBrainsMono_400Regular });
  const segments = useSegments();
  const router = useRouter();

  const stillLoading =
    prefs.isLoading || saved.isLoading || loading || !attractionsReady || !fontsLoaded;

  const needsLogin = available && !gateCleared;
  const onLogin = ['login', 'sign-in', 'sign-up'].includes((segments as string[])[0]);

  useEffect(() => {
    if (loading || stillLoading) return;
    if (needsLogin && !onLogin) router.replace('/login' as never);
    else if (!needsLogin && onLogin) router.replace('/' as never);
  }, [loading, stillLoading, needsLogin, onLogin, router]);

  // The navigator mounts only once fonts are ready, so Android never measures
  // mono text with the fallback font (which clipped tags, prices and chips).
  // The loading screen sits on top until everything has loaded.
  return (
    <>
      {fontsLoaded && (
        <View style={{ flex: 1, paddingTop: insets.top + 8 }}>
          <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="login" options={{ headerShown: false }} />
            <Stack.Screen name="sign-in" options={{ headerShown: false }} />
            <Stack.Screen name="sign-up" options={{ headerShown: false }} />
          </Stack>
        </View>
      )}
      {stillLoading && (
        <View style={StyleSheet.absoluteFill}>
          <LoadingScreen />
        </View>
      )}
    </>
  );
}

export default function RootLayout() {
  return (
    <SettingsProvider>
      <PreferencesProvider>
        <AuthProvider>
          <SavedProvider>
            <AttractionsLoader />
            <View style={{ flex: 1 }}>
              <RootNavigator />
              <GrainOverlay />
            </View>
          </SavedProvider>
        </AuthProvider>
      </PreferencesProvider>
    </SettingsProvider>
  );
}