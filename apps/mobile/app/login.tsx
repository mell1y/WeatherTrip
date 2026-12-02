import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

export default function LandingScreen() {
  const router = useRouter();
  const { session, continueAsGuest, continueAsSession } = useAuth();

  return (
    <View className="flex-1 justify-center bg-screen p-6 dark:bg-screen-dark">
      <Text className="font-serif text-[32px] text-ink dark:text-ink-dark">WeatherTrip</Text>
      <Text className="mb-8 mt-1 text-base text-muted dark:text-muted-dark">
        Plan your Johor days around the weather.
      </Text>

      {session && (
        <Pressable onPress={continueAsSession} className="mb-3 items-center rounded-lg bg-brand py-3">
          <Text className="font-semibold text-white">Continue as {session.user.email}</Text>
        </Pressable>
      )}

      <Pressable
        onPress={() => router.push('/sign-in' as never)}
        className="items-center rounded-lg bg-brand py-3"
      >
        <Text className="font-semibold text-white">Login</Text>
      </Pressable>

      <Pressable
        onPress={() => router.push('/sign-up' as never)}
        className="mt-3 items-center rounded-lg border border-brand py-3"
      >
        <Text className="font-semibold text-brand">Sign up</Text>
      </Pressable>

      <Pressable onPress={continueAsGuest} className="mt-8 items-center py-2">
        <Text className="text-muted dark:text-muted-dark">Continue without an account</Text>
      </Pressable>
    </View>
  );
}