import { Linking, Pressable, Switch, Text, View } from 'react-native';
import { useAlerts } from '../contexts/AlertsContext';

export function WeatherAlertsToggle() {
  const { enabled, blocked, setEnabled } = useAlerts();

  return (
    <View className="rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark">
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-base font-semibold text-ink dark:text-ink-dark">
            Weather alerts
          </Text>
          <Text className="mt-0.5 text-xs text-muted dark:text-muted-dark">
            A daily 7:30 AM reminder to check the forecast for your plan.
          </Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={setEnabled}
          trackColor={{ true: '#D97706' }}
          thumbColor="#F5F5F4"
        />
      </View>

      {blocked && (
        <Pressable onPress={() => Linking.openSettings()} className="mt-2">
          <Text className="text-xs text-amber-600">
            Notifications are blocked. <Text className="text-brand">Open system settings</Text>
          </Text>
        </Pressable>
      )}
    </View>
  );
}