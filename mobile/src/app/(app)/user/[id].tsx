import { collection, doc, limit, orderBy, query, where } from 'firebase/firestore';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { BookCard, Grid } from '@/components/book-card';
import { ReportForm } from '@/components/report-form';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Button, Card, Empty, Heading, Loading, Row, Screen, Stars } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { useLiveDoc, useLiveList } from '@/hooks/use-live';
import { api } from '@/lib/api';
import { day } from '@/lib/format';
import type { Book, PublicProfile, Review } from '@/lib/types';

export default function Reader() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const profile = useLiveDoc<PublicProfile>(`profile/${id}`, () => doc(db, 'publicProfiles', id));
  const books = useLiveList<Book>(`shelf/${id}`, () => query(collection(db, 'books'), where('ownerId', '==', id), where('status', 'in', ['available', 'reserved', 'on_loan']), limit(30)));
  const reviews = useLiveList<Review>(`reviews/${id}`, () => query(collection(db, 'reviews'), where('revieweeId', '==', id), orderBy('createdAt', 'desc'), limit(20)));
  if (profile.loading) return <Screen><Loading /></Screen>;
  const p = profile.data;
  if (!p) return <Screen><Empty icon="person-outline" title="This reader is no longer here" /></Screen>;
  const chat = async () => { try { const c = await api.post<{ id: string }>('/conversations', { userId: id }); router.push(`/chat/${c.id}`); } catch (e) { toast.fail(e); } };
  return (
    <Screen>
      <Row style={{ gap: 16 }}>
        <Avatar name={p.displayName} url={p.photoURL} size={72} />
        <View style={{ flex: 1 }}><ThemedText style={{ fontSize: 24, lineHeight: 30, fontWeight: 700 }}>{p.displayName}</ThemedText>{p.city ? <ThemedText themeColor="textSecondary">{p.city}</ThemedText> : null}
          {p.ratingCount ? <Row><Stars value={p.ratingAvg} /><ThemedText type="small">{p.ratingAvg.toFixed(1)} ({p.ratingCount})</ThemedText></Row> : null}</View>
      </Row>
      {p.bio ? <ThemedText style={{ marginTop: 12 }}>{p.bio}</ThemedText> : null}
      {id !== uid ? <Button title="Message" icon="chatbubble-outline" onPress={chat} style={{ marginTop: 16, alignSelf: 'flex-start' }} /> : null}
      <Heading>Books</Heading>
      {books.data.length ? <Grid>{books.data.map((b) => <BookCard key={b.id} book={b} />)}</Grid> : books.loading ? <Loading /> : <ThemedText themeColor="textSecondary">No books at the moment.</ThemedText>}
      <Heading>Reviews</Heading>
      {reviews.data.length ? reviews.data.map((r) => <Card key={r.id} style={{ marginBottom: 10 }}><Row style={{ justifyContent: 'space-between' }}><ThemedText type="smallBold">{r.reviewerName}</ThemedText><Stars value={r.rating} /></Row>{r.comment ? <ThemedText>{r.comment}</ThemedText> : null}<ThemedText type="small" themeColor="textSecondary">{r.bookTitle} · {day(r.createdAt)}</ThemedText></Card>) : <ThemedText themeColor="textSecondary">No reviews yet.</ThemedText>}
      {id !== uid ? <View style={{ marginTop: 24 }}><ReportForm targetType="user" targetId={id} targetLabel={p.displayName} /></View> : null}
    </Screen>
  );
}
