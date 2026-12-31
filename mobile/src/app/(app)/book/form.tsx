import axios from 'axios';
import { doc, getDoc } from 'firebase/firestore';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cover } from '@/components/book-card';
import { PhotoEditor, RichEditor } from '@/components/heavy';
import { SelectField } from '@/components/select-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Card, Field, Label, Loading, Row, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useLibrary } from '@/context/library-context';
import { useToast } from '@/context/toast-context';
import { api } from '@/lib/api';
import type { Book } from '@/lib/types';
import { fromDataUrl, pickImage, uploadFile } from '@/lib/upload';

type OpenBook = { key: string; title: string; author_name?: string[]; cover_i?: number };
const CONDITIONS = [{ value: 'new', label: 'Like new' }, { value: 'good', label: 'Good' }, { value: 'fair', label: 'Fair' }, { value: 'worn', label: 'Worn' }];
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 5);

export default function BookForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { profile } = useAuth();
  const { categories } = useLibrary();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState({ title: '', author: '', categoryId: '', condition: 'good', deposit: '0', feePerWeek: '0', maxDays: '14', city: profile?.city ?? '' });
  const [cover, setCover] = useState<{ url: string | null; fileId?: string; external?: string }>({ url: null });
  const [ready, setReady] = useState(!id);
  const [busy, setBusy] = useState<'save' | 'cover' | 'find' | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [found, setFound] = useState<OpenBook[]>([]);
  const html = useRef('');
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const run = async (kind: typeof busy, task: () => Promise<void>) => { setBusy(kind); try { await task(); } catch (e) { toast.fail(e); } finally { setBusy(null); } };

  useEffect(() => {
    if (!id) return;
    getDoc(doc(db, 'books', id)).then((snap) => {
      const b = snap.data() as Book | undefined;
      if (!b) throw new Error('This book no longer exists.');
      setForm({ title: b.title, author: b.author, categoryId: b.categoryId, condition: b.condition, deposit: String(b.deposit), feePerWeek: String(b.feePerWeek), maxDays: String(b.maxDays), city: b.city });
      setCover({ url: b.coverUrl }); html.current = b.descriptionHtml; setReady(true);
    }).catch((e) => { toast.fail(e); router.back(); });
  }, [id, router, toast]);

  const find = () => run('find', async () => {
    const { data } = await axios.get<{ docs: OpenBook[] }>('https://openlibrary.org/search.json', { params: { q: form.title, limit: 5, fields: 'key,title,author_name,cover_i' }, timeout: 15000 })
      .catch(() => { throw new Error('Open Library did not answer. You can type the details yourself.'); });
    setFound(data.docs);
    if (!data.docs.length) toast.show('Nothing found. Please type the details yourself.');
  });
  const use = (b: OpenBook) => {
    setForm((f) => ({ ...f, title: b.title.slice(0, 150), author: (b.author_name?.[0] ?? f.author).slice(0, 100) }));
    if (b.cover_i) { const url = `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg`; setCover({ url, external: url }); }
    setFound([]);
  };
  const choosePhoto = () => run('cover', async () => { const picked = await pickImage(); if (picked) setEditing(picked.dataUrl ?? picked.uri); });
  const finishPhoto = async (dataUrl: string) => { setEditing(null); await run('cover', async () => { const up = await uploadFile('cover', fromDataUrl(dataUrl, 'cover.jpg')); setCover({ url: up.url, fileId: up.fileId }); }); };

  const save = () => run('save', async () => {
    if (!form.title.trim() || !form.author.trim()) throw new Error('Enter the title and the author.');
    if (!form.categoryId) throw new Error('Choose a category.');
    if (form.city.trim().length < 2) throw new Error('Enter your city.');
    const maxDays = Number(form.maxDays);
    if (maxDays < 1 || maxDays > 90) throw new Error('The longest loan must be between 1 and 90 days.');
    const body = { ...form, title: form.title.trim(), author: form.author.trim(), city: form.city.trim(), deposit: Number(form.deposit), feePerWeek: Number(form.feePerWeek), maxDays, descriptionHtml: html.current, coverFileId: cover.fileId, coverUrl: cover.external };
    if (id) { await api.patch(`/books/${id}`, body); toast.show('Saved.'); router.back(); }
    else { const made = await api.post<{ id: string }>('/books', body); toast.show('Your book is listed.'); router.replace(`/book/${made.id}`); }
  });
  if (!ready) return <Screen><Loading /></Screen>;
  return (
    <Screen width={680}>
      <Field label="Title" value={form.title} onChangeText={set('title')} maxLength={150} />
      <Button kind="secondary" icon="sparkles-outline" title="Fill in details from Open Library" onPress={find} busy={busy === 'find'} disabled={form.title.trim().length < 2} style={{ marginBottom: 12 }} />
      {found.map((b) => <Card key={b.key} onPress={() => use(b)} style={{ marginBottom: 8 }}><ThemedText type="smallBold">{b.title}</ThemedText><ThemedText type="small" themeColor="textSecondary">{b.author_name?.[0] ?? 'Unknown author'}</ThemedText></Card>)}
      <Field label="Author" value={form.author} onChangeText={set('author')} maxLength={100} />
      <SelectField label="Category" options={categories.filter((c) => c.active || c.id === form.categoryId).map((c) => ({ value: c.id, label: c.name }))} value={form.categoryId ? [form.categoryId] : []} onChange={([v]) => set('categoryId')(v ?? '')} />
      <SelectField label="Condition" options={CONDITIONS} value={[form.condition]} onChange={([v]) => set('condition')(v)} />
      <Label>Photo</Label>
      <Row style={{ marginBottom: 16, gap: 16 }}>
        <Cover title={form.title || 'Your book'} url={cover.url} width={84} />
        <View style={{ flex: 1, gap: 6 }}><Button kind="secondary" icon="image-outline" title={cover.url ? 'Change photo' : 'Add photo'} onPress={choosePhoto} busy={busy === 'cover'} /><ThemedText type="small" themeColor="textSecondary">You can draw on it, for example to circle a damaged corner. Up to 5 MB.</ThemedText></View>
      </Row>
      <Label>Description</Label>
      <View style={{ marginBottom: 16 }}><RichEditor initialHtml={html.current} onChange={async (v) => { html.current = v; }} dom={{ style: { height: 280 } }} /></View>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Field label="Fee per week (Rs)" keyboardType="number-pad" value={form.feePerWeek} onChangeText={(v) => set('feePerWeek')(digits(v))} hint="0 = free" /></View>
        <View style={{ flex: 1 }}><Field label="Deposit (Rs)" keyboardType="number-pad" value={form.deposit} onChangeText={(v) => set('deposit')(digits(v))} hint="Returned later" /></View>
        <View style={{ flex: 1 }}><Field label="Max. days" keyboardType="number-pad" value={form.maxDays} onChangeText={(v) => set('maxDays')(digits(v))} /></View>
      </Row>
      <Field label="City" value={form.city} onChangeText={set('city')} maxLength={60} />
      <Button title={id ? 'Save changes' : 'List this book'} onPress={save} busy={busy === 'save'} disabled={busy === 'cover'} />
      <Modal visible={editing !== null} animationType="slide" onRequestClose={() => setEditing(null)}>
        <ThemedView style={{ flex: 1, paddingTop: insets.top }}>{editing ? <PhotoEditor source={editing} onDone={finishPhoto} onCancel={async () => setEditing(null)} dom={{ style: { flex: 1 } }} /> : null}</ThemedView>
      </Modal>
    </Screen>
  );
}
