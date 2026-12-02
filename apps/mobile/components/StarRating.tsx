import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

interface Props {
  value: number;
  onChange: (n: number) => void;
  size?: number;
}

export function StarRating({ value, onChange, size = 24 }: Props) {
  return (
    <View className="flex-row items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={6}>
          <Ionicons name={value >= n ? 'star' : 'star-outline'} size={size} color="#D97706" />
        </Pressable>
      ))}
    </View>
  );
}