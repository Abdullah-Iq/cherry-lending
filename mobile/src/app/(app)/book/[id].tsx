import { doc } from 'firebase/firestore';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Cover } from '@/components/book-card';
import { RichText } from '@/components/heavy';
import { ReportForm } from '@/components/report-form';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Button, Card, confirm, Empty, Field, Heading, Loading, Row, Screen, Stars, Status } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { useLiveDoc } from '@/hooks/use-live';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import type { Book, PublicProfile } from '@/lib/types';

export default function BookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, isStaff } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const c = useTheme();
  const { data: book, loading } = useLiveDoc<Book>(`book/${id}`, () => doc(db, 'books', id));
  const owner = useLiveDoc<PublicProfile>(book ? `profile/${book.ownerId}` : null, () => doc(db, 'publicProfiles', book?.ownerId ?? 'none'));
  const [days, setDays] = useState('7');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading) return <Screen><Loading /></Screen>;
  if (!book) return <Screen><Empty icon="book-outline" title="This book is not available" text="It may have been removed or hidden." /></Screen>;

  const mine = book.ownerId === uid;
  const count = Number(days);
  const valid = Number.isInteger(count) && count >= 1 && count <= book.maxDays;
  const fee = valid ? book.feePerWeek * Math.ceil(count / 7) : 0;
  const run = async (task: () => Promise<void>) => { setBusy(true); try { await task(); } catch (e) { toast.fail(e); } finally { setBusy(false); } };
  const request = () => run(async () => { const loan = await api.post<{ id: string }>('/loans', { bookId: id, days: count, note }); toast.show('Request sent.'); router.replace(`/loan/${loan.id}`); });
  const chat = () => run(async () => { const chatRoom = await api.post<{ id: string }>('/conversations', { userId: book.ownerId }); router.push(`/chat/${chatRoom.id}`); });
  const remove = () => run(async () => { if (await confirm('Delete this book?', 'This cannot be undone.', 'Delete')) { await api.delete(`/books/${id}`); toast.show('Book deleted.'); router.back(); } });
  const moderate = (action: 'hide' | 'restore') => run(async () => { await api.post(`/admin/books/${id}/${action}`); toast.show('Done.'); });
  return (
    <Screen>
      <Row style={{ alignItems: 'flex-start', gap: 18 }}>
        <Cover title={book.title} url={book.coverUrl} width={120} />
        <View style={{ flex: 1, gap: 4 }}>
          <ThemedText style={{ fontSize: 24, lineHeight: 30, fontWeight: 700 }}>{book.title}</ThemedText>
          <ThemedText themeColor="textSecondary">{book.author}</ThemedText>
          <ThemedText type="small">{book.categoryName} · {book.condition} condition</ThemedText>
          <ThemedText type="small">📍 {book.city}</ThemedText>
          <Status value={book.status} />
        </View>
      </Row>
      <Card style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'space-around' }}>
        {[['Per week', money(book.feePerWeek)], ['Deposit', book.deposit ? money(book.deposit) : 'None'], ['Longest loan', `${book.maxDays} days`]].map(([k, v]) => <View key={k} style={{ alignItems: 'center' }}><ThemedText type="small" themeColor="textSecondary">{k}</ThemedText><ThemedText style={{ fontWeight: 700 }}>{v}</ThemedText></View>)}
      </Card>
      {book.descriptionText ? <><Heading>About this book</Heading><RichText html={book.descriptionHtml} color={c.text} linkColor={c.primary} dom={{ matchContents: true, scrollEnabled: false }} /></> : null}
      {mine ? (
        <Row style={{ marginTop: 20, flexWrap: 'wrap' }}>
          <Button title="Edit" icon="create-outline" onPress={() => router.push({ pathname: '/book/form', params: { id } })} />
          <Button title="Delete" icon="trash-outline" kind="danger" onPress={remove} busy={busy} />
        </Row>
      ) : (
        <>
          <Heading>Owner</Heading>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Avatar name={book.ownerName} url={owner.data?.photoURL} />
            <View style={{ flex: 1, minWidth: 120 }}><ThemedText style={{ fontWeight: 700 }}>{book.ownerName}</ThemedText>{owner.data?.ratingCount ? <Stars value={owner.data.ratingAvg} /> : <ThemedText type="small" themeColor="textSecondary">No reviews yet</ThemedText>}</View>
            <Button kind="secondary" title="Profile" onPress={() => router.push(`/user/${book.ownerId}`)} />
            <Button kind="secondary" title="Message owner" icon="chatbubble-outline" onPress={chat} disabled={busy} />
          </Card>
          {book.status === 'available' ? (
            <>
              <Heading>Borrow this book</Heading>
              <Field label="For how many days?" keyboardType="number-pad" value={days} onChangeText={setDays} error={valid ? undefined : `Choose between 1 and ${book.maxDays} days.`} />
              <Field label="Note to the owner (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />
              <ThemedText style={{ marginBottom: 12 }}>{fee + book.deposit === 0 ? 'Free, with no deposit.' : `${fee ? `Fee ${money(fee)}` : 'No fee'}${book.deposit ? ` + ${money(book.deposit)} deposit, which you get back` : ''}. You pay after the owner approves.`}</ThemedText>
              <Button title="Ask to borrow" onPress={request} busy={busy} disabled={!valid} />
            </>
          ) : <ThemedText themeColor="textSecondary" style={{ marginTop: 20 }}>Someone else has this book right now. You can still message the owner.</ThemedText>}
          <View style={{ marginTop: 24 }}><ReportForm targetType="book" targetId={id} targetLabel={book.title} /></View>
        </>
      )}
      {isStaff ? <View style={{ marginTop: 16 }}>{book.status === 'hidden' ? <Button kind="secondary" title="Restore listing" onPress={() => moderate('restore')} /> : <Button kind="danger" title="Hide listing" onPress={() => moderate('hide')} />}</View> : null}
    </Screen>
  );
}
