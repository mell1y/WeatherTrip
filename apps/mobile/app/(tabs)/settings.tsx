// app/(tabs)/settings.tsx
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { AccountSection } from '../../components/AccountSection';
import { WeatherAlertsToggle } from '../../components/WeatherAlertsToggle';
import { usePreferences } from '../../contexts/PreferencesContext';
import type { Interest, Setting } from '../../types';

const ALL_INTERESTS: Interest[] = ['shopping', 'beach', 'culture', 'nature'];
const SETTINGS: { value: Setting; label: string }[] = [
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'indoor', label: 'Indoor' },
];

function SectionTitle({ children }: { children: string }) {
  return (
    <Text className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wide text-muted dark:text-muted-dark">
      {children}
    </Text>
  );
}

export default function SettingsScreen() {
  const { setting, interests, setSetting, toggleInterest, isLoading } = usePreferences();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-screen dark:bg-screen-dark">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-screen dark:bg-screen-dark"
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
    >
      <Text className="text-[22px] font-bold text-ink dark:text-ink-dark">Settings</Text>

      <SectionTitle>Account</SectionTitle>
      <AccountSection />

      <SectionTitle>Preferred setting</SectionTitle>
      <View className="flex-row gap-2">
        {SETTINGS.map((s) => {
          const active = setting === s.value;
          return (
            <Pressable
              key={s.value}
              onPress={() => setSetting(s.value)}
              className={`rounded-full px-5 py-2 ${
                active ? 'bg-brand' : 'bg-surface dark:bg-surface-dark'
              }`}
            >
              <Text
                className={
                  active ? 'font-semibold text-white' : 'text-muted dark:text-muted-dark'
                }
              >
                {s.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <SectionTitle>Interests</SectionTitle>
      <View className="overflow-hidden rounded-lg border border-line bg-surface dark:border-line-dark dark:bg-surface-dark">
        {ALL_INTERESTS.map((interest, i) => (
          <View
            key={interest}
            className={`flex-row items-center justify-between px-3 py-2.5 ${
              i > 0 ? 'border-t border-line dark:border-line-dark' : ''
            }`}
          >
            <Text className="text-base capitalize text-ink dark:text-ink-dark">
              {interest}
            </Text>
            <Switch
              value={interests.includes(interest)}
              onValueChange={() => toggleInterest(interest)}
              trackColor={{ true: '#0ea5e9' }}
            />
          </View>
        ))}
      </View>

      <SectionTitle>Notifications</SectionTitle>
      <WeatherAlertsToggle />
    </ScrollView>
  );
}