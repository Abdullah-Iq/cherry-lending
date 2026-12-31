import { Link } from 'expo-router';
import { useState } from 'react';
import { ThemedText } from '@/components/themed-text';
import { Button, Field, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';

export default function Login() {
  const { signIn, google } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => { setBusy(true); try { await task(); } catch (e) { toast.fail(e); } finally { setBusy(false); } };
  const submit = () => { if (email.trim() && password) run(() => signIn(email.trim(), password)); else toast.fail(new Error('Enter your email and password.')); };
  return (
    <Screen top width={440}>
      <ThemedText style={{ fontSize: 44, lineHeight: 60, marginTop: 32 }}>🍒</ThemedText>
      <ThemedText type="subtitle">Welcome to Cherry</ThemedText>
      <ThemedText themeColor="textSecondary" style={{ marginBottom: 24 }}>Lend the books you have finished. Borrow the ones you need.</ThemedText>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" onSubmitEditing={submit} />
      <Button title="Sign in" onPress={submit} busy={busy} />
      <Link href="/forgot-password" style={{ alignSelf: 'center', padding: 12 }}><ThemedText themeColor="primary">Forgot your password?</ThemedText></Link>
      <Button title="Continue with Google" kind="secondary" icon="logo-google" onPress={() => run(google)} disabled={busy} />
      <Link href="/register" style={{ alignSelf: 'center', padding: 16 }}><ThemedText>New here? <ThemedText themeColor="primary">Create an account</ThemedText></ThemedText></Link>
    </Screen>
  );
}
