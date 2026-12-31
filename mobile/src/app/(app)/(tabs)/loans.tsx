import { collection, limit, orderBy, query, where } from 'firebase/firestore';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Cover } from '@/components/book-card';
import { ThemedText } from '@/components/themed-text';
import { Card, Chip, Empty, Loading, Row, Screen, Status } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useLiveList } from '@/hooks/use-live';
import { day } from '@/lib/format';
import type { Loan } from '@/lib/types';

export const isOverdue = (l: Loan) => l.status === 'active' && !!l.dueDate && l.dueDate.toMillis() < Date.now();

export default function Loans() {
  const { uid } = useAuth();
  const router = useRouter();
  const [side, setSide] = useState<'borrowerId' | 'ownerId'>('borrowerId');
  const loans = useLiveList<Loan>(`loans/${uid}`, () => query(collection(db, 'loans'), where('participants', 'array-contains', uid), orderBy('createdAt', 'desc'), limit(100)));
  const shown = loans.data.filter((l) => l[side] === uid);
  return (
    <Screen top>
      <ThemedText type="subtitle">Loans</ThemedText>
      <Row style={{ marginVertical: 12 }}>
        <Chip title="I am borrowing" selected={side === 'borrowerId'} onPress={() => setSide('borrowerId')} />
        <Chip title="I am lending" selected={side === 'ownerId'} onPress={() => setSide('ownerId')} />
      </Row>
      {loans.loading ? <Loading /> : null}
      {loans.error ? <Empty icon="cloud-offline-outline" title="Loans could not be loaded" text="Check your connection and try again." /> : null}
      {!loans.loading && !loans.error && !shown.length ? <Empty icon="swap-horizontal-outline" title="Nothing here yet" text={side === 'borrowerId' ? 'Find a book you like and ask to borrow it.' : 'Requests for your books will appear here.'} /> : null}
      <View style={{ gap: 12 }}>
        {shown.map((l) => (
          <Card key={l.id} onPress={() => router.push(`/loan/${l.id}`)} style={{ flexDirection: 'row', gap: 14 }}>
            <Cover title={l.bookTitle} url={l.bookCover} width={50} />
            <View style={{ flex: 1, gap: 4 }}>
              <ThemedText style={{ fontWeight: 700 }} numberOfLines={2}>{l.bookTitle}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">{side === 'borrowerId' ? `From ${l.ownerName}` : `To ${l.borrowerName}`} · {l.dueDate ? `due ${day(l.dueDate)}` : `${l.days} days`}</ThemedText>
              <Status value={isOverdue(l) ? 'overdue' : l.status} />
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
