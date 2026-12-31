import { collection, limit, orderBy, query, type Timestamp } from 'firebase/firestore';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { RichEditor } from '@/components/heavy';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, confirm, Field, Heading, Label, Row, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useToast } from '@/context/toast-context';
import { useLiveList } from '@/hooks/use-live';
import { api } from '@/lib/api';
import { day } from '@/lib/format';

export default function Announcements() {
  const toast = useToast();
  const list = useLiveList<{ id: string; title: string; createdAt: Timestamp }>('announcements-all', () => query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(30)));
  const [title, setTitle] = useState('');
  const [version, setVersion] = useState(0); // a new key gives an empty editor
  const [busy, setBusy] = useState(false);
  const html = useRef('');
  const publish = async () => {
    if (!html.current.trim()) { toast.fail(new Error('Write the announcement first.')); return; }
    setBusy(true);
    try { await api.post('/admin/announcements', { title: title.trim(), html: html.current }); setTitle(''); html.current = ''; setVersion(version + 1); toast.show('Published. Everyone has been notified.'); }
    catch (e) { toast.fail(e); } finally { setBusy(false); }
  };
  const remove = async (id: string, name: string) => { if (await confirm('Delete announcement?', name, 'Delete')) api.delete(`/admin/announcements/${id}`).catch(toast.fail); };
  return (
    <Screen width={680}>
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
      <Label>Text</Label>
      <View style={{ marginBottom: 16 }}><RichEditor key={version} initialHtml="" onChange={async (v) => { html.current = v; }} dom={{ style: { height: 280 } }} /></View>
      <Button title="Publish to everyone" onPress={publish} busy={busy} disabled={title.trim().length < 3} />
      <Heading>Published</Heading>
      {list.data.map((a) => <Card key={a.id} style={{ marginBottom: 8 }}><Row><View style={{ flex: 1 }}><ThemedText style={{ fontWeight: 700 }}>{a.title}</ThemedText><ThemedText type="small" themeColor="textSecondary">{day(a.createdAt)}</ThemedText></View><Button kind="danger" title="Delete" onPress={() => remove(a.id, a.title)} /></Row></Card>)}
    </Screen>
  );
}
