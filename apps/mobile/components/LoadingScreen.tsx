// components/LoadingScreen.tsx
import { ActivityIndicator, Text, View } from 'react-native';

export function LoadingScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-screen dark:bg-screen-dark">
      <Text className="text-3xl font-bold text-brand">WeatherTrip</Text>
      <Text className="mb-6 mt-1 text-sm text-muted dark:text-muted-dark">
        Checking the skies over Johor…
      </Text>
      <ActivityIndicator />
    </View>
  );
}