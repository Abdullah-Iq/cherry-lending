import { Ionicons } from '@expo/vector-icons';
import { collection, doc, getDocs, increment, limit, orderBy, query, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, confirm, Empty, IconButton, Loading, Row } from '@/components/ui';
import { db } from '@/config/firebase';
import { MaxContentWidth } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { useLiveDoc, useLiveList } from '@/hooks/use-live';
import { useTheme } from '@/hooks/use-theme';
import { day, fileSize, time } from '@/lib/format';
import type { Attachment, Conversation, Message } from '@/lib/types';
import { pickDocument, pickImage, privateLink, uploadFile, type PickedFile } from '@/lib/upload';

const EMOJI = '😀 😂 😍 🙏 👍 👏 🎉 ❤️ 📚 🍒 🤔 😢 👋 ✅ ⏰ 📍'.split(' ');
const PAGE = 30;

function AttachmentView({ file, color }: { file: Attachment; color: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const toast = useToast();
  const image = file.mime.startsWith('image/');
  useEffect(() => {
    if (!image) return;
    let active = true;
    privateLink(file.fileId).then((u) => active && setUrl(u)).catch(() => {});
    return () => { active = false; };
  }, [file.fileId, image]);
  const open = () => privateLink(file.fileId).then((u) => Linking.openURL(u)).catch(toast.fail);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${file.name}`} onPress={open} style={{ marginBottom: 4 }}>
      {image && url ? <Image source={url} style={{ width: 210, height: 160, borderRadius: 10 }} contentFit="cover" />
        : <Row><Ionicons name={image ? 'image-outline' : 'document-text-outline'} size={26} color={color} /><View style={{ flexShrink: 1 }}><ThemedText type="smallBold" numberOfLines={1} style={{ color }}>{file.name}</ThemedText><ThemedText type="small" style={{ color }}>{fileSize(file.size)}</ThemedText></View></Row>}
    </Pressable>
  );
}

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState(PAGE);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Message | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [emoji, setEmoji] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState<string | null>(null);
  const [history, setHistory] = useState<Message[]>([]);
  const messagesRef = collection(db, 'conversations', id, 'messages');
  const conv = useLiveDoc<Conversation>(`conversation/${id}`, () => doc(db, 'conversations', id));
  const live = useLiveList<Message>(`messages/${id}/${size}`, () => query(messagesRef, orderBy('createdAt', 'desc'), limit(size)));
  const [shown, setShown] = useState<Message[]>([]);
  useEffect(() => { if (!live.loading) setShown(live.data); }, [live.loading, live.data]); // keep the old list while more loads

  const other = conv.data?.participants.find((p) => p !== uid) ?? '';
  const name = conv.data?.names[other] ?? 'Chat';
  const unread = conv.data?.unread[uid] ?? 0;
  useEffect(() => {
    if (unread > 0) updateDoc(doc(db, 'conversations', id), { [`unread.${uid}`]: 0, [`lastReadAt.${uid}`]: serverTimestamp(), [`deliveredAt.${uid}`]: serverTimestamp() }).catch(() => {});
  }, [unread, id, uid]);

  // The message and the unread counter are saved together, or not at all.
  const post = async (body: string, attachment: Attachment | null) => {
    const batch = writeBatch(db);
    batch.set(doc(messagesRef), { senderId: uid, text: body, attachment, createdAt: serverTimestamp(), editedAt: null, deleted: false });
    batch.update(doc(db, 'conversations', id), { lastMessage: { text: body.slice(0, 100) || `📎 ${attachment?.name}`, senderId: uid }, [`unread.${other}`]: increment(1), updatedAt: serverTimestamp() });
    await batch.commit();
  };
  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setText(''); setEmoji(false);
    try {
      if (editing) { setEditing(null); await updateDoc(doc(messagesRef, editing.id), { text: body, editedAt: serverTimestamp() }); }
      else await post(body, null);
    } catch (e) { toast.fail(e); setText(body); }
  };
  const attach = async (pick: () => Promise<PickedFile | null>) => {
    setBusy(true);
    try {
      const picked = await pick();
      if (!picked) return;
      const { fileId, name: fileName, mime, size: bytes } = await uploadFile('chat', picked, id);
      await post('', { fileId, name: fileName, mime, size: bytes });
    } catch (e) { toast.fail(e); } finally { setBusy(false); }
  };
  const remove = async (m: Message) => {
    setSelected(null);
    if (!(await confirm('Delete this message?', 'It will be deleted for both of you.', 'Delete'))) return;
    updateDoc(doc(messagesRef, m.id), { text: '', attachment: null, deleted: true }).catch(toast.fail);
  };
  // Firestore has no text search, so the last 500 messages are filtered on the device.
  const openSearch = async () => {
    setSearch('');
    try { setHistory((await getDocs(query(messagesRef, orderBy('createdAt', 'desc'), limit(500)))).docs.map((d) => ({ id: d.id, ...d.data() }) as Message)); }
    catch (e) { toast.fail(e); }
  };
  const tick = (m: Message) => {
    if (!m.createdAt || !conv.data) return 'time-outline' as const;
    const seen = (t?: { toMillis: () => number }) => !!t && t.toMillis() >= m.createdAt!.toMillis();
    return seen(conv.data.lastReadAt[other]) ? 'eye-outline' as const : seen(conv.data.deliveredAt[other]) ? 'checkmark-done' as const : 'checkmark' as const;
  };
  const TICKS = { 'time-outline': 'Sending', checkmark: 'Sent', 'checkmark-done': 'Delivered', 'eye-outline': 'Read' };

  if (!conv.loading && !conv.data) return <ThemedView style={{ flex: 1 }}><Empty icon="chatbubbles-outline" title="Conversation not found" /></ThemedView>;
  const term = search?.trim().toLowerCase();
  const list = term ? history.filter((m) => !m.deleted && `${m.text} ${m.attachment?.name ?? ''}`.toLowerCase().includes(term)) : shown;

  const renderItem = ({ item: m, index }: { item: Message; index: number }) => {
    const mine = m.senderId === uid;
    const fg = mine ? c.onPrimary : c.text;
    const newDay = day(m.createdAt) !== day(list[index + 1]?.createdAt); // the list is newest first
    return (
      <View>
        {newDay ? <ThemedText type="small" themeColor="textSecondary" style={styles.day}>{day(m.createdAt)}</ThemedText> : null}
        <Pressable accessibilityHint={mine && !m.deleted ? 'Shows edit and delete' : undefined} onPress={() => mine && !m.deleted && setSelected(selected === m.id ? null : m.id)}
          style={[styles.bubble, mine ? { alignSelf: 'flex-end', backgroundColor: c.primary, borderBottomRightRadius: 4 } : { alignSelf: 'flex-start', backgroundColor: c.backgroundElement, borderBottomLeftRadius: 4 }]}>
          {m.attachment ? <AttachmentView file={m.attachment} color={fg} /> : null}
          {m.deleted ? <ThemedText style={{ color: fg, fontStyle: 'italic', opacity: 0.8 }}>Message deleted</ThemedText> : m.text ? <ThemedText style={{ color: fg }}>{m.text}</ThemedText> : null}
          <Row style={{ alignSelf: 'flex-end', gap: 4 }}>
            <ThemedText style={[styles.meta, { color: fg }]}>{m.editedAt && !m.deleted ? 'edited · ' : ''}{time(m.createdAt)}</ThemedText>
            {mine ? <Ionicons name={tick(m)} size={14} color={fg} accessibilityLabel={TICKS[tick(m)]} /> : null}
          </Row>
        </Pressable>
        {selected === m.id ? <Row style={{ alignSelf: 'flex-end' }}>
          {m.text ? <Button kind="secondary" title="Edit" onPress={() => { setEditing(m); setText(m.text); setSelected(null); }} /> : null}
          <Button kind="danger" title="Delete" onPress={() => remove(m)} />
        </Row> : null}
      </View>
    );
  };
  return (
    <ThemedView style={{ flex: 1 }}>
      <Stack.Screen options={{ title: name, headerRight: () => <Row style={{ gap: 0 }}><IconButton icon="search" label="Search messages" onPress={openSearch} /><IconButton icon="easel-outline" label="Open shared board" onPress={() => router.push(`/board/${id}`)} /></Row> }} />
      <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={insets.top + 56}>
        {search !== null ? <Row style={{ padding: 8 }}><TextInput autoFocus accessibilityLabel="Search messages" placeholder="Search messages" placeholderTextColor={c.textSecondary} value={search} onChangeText={setSearch} style={[styles.input, { color: c.text, borderColor: c.border }]} /><IconButton icon="close" label="Close search" onPress={() => setSearch(null)} /></Row> : null}
        {live.loading && !shown.length ? <Loading /> : !list.length ? <View style={{ flex: 1 }}><Empty icon="chatbubble-ellipses-outline" title={term ? 'No messages found' : 'No messages yet'} text={term ? undefined : 'Say hello and agree on when to meet.'} /></View>
          : <FlatList inverted data={list} keyExtractor={(m) => m.id} renderItem={renderItem} contentContainerStyle={{ padding: 12, gap: 8 }} keyboardShouldPersistTaps="handled"
            ListFooterComponent={!term && shown.length >= size ? <Button kind="secondary" title="Show earlier messages" onPress={() => setSize(size + PAGE)} /> : null} />}
        {editing ? <Row style={{ paddingHorizontal: 12, justifyContent: 'space-between' }}><ThemedText type="small" themeColor="primary">Editing a message</ThemedText><IconButton icon="close" label="Stop editing" onPress={() => { setEditing(null); setText(''); }} /></Row> : null}
        {emoji ? <Row style={{ flexWrap: 'wrap', padding: 8, gap: 0 }}>{EMOJI.map((e) => <Pressable key={e} accessibilityRole="button" accessibilityLabel={e} onPress={() => setText((t) => t + e)} style={{ padding: 7 }}><ThemedText style={{ fontSize: 24, lineHeight: 32 }}>{e}</ThemedText></Pressable>)}</Row> : null}
        <Row style={{ padding: 8, paddingBottom: 8 + insets.bottom, gap: 0, alignItems: 'flex-end' }}>
          <IconButton icon="happy-outline" label="Emoji" onPress={() => setEmoji(!emoji)} />
          <IconButton icon="image-outline" label="Send a photo" onPress={() => !busy && attach(pickImage)} />
          <IconButton icon="attach" label="Send a file" onPress={() => !busy && attach(pickDocument)} />
          <TextInput accessibilityLabel="Message" value={text} onChangeText={setText} multiline maxLength={2000} placeholder={busy ? 'Uploading…' : 'Message'} placeholderTextColor={c.textSecondary} style={[styles.input, { color: c.text, borderColor: c.border }]}
            onKeyPress={(e) => { const k = e.nativeEvent as { key: string; shiftKey?: boolean }; if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey) { e.preventDefault(); send(); } }} />
          <IconButton icon="send" label="Send" color={c.primary} onPress={send} />
        </Row>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}
const styles = StyleSheet.create({
  body: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  bubble: { maxWidth: '80%', borderRadius: 16, paddingHorizontal: 13, paddingVertical: 8 },
  meta: { fontSize: 11, lineHeight: 16, opacity: 0.85 },
  day: { alignSelf: 'center', marginVertical: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, maxHeight: 120 },
});
