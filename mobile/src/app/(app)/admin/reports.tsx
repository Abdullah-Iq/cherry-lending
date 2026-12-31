import { collection, limit, orderBy, query, where } from 'firebase/firestore';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Empty, Loading, Row, Screen, Status } from '@/components/ui';
import { db } from '@/config/firebase';
import { useToast } from '@/context/toast-context';
import { useLiveList } from '@/hooks/use-live';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import type { Report } from '@/lib/types';

export default function Reports() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(true);
  const reports = useLiveList<Report>(`reports/${open}`, () => query(collection(db, 'reports'), where('status', 'in', open ? ['open'] : ['resolved', 'dismissed']), orderBy('createdAt', 'desc'), limit(50)));
  const resolve = (id: string, decision: 'dismiss' | 'hide_book') => { api.post(`/admin/reports/${id}/resolve`, { decision }).then(() => toast.show('Report closed.')).catch(toast.fail); };
  return (
    <Screen>
      <Row style={{ marginBottom: 12 }}><Chip title="Open" selected={open} onPress={() => setOpen(true)} /><Chip title="Closed" selected={!open} onPress={() => setOpen(false)} /></Row>
      {reports.loading ? <Loading /> : !reports.data.length ? <Empty icon="flag-outline" title={open ? 'Nothing to review' : 'No closed reports'} /> : null}
      <View style={{ gap: 10 }}>
        {reports.data.map((r) => (
          <Card key={r.id} style={{ gap: 8 }}>
            <Row style={{ justifyContent: 'space-between' }}><ThemedText style={{ fontWeight: 700, flex: 1 }}>{r.targetType === 'book' ? '📕' : '👤'} {r.targetLabel}</ThemedText><Status value={r.status} /></Row>
            <ThemedText>{r.reason}</ThemedText><ThemedText type="small" themeColor="textSecondary">{ago(r.createdAt)}</ThemedText>
            <Row style={{ flexWrap: 'wrap' }}>
              <Button kind="secondary" title="Open" onPress={() => router.push(r.targetType === 'book' ? `/book/${r.targetId}` : `/user/${r.targetId}`)} />
              {r.status === 'open' ? <>{r.targetType === 'book' ? <Button kind="danger" title="Hide book" onPress={() => resolve(r.id, 'hide_book')} /> : null}<Button kind="secondary" title="Close, no action" onPress={() => resolve(r.id, 'dismiss')} /></> : null}
            </Row>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
