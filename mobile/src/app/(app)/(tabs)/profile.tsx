import { collection, doc, limit, orderBy, query, where } from 'firebase/firestore';
import { useRouter } from 'expo-router';
import { BookCard, Grid } from '@/components/book-card';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Button, Empty, Heading, Loading, Row, Screen, Stars } from '@/components/ui';
import { View } from 'react-native';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useLiveDoc, useLiveList } from '@/hooks/use-live';
import type { Book, PublicProfile } from '@/lib/types';

const ROLES = { member: 'Member', librarian: 'Librarian', admin: 'Administrator' };
export default function Profile() {
  const { uid, profile, isStaff, logOut } = useAuth();
  const router = useRouter();
  const card = useLiveDoc<PublicProfile>(`profile/${uid}`, () => doc(db, 'publicProfiles', uid));
  const books = useLiveList<Book>(`books-of/${uid}`, () => query(collection(db, 'books'), where('ownerId', '==', uid), orderBy('createdAt', 'desc'), limit(100)));
  if (!profile) return <Loading />;
  return (
    <Screen top>
      <Row style={{ gap: 16 }}>
        <Avatar name={profile.displayName} url={profile.photoURL} size={72} />
        <View style={{ flex: 1 }}>
          <ThemedText type="subtitle" style={{ fontSize: 26, lineHeight: 34 }}>{profile.displayName}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{ROLES[profile.role]}{profile.city ? ` · ${profile.city}` : ''}</ThemedText>
          {card.data?.ratingCount ? <Row><Stars value={card.data.ratingAvg} /><ThemedText type="small">({card.data.ratingCount})</ThemedText></Row> : null}
        </View>
      </Row>
      <Row style={{ marginTop: 16, flexWrap: 'wrap' }}>
        {isStaff ? <Button title="Admin area" icon="shield-checkmark-outline" onPress={() => router.push('/admin')} /> : null}
        <Button kind="secondary" title="Settings" icon="settings-outline" onPress={() => router.push('/settings')} />
        <Button kind="secondary" title="Sign out" icon="log-out-outline" onPress={logOut} />
      </Row>
      <Heading right={<Button title="Add" icon="add" onPress={() => router.push('/book/form')} />}>My books</Heading>
      {books.loading ? <Loading /> : books.data.length ? <Grid>{books.data.map((b) => <BookCard key={b.id} book={b} />)}</Grid> : <Empty icon="book-outline" title="You are not lending any books" text="Add one you have finished reading." />}
    </Screen>
  );
}
