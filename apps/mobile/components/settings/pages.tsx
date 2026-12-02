import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useState } from 'react';
import { Alert, Linking, Pressable, Switch, Text, TextInput, View } from 'react-native';
import { useAlerts } from '../../contexts/AlertsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLocation } from '../../contexts/LocationContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import { useSaved } from '../../contexts/SavedContext';
import { ThemeMode, useSettings } from '../../contexts/SettingsContext';
import { supabase } from '../../lib/supabase';
import type { Interest, Setting } from '../../types';
import { DISTRICTS } from '../../utils/geo';
import { AccountSection } from '../AccountSection';
import { Chip, Group, Row, SectionTitle } from './ui';

// Put your real feedback address here
const FEEDBACK_EMAIL = 'you@example.com';
const HINT_KEY = 'hint_tap_for_details_dismissed';

const pad = (n: number) => String(n).padStart(2, '0');
const fmtTime = (h: number, m: number) => `${pad(h)}:${pad(m)}`;

const confirm = (title: string, message: string, onYes: () => void) =>
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', style: 'destructive', onPress: onYes },
  ]);

/* ---------------- Account ---------------- */

function ChangeField({
  icon,
  title,
  placeholder,
  secure,
  doneMessage,
  onSubmit,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  placeholder: string;
  secure?: boolean;
  doneMessage: string;
  onSubmit: (value: string) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);

  const submit = async () => {
    if (!value.trim()) return;
    setBusy(true);
    const err = await onSubmit(value.trim());
    setBusy(false);
    if (err) {
      setMsg({ text: err, error: true });
    } else {
      setMsg({ text: doneMessage, error: false });
      setValue('');
      setOpen(false);
    }
  };

  return (
    <View>
      <Row
        icon={icon}
        title={title}
        subtitle={!open && msg && !msg.error ? msg.text : undefined}
        onPress={() => setOpen((v) => !v)}
        right={<Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color="#9ca3af" />}
      />
      {open && (
        <View className="px-3 pb-3">
          <TextInput
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            placeholderTextColor="#9ca3af"
            secureTextEntry={secure}
            autoCapitalize="none"
            keyboardType={secure ? 'default' : 'email-address'}
            className="rounded-lg border border-line bg-screen px-3 py-2 text-ink dark:border-line-dark dark:bg-screen-dark dark:text-ink-dark"
          />
          {msg?.error && <Text className="mt-1 text-xs text-red-500">{msg.text}</Text>}
          <Pressable
            onPress={submit}
            disabled={busy}
            className="mt-2 items-center rounded-lg bg-brand py-2.5"
          >
            <Text className="text-white">{busy ? 'Saving…' : 'Save'}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

export function AccountPage() {
  const { session } = useAuth();
  return (
    <>
      <AccountSection />
      {session && supabase && (
        <>
          <SectionTitle>Security</SectionTitle>
          <Group>
            <ChangeField
              icon="mail-outline"
              title="Change email"
              placeholder="New email address"
              doneMessage="Check both inboxes to confirm the change."
              onSubmit={async (email) => {
                const { error } = await supabase!.auth.updateUser({ email });
                return error ? error.message : null;
              }}
            />
            <ChangeField
              icon="key-outline"
              title="Change password"
              placeholder="New password (6+ characters)"
              secure
              doneMessage="Password updated."
              onSubmit={async (password) => {
                if (password.length < 6) return 'Use at least 6 characters.';
                const { error } = await supabase!.auth.updateUser({ password });
                return error ? error.message : null;
              }}
            />
          </Group>
        </>
      )}
    </>
  );
}

/* ---------------- Appearance ---------------- */

const THEMES: { value: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'system', label: 'Follow system', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
];

export function AppearancePage() {
  const { theme, setTheme } = useSettings();
  return (
    <>
      <SectionTitle>Theme</SectionTitle>
      <Group>
        {THEMES.map((t) => (
          <Row
            key={t.value}
            icon={t.icon}
            title={t.label}
            onPress={() => setTheme(t.value)}
            right={theme === t.value ? <Ionicons name="checkmark" size={20} color="#D97706" /> : undefined}
          />
        ))}
      </Group>
    </>
  );
}

/* ---------------- Notifications ---------------- */

const REMINDER_TIMES = [
  { h: 6, m: 30 },
  { h: 7, m: 30 },
  { h: 8, m: 30 },
  { h: 9, m: 0 },
  { h: 18, m: 0 },
];

export function NotificationsPage() {
  const { enabled, blocked, setEnabled, reminderHour, reminderMinute, setReminderTime } =
    useAlerts();
  return (
    <>
      <Group>
        <Row
          icon="notifications-outline"
          title="Weather alerts"
          subtitle={`A daily reminder at ${fmtTime(reminderHour, reminderMinute)} to check the forecast for your plan.`}
          right={
            <Switch
              value={enabled}
              onValueChange={(v) => void setEnabled(v)}
              trackColor={{ true: '#D97706' }}
              thumbColor="#F5F5F4"
            />
          }
        />
        {blocked && (
          <Row
            icon="warning-outline"
            title="Notifications are blocked"
            subtitle="Allow them for this app in your phone settings."
            onPress={() => Linking.openSettings()}
            chevron
            danger
          />
        )}
      </Group>

      <SectionTitle>Reminder time</SectionTitle>
      <View className="flex-row flex-wrap gap-2">
        {REMINDER_TIMES.map((t) => (
          <Chip
            key={fmtTime(t.h, t.m)}
            label={fmtTime(t.h, t.m)}
            active={reminderHour === t.h && reminderMinute === t.m}
            onPress={() => void setReminderTime(t.h, t.m)}
          />
        ))}
      </View>
    </>
  );
}

/* ---------------- Location ---------------- */

export function LocationPage() {
  const { coords, denied, loading, requestLocation, clearLocation } = useLocation();
  const { homeDistrict, setHomeDistrict } = useSettings();
  return (
    <>
      <Group>
        <Row
          icon="location-outline"
          title="Use my location"
          subtitle={coords ? 'On · sorting by distance from you' : denied ? 'Blocked by the phone' : 'Off'}
          right={
            <Switch
              value={!!coords}
              disabled={loading}
              onValueChange={(v) => (v ? requestLocation() : clearLocation())}
              trackColor={{ true: '#D97706' }}
              thumbColor="#F5F5F4"
            />
          }
        />
        {denied && !coords && (
          <Row
            icon="settings-outline"
            title="Open phone settings"
            subtitle="Allow location for this app, then come back."
            onPress={() => Linking.openSettings()}
            chevron
          />
        )}
      </Group>

      <SectionTitle>Home district</SectionTitle>
      <Text className="mb-2 text-xs text-muted dark:text-muted-dark">
        Used to sort Explore by distance when GPS is off.
      </Text>
      <View className="flex-row flex-wrap gap-2">
        <Chip label="None" active={homeDistrict === null} onPress={() => setHomeDistrict(null)} />
        {DISTRICTS.map((d) => (
          <Chip
            key={d.name}
            label={d.name}
            active={homeDistrict === d.name}
            onPress={() => setHomeDistrict(d.name)}
          />
        ))}
      </View>
    </>
  );
}

/* ---------------- Planner preferences ---------------- */

const ALL_INTERESTS: Interest[] = ['shopping', 'beach', 'culture', 'nature'];
const SETTINGS: { value: Setting; label: string }[] = [
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'indoor', label: 'Indoor' },
];

export function PlannerPage() {
  const { setting, interests, setSetting, toggleInterest } = usePreferences();
  return (
    <>
      <SectionTitle>Preferred setting</SectionTitle>
      <View className="flex-row gap-2">
        {SETTINGS.map((s) => (
          <Chip key={s.value} label={s.label} active={setting === s.value} onPress={() => setSetting(s.value)} />
        ))}
      </View>

      <SectionTitle>Interests</SectionTitle>
      <Group>
        {ALL_INTERESTS.map((interest) => (
          <View key={interest} className="flex-row items-center justify-between px-3 py-2.5">
            <Text className="text-base capitalize text-ink dark:text-ink-dark">{interest}</Text>
            <Switch
              value={interests.includes(interest)}
              onValueChange={() => toggleInterest(interest)}
              trackColor={{ true: '#D97706' }}
              thumbColor="#F5F5F4"
            />
          </View>
        ))}
      </Group>
    </>
  );
}

/* ---------------- Data & storage ---------------- */

export function DataPage() {
  const { blacklistedIds, clearBlacklist, clearRatings } = useSaved();
  return (
    <>
      <Group>
        <Row
          icon="ban-outline"
          title="Clear blacklist"
          subtitle={`${blacklistedIds.length} hidden ${blacklistedIds.length === 1 ? 'place' : 'places'} will reappear in Explore.`}
          onPress={() =>
            confirm('Clear blacklist?', 'Blacklisted places will show up in Explore again.', clearBlacklist)
          }
        />
        <Row
          icon="star-outline"
          title="Clear my ratings"
          subtitle="Removes every star rating. Categories stay."
          onPress={() => confirm('Clear all ratings?', 'This cannot be undone.', clearRatings)}
        />
        <Row
          icon="refresh-outline"
          title="Show tips again"
          subtitle="The tip on Explore comes back next time you open the app."
          onPress={() => AsyncStorage.removeItem(HINT_KEY).catch(() => {})}
        />
      </Group>
    </>
  );
}

/* ---------------- About ---------------- */

export function AboutPage() {
  return (
    <Group>
      <Row
        icon="information-circle-outline"
        title="Version"
        subtitle={Constants.expoConfig?.version ?? 'dev'}
      />
      <Row
        icon="chatbubble-outline"
        title="Send feedback"
        subtitle={FEEDBACK_EMAIL}
        onPress={() => Linking.openURL(`mailto:${FEEDBACK_EMAIL}?subject=WeatherTrip%20feedback`)}
        chevron
      />
    </Group>
  );
}