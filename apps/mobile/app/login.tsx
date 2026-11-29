import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

export default function LoginScreen() {
  const { session, signIn, signUp, continueAsGuest, continueAsSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (fn: typeof signIn) => {
    setBusy(true);
    setMessage(await fn(email.trim(), password));
    setBusy(false);
  };

  const input =
    'mb-3 rounded-lg border border-line bg-surface px-3 py-3 text-ink dark:border-line-dark dark:bg-surface-dark dark:text-ink-dark';

  return (
    <ScrollView
      className="flex-1 bg-screen dark:bg-screen-dark"
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text className="text-[28px] font-bold text-ink dark:text-ink-dark">WeatherTrip</Text>
      <Text className="mb-6 mt-1 text-base text-muted dark:text-muted-dark">
        Sign in to sync your saved places and plan across devices.
      </Text>

      {session && (
        <Pressable onPress={continueAsSession} className="mb-4 items-center rounded-lg bg-brand py-3">
          <Text className="font-semibold text-white">Continue as {session.user.email}</Text>
        </Pressable>
      )}

      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        placeholderTextColor="#9ca3af"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        className={input}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="Password (min 6 characters)"
        placeholderTextColor="#9ca3af"
        secureTextEntry
        className={input}
      />

      {message && <Text className="mb-3 text-sm text-amber-600">{message}</Text>}

      <Pressable
        disabled={busy}
        onPress={() => run(signIn)}
        className={`items-center rounded-lg py-3 ${session ? 'bg-surface dark:bg-surface-dark' : 'bg-brand'}`}
      >
        {busy ? (
          <ActivityIndicator color="#0ea5e9" />
        ) : (
          <Text className={`font-semibold ${session ? 'text-brand' : 'text-white'}`}>
            {session ? 'Sign in as someone else' : 'Sign in'}
          </Text>
        )}
      </Pressable>

      <Pressable
        disabled={busy}
        onPress={() => run(signUp)}
        className="mt-2 items-center rounded-lg bg-surface py-3 dark:bg-surface-dark"
      >
        <Text className="font-semibold text-brand">Create account</Text>
      </Pressable>

      <Pressable onPress={continueAsGuest} className="mt-6 items-center py-2">
        <Text className="text-muted dark:text-muted-dark">Continue without an account</Text>
      </Pressable>
    </ScrollView>
  );
}