import { isValidPhoneNumber } from 'libphonenumber-js';
import { Link } from 'expo-router';
import { useState } from 'react';
import { PhoneField } from '@/components/phone-field';
import { ThemedText } from '@/components/themed-text';
import { Button, Field, Screen } from '@/components/ui';
import { useAuth, type Registration } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';

type Form = Registration & { repeat: string };
function check(f: Form) {
  const errors: Partial<Record<keyof Form, string>> = {};
  if (f.displayName.trim().length < 2) errors.displayName = 'Enter your name.';
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) errors.email = 'Enter a valid email address.';
  if (!isValidPhoneNumber(f.phone)) errors.phone = 'Enter a valid phone number.';
  if (f.city.trim().length < 2) errors.city = 'Enter your city.';
  if (f.password.length < 8 || !/\d/.test(f.password) || !/[a-z]/i.test(f.password)) errors.password = 'Use at least 8 characters with letters and numbers.';
  if (f.repeat !== f.password) errors.repeat = 'The passwords do not match.';
  return errors;
}
export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState<Form>({ displayName: '', email: '', phone: '', city: '', password: '', repeat: '' });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = tried ? check(form) : {};
  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  // All details are collected and checked first; only then is the account created.
  const submit = async () => {
    setTried(true);
    if (Object.keys(check(form)).length) return;
    setBusy(true);
    try { await register({ displayName: form.displayName.trim(), email: form.email.trim(), phone: form.phone, city: form.city.trim(), password: form.password }); }
    catch (e) { toast.fail(e); }
    finally { setBusy(false); }
  };
  return (
    <Screen top width={440}>
      <ThemedText type="subtitle" style={{ marginTop: 16, marginBottom: 16 }}>Create your account</ThemedText>
      <Field label="Full name" value={form.displayName} onChangeText={set('displayName')} error={errors.displayName} maxLength={60} autoComplete="name" />
      <Field label="Email" value={form.email} onChangeText={set('email')} error={errors.email} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <PhoneField value={form.phone} onChange={set('phone')} error={errors.phone} />
      <Field label="City" value={form.city} onChangeText={set('city')} error={errors.city} maxLength={60} hint="Shown to other readers so they know where the book is." />
      <Field label="Password" value={form.password} onChangeText={set('password')} error={errors.password} secureTextEntry autoComplete="new-password" />
      <Field label="Repeat password" value={form.repeat} onChangeText={set('repeat')} error={errors.repeat} secureTextEntry autoComplete="new-password" />
      <Button title="Create account" onPress={submit} busy={busy} />
      <Link href="/login" style={{ alignSelf: 'center', padding: 16 }}><ThemedText>Already registered? <ThemedText themeColor="primary">Sign in</ThemedText></ThemedText></Link>
    </Screen>
  );
}
