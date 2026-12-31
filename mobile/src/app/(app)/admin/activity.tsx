import { collection, limit, orderBy, query, type Timestamp } from 'firebase/firestore';
import { useState } from 'react';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Loading, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useLiveList } from '@/hooks/use-live';
import { ago } from '@/lib/format';

const TEXT: Record<string, string> = {
  'loan.approve': 'approved a loan of', 'loan.decline': 'declined a loan of', 'loan.cancel': 'cancelled a loan of', 'loan.handover': 'handed over', 'loan.return': 'got back',
  'user.update': 'changed the user', 'book.hide': 'hid the book', 'book.restore': 'restored the book', 'report.dismiss': 'closed a report about', 'report.hide_book': 'acted on a report about', 'announcement.create': 'announced',
};
export default function Activity() {
  const [size, setSize] = useState(30);
  const log = useLiveList<{ id: string; actorName: string; action: string; target: string; createdAt: Timestamp }>(`activity/${size}`, () => query(collection(db, 'activity'), orderBy('createdAt', 'desc'), limit(size)));
  return (
    <Screen width={680}>
      {log.loading ? <Loading /> : !log.data.length ? <Empty icon="time-outline" title="No activity yet" /> : null}
      {log.data.map((a) => <Card key={a.id} style={{ marginBottom: 8 }}><ThemedText><ThemedText style={{ fontWeight: 700 }}>{a.actorName}</ThemedText> {TEXT[a.action] ?? a.action} “{a.target}”</ThemedText><ThemedText type="small" themeColor="textSecondary">{ago(a.createdAt)}</ThemedText></Card>)}
      {log.data.length >= size ? <Button kind="secondary" title="Show more" onPress={() => setSize(size + 30)} /> : null}
    </Screen>
  );
}
