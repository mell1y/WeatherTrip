import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput } from 'react-native';
import { TactileGate } from '../components/TactileGate';
import { useAuth } from '../contexts/AuthContext';

export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // On success the root layout sees the session and opens the app
  const submit = async () => {
    setBusy(true);
    setMessage(await signIn(email.trim(), password));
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
      <Text className="mb-6 font-serif text-[28px] text-ink dark:text-ink-dark">Login</Text>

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
        placeholder="Password"
        placeholderTextColor="#9ca3af"
        secureTextEntry
        className={input}
      />

      {message && <Text className="mb-3 text-sm text-amber-600">{message}</Text>}

      <TactileGate label="Sign in" hint="Hold to sign in" disabled={busy} onActivate={submit} />

      <Pressable onPress={() => router.back()} className="mt-8 items-center py-2">
        <Text className="text-muted dark:text-muted-dark">Back</Text>
      </Pressable>
    </ScrollView>
  );
}