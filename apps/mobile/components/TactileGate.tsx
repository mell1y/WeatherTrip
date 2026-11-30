import * as Haptics from 'expo-haptics';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const HOLD_MS = 800;

interface Props {
  label: string;
  hint?: string;
  onActivate: () => void;
  disabled?: boolean;
  danger?: boolean;
}

export function TactileGate({ label, hint, onActivate, disabled, danger }: Props) {
  const scale = useSharedValue(1);
  const progress = useSharedValue(0);

  const body = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const top = danger ? 'bg-red-600' : 'bg-brand';
  const edge = danger ? 'border-red-900' : 'border-amber-900';

  return (
    <View>
      <Pressable
        disabled={disabled}
        delayLongPress={HOLD_MS}
        onPressIn={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          scale.value = withSpring(0.95, { damping: 12, stiffness: 400 });
          progress.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 6, stiffness: 200 });
          progress.value = withTiming(0, { duration: 200 });
        }}
        onLongPress={() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onActivate();
        }}
      >
        <Animated.View
          style={body}
          className={`overflow-hidden rounded-lg border-b-4 ${top} ${edge} ${disabled ? 'opacity-50' : ''}`}
        >
          <Animated.View style={fill} className="absolute bottom-0 left-0 top-0 bg-black/20" />
          <Text className="py-3 text-center font-mono text-base uppercase tracking-widest text-white">
            {label}
          </Text>
        </Animated.View>
      </Pressable>
      {hint && (
        <Text className="mt-2 text-center font-mono text-xs text-muted dark:text-muted-dark">
          {hint}
        </Text>
      )}
    </View>
  );
}