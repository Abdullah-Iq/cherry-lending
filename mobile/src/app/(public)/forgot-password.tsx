import { Link } from 'expo-router';
import { useState } from 'react';
import { ThemedText } from '@/components/themed-text';
import { Button, Field, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';

export default function ForgotPassword() {
  const { resetPassword } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const send = async () => {
    try { await resetPassword(email.trim()); setSent(true); }
    catch (e) {
      // Do not reveal whether an address has an account.
      if ((e as { code?: string }).code === 'auth/user-not-found') setSent(true); else toast.fail(e);
    }
  };
  return (
    <Screen top width={440}>
      <ThemedText type="subtitle" style={{ marginTop: 32 }}>Reset your password</ThemedText>
      <ThemedText themeColor="textSecondary" style={{ marginBottom: 24 }}>{sent ? 'If this address has an account, an email with a reset link is on its way. Check your spam folder too.' : 'We will email you a link to choose a new password.'}</ThemedText>
      {sent ? null : <><Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" /><Button title="Send reset link" onPress={send} disabled={!email.includes('@')} /></>}
      <Link href="/login" style={{ alignSelf: 'center', padding: 16 }}><ThemedText themeColor="primary">Back to sign in</ThemedText></Link>
    </Screen>
  );
}
