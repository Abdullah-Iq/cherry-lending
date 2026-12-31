import { collection, getDocs, limit, orderBy, query, startAfter, where, type QueryDocumentSnapshot } from 'firebase/firestore';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BookCard, Grid } from '@/components/book-card';
import { RichText } from '@/components/heavy';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Heading, IconButton, Loading, Row, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useLibrary } from '@/context/library-context';
import { useToast } from '@/context/toast-context';
import { useLiveList } from '@/hooks/use-live';
import { useTheme } from '@/hooks/use-theme';
import type { Book } from '@/lib/types';

const PAGE = 6;
type Announcement = { id: string; title: string; html: string };

export default function Home() {
  const { profile, uid } = useAuth();
  const { unreadNotices } = useLibrary();
  const router = useRouter();
  const toast = useToast();
  const c = useTheme();
  const news = useLiveList<Announcement>('announcements', () => query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(1)));
  const [books, setBooks] = useState<Book[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'more' | 'end'>('loading');

  // Pagination: each page starts after the last document of the one before.
  const load = useCallback(async (after: QueryDocumentSnapshot | null) => {
    setState('loading');
    try {
      const snap = await getDocs(query(collection(db, 'books'), where('status', '==', 'available'), orderBy('createdAt', 'desc'), ...(after ? [startAfter(after)] : []), limit(PAGE)));
      const page = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Book);
      setBooks((old) => (after ? [...old, ...page] : page));
      setCursor(snap.docs.at(-1) ?? null);
      setState(snap.size < PAGE ? 'end' : 'more');
    } catch (e) { toast.fail(e); setState('more'); }
  }, [toast]);
  useEffect(() => { load(null); }, [load]);

  return (
    <Screen top>
      <Row style={{ justifyContent: 'space-between' }}>
        <ThemedText type="subtitle" style={{ flex: 1 }} numberOfLines={1}>Hi, {profile?.displayName.split(' ')[0]}</ThemedText>
        <IconButton icon="notifications-outline" label={`Notifications, ${unreadNotices} unread`} badge={unreadNotices} onPress={() => router.push('/notifications')} />
      </Row>
      <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <Button title="Find a book" icon="search" onPress={() => router.push('/search')} />
        <Button title="Lend a book" icon="add" kind="secondary" onPress={() => router.push('/book/form')} />
      </Row>
      {news.data[0] ? <Card style={{ marginTop: 20 }}><ThemedText style={{ fontWeight: 700 }}>📣 {news.data[0].title}</ThemedText><RichText html={news.data[0].html} color={c.text} linkColor={c.primary} dom={{ matchContents: true, scrollEnabled: false }} /></Card> : null}
      <Heading right={<IconButton icon="refresh" label="Refresh books" onPress={() => load(null)} />}>Newest books</Heading>
      <Grid>{books.map((b) => <BookCard key={b.id} book={b} footer={b.ownerId === uid ? <ThemedText type="small" themeColor="textSecondary">Your book</ThemedText> : null} />)}</Grid>
      {state === 'loading' ? <Loading /> : null}
      {state === 'end' && !books.length ? <Empty icon="book-outline" title="No books yet" text="Be the first to lend one." /> : null}
      {state === 'more' ? <Button kind="secondary" title="Show more" style={{ marginTop: 12 }} onPress={() => load(cursor)} /> : null}
    </Screen>
  );
}
