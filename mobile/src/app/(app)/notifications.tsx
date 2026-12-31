import { deleteDoc, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, IconButton, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useLibrary } from '@/context/library-context';
import { useToast } from '@/context/toast-context';
import { useTheme } from '@/hooks/use-theme';
import { ago } from '@/lib/format';
import type { Notice } from '@/lib/types';

export default function Notifications() {
  const { notices, unreadNotices } = useLibrary();
  const router = useRouter();
  const toast = useToast();
  const c = useTheme();
  const open = (n: Notice) => { if (!n.read) updateDoc(doc(db, 'notifications', n.id), { read: true }).catch(toast.fail); if (n.link) router.push(n.link as Href); };
  const readAll = () => { const batch = writeBatch(db); notices.filter((n) => !n.read).forEach((n) => batch.update(doc(db, 'notifications', n.id), { read: true })); batch.commit().catch(toast.fail); };
  return (
    <Screen width={680}>
      {unreadNotices ? <Button kind="secondary" title="Mark all as read" onPress={readAll} style={{ marginBottom: 12 }} /> : null}
      {!notices.length ? <Empty icon="notifications-outline" title="No notifications" text="Loan updates, meetups and announcements appear here." /> : null}
      <View style={{ gap: 10 }}>
        {notices.map((n) => (
          <Card key={n.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, !n.read && { borderColor: c.primary, backgroundColor: c.backgroundSelected }]} onPress={() => open(n)}>
            <View style={{ flex: 1 }}><ThemedText style={{ fontWeight: n.read ? 500 : 700 }}>{n.title}</ThemedText><ThemedText type="small">{n.body}</ThemedText><ThemedText type="small" themeColor="textSecondary">{ago(n.createdAt)}</ThemedText></View>
            <IconButton icon="close" label="Delete notification" onPress={() => { deleteDoc(doc(db, 'notifications', n.id)).catch(toast.fail); }} />
          </Card>
        ))}
      </View>
    </Screen>
  );
}
