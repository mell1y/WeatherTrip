import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { TactileGate } from './TactileGate';

export function AccountSection() {
  const { session, loading, available, signIn, signUp, signOut, deleteAccount } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!available) {
    return (
      <Text className="text-sm text-muted dark:text-muted-dark">
        Sign-in is unavailable (Supabase is not configured).
      </Text>
    );
  }
  if (loading) return <ActivityIndicator />;

  const confirmDelete = () =>
    Alert.alert(
      'Delete account?',
      'This permanently deletes your account and your saved places. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            const err = await deleteAccount();
            setBusy(false);
            if (err) Alert.alert('Could not delete account', err);
          },
        },
      ]
    );

  if (session) {
    return (
      <View className="rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark">
        <Text className="text-ink dark:text-ink-dark">Signed in as {session.user.email}</Text>
        <Pressable onPress={signOut} className="mt-3 rounded-lg bg-surface py-2 dark:bg-surface-dark">
          <Text className="text-center text-brand">Sign out</Text>
        </Pressable>
        <View className="mt-3">
          <TactileGate
            danger
            label={busy ? 'Deleting...' : 'Delete account'}
            hint="Hold to delete"
            disabled={busy}
            onActivate={confirmDelete}
          />
        </View>
      </View>
    );
  }

  const run = async (fn: typeof signIn) => {
    setBusy(true);
    setMessage(await fn(email.trim(), password));
    setBusy(false);
  };

  const input =
    'mb-2 rounded-lg border border-line bg-surface px-3 py-2 text-ink dark:border-line-dark dark:bg-surface-dark dark:text-ink-dark';

  return (
    <View>
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        placeholderTextColor="#9ca3af"
        autoCapitalize="none"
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
      {message && <Text className="mb-2 text-sm text-amber-600">{message}</Text>}
      <View className="flex-row gap-2">
        <Pressable disabled={busy} onPress={() => run(signIn)} className="flex-1 rounded-lg bg-brand py-2">
          <Text className="text-center text-white">{busy ? '...' : 'Sign in'}</Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={() => run(signUp)}
          className="flex-1 rounded-lg bg-surface py-2 dark:bg-surface-dark"
        >
          <Text className="text-center text-brand">Sign up</Text>
        </Pressable>
      </View>
    </View>
  );
}