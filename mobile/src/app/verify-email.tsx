import { useState } from 'react';
import { ThemedText } from '@/components/themed-text';
import { Button, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';

export default function VerifyEmail() {
  const { user, checkVerification, resendVerification, logOut } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => { setBusy(true); try { await task(); } catch (e) { toast.fail(e); } finally { setBusy(false); } };
  return (
    <Screen top width={440}>
      <ThemedText type="subtitle" style={{ marginTop: 40 }}>Verify your email</ThemedText>
      <ThemedText themeColor="textSecondary" style={{ marginBottom: 24 }}>We sent a link to {user?.email}. Open it, then come back here. It may be in your spam folder.</ThemedText>
      <Button title="I have verified it" busy={busy} onPress={() => run(async () => { if (!(await checkVerification())) throw new Error('Not verified yet. Please open the link in the email.'); })} />
      <Button title="Send the email again" kind="secondary" disabled={busy} style={{ marginTop: 12 }} onPress={() => run(async () => { await resendVerification(); toast.show('Email sent.'); })} />
      <Button title="Sign out" kind="secondary" style={{ marginTop: 12 }} onPress={logOut} />
    </Screen>
  );
}
