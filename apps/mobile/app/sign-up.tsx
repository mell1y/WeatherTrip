import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setMessage(await signUp(email.trim(), password));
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
      <Text className="mb-6 font-serif text-[28px] text-ink dark:text-ink-dark">Sign up</Text>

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

      <Pressable disabled={busy} onPress={submit} className="items-center rounded-lg bg-brand py-3">
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="font-semibold text-white">Create an account</Text>
        )}
      </Pressable>

      <Pressable onPress={() => router.back()} className="mt-8 items-center py-2">
        <Text className="text-muted dark:text-muted-dark">Back</Text>
      </Pressable>
    </ScrollView>
  );
}