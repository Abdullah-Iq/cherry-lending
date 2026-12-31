import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { isValidPhoneNumber } from 'libphonenumber-js';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { PhoneField } from '@/components/phone-field';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Button, Card, Chip, confirm, Field, Heading, Loading, Row, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import type { Availability, PublicProfile } from '@/lib/types';
import { pickImage, uploadFile } from '@/lib/upload';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIME = /^([01]\d|2[0-3]):(00|30)$/;

export default function Settings() {
  const { uid, profile, hasPassword, changePassword, deleteAccount } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState<{ displayName: string; phone: string; city: string; bio: string; photoURL: string | null; availability: Availability } | null>(null);
  const [passwords, setPasswords] = useState({ now: '', next: '' });
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState('');
  const run = async (name: string, task: () => Promise<void>) => { setBusy(name); try { await task(); } catch (e) { toast.fail(e); } finally { setBusy(''); } };
  useEffect(() => {
    if (form || !profile) return;
    getDoc(doc(db, 'publicProfiles', uid)).then((snap) => {
      const p = snap.data() as PublicProfile | undefined;
      setForm({ displayName: profile.displayName, phone: profile.phone, city: profile.city, photoURL: profile.photoURL, bio: p?.bio ?? '', availability: p?.availability ?? {} });
    }).catch(toast.fail);
  }, [form, profile, uid, toast]);
  if (!form) return <Screen><Loading /></Screen>;
  const set = (change: Partial<typeof form>) => setForm((f) => (f ? { ...f, ...change } : f));
  const toggle = (d: number) => setForm((f) => {
    if (!f) return f;
    const availability = { ...f.availability };
    if (availability[d]) delete availability[d]; else availability[d] = { from: '10:00', to: '17:00' };
    return { ...f, availability };
  });

  const save = () => run('save', async () => {
    if (form.displayName.trim().length < 2) throw new Error('Enter your name.');
    if (form.phone && !isValidPhoneNumber(form.phone)) throw new Error('Enter a valid phone number.');
    for (const [d, w] of Object.entries(form.availability)) if (!TIME.test(w.from) || !TIME.test(w.to) || w.from >= w.to) throw new Error(`Check the times for ${DAYS[Number(d)]}. Use full or half hours, such as 10:00 or 16:30.`);
    const shared = { displayName: form.displayName.trim(), city: form.city.trim(), photoURL: form.photoURL };
    const batch = writeBatch(db); // private and public part change together
    batch.update(doc(db, 'users', uid), { ...shared, phone: form.phone, updatedAt: serverTimestamp() });
    batch.update(doc(db, 'publicProfiles', uid), { ...shared, bio: form.bio.trim(), availability: form.availability });
    await batch.commit();
    toast.show('Saved.');
  });
  const photo = () => run('photo', async () => { const picked = await pickImage(); if (picked) set({ photoURL: (await uploadFile('avatar', picked)).url }); });
  const newPassword = () => run('password', async () => {
    if (passwords.next.length < 8 || !/\d/.test(passwords.next) || !/[a-z]/i.test(passwords.next)) throw new Error('Use at least 8 characters with letters and numbers.');
    await changePassword(passwords.now, passwords.next); setPasswords({ now: '', next: '' }); toast.show('Password changed.');
  });
  const remove = () => run('delete', async () => { if (await confirm('Delete your account?', 'Your profile, books and files will be removed for good.', 'Delete')) await deleteAccount(deletePassword); });
  return (
    <Screen width={680}>
      <Row style={{ gap: 16, marginBottom: 16 }}><Avatar name={form.displayName} url={form.photoURL} size={72} /><Button kind="secondary" title="Change photo" onPress={photo} busy={busy === 'photo'} /></Row>
      <Field label="Full name" value={form.displayName} onChangeText={(displayName) => set({ displayName })} maxLength={60} />
      <PhoneField value={form.phone} onChange={(phone) => set({ phone })} />
      <Field label="City" value={form.city} onChangeText={(city) => set({ city })} maxLength={60} />
      <Field label="About you" value={form.bio} onChangeText={(bio) => set({ bio })} multiline maxLength={500} />
      <Heading>When can people meet you?</Heading>
      <ThemedText type="small" themeColor="textSecondary" style={{ marginBottom: 8 }}>Borrowers can only book a meetup in these hours.</ThemedText>
      {DAYS.map((name, d) => (
        <Row key={name} style={{ minHeight: 56, flexWrap: 'wrap' }}>
          <View style={{ width: 130 }}><Chip title={name} selected={!!form.availability[d]} onPress={() => toggle(d)} /></View>
          {form.availability[d] ? (['from', 'to'] as const).map((k) => <View key={k} style={{ width: 100 }}><Field label={k === 'from' ? 'From' : 'To'} value={form.availability[d][k]} maxLength={5} onChangeText={(v) => set({ availability: { ...form.availability, [d]: { ...form.availability[d], [k]: v } } })} /></View>) : null}
        </Row>
      ))}
      <Button title="Save" onPress={save} busy={busy === 'save'} disabled={busy === 'photo'} style={{ marginTop: 12 }} />
      {hasPassword ? (
        <>
          <Heading>Change password</Heading>
          <Field label="Current password" secureTextEntry value={passwords.now} onChangeText={(now) => setPasswords((p) => ({ ...p, now }))} autoComplete="current-password" />
          <Field label="New password" secureTextEntry value={passwords.next} onChangeText={(next) => setPasswords((p) => ({ ...p, next }))} autoComplete="new-password" />
          <Button kind="secondary" title="Change password" onPress={newPassword} busy={busy === 'password'} disabled={!passwords.now || !passwords.next} />
        </>
      ) : null}
      <Heading>Delete account</Heading>
      <Card>
        <ThemedText style={{ marginBottom: 12 }}>This removes your profile, books and files. Finish open loans first.</ThemedText>
        {hasPassword ? <Field label="Confirm with your password" secureTextEntry value={deletePassword} onChangeText={setDeletePassword} autoComplete="current-password" /> : null}
        <Button kind="danger" title="Delete my account" onPress={remove} busy={busy === 'delete'} disabled={hasPassword && !deletePassword} />
      </Card>
    </Screen>
  );
}
