import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

export function LoadingScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-screen dark:bg-screen-dark">
      <Ionicons name="hourglass-outline" size={64} color="#D97706" />
      <Text className="mt-4 font-mono text-sm uppercase tracking-widest text-muted dark:text-muted-dark">
        Loading...
      </Text>
    </View>
  );
}